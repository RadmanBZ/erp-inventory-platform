import type { CookieOptions, Response } from 'express';
import { env } from '../../config/env';

export const ACCESS_COOKIE = 'ledgr_at';
export const REFRESH_COOKIE = 'ledgr_rt';
export const CSRF_COOKIE = 'ledgr_csrf';

const base = (): CookieOptions => ({
  httpOnly: true,
  secure: env().COOKIE_SECURE,
  sameSite: 'strict',
});

export function setSessionCookies(
  res: Response,
  tokens: { access: string; refresh: string; csrf: string; refreshExpires: Date },
) {
  res.cookie(ACCESS_COOKIE, tokens.access, {
    ...base(),
    path: '/api',
    maxAge: env().ACCESS_TOKEN_TTL_MIN * 60_000,
  });
  // Refresh token is only ever sent to the auth endpoints.
  res.cookie(REFRESH_COOKIE, tokens.refresh, {
    ...base(),
    path: '/api/v1/auth',
    expires: tokens.refreshExpires,
  });
  // Readable by the SPA for the double-submit CSRF header.
  res.cookie(CSRF_COOKIE, tokens.csrf, {
    ...base(),
    httpOnly: false,
    path: '/',
    expires: tokens.refreshExpires,
  });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/api' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE, { ...base(), httpOnly: false, path: '/' });
}
