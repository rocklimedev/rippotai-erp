import { Module } from '@nestjs/common';
import { RedisModule } from '@/common/redis/redis.module';
import { CommandCenterCacheService } from './command-center-cache.service';

@Module({
  imports: [RedisModule],
  providers: [CommandCenterCacheService],
  exports: [CommandCenterCacheService],
})
export class CommandCenterCacheModule {}
