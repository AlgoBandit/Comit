import { type CreateInvitation, createInvitationSchema, invitationTokenSchema } from '@commit/core';
import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { Id } from '../commitments/commitments.controller.js';
import { type AuthContext, CurrentAuth, RateLimit, ZodPipe } from '../common/http.js';
import { SharingService } from './sharing.service.js';

const Token = new ZodPipe(invitationTokenSchema);
// Invitation emails go to arbitrary addresses: limit how many a user can send.
const INVITE_LIMIT = { name: 'invite', limit: 20, windowSec: 3600 };
// Tokens are 256-bit, but guessing is still rate-limited.
const TOKEN_LIMIT = { name: 'invite-token', limit: 30, windowSec: 600 };

@Controller()
export class SharingController {
  constructor(private readonly sharing: SharingService) {}

  @Get('commitments/:id/sharing')
  list(@CurrentAuth() auth: AuthContext, @Param('id', Id) id: string) {
    return this.sharing.sharing(auth.userId, id);
  }

  @Post('commitments/:id/invitations')
  @RateLimit(INVITE_LIMIT)
  invite(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(createInvitationSchema)) body: CreateInvitation,
  ) {
    return this.sharing.invite(auth.userId, id, body);
  }

  @Delete('commitments/:id/invitations/:invitationId')
  @HttpCode(204)
  revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('invitationId', Id) invitationId: string,
  ) {
    return this.sharing.revoke(auth.userId, id, invitationId);
  }

  @Delete('commitments/:id/members/:userId')
  @HttpCode(204)
  removeMember(
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id) id: string,
    @Param('userId', Id) userId: string,
  ) {
    return this.sharing.removeMember(auth.userId, id, userId);
  }

  @Get('shared-commitments')
  sharedWithMe(@CurrentAuth() auth: AuthContext) {
    return this.sharing.sharedWithMe(auth.userId);
  }

  @Get('invitations/:token')
  @RateLimit(TOKEN_LIMIT)
  preview(@CurrentAuth() auth: AuthContext, @Param('token', Token) token: string) {
    return this.sharing.preview(auth.userId, token);
  }

  @Post('invitations/:token/accept')
  @HttpCode(200)
  @RateLimit(TOKEN_LIMIT)
  accept(@CurrentAuth() auth: AuthContext, @Param('token', Token) token: string) {
    return this.sharing.accept(auth.userId, token);
  }

  @Post('invitations/:token/reject')
  @HttpCode(204)
  @RateLimit(TOKEN_LIMIT)
  reject(@CurrentAuth() auth: AuthContext, @Param('token', Token) token: string) {
    return this.sharing.reject(auth.userId, token);
  }
}
