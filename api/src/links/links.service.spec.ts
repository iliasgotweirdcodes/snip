import { GoneException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { LinksService } from './links.service';
import { PrismaService } from '../prisma.service';

describe('LinksService', () => {
  const prisma = { link: { create: vi.fn<(...args: any[]) => Promise<any>>(), findUnique: vi.fn<(...args: any[]) => Promise<any>>() }, click: { create: vi.fn<(...args: any[]) => Promise<any>>() } };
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
});
import { beforeEach, describe, expect, it, vi } from 'vitest';
