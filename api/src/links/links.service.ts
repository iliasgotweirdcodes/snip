import { Injectable, NotFoundException, GoneException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { generateCode } from './code';

@Injectable()
export class LinksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(url: string, userId?: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateCode();
      try {
        const link = await this.prisma.link.create({
          data: { code, originalUrl: url, userId, expiresAt: userId ? null : new Date(Date.now() + 24 * 60 * 60 * 1000) },
        });
        return { code: link.code, url: link.originalUrl, expiresAt: link.expiresAt };
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') continue;
        throw error;
      }
    }
    throw new Error('Could not create a unique short code after 5 attempts');
  }

  async list(userId: string) {
    const links = await this.prisma.link.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
    return links.map(({ id, code, originalUrl, createdAt, expiresAt }) => ({ id, code, url: originalUrl, createdAt, expiresAt }));
  }

  async remove(id: string, userId: string) {
    const result = await this.prisma.link.deleteMany({ where: { id, userId } });
    if (result.count === 0) throw new NotFoundException('Unknown link');
  }

  async stats(id: string, userId: string, now = new Date()) {
    const link = await this.prisma.link.findFirst({ where: { id, userId }, select: { id: true } });
    if (!link) throw new NotFoundException('Unknown link');

    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const start = new Date(today - 29 * 86_400_000);
    const end = new Date(today + 86_400_000);
    // One request: the daily range uses both columns of (linkId, clickedAt),
    // and the total count uses its linkId prefix.
    const rows = await this.prisma.$queryRaw<{ day: string | null; clicks: number | null; total: number }[]>`
      WITH daily AS (
        SELECT to_char("clickedAt", 'YYYY-MM-DD') AS day, COUNT(*)::int AS clicks
        FROM "Click"
        WHERE "linkId" = ${id}
          AND "clickedAt" >= (${start}::timestamptz AT TIME ZONE 'UTC')
          AND "clickedAt" < (${end}::timestamptz AT TIME ZONE 'UTC')
        GROUP BY 1
      ), total AS (
        SELECT COUNT(*)::int AS total FROM "Click" WHERE "linkId" = ${id}
      )
      SELECT daily.day, daily.clicks, total.total
      FROM total LEFT JOIN daily ON true
    `;
    const counts = new Map<string, number>(rows.flatMap((row) => row.day === null || row.clicks === null ? [] : [[row.day, row.clicks] as const]));
    const days = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(start.getTime() + index * 86_400_000).toISOString().slice(0, 10);
      return { date, clicks: counts.get(date) ?? 0 };
    });
    return { totalClicks: rows[0]?.total ?? 0, days };
  }

  async resolveAndRecordClick(code: string): Promise<string> {
    const link = await this.prisma.link.findUnique({ where: { code } });
    if (!link) throw new NotFoundException('Unknown short code');
    if (link.expiresAt && link.expiresAt <= new Date()) throw new GoneException('Short link has expired');
    await this.prisma.click.create({ data: { linkId: link.id } });
    return link.originalUrl;
  }
}
