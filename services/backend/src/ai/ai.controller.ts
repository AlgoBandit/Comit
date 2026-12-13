import {
  type AssistantInput,
  assistantInputSchema,
  type CaptureInput,
  captureInputSchema,
} from '@commit/core';
import { Body, Controller, Get, Headers, HttpCode, Param, Post } from '@nestjs/common';
import { Id } from '../commitments/commitments.controller.js';
import { idempotent } from '../common/idempotency.js';
import { type AuthContext, CurrentAuth, RateLimit, ZodPipe } from '../common/http.js';
import { RedisService } from '../infra.js';
import { AiService } from './ai.service.js';

// Bursts are cut before they reach the paid provider; the monthly limit is enforced separately.
const AI_BURST = { name: 'ai', limit: 10, windowSec: 60 };

@Controller()
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly redis: RedisService,
  ) {}

  @Get('ai/usage')
  usage(@CurrentAuth() auth: AuthContext) {
    return this.ai.usage(auth.userId);
  }

  @Post('capture')
  @HttpCode(202)
  @RateLimit(AI_BURST)
  capture(
    @CurrentAuth() auth: AuthContext,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodPipe(captureInputSchema)) body: CaptureInput,
  ) {
    return idempotent(this.redis, auth.userId, key, body, () => this.ai.capture(auth.userId, body));
  }

  @Get('capture/:id')
  job(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.ai.captureJob(auth.userId, id);
  }

  @Post('assistant')
  @HttpCode(200)
  @RateLimit(AI_BURST)
  assistant(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(assistantInputSchema)) body: AssistantInput,
  ) {
    return this.ai.assistant(auth.userId, body);
  }
}
