import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ALL_PERMISSIONS } from '@rayza/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { hashPassword } from '../src/modules/auth/auth.service';

export const PASSWORD = 'Correct-Horse-Battery-9';
export const ORIGIN = 'http://localhost:3000';

export async function createApp() {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication({ logger: false });
  configureApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

/** Empties every table (TRUNCATE bypasses the append-only row triggers) and creates two users. */
export async function resetDb(prisma: PrismaService) {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await prisma.companySettings.create({ data: { id: 1, name: 'Test Trading LLC', vatNumber: 'OM1100000001' } });
  const hash = await hashPassword(PASSWORD);
  const admin = await prisma.role.create({ data: { name: 'Administrator', permissions: ALL_PERMISSIONS, isSystem: true } });
  const viewer = await prisma.role.create({ data: { name: 'Viewer', permissions: ['dashboard.read', 'catalog.read', 'sales.read'] } });
  await prisma.user.create({ data: { email: 'admin@test.local', name: 'Admin', passwordHash: hash, roleId: admin.id } });
  await prisma.user.create({ data: { email: 'viewer@test.local', name: 'Viewer', passwordHash: hash, roleId: viewer.id } });
}

/** A signed-in browser-like client: keeps cookies and sends Origin + the CSRF header on writes. */
export async function signIn(app: INestApplication, email: string) {
  const agent = request.agent(app.getHttpServer());
  const res = await agent.post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email, password: PASSWORD }).expect(200);
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const csrf = cookies.find((c) => c.startsWith('rayza_csrf='))!.split(';')[0]!.split('=')[1]!;
  const write = (method: 'post' | 'put' | 'patch' | 'delete', path: string, body?: object, key?: string) => {
    const r = agent[method](`/api/v1${path}`).set('Origin', ORIGIN).set('x-csrf-token', csrf);
    if (key) r.set('Idempotency-Key', key);
    return body ? r.send(body) : r;
  };
  return {
    agent,
    get: (path: string) => agent.get(`/api/v1${path}`),
    post: (path: string, body?: object, key?: string) => write('post', path, body, key),
    put: (path: string, body?: object) => write('put', path, body),
    patch: (path: string, body?: object) => write('patch', path, body),
  };
}

export const today = () => new Date().toISOString().slice(0, 10);
