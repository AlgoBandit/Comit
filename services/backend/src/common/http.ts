import {
  type ArgumentsHost,
  Catch,
  createParamDecorator,
  type ExecutionContext,
  type ExceptionFilter,
  HttpException,
  Logger,
  type PipeTransform,
  SetMetadata,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError, type z } from 'zod';

export interface AuthContext {
  userId: string;
  sessionId: string;
}
export type AppRequest = Request & { id?: string; auth?: AuthContext };

/** Error with a stable machine-readable code; the only way handlers report expected failures. */
export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message, status);
  }
}

export class ZodPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}
  transform(value: unknown): z.output<S> {
    return this.schema.parse(value);
  }
}

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export interface RateLimitRule {
  name: string;
  limit: number;
  windowSec: number;
}
export const RATE_LIMIT = 'rateLimit';
export const RateLimit = (rule: RateLimitRule) => SetMetadata(RATE_LIMIT, rule);

export const CurrentAuth = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthContext => {
    const auth = ctx.switchToHttp().getRequest<AppRequest>().auth;
    if (!auth) throw new Error('CurrentAuth used on a public route'); // programming error, surfaces as 500
    return auth;
  },
);

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
};

/** One error shape for every failure. Never leaks stack traces or internals. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest<AppRequest>();
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = req.id;
    let status = 500;
    let body: { code: string; message: string; details?: unknown };

    if (exception instanceof ZodError) {
      status = 400;
      body = {
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        details: exception.issues.map((i) => ({
          path: i.path.join('.'),
          code: i.code,
          message: i.message,
        })),
      };
    } else if (exception instanceof ApiError) {
      status = exception.getStatus();
      body = { code: exception.code, message: exception.message };
      for (const [k, v] of Object.entries(exception.headers)) res.setHeader(k, v);
    } else if (exception instanceof HttpException && exception.getStatus() < 500) {
      status = exception.getStatus();
      body = {
        code: STATUS_CODES[status] ?? 'BAD_REQUEST',
        message: STATUS_CODES[status] ? exception.message : 'Bad request',
      };
    } else if (isBodyParserError(exception)) {
      status = exception.status;
      body = { code: STATUS_CODES[status] ?? 'BAD_REQUEST', message: 'Malformed request body' };
    } else {
      this.logger.error({ err: exception, requestId }, 'Unhandled error');
      body = { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };
    }
    res.status(status).json({ error: { ...body, requestId } });
  }
}

function isBodyParserError(e: unknown): e is { status: number; type: string } {
  return (
    typeof e === 'object' &&
    e !== null &&
    'type' in e &&
    'status' in e &&
    typeof e.status === 'number' &&
    e.status >= 400 &&
    e.status < 500
  );
}
