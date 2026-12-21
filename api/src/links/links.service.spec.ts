import { GoneException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { LinksService } from './links.service';
import { PrismaService } from '../prisma.service';

describe('LinksService', () => {
  const prisma = { link: { create: vi.fn<(...args: any[]) => Promise<any>>(), findUnique: vi.fn<(...args: any[]) => Promise<any>>(), findFirst: vi.fn<(...args: any[]) => Promise<any>>() }, click: { create: vi.fn<(...args: any[]) => Promise<any>>() }, $queryRaw: vi.fn<(...args: any[]) => Promise<any>>() };
  let service: LinksService;
  beforeEach(() => { vi.clearAllMocks(); service = new LinksService(prisma as unknown as PrismaService); });

  it('retries a unique code collision', async () => {
    const collision = new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' });
    prisma.link.create.mockRejectedValueOnce(collision).mockResolvedValueOnce({ code: 'abc1234', originalUrl: 'https://e.test', expiresAt: new Date() });
    await expect(service.create('https://e.test')).resolves.toMatchObject({ code: 'abc1234' });
    expect(prisma.link.create).toHaveBeenCalledTimes(2);
  });

  it('assigns guest expiry 24 hours from creation', async () => {
    prisma.link.create.mockImplementation(({ data }) => Promise.resolve({ ...data, expiresAt: data.expiresAt }));
    const before = Date.now(); await service.create('http://example.test');
    const expiry = prisma.link.create.mock.calls[0][0].data.expiresAt as Date;
    expect(expiry.getTime()).toBeGreaterThanOrEqual(before + 86_400_000);
  });

  it('returns not found for unknown code', async () => {
    prisma.link.findUnique.mockResolvedValue(null);
    await expect(service.resolveAndRecordClick('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns gone for expired code and does not count a click', async () => {
    prisma.link.findUnique.mockResolvedValue({ expiresAt: new Date(Date.now() - 1) });
    await expect(service.resolveAndRecordClick('expired')).rejects.toBeInstanceOf(GoneException);
    expect(prisma.click.create).not.toHaveBeenCalled();
  });

  it('returns the all-time total and 30 UTC days with zero-filled gaps from one grouped query', async () => {
    prisma.link.findFirst.mockResolvedValue({ id: 'link-1' });
    prisma.$queryRaw.mockResolvedValue([
      { day: '2026-12-19', clicks: 2, total: 7 },
      { day: '2026-12-21', clicks: 1, total: 7 },
    ]);
    const stats = await service.stats('link-1', 'user-1', new Date('2026-12-21T15:00:00Z'));
    expect(prisma.link.findFirst).toHaveBeenCalledWith({ where: { id: 'link-1', userId: 'user-1' }, select: { id: true } });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(stats.totalClicks).toBe(7);
    expect(stats.days).toHaveLength(30);
    expect(stats.days[0]).toEqual({ date: '2026-11-22', clicks: 0 });
    expect(stats.days.slice(-3)).toEqual([
      { date: '2026-12-19', clicks: 2 },
      { date: '2026-12-20', clicks: 0 },
      { date: '2026-12-21', clicks: 1 },
    ]);
  });

  it('returns an empty 30-day series for a link with no clicks', async () => {
    prisma.link.findFirst.mockResolvedValue({ id: 'link-1' });
    prisma.$queryRaw.mockResolvedValue([{ day: null, clicks: null, total: 0 }]);
    const stats = await service.stats('link-1', 'user-1', new Date('2026-12-21T00:00:00Z'));
    expect(stats.totalClicks).toBe(0);
    expect(stats.days).toHaveLength(30);
    expect(stats.days.every((day) => day.clicks === 0)).toBe(true);
  });

  it('returns 404 for another user without querying clicks', async () => {
    prisma.link.findFirst.mockResolvedValue(null);
    await expect(service.stats('link-2', 'user-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
import { beforeEach, describe, expect, it, vi } from 'vitest';
