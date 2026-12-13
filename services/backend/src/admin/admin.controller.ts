import {
  adminInviteSchema,
  adminLoginSchema,
  adminReplySchema,
  adminSetupSchema,
  adminTicketUpdateSchema,
  adminUpdateSchema,
  justificationSchema,
  PLANS,
  SUPPORT_STATUSES,
  type AdminLogin,
  type AdminSetup,
} from '@commit/core';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { Id } from '../commitments/commitments.controller.js';
import { ApiError, Public, RateLimit, ZodPipe } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { SupportService } from '../support/support.service.js';
import { type AdminContext, AdminAuthService } from './admin-auth.service.js';
import {
  AdminAuditInterceptor,
  AdminCan,
  AdminGuard,
  type AdminRequest,
  allowedIp,
  CurrentAdmin,
  setSessionCookie,
} from './admin.guard.js';
import { AdminService } from './admin.service.js';

const me = (a: AdminContext) => ({
  id: a.adminId,
  email: a.email,
  name: a.name,
  role: a.role,
  csrfToken: a.csrfToken,
});
const tokenBody = z.object({ token: z.string().min(20).max(200) });
const cursor = z.uuid().optional();
const userQuery = z.object({
  q: z.string().max(200).optional(),
  status: z.enum(['active', 'suspended', 'pending_deletion', 'deleted']).optional(),
  cursor,
});
const subQuery = z.object({ plan: z.enum(PLANS).optional(), cursor });
const auditQuery = z.object({ adminId: z.uuid().optional(), cursor });
const ticketQuery = z.object({
  status: z.enum(SUPPORT_STATUSES).optional(),
  assignee: z.union([z.literal('me'), z.literal('none'), z.uuid()]).optional(),
});

/** Admin sign-in. Not behind the user AuthGuard: admins are a separate identity store. */
@Public()
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private network(req: AdminRequest) {
    if (!allowedIp(this.config, req.ip))
      throw new ApiError(403, 'FORBIDDEN', 'Not allowed from this network');
  }

  /** POST, not GET, so the one-time token never lands in access logs. */
  @Post('setup/preview')
  @HttpCode(200)
  @RateLimit({ name: 'admin-setup', limit: 20, windowSec: 900 })
  preview(@Req() req: AdminRequest, @Body(new ZodPipe(tokenBody)) body: { token: string }) {
    this.network(req);
    return this.auth.setupPreview(body.token);
  }

  @Post('setup')
  @HttpCode(204)
  @RateLimit({ name: 'admin-setup', limit: 20, windowSec: 900 })
  async setup(@Req() req: AdminRequest, @Body(new ZodPipe(adminSetupSchema)) body: AdminSetup) {
    this.network(req);
    await this.auth.completeSetup(body, req.ip);
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit({ name: 'admin-login', limit: 10, windowSec: 900 })
  async login(
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodPipe(adminLoginSchema)) body: AdminLogin,
  ) {
    this.network(req);
    const { token, context } = await this.auth.login(body, req.ip);
    setSessionCookie(res, this.config, token);
    return me(context);
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AdminGuard)
  @UseInterceptors(AdminAuditInterceptor)
  @AdminCan('session')
  async logout(@CurrentAdmin() admin: AdminContext, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(admin.sessionId);
    setSessionCookie(res, this.config, null);
  }

  /** The SPA calls this on load to learn who is signed in and get the CSRF token. */
  @Get('me')
  @UseGuards(AdminGuard)
  @AdminCan('session')
  whoami(@CurrentAdmin() admin: AdminContext) {
    return me(admin);
  }
}

