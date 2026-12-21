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

  async resolveAndRecordClick(code: string): Promise<string> {
    const link = await this.prisma.link.findUnique({ where: { code } });
    if (!link) throw new NotFoundException('Unknown short code');
    if (link.expiresAt && link.expiresAt <= new Date()) throw new GoneException('Short link has expired');
    await this.prisma.click.create({ data: { linkId: link.id } });
    return link.originalUrl;
  }
}
