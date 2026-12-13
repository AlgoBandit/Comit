import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import { type AuthContext, CurrentAuth, Public, RateLimit } from '../common/http.js';
import { BillingService } from './billing.service.js';

@Controller('subscriptions')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  status(@CurrentAuth() auth: AuthContext) {
    return this.billing.status(auth.userId);
  }

  @Get('usage')
  usage(@CurrentAuth() auth: AuthContext) {
    return this.billing.usage(auth.userId);
  }

  /** After a purchase or a store restore in the app: re-read the user from RevenueCat. */
  @Post('restore')
  @HttpCode(200)
  @RateLimit({ name: 'billing-restore', limit: 20, windowSec: 3600 })
  restore(@CurrentAuth() auth: AuthContext) {
    return this.billing.sync(auth.userId);
  }

  @Public()
  @Post('webhooks/revenuecat')
  @HttpCode(200)
  @RateLimit({ name: 'billing-webhook', limit: 600, windowSec: 60 })
  async webhook(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ) {
    await this.billing.webhook(authorization, body);
    return { received: true };
  }
}
