import { AdminAuthService } from './admin/admin-auth.service.js';
import { AdminAuthController, AdminController } from './admin/admin.controller.js';
import { AdminService } from './admin/admin.service.js';
import { SupportController } from './support/support.controller.js';
import { SupportService } from './support/support.service.js';
import { PrivacyController } from './privacy/privacy.controller.js';
import { PrivacyService } from './privacy/privacy.service.js';
import { BillingController } from './billing/billing.controller.js';
import { BillingService } from './billing/billing.service.js';
import { REVENUECAT, revenueCatFrom } from './billing/revenuecat.js';
import { EvidenceController } from './evidence/evidence.controller.js';
import { EvidenceService } from './evidence/evidence.service.js';
import { Storage } from './evidence/storage.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { PUSH_SENDER, ProviderPushSender } from './notifications/push.js';
import { SharingController } from './sharing/sharing.controller.js';
import { SharingService } from './sharing/sharing.service.js';
import { AiController } from './ai/ai.controller.js';
import { AI_PROVIDER, createAiProvider } from './ai/ai.provider.js';
import { AiService } from './ai/ai.service.js';
import { CommitmentsController, OverviewController } from './commitments/commitments.controller.js';
import { CommitmentsService } from './commitments/commitments.service.js';
import { ContactsController } from './commitments/contacts.controller.js';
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
import { AllExceptionsFilter, Public } from './common/http.js';
import { CONFIG, type Config } from './config.js';
import { OpenApiController } from './openapi.js';
import { UsersController } from './users.controller.js';
import { PrismaService, RedisService } from './infra.js';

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

/** The request path as logged: no query string, and invitation tokens replaced. */
export const logSafeUrl = (url: string) =>
  url.split('?')[0]!.replace(/\/invitations\/[^/]+/, '/invitations/:token');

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
            // Only id, method and a cleaned path: no headers, bodies, query strings (search text)
            // or route params (invitation tokens). See logSafeUrl.
            serializers: {
              req: (req: { id: unknown; method: string; url: string }) => ({
                id: req.id,
                method: req.method,
                url: logSafeUrl(req.url),
              }),
            },
            redact: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
            ],
          },
        }),
      ],
      controllers: [
        AuthController,
        UsersController,
        CommitmentsController,
        OverviewController,
        ContactsController,
        AiController,
        BillingController,
        SupportController,
        PrivacyController,
        AdminAuthController,
        AdminController,
        SharingController,
        NotificationsController,
        EvidenceController,
        HealthController,
        OpenApiController,
      ],
      providers: [
        { provide: CONFIG, useValue: config },
        PrismaService,
        RedisService,
        MailService,
        AuthService,
        CommitmentsService,
        AiService,
        SharingService,
        NotificationsService,
        EvidenceService,
        Storage,
        { provide: PUSH_SENDER, useValue: new ProviderPushSender(config) },
        BillingService,
        SupportService,
        PrivacyService,
        AdminAuthService,
        AdminService,
        { provide: REVENUECAT, useValue: revenueCatFrom(config) },
        { provide: AI_PROVIDER, useValue: createAiProvider(config) },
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
