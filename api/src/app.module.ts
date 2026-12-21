import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LinksModule } from './links/links.module';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }]), LinksModule],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
