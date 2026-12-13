import { timingSafeEqual } from 'node:crypto';
import { type AdminPermission, can } from '@commit/core';
import {
  type CallHandler,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { catchError, from, mergeMap, type Observable, throwError } from 'rxjs';
import { ApiError, type AppRequest } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { ADMIN_SESSION_MS, type AdminContext, AdminAuthService } from './admin-auth.service.js';

export const ADMIN_COOKIE = 'commit_admin';
export const COOKIE_PATH = '/api/v1/admin';
export type AdminRequest = AppRequest & { admin?: AdminContext };

const PERMISSION = 'adminPermission';
/** Every admin route names exactly one permission; routes without one are refused. */
export const AdminCan = (p: AdminPermission | 'session') => SetMetadata(PERMISSION, p);

export const CurrentAdmin = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AdminContext => {
    const admin = ctx.switchToHttp().getRequest<AdminRequest>().admin;
    if (!admin) throw new Error('CurrentAdmin used without AdminGuard');
    return admin;
  },
);

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export function setSessionCookie(res: Response, config: Config, token: string | null) {
  const opts = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: config.APP_ENV !== 'local' && config.APP_ENV !== 'test',
    path: COOKIE_PATH,
  };
  if (token) res.cookie(ADMIN_COOKIE, token, { ...opts, maxAge: ADMIN_SESSION_MS });
  else res.clearCookie(ADMIN_COOKIE, opts);
}

export function allowedIp(config: Config, ip: string | undefined): boolean {
  if (!config.ADMIN_IP_ALLOWLIST) return true;
  // shortcut: exact IPs only, no CIDR ranges; add ranges if the office network needs them.
  return config.ADMIN_IP_ALLOWLIST.split(',')
    .map((s) => s.trim())
    .includes(ip ?? '');
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AdminAuthService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AdminRequest>();
    if (!this.config.ADMIN_SECRET_KEY)
      throw new ApiError(
        503,
        'ADMIN_UNAVAILABLE',
        'The admin console is not set up on this server',
      );
    if (!allowedIp(this.config, req.ip))
      throw new ApiError(403, 'FORBIDDEN', 'Not allowed from this network');
    const permission = this.reflector.get<AdminPermission | 'session' | undefined>(
      PERMISSION,
      ctx.getHandler(),
    );
    if (!permission) throw new Error('Admin route without @AdminCan'); // programming error → 500

    const token = readCookie(req.headers.cookie, ADMIN_COOKIE);
    const admin = token && token.length <= 200 ? await this.auth.authenticate(token) : null;
    if (!admin) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to the admin console');
    req.admin = admin;
    const csrf = req.headers['x-csrf-token'];
    const denied =
      !SAFE.has(req.method) && (typeof csrf !== 'string' || !same(csrf, admin.csrfToken))
        ? new ApiError(403, 'CSRF_FAILED', 'Missing or wrong CSRF token')
        : permission !== 'session' && !can(admin.role, permission)
          ? new ApiError(403, 'FORBIDDEN', 'Your admin role does not allow this')
          : null;
    if (denied) {
      // Refused calls by a signed-in admin are audited too (the interceptor never runs for them).
      const route = (req.route as { path?: string } | undefined)?.path ?? req.path;
      await this.auth.audit({
        adminId: admin.adminId,
        action: `${req.method} ${route.replace(/^\/api\/v1/, '')}`,
        status: 403,
        targetId: (req.params as Record<string, string>).id ?? null,
        ip: req.ip,
      });
      throw denied;
    }
    return true;
  }
}

/** Writes one audit row for every admin call after it finishes, failures included. */
@Injectable()
export class AdminAuditInterceptor implements NestInterceptor {
  constructor(private readonly auth: AdminAuthService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<AdminRequest>();
    const route = (req.route as { path?: string } | undefined)?.path ?? req.path;
    const params = req.params as Record<string, string>;
    const body = req.body as { justification?: unknown } | undefined;
    const entry = (status: number) => ({
      adminId: req.admin?.adminId ?? null,
      action: `${req.method} ${route.replace(/^\/api\/v1/, '')}`,
      status,
      targetType: params.id ? (route.split('/')[4] ?? null) : null,
      targetId: params.id ?? null,
      justification:
        typeof body?.justification === 'string' ? body.justification.slice(0, 500) : null,
      ip: req.ip,
    });
    return next.handle().pipe(
      mergeMap((value) =>
        from(this.auth.audit(entry(ctx.switchToHttp().getResponse<Response>().statusCode))).pipe(
          mergeMap(() => [value]),
        ),
      ),
      catchError((err: unknown) => {
        const status = err instanceof ApiError ? err.getStatus() : 500;
        return from(this.auth.audit(entry(status))).pipe(mergeMap(() => throwError(() => err)));
      }),
    );
  }
}
