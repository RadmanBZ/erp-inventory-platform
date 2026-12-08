import { timingSafeEqual } from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Permission } from '@ledgr/shared';
import type { Request } from 'express';
import { env } from '../../config/env';
import { forbidden, unauthorized } from '../http/errors';
import { RequestContext, type AuthUser } from '../http/request-context';
import { PrismaService } from '../prisma/prisma.service';
import { ACCESS_COOKIE, CSRF_COOKIE } from './cookies';
import { IS_PUBLIC, PERMISSIONS_KEY } from './decorators';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const CACHE_TTL_MS = 10_000;

interface AccessClaims {
  sub: string;
  sid: string;
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * One global guard, in order:
 *  1. Origin check on every state-changing request (blocks cross-site form posts, incl. login).
 *  2. Access token from the HttpOnly cookie (or a Bearer header for API clients).
 *  3. Double-submit CSRF token for cookie-authenticated writes.
 *  4. Live user + role lookup (10 s cache), so a disabled user or revoked session is cut off fast.
 *  5. Route permissions.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly cache = new Map<string, { user: AuthUser; at: number }>();

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const targets = [ctx.getHandler(), ctx.getClass()];

    if (!SAFE.has(req.method)) {
      const origin = req.headers.origin;
      if (origin && origin !== env().WEB_ORIGIN) throw forbidden('Cross-origin request blocked');
    }

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    const token = bearer ?? (req.cookies?.[ACCESS_COOKIE] as string | undefined);
    if (!token) throw unauthorized();

    let claims: AccessClaims;
    try {
      claims = await this.jwt.verifyAsync<AccessClaims>(token, { algorithms: ['HS256'] });
    } catch {
      throw unauthorized('TOKEN_EXPIRED', 'Session expired');
    }

    if (!bearer && !SAFE.has(req.method)) {
      const header = String(req.headers['x-csrf-token'] ?? '');
      const cookie = String(req.cookies?.[CSRF_COOKIE] ?? '');
      if (!header || !cookie || !safeEqual(header, cookie)) throw forbidden('Invalid CSRF token');
    }

    const user = await this.loadUser(claims);
    req.user = user;
    const store = RequestContext.get();
    if (store) store.user = user;

    const needed = this.reflector.getAllAndOverride<Permission[] | undefined>(PERMISSIONS_KEY, targets);
    if (needed?.some((p) => !user.permissions.has(p))) throw forbidden();
    return true;
  }

  private async loadUser(claims: AccessClaims): Promise<AuthUser> {
    const key = `${claims.sub}:${claims.sid}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.user;

    const session = await this.prisma.session.findUnique({
      where: { id: claims.sid },
      select: { revokedAt: true, expiresAt: true, user: { include: { role: true } } },
    });
    const u = session?.user;
    if (!session || !u || session.revokedAt || session.expiresAt < new Date() || !u.isActive || u.id !== claims.sub) {
      this.cache.delete(key);
      throw unauthorized('SESSION_REVOKED', 'Session is no longer valid');
    }
    const user: AuthUser = {
      id: u.id,
      name: u.name,
      email: u.email,
      roleId: u.roleId,
      roleName: u.role.name,
      permissions: new Set(u.role.permissions as Permission[]),
      sessionId: claims.sid,
    };
    if (this.cache.size > 5_000) this.cache.clear();
    this.cache.set(key, { user, at: Date.now() });
    return user;
  }

  /** Called on logout, role change or deactivation. */
  invalidate(userId?: string) {
    if (!userId) return this.cache.clear();
    for (const k of this.cache.keys()) if (k.startsWith(`${userId}:`)) this.cache.delete(k);
  }
}
