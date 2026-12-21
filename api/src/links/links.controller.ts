import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CreateLinkDto } from './create-link.dto';
import { LinksService } from './links.service';

@Controller()
export class LinksController {
  constructor(private readonly links: LinksService) {}

  @Post('links')
  create(@Body() dto: CreateLinkDto) {
    return this.links.create(dto.url);
  }

  @Get('/r/:code')
  async redirect(@Param('code') code: string, @Res() response: Response) {
    const url = await this.links.resolveAndRecordClick(code);
    return response.redirect(302, url);
  }
}
