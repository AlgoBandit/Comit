import { randomUUID } from 'node:crypto';
import {
  Controller,
  type DynamicModule,
  Get,
  HttpCode,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { LoggerModule } from 'nestjs-pino';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { MailService } from './auth/mail.service.js';
import { AuthGuard, RateLimitGuard } from './common/guards.js';
import { AllExceptionsFilter, type AuthContext, CurrentAuth, Public } from './common/http.js';
import { CONFIG, type Config } from './config.js';
import { PrismaService, RedisService } from './infra.js';

@Controller('users')
class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  async me(@CurrentAuth() auth: AuthContext) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      include: { profile: true, preferences: true },
    });
    return {
      id: u.id,
      email: u.email,
      emailVerified: u.emailVerifiedAt !== null,
      displayName: u.profile?.displayName ?? null,
      locale: u.preferences?.locale ?? 'en',
      timezone: u.preferences?.timezone ?? 'UTC',
      createdAt: u.createdAt,
    };
  }
}

@Controller('health')
class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Public()
  @Get('ready')
  @HttpCode(200)
  async ready() {
    try {
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.redis.ping()]);
    } catch {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

@Module({})
export class AppModule {
  static forRoot(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        LoggerModule.forRoot({
          pinoHttp: {
            level: config.LOG_LEVEL,
            genReqId: (req, res) => {
              const incoming = req.headers['x-request-id'];
              const id =
                typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
              res.setHeader('X-Request-Id', id);
              return id;
            },
            // Bodies are never logged; headers that carry credentials are removed.
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
            ],
          },
        }),
      ],
      controllers: [AuthController, UsersController, HealthController],
      providers: [
        { provide: CONFIG, useValue: config },
        PrismaService,
        RedisService,
        MailService,
        AuthService,
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    };
  }
}

export function configureApp(app: NestExpressApplication, trustProxy: number) {
  app.set('trust proxy', trustProxy);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '100kb' });
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
}
