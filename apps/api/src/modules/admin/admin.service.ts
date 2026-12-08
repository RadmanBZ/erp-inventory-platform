import { Injectable } from '@nestjs/common';
import { ALL_PERMISSIONS, type Permission } from '@rayza/shared';
import type { z } from 'zod';
import type { CompanySettingsSchema, RoleSchema, UserCreateSchema, UserUpdateSchema } from '@rayza/shared';
import { AuditService } from '../../common/audit/audit.service';
import { AuthGuard } from '../../common/auth/auth.guard';
import { badRequest, conflict, notFound } from '../../common/http/errors';
import { cursorArgs, contains, toPage, type ListQuery } from '../../common/http/pagination';
import { PrismaService } from '../../common/prisma/prisma.service';
import { hashPassword } from '../auth/auth.service';

const userSelect = {
  id: true,
  email: true,
  name: true,
  isActive: true,
  lastLoginAt: true,
  lockedUntil: true,
  createdAt: true,
  role: { select: { id: true, name: true } },
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly guard: AuthGuard,
  ) {}

  /* ---------------- users ---------------- */
  async listUsers(q: ListQuery) {
    const rows = await this.prisma.user.findMany({
      where: q.q ? { OR: [{ name: contains(q.q) }, { email: contains(q.q) }] } : undefined,
      select: userSelect,
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  async createUser(input: z.infer<typeof UserCreateSchema>) {
    return this.prisma.tx(async (tx) => {
      const user = await tx.user.create({
        data: { email: input.email, name: input.name, roleId: input.roleId, passwordHash: await hashPassword(input.password) },
        select: userSelect,
      });
      await this.audit.record(tx, {
        action: 'user.created',
        entity: 'User',
        entityId: user.id,
        summary: `Invited ${user.name} as ${user.role.name}`,
        after: { email: user.email, role: user.role.name },
      });
      return user;
    });
  }

  async updateUser(id: string, input: z.infer<typeof UserUpdateSchema>, actorId: string) {
    if (id === actorId && (input.isActive === false || input.roleId)) {
      throw badRequest('SELF_LOCKOUT', 'You cannot deactivate yourself or change your own role');
    }
    const result = await this.prisma.tx(async (tx) => {
      const before = await tx.user.findUnique({ where: { id }, select: userSelect });
      if (!before) throw notFound('User');
      // Re-enabling a user also clears a brute-force lockout.
      const data = input.isActive ? { ...input, lockedUntil: null, failedLogins: 0 } : input;
      const after = await tx.user.update({ where: { id }, data, select: userSelect });
      if (input.isActive === false) {
        await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.audit.record(tx, {
        action: 'user.updated',
        entity: 'User',
        entityId: id,
        summary: `Updated ${after.name}`,
        before: { name: before.name, role: before.role.name, isActive: before.isActive },
        after: { name: after.name, role: after.role.name, isActive: after.isActive },
      });
      return after;
    });
    this.guard.invalidate(id);
    return result;
  }

  /* ---------------- roles ---------------- */
  listRoles() {
    return this.prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { users: true } } },
    });
  }

  async saveRole(id: string | null, input: z.infer<typeof RoleSchema>) {
    const permissions = input.permissions.filter((p): p is Permission => ALL_PERMISSIONS.includes(p as Permission));
    const result = await this.prisma.tx(async (tx) => {
      const before = id ? await tx.role.findUnique({ where: { id } }) : null;
      if (id && !before) throw notFound('Role');
      if (before?.isSystem && before.name === 'Administrator') {
        throw conflict('PROTECTED_ROLE', 'The Administrator role always keeps every permission');
      }
      const role = id
        ? await tx.role.update({ where: { id }, data: { ...input, permissions } })
        : await tx.role.create({ data: { ...input, permissions } });
      await this.audit.record(tx, {
        action: id ? 'role.updated' : 'role.created',
        entity: 'Role',
        entityId: role.id,
        summary: `${id ? 'Updated' : 'Created'} role ${role.name} (${permissions.length} permissions)`,
        before: before ? { permissions: before.permissions } : undefined,
        after: { permissions },
      });
      return role;
    });
    this.guard.invalidate();
    return result;
  }

  async deleteRole(id: string) {
    await this.prisma.tx(async (tx) => {
      const role = await tx.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
      if (!role) throw notFound('Role');
      if (role.isSystem) throw conflict('PROTECTED_ROLE', 'System roles cannot be deleted');
      if (role._count.users) throw conflict('IN_USE', 'Move users to another role first');
      await tx.role.delete({ where: { id } });
      await this.audit.record(tx, { action: 'role.deleted', entity: 'Role', entityId: id, summary: `Deleted role ${role.name}` });
    });
  }

  /* ---------------- settings ---------------- */
  getSettings() {
    return this.prisma.companySettings.findUniqueOrThrow({ where: { id: 1 } });
  }

  saveSettings(input: z.infer<typeof CompanySettingsSchema>) {
    return this.prisma.tx(async (tx) => {
      const before = await tx.companySettings.findUnique({ where: { id: 1 } });
      const after = await tx.companySettings.upsert({ where: { id: 1 }, update: input, create: { id: 1, ...input } });
      await this.audit.record(tx, {
        action: 'settings.updated',
        entity: 'Settings',
        entityId: '1',
        summary: 'Updated company settings',
        before,
        after,
      });
      return after;
    });
  }

  /* ---------------- audit ---------------- */
  async listAudit(q: ListQuery & { entity?: string; actorId?: string }) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        ...(q.entity ? { entity: q.entity } : {}),
        ...(q.actorId ? { actorId: q.actorId } : {}),
        ...(q.q ? { summary: contains(q.q) } : {}),
      },
      include: { actor: { select: { name: true } } },
      ...cursorArgs(q),
    });
    return toPage(
      rows.map(({ seq, ...r }) => ({ ...r, seq: seq.toString() })),
      q,
    );
  }

  verifyAudit() {
    return this.audit.verify();
  }
}
