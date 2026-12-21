import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma.service';

describe('link HTTP routes', () => {
  let app: INestApplication;
  const prisma = {
    link: { create: vi.fn<(...args: any[]) => Promise<any>>(), findUnique: vi.fn<(...args: any[]) => Promise<any>>() },
    click: { create: vi.fn<(...args: any[]) => Promise<any>>() },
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
  beforeEach(() => { vi.clearAllMocks(); });

  it('validates input and creates a guest link', async () => {
    prisma.link.create.mockImplementation(({ data }) => Promise.resolve({ ...data, id: 'id', expiresAt: data.expiresAt }));
    const response = await request(app.getHttpServer()).post('/api/links').send({ url: 'https://example.com/path' }).expect(201);
    expect(response.body.code).toHaveLength(7);
    expect(new Date(response.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    await request(app.getHttpServer()).post('/api/links').send({ url: 'file:///tmp/x' }).expect(400);
    await request(app.getHttpServer()).post('/api/links').send({ url: 'javascript:alert(1)' }).expect(400);
    await request(app.getHttpServer()).post('/api/links').send({ url: '' }).expect(400);
    await request(app.getHttpServer()).post('/api/links').send({}).expect(400);
    await request(app.getHttpServer()).post('/api/links').send({ url: `https://example.com/${'a'.repeat(2048)}` }).expect(400);
  });

  it('redirects and records a click; maps missing and expired to 404 and 410', async () => {
    prisma.link.findUnique.mockResolvedValue({ id: 'link-1', expiresAt: null, originalUrl: 'https://example.com' });
    await request(app.getHttpServer()).get('/r/abc1234').expect(302).expect('Location', 'https://example.com');
    expect(prisma.click.create).toHaveBeenCalledTimes(1);
    expect(prisma.click.create).toHaveBeenCalledWith({ data: { linkId: 'link-1' } });
    prisma.link.findUnique.mockResolvedValueOnce(null);
    await request(app.getHttpServer()).get('/r/missing').expect(404);
    prisma.link.findUnique.mockResolvedValueOnce({ expiresAt: new Date(Date.now() - 1000), originalUrl: 'https://example.com' });
    await request(app.getHttpServer()).get('/r/expired').expect(410);
  });

  it('applies the creation rate limit per proxy client address', async () => {
    prisma.link.create.mockImplementation(({ data }) => Promise.resolve({ ...data }));
    const client = request(app.getHttpServer());
    for (let i = 0; i < 10; i += 1) await client.post('/api/links').set('X-Forwarded-For', '192.0.2.10').send({ url: 'https://example.com' }).expect(201);
    await client.post('/api/links').set('X-Forwarded-For', '192.0.2.10').send({ url: 'https://example.com' }).expect(429);
    await client.post('/api/links').set('X-Forwarded-For', '192.0.2.11').send({ url: 'https://example.com' }).expect(201);
  });

  it('never rate-limits redirects', async () => {
    prisma.link.findUnique.mockResolvedValue({ id: 'id', expiresAt: null, originalUrl: 'https://example.com' });
    for (let i = 0; i < 20; i += 1) {
      await request(app.getHttpServer()).get('/r/abc1234').set('X-Forwarded-For', '192.0.2.99').expect(302);
    }
    expect(prisma.click.create).toHaveBeenCalledTimes(20);
  });
});
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
