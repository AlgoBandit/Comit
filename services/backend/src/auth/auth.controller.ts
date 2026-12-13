import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  refreshSchema,
  registerSchema,
  resendVerificationSchema,
  verifyEmailSchema,
  type LoginInput,
  type RegisterInput,
} from '@commit/core';
import {
  type AppRequest,
  type AuthContext,
  CurrentAuth,
  Public,
  RateLimit,
  ZodPipe,
} from '../common/http.js';
import { AuthService, type ClientInfo } from './auth.service.js';

const AUTH_LIMIT = { name: 'auth', limit: 10, windowSec: 60 };
const EMAIL_LIMIT = { name: 'auth-email', limit: 5, windowSec: 15 * 60 }; // routes that send email

const client = (req: AppRequest): ClientInfo => ({
  ip: req.ip,
  deviceLabel: req.headers['user-agent'],
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @RateLimit(EMAIL_LIMIT)
  @Post('register')
  @HttpCode(202)
  async register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Req() req: AppRequest) {
    await this.auth.register(body, client(req));
    return { message: 'If this email can be used, we sent a verification link to it.' };
  }

  @Public()
  @RateLimit(EMAIL_LIMIT)
  @Post('verify/resend')
  @HttpCode(202)
  async resend(@Body(new ZodPipe(resendVerificationSchema)) body: { email: string }) {
    await this.auth.resendVerification(body.email);
    return { message: 'If this email has an unverified account, we sent a new link.' };
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @Post('verify')
  @HttpCode(200)
  verify(@Body(new ZodPipe(verifyEmailSchema)) body: { token: string }, @Req() req: AppRequest) {
    return this.auth.verifyEmail(body.token, client(req));
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Req() req: AppRequest) {
    return this.auth.login(body, client(req));
  }

  @Public()
  @RateLimit({ name: 'auth-refresh', limit: 30, windowSec: 60 })
  @Post('refresh')
  @HttpCode(200)
  refresh(
    @Body(new ZodPipe(refreshSchema)) body: { refreshToken: string },
    @Req() req: AppRequest,
  ) {
    return this.auth.refresh(body.refreshToken, client(req));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentAuth() auth: AuthContext) {
    await this.auth.logout(auth);
  }

  @Public()
  @RateLimit(EMAIL_LIMIT)
  @Post('password-reset/request')
  @HttpCode(202)
  async requestReset(@Body(new ZodPipe(passwordResetRequestSchema)) body: { email: string }) {
    await this.auth.requestPasswordReset(body.email);
    return { message: 'If an account uses this email, we sent a reset link.' };
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @Post('password-reset/confirm')
  @HttpCode(204)
  async confirmReset(
    @Body(new ZodPipe(passwordResetConfirmSchema)) body: { token: string; newPassword: string },
    @Req() req: AppRequest,
  ) {
    await this.auth.confirmPasswordReset(body.token, body.newPassword, client(req));
  }

  @Get('sessions')
  async sessions(@CurrentAuth() auth: AuthContext) {
    return { items: await this.auth.listSessions(auth) };
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AppRequest,
  ) {
    await this.auth.revokeSession(auth, id, client(req));
  }
}
