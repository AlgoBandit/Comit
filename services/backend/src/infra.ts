import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Redis } from 'ioredis';
import { CONFIG, type Config } from './config.js';
import { PrismaClient } from './generated/prisma/client.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(CONFIG) config: Config) {
    super({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Injectable()
export class RedisService extends Redis implements OnModuleDestroy {
  constructor(@Inject(CONFIG) config: Config) {
    super(config.REDIS_URL, { maxRetriesPerRequest: 2 });
  }
  async onModuleDestroy() {
    await this.quit();
  }
}

/** BullMQ queue for the worker's one-minute tick (here so the API can read its counts without importing the worker). */
export const TICK_QUEUE = 'tick';
