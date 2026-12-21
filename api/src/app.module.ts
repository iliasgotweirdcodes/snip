import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { LinksModule } from './links/links.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }]), AuthModule, LinksModule],
})
export class AppModule {}