@Public()
@Controller('admin')
@UseGuards(AdminGuard)
@UseInterceptors(AdminAuditInterceptor)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly support: SupportService,
  ) {}

  @Get('dashboard')
  @AdminCan('metrics:read')
  dashboard() {
    return this.admin.dashboard();
  }

  @Get('ai')
  @AdminCan('metrics:read')
  ai() {
    return this.admin.ai();
  }

  @Get('system')
  @AdminCan('metrics:read')
  system() {
    return this.admin.system();
  }

  @Get('security')
  @AdminCan('security:read')
  security() {
    return this.admin.security();
  }

  @Get('users')
  @AdminCan('users:read')
  users(@Query(new ZodPipe(userQuery)) q: z.infer<typeof userQuery>) {
    return this.admin.users(q);
  }

  @Get('users/:id')
  @AdminCan('users:read')
  user(@Param('id', Id) id: string) {
    return this.admin.user(id);
  }

  @Post('users/:id/suspend')
  @HttpCode(200)
  @AdminCan('users:suspend')
  suspend(@Param('id', Id) id: string, @Body(new ZodPipe(justificationSchema)) _: unknown) {
    return this.admin.suspend(id);
  }

  @Post('users/:id/restore')
  @HttpCode(200)
  @AdminCan('users:suspend')
  restore(@Param('id', Id) id: string, @Body(new ZodPipe(justificationSchema)) _: unknown) {
    return this.admin.restore(id);
  }

  @Post('users/:id/delete')
  @HttpCode(200)
  @AdminCan('users:delete')
  deleteUser(@Param('id', Id) id: string, @Body(new ZodPipe(justificationSchema)) _: unknown) {
    return this.admin.deleteUser(id);
  }

  @Post('users/:id/subscription/sync')
  @HttpCode(200)
  @AdminCan('billing:sync')
  sync(@Param('id', Id) id: string) {
    return this.admin.syncSubscription(id);
  }

  @Get('subscriptions')
  @AdminCan('billing:read')
  subscriptions(@Query(new ZodPipe(subQuery)) q: z.infer<typeof subQuery>) {
    return this.admin.subscriptions(q);
  }

  @Get('audit-logs')
  @AdminCan('audit:read')
  auditLogs(@Query(new ZodPipe(auditQuery)) q: z.infer<typeof auditQuery>) {
    return this.admin.auditLogs(q);
  }

  @Get('admins')
  @AdminCan('admins:manage')
  admins() {
    return this.admin.admins();
  }

  @Post('admins')
  @AdminCan('admins:manage')
  invite(@Body(new ZodPipe(adminInviteSchema)) body: z.infer<typeof adminInviteSchema>) {
    return this.admin.invite(body);
  }

  @Patch('admins/:id')
  @AdminCan('admins:manage')
  updateAdmin(
    @CurrentAdmin() actor: AdminContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(adminUpdateSchema)) body: z.infer<typeof adminUpdateSchema>,
  ) {
    return this.admin.updateAdmin(actor.adminId, id, body);
  }

  @Get('support/tickets')
  @AdminCan('support:read')
  tickets(
    @CurrentAdmin() a: AdminContext,
    @Query(new ZodPipe(ticketQuery)) q: z.infer<typeof ticketQuery>,
  ) {
    return this.support.adminList(q, a.adminId);
  }

  @Get('support/tickets/:id')
  @AdminCan('support:read')
  ticket(@Param('id', Id) id: string) {
    return this.support.adminGet(id);
  }

  @Post('support/tickets/:id/messages')
  @AdminCan('support:write')
  reply(
    @CurrentAdmin() a: AdminContext,
    @Param('id', Id) id: string,
    @Body(new ZodPipe(adminReplySchema)) body: z.infer<typeof adminReplySchema>,
  ) {
    return this.support.adminReply(a.adminId, id, body);
  }

  @Patch('support/tickets/:id')
  @AdminCan('support:write')
  updateTicket(
    @Param('id', Id) id: string,
    @Body(new ZodPipe(adminTicketUpdateSchema)) body: z.infer<typeof adminTicketUpdateSchema>,
  ) {
    return this.support.adminUpdate(id, body);
  }
}
