import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AuditService } from '../../common/audit/audit.service';
import { AuthGuard } from '../../common/auth/auth.guard';
import { badRequest, unauthorized } from '../../common/http/errors';
import { PrismaService } from '../../common/prisma/prisma.service';
import { env } from '../../config/env';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
export const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const opaque = () => randomBytes(32).toString('base64url');

export interface IssuedTokens {
  access: string;
  refresh: string;
  csrf: string;
  refreshExpires: Date;
}

export const hashPassword = (pw: string) => argon2.hash(pw, ARGON_OPTS);

@Injectable()
export class AuthService {
  /** Verified against when the email is unknown, so response time does not reveal accounts. */
  private dummyHash: Promise<string> = argon2.hash(randomUUID(), ARGON_OPTS);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly guard: AuthGuard,
  ) {}

  async login(email: string, password: string, meta: { ip: string | null; ua: string | null }) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      await argon2.verify(await this.dummyHash, password).catch(() => false);
      throw unauthorized('INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw unauthorized('ACCOUNT_LOCKED', 'Too many failed attempts. Try again in a few minutes.');
    }
    const ok = await argon2.verify(user.passwordHash, password).catch(() => false);
    if (!ok || !user.isActive) {
      const failed = user.failedLogins + 1;
      await this.prisma.tx(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLogins: failed >= MAX_FAILED ? 0 : failed,
            lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
          },
        });
        if (failed >= MAX_FAILED) {
          await this.audit.record(tx, {
            action: 'auth.locked',
            entity: 'User',
            entityId: user.id,
            actorId: user.id,
            summary: `Locked ${user.email} after ${MAX_FAILED} failed sign-ins`,
          });
        }
      });
      throw unauthorized('INVALID_CREDENTIALS', 'Email or password is incorrect');
    }

    if (argon2.needsRehash(user.passwordHash, ARGON_OPTS)) {
      await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password) } });
    }
    return this.prisma.tx(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() },
      });
      await this.audit.record(tx, {
        action: 'auth.login',
        entity: 'User',
        entityId: user.id,
        actorId: user.id,
        summary: `${user.name} signed in`,
      });
      return this.issue(tx, user.id, randomUUID(), meta);
    });
  }

  /** Rotate the refresh token. Presenting an already-rotated token revokes the whole family. */
  async refresh(raw: string | undefined, meta: { ip: string | null; ua: string | null }) {
    if (!raw) throw unauthorized();
    const hash = sha256(raw);
    return this.prisma.tx(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Session" WHERE "tokenHash" = ${hash} FOR UPDATE`;
      const session = rows[0] ? await tx.session.findUnique({ where: { id: rows[0].id }, include: { user: true } }) : null;
      if (!session) throw unauthorized();
      if (session.rotatedAt || session.revokedAt) {
        await tx.session.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.audit.record(tx, {
          action: 'auth.refresh_reuse',
          entity: 'User',
          entityId: session.userId,
          actorId: session.userId,
          summary: 'Refresh token reuse detected; all sessions in the family were revoked',
        });
        this.guard.invalidate(session.userId);
        throw unauthorized('SESSION_REVOKED', 'Session is no longer valid');
      }
      if (session.expiresAt < new Date() || !session.user.isActive) throw unauthorized();
      await tx.session.update({ where: { id: session.id }, data: { rotatedAt: new Date() } });
      return this.issue(tx, session.userId, session.familyId, meta);
    });
  }

  async logout(raw: string | undefined, sessionId?: string) {
    const where = raw ? { tokenHash: sha256(raw) } : sessionId ? { id: sessionId } : null;
    if (!where) return;
    const s = await this.prisma.session.findFirst({ where });
    if (!s) return;
    await this.prisma.session.updateMany({ where: { familyId: s.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    this.guard.invalidate(s.userId);
  }

  async changePassword(userId: string, current: string, next: string, keepSessionId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, current))) {
      throw badRequest('INVALID_PASSWORD', 'Current password is incorrect');
    }
    if (current === next) throw badRequest('SAME_PASSWORD', 'Choose a different password');
    const keep = await this.prisma.session.findUnique({ where: { id: keepSessionId } });
    await this.prisma.tx(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() },
      });
      await tx.session.updateMany({
        where: { userId, revokedAt: null, NOT: { familyId: keep?.familyId } },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(tx, {
        action: 'auth.password_changed',
        entity: 'User',
        entityId: userId,
        summary: `${user.name} changed their password; other sessions were signed out`,
      });
    });
    this.guard.invalidate(userId);
  }

  listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, rotatedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, familyId: true, ip: true, userAgent: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async revokeSession(userId: string, familyId: string) {
    await this.prisma.session.updateMany({ where: { userId, familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    this.guard.invalidate(userId);
  }

  private async issue(
    tx: Parameters<Parameters<PrismaService['tx']>[0]>[0],
    userId: string,
    familyId: string,
    meta: { ip: string | null; ua: string | null },
  ): Promise<IssuedTokens> {
    const refresh = opaque();
    const refreshExpires = new Date(Date.now() + env().REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const session = await tx.session.create({
      data: {
        userId,
        familyId,
        tokenHash: sha256(refresh),
        expiresAt: refreshExpires,
        ip: meta.ip,
        userAgent: meta.ua?.slice(0, 300) ?? null,
      },
    });
    const access = await this.jwt.signAsync(
      { sub: userId, sid: session.id },
      { expiresIn: `${env().ACCESS_TOKEN_TTL_MIN}m`, algorithm: 'HS256' },
    );
    return { access, refresh, csrf: opaque(), refreshExpires };
  }
}
