import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission } from '@rayza/shared';
import type { AuthUser } from '../http/request-context';

export const IS_PUBLIC = 'rayza:public';
export const PERMISSIONS_KEY = 'rayza:permissions';

/** Route needs no session (login, refresh, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Route needs every listed permission. Routes without this decorator only need a session. */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);
