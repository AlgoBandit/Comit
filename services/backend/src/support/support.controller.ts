import { createTicketSchema, supportMessageInputSchema, type CreateTicket } from '@commit/core';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Id } from '../commitments/commitments.controller.js';
import { type AuthContext, CurrentAuth, RateLimit, ZodPipe } from '../common/http.js';
import { SupportService } from './support.service.js';

@Controller('support/tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post()
  @RateLimit({ name: 'support-create', limit: 10, windowSec: 3600 })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(createTicketSchema)) body: CreateTicket,
  ) {
    return this.support.create(auth.userId, body);
  }

  @Get()
  list(@CurrentAuth() auth: AuthContext) {
    return this.support.list(auth.userId);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.support.get(auth.userId, id);
  }

  @Post(':id/messages')
  @RateLimit({ name: 'support-reply', limit: 60, windowSec: 3600 })
  reply(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(supportMessageInputSchema)) body: { body: string },
  ) {
    return this.support.reply(auth.userId, id, body.body);
  }
}
