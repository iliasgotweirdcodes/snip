import { Body, Controller, Delete, Get, HttpCode, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CreateLinkDto } from './create-link.dto';
import { LinksService } from './links.service';
import { AuthService } from '../auth/auth.service';

@Controller()
export class LinksController {
  constructor(private readonly links: LinksService, private readonly auth: AuthService) {}

  @Post('links')
  @UseGuards(ThrottlerGuard)
  async create(@Body() dto: CreateLinkDto, @Req() request: Request) {
    const user = await this.auth.optionalUser(request);
    return this.links.create(dto.url, user?.id);
  }

  @Get('links')
  async list(@Req() request: Request) {
    const user = await this.auth.requireUser(request);
    return this.links.list(user.id);
  }

  @Delete('links/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @Req() request: Request) {
    const user = await this.auth.requireUser(request);
    await this.links.remove(id, user.id);
  }

  @Get('links/:id/stats')
  async stats(@Param('id') id: string, @Req() request: Request) {
    const user = await this.auth.requireUser(request);
    return this.links.stats(id, user.id);
  }

  @Get('/r/:code')
  async redirect(@Param('code') code: string, @Res() response: Response) {
    const url = await this.links.resolveAndRecordClick(code);
    return response.redirect(302, url);
  }
}
