import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ChangePasswordSchema, LoginSchema } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { clearSessionCookies, REFRESH_COOKIE, setSessionCookies } from '../../common/auth/cookies';
import { CurrentUser, Public } from '../../common/auth/decorators';
import type { AuthUser } from '../../common/http/request-context';
import { zod } from '../../common/http/zod';
import { AuthService } from './auth.service';

const meta = (req: Request) => ({ ip: req.ip ?? null, ua: req.headers['user-agent'] ?? null });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(zod(LoginSchema)) body: { email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    setSessionCookies(res, await this.auth.login(body.email, body.password, meta(req)));
    return { ok: true };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      setSessionCookies(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], meta(req)));
      return { ok: true };
    } catch (e) {
      clearSessionCookies(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    clearSessionCookies(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: { id: user.roleId, name: user.roleName },
      permissions: [...user.permissions],
    };
  }

  @Post('password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(zod(ChangePasswordSchema)) body: { currentPassword: string; newPassword: string },
  ) {
    await this.auth.changePassword(user.id, body.currentPassword, body.newPassword, user.sessionId);
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user.id);
  }

  @Delete('sessions/:familyId')
  @HttpCode(204)
  revoke(@CurrentUser() user: AuthUser, @Param('familyId', ParseUUIDPipe) familyId: string) {
    return this.auth.revokeSession(user.id, familyId);
  }
}
