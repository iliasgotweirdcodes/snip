import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { parseCookie } from 'cookie';
import { randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';

export const SESSION_COOKIE = 'snip_session';
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly jwt: JwtService;
  private readonly dummyHash = argon2.hash(randomBytes(32));

  constructor(private readonly prisma: PrismaService) {
    const secret = process.env.JWT_SECRET;
    if (!secret?.trim()) throw new Error('JWT_SECRET is required');
    this.jwt = new JwtService({ secret, signOptions: { expiresIn: '7d' } });
  }

  async register(email: string, password: string) {
    try {
      const user = await this.prisma.user.create({
        data: { email: email.trim().toLowerCase(), passwordHash: await argon2.hash(password) },
        select: { id: true, email: true },
      });
      return { user, token: await this.jwt.signAsync({ sub: user.id }) };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email already registered');
      }
      throw error;
    }
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    const valid = await argon2.verify(user?.passwordHash ?? await this.dummyHash, password);
    if (!user || !valid) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return { user: { id: user.id, email: user.email }, token: await this.jwt.signAsync({ sub: user.id }) };
  }

  async optionalUser(request: Request) {
    const token = parseCookie(request.headers.cookie ?? '')[SESSION_COOKIE];
    if (!token) return null;
    let payload: { sub?: string };
    try {
      payload = await this.jwt.verifyAsync<{ sub?: string }>(token);
    } catch {
      return null;
    }
    if (typeof payload.sub !== 'string') return null;
    return this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true } });
  }

  async requireUser(request: Request) {
    const user = await this.optionalUser(request);
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
