import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { CompanySettingsSchema, RoleSchema, UserCreateSchema, UserUpdateSchema, PERMISSION_GROUPS, PERMISSIONS } from '@ledgr/shared';
import type { z } from 'zod';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import type { AuthUser } from '../../common/http/request-context';
import { zod } from '../../common/http/zod';
import { AdminService } from './admin.service';

@Controller()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('users')
  @RequirePermissions('admin.users')
  users(@Query(listQuery()) q: ListQuery) {
    return this.admin.listUsers(q);
  }

  @Post('users')
  @RequirePermissions('admin.users')
  createUser(@Body(zod(UserCreateSchema)) body: z.infer<typeof UserCreateSchema>) {
    return this.admin.createUser(body);
  }

  @Patch('users/:id')
  @RequirePermissions('admin.users')
  updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(zod(UserUpdateSchema)) body: z.infer<typeof UserUpdateSchema>,
    @CurrentUser() me: AuthUser,
  ) {
    return this.admin.updateUser(id, body, me.id);
  }

  @Get('roles')
  @RequirePermissions('admin.users')
  roles() {
    return this.admin.listRoles();
  }

  @Get('permissions')
  @RequirePermissions('admin.users')
  permissions() {
    return { groups: PERMISSION_GROUPS, labels: PERMISSIONS };
  }

  @Post('roles')
  @RequirePermissions('admin.users')
  createRole(@Body(zod(RoleSchema)) body: z.infer<typeof RoleSchema>) {
    return this.admin.saveRole(null, body);
  }

  @Put('roles/:id')
  @RequirePermissions('admin.users')
  updateRole(@Param('id', ParseUUIDPipe) id: string, @Body(zod(RoleSchema)) body: z.infer<typeof RoleSchema>) {
    return this.admin.saveRole(id, body);
  }

  @Delete('roles/:id')
  @HttpCode(204)
  @RequirePermissions('admin.users')
  deleteRole(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteRole(id);
  }

  /** Any signed-in user may read company details (needed to print documents). */
  @Get('settings')
  settings() {
    return this.admin.getSettings();
  }

  @Put('settings')
  @RequirePermissions('admin.settings')
  saveSettings(@Body(zod(CompanySettingsSchema)) body: z.infer<typeof CompanySettingsSchema>) {
    return this.admin.saveSettings(body);
  }

  @Get('audit')
  @RequirePermissions('admin.audit')
  audit(@Query(listQuery()) q: ListQuery, @Query('entity') entity?: string) {
    return this.admin.listAudit({ ...q, entity: entity?.slice(0, 40) });
  }

  @Get('audit/verify')
  @RequirePermissions('admin.audit')
  verify() {
    return this.admin.verifyAudit();
  }
}
