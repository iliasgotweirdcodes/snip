import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma.service';
import { Prisma } from '../generated/prisma/client';
import { AuthService } from './auth.service';

describe('auth and owned link HTTP routes', () => {
  let app: INestApplication;
  const users = new Map<string, { id: string; email: string; passwordHash: string }>();
  const links = new Map<string, { id: string; code: string; originalUrl: string; expiresAt: Date | null; userId: string | null; createdAt: Date }>();
  const clicks: string[] = [];
  const prisma = {
    user: {
      create: vi.fn(async ({ data }: { data: { email: string; passwordHash: string } }) => {
        if (users.has(data.email)) throw new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' });
        const user = { id: `user-${users.size + 1}`, ...data };
        users.set(user.email, user);
        return { id: user.id, email: user.email };
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) =>
        [...users.values()].find((user) => user.id === where.id || user.email === where.email) ?? null),
    },
    link: {
      create: vi.fn(async ({ data }: { data: { code: string; originalUrl: string; expiresAt: Date | null; userId?: string } }) => {
        const link = { id: `link-${links.size + 1}`, ...data, userId: data.userId ?? null, createdAt: new Date() };
        links.set(link.id, link);
        return link;
      }),
      findUnique: vi.fn(async ({ where }: { where: { code: string } }) =>
        [...links.values()].find((link) => link.code === where.code) ?? null),
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        [...links.values()].filter((link) => link.userId === where.userId)),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const link = links.get(where.id);
        return link?.userId === where.userId ? { id: link.id } : null;
      }),
      deleteMany: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const link = links.get(where.id);
        if (!link || link.userId !== where.userId) return { count: 0 };
        links.delete(where.id);
        for (let i = clicks.length - 1; i >= 0; i -= 1) if (clicks[i] === where.id) clicks.splice(i, 1);
        return { count: 1 };
      }),
    },
    click: { create: vi.fn(async ({ data }: { data: { linkId: string } }) => { clicks.push(data.linkId); return data; }) },
    $queryRaw: vi.fn(async () => []),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['r/:code'] });
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });
  afterAll(async () => { await app.close(); });

  it('requires a configured JWT secret at startup', () => {
    const secret = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;
    try { expect(() => new AuthService(prisma as unknown as PrismaService)).toThrow('JWT_SECRET is required'); }
    finally { process.env.JWT_SECRET = secret; }
  });

  it('validates registration, hashes passwords, sets a cookie, and returns me', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.11').send({ email: 'bad', password: '12345678' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.11').send({ email: 'a@example.com', password: 'short' }).expect(400);
    const agent = request.agent(app.getHttpServer());
    const registered = await agent.post('/api/auth/register').set('X-Forwarded-For', '192.0.2.12').send({ email: 'A@Example.com', password: 'long-password' }).expect(201);
    expect(registered.body).toMatchObject({ email: 'a@example.com' });
    expect(registered.body).not.toHaveProperty('passwordHash');
    expect(users.get('a@example.com')?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(registered.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(registered.headers['set-cookie'][0]).toMatch(/SameSite=Lax/);
    expect((await agent.get('/api/auth/me').expect(200)).body).toMatchObject({ email: 'a@example.com' });
    await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.13').send({ email: 'a@example.com', password: 'long-password' }).expect(409);
  });

  it('uses the same login error, then logs in and clears the cookie on logout', async () => {
    const unknown = await request(app.getHttpServer()).post('/api/auth/login').set('X-Forwarded-For', '192.0.2.21').send({ email: 'nobody@example.com', password: 'wrong' }).expect(401);
    const wrong = await request(app.getHttpServer()).post('/api/auth/login').set('X-Forwarded-For', '192.0.2.22').send({ email: 'a@example.com', password: 'wrong' }).expect(401);
    expect(unknown.body).toEqual(wrong.body);
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/login').set('X-Forwarded-For', '192.0.2.23').send({ email: 'a@example.com', password: 'long-password' }).expect(200);
    await agent.get('/api/auth/me').expect(200);
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);
  });

  it('marks the session cookie Secure in production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const response = await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.24').send({ email: 'secure@example.com', password: 'long-password' }).expect(201);
      expect(response.headers['set-cookie'][0]).toMatch(/; HttpOnly; Secure; SameSite=Lax/);
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });

  it('isolates links by owner and cascades clicks on owner deletion', async () => {
    const a = request.agent(app.getHttpServer());
    const b = request.agent(app.getHttpServer());
    await a.post('/api/auth/login').set('X-Forwarded-For', '192.0.2.31').send({ email: 'a@example.com', password: 'long-password' }).expect(200);
    await b.post('/api/auth/register').set('X-Forwarded-For', '192.0.2.32').send({ email: 'b@example.com', password: 'long-password' }).expect(201);
    const aLink = await a.post('/api/links').set('X-Forwarded-For', '192.0.2.33').send({ url: 'https://a.example.com' }).expect(201);
    const bLink = await b.post('/api/links').set('X-Forwarded-For', '192.0.2.34').send({ url: 'https://b.example.com' }).expect(201);
    expect(aLink.body.expiresAt).toBeNull();
    expect(bLink.body.expiresAt).toBeNull();
    const guest = await request(app.getHttpServer()).post('/api/links').set('X-Forwarded-For', '192.0.2.35').send({ url: 'https://guest.example.com' }).expect(201);
    expect(new Date(guest.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const aRecord = [...links.values()].find((link) => link.code === aLink.body.code)!;
    const bRecord = [...links.values()].find((link) => link.code === bLink.body.code)!;
    expect((await a.get('/api/links').expect(200)).body.map((link: { id: string }) => link.id)).toEqual([aRecord.id]);
    expect((await b.get('/api/links').expect(200)).body.map((link: { id: string }) => link.id)).toEqual([bRecord.id]);
    await request(app.getHttpServer()).get('/api/links').expect(401);
    await a.delete(`/api/links/${bRecord.id}`).expect(404);
    expect(links.has(bRecord.id)).toBe(true);
    await request(app.getHttpServer()).get(`/r/${aRecord.code}`).expect(302);
    expect(clicks).toContain(aRecord.id);
    expect((await a.get(`/api/links/${aRecord.id}/stats`).expect(200)).body.totalClicks).toBe(0);
    await a.get(`/api/links/${bRecord.id}/stats`).expect(404);
    await b.get(`/api/links/${aRecord.id}/stats`).expect(404);
    await request(app.getHttpServer()).get(`/api/links/${aRecord.id}/stats`).expect(401);
    await a.delete(`/api/links/${aRecord.id}`).expect(204);
    expect(clicks).not.toContain(aRecord.id);
    await a.delete(`/api/links/${aRecord.id}`).expect(404);
    await request(app.getHttpServer()).get(`/r/${aRecord.code}`).expect(404);
  });

  it('rate-limits login and register only', async () => {
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer()).post('/api/auth/login').set('X-Forwarded-For', '192.0.2.41').send({ email: 'nobody@example.com', password: 'wrong' }).expect(401);
      await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.42').send({ email: 'bad', password: 'short' }).expect(400);
    }
    await request(app.getHttpServer()).post('/api/auth/login').set('X-Forwarded-For', '192.0.2.41').send({ email: 'nobody@example.com', password: 'wrong' }).expect(429);
    await request(app.getHttpServer()).post('/api/auth/register').set('X-Forwarded-For', '192.0.2.42').send({ email: 'bad', password: 'short' }).expect(429);
  });
});
