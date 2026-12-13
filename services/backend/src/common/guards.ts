import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from '../auth/auth.service.js';
import { RedisService } from '../infra.js';
import { ApiError, type AppRequest, IS_PUBLIC, RATE_LIMIT, type RateLimitRule } from './http.js';

const DEFAULT_RULE: RateLimitRule = { name: 'global', limit: 300, windowSec: 60 };

/** Fixed-window limit per client IP, shared across API instances through Redis. */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const rule =
      this.reflector.getAllAndOverride<RateLimitRule>(RATE_LIMIT, [
        ctx.getHandler(),
        ctx.getClass(),
      ]) ?? DEFAULT_RULE;
    const ip = ctx.switchToHttp().getRequest<AppRequest>().ip ?? 'unknown';
    const key = `rl:${rule.name}:${ip}`;
    const [[, count], [, ttl]] = (await this.redis
      .multi()
      .incr(key)
      .expire(key, rule.windowSec, 'NX')
      .ttl(key)
      .exec()) as [[null, number], [null, number], [null, number]];
    if (count > rule.limit) {
      throw new ApiError(429, 'RATE_LIMITED', 'Too many requests', {
        'Retry-After': String(Math.max(ttl, 1)),
      });
    }
    return true;
  }
}

/** Deny by default: every route needs a valid session unless marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]))
      return true;
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const match = /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(req.headers.authorization ?? '');
    const auth = match?.[1] ? await this.auth.authenticate(match[1]) : null;
    if (!auth) throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required');
    req.auth = auth;
    return true;
  }
}
