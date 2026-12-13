import { type DeleteAccountInput, deleteAccountSchema } from '@commit/core';
import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { Id } from '../commitments/commitments.controller.js';
import {
  type AppRequest,
  type AuthContext,
  CurrentAuth,
  RateLimit,
  ZodPipe,
} from '../common/http.js';
import { PrivacyService } from './privacy.service.js';

@Controller('users/me')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  /** Starts the 30-day deletion. Signs out everywhere; signing in again cancels it. */
  @Post('delete')
  @HttpCode(202)
  @RateLimit({ name: 'delete-account', limit: 5, windowSec: 15 * 60 }) // password guessing
  delete(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(deleteAccountSchema)) body: DeleteAccountInput,
    @Req() req: AppRequest,
  ) {
    return this.privacy.requestDeletion(auth.userId, body.password, req.ip);
  }

  @Post('export')
  @HttpCode(202)
  requestExport(@CurrentAuth() auth: AuthContext, @Req() req: AppRequest) {
    return this.privacy.requestExport(auth.userId, req.ip);
  }

  @Get('export')
  latestExport(@CurrentAuth() auth: AuthContext) {
    return this.privacy.latestExport(auth.userId);
  }

  /** A 5-minute link to the ZIP. */
  @Get('export/:id/download')
  download(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.privacy.exportUrl(auth.userId, id);
  }
}
