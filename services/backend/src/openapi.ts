import { Controller, Get } from '@nestjs/common';
import {
  apiErrorSchema,
  authTokensSchema,
  loginSchema,
  meSchema,
  messageSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  refreshSchema,
  registerSchema,
  resendVerificationSchema,
  sessionListSchema,
  updateMeSchema,
  verifyEmailSchema,
} from '@commit/core';
import { z } from 'zod';
import { Public } from './common/http.js';

interface RouteDoc {
  method: 'get' | 'post' | 'patch' | 'delete';
  path: string; // OpenAPI style, without /api/v1
  summary: string;
  auth: boolean;
  body?: z.ZodType;
  ok: { status: number; schema?: z.ZodType };
  errors: number[];
}

/** Every API route. test/openapi.test.ts fails if a controller route is missing here or vice versa. */
export const ROUTES: RouteDoc[] = [
  {
    method: 'post',
    path: '/auth/register',
    summary: 'Create an account (same answer whether or not the email exists)',
    auth: false,
    body: registerSchema,
    ok: { status: 202, schema: messageSchema },
    errors: [400, 429],
  },
  {
    method: 'post',
    path: '/auth/verify/resend',
    summary: 'Resend the verification email',
    auth: false,
    body: resendVerificationSchema,
    ok: { status: 202, schema: messageSchema },
    errors: [400, 429],
  },
  {
    method: 'post',
    path: '/auth/verify',
    summary: 'Verify email with the emailed token; signs in',
    auth: false,
    body: verifyEmailSchema,
    ok: { status: 200, schema: authTokensSchema },
    errors: [400, 403, 429],
  },
  {
    method: 'post',
    path: '/auth/login',
    summary: 'Sign in with email and password',
    auth: false,
    body: loginSchema,
    ok: { status: 200, schema: authTokensSchema },
    errors: [400, 401, 403, 429],
  },
  {
    method: 'post',
    path: '/auth/refresh',
    summary: 'Rotate tokens. Never run two refreshes with the same token at once.',
    auth: false,
    body: refreshSchema,
    ok: { status: 200, schema: authTokensSchema },
    errors: [400, 401, 429],
  },
  {
    method: 'post',
    path: '/auth/logout',
    summary: 'Revoke the current session',
    auth: true,
    ok: { status: 204 },
    errors: [401],
  },
  {
    method: 'post',
    path: '/auth/password-reset/request',
    summary: 'Email a password reset link',
    auth: false,
    body: passwordResetRequestSchema,
    ok: { status: 202, schema: messageSchema },
    errors: [400, 429],
  },
  {
    method: 'post',
    path: '/auth/password-reset/confirm',
    summary: 'Set a new password; signs out all sessions',
    auth: false,
    body: passwordResetConfirmSchema,
    ok: { status: 204 },
    errors: [400, 429],
  },
  {
    method: 'get',
    path: '/auth/sessions',
    summary: 'List signed-in devices',
    auth: true,
    ok: { status: 200, schema: sessionListSchema },
    errors: [401],
  },
  {
    method: 'delete',
    path: '/auth/sessions/{id}',
    summary: 'Sign out one device',
    auth: true,
    ok: { status: 204 },
    errors: [400, 401, 404],
  },
  {
    method: 'get',
    path: '/users/me',
    summary: 'Current user profile and preferences',
    auth: true,
    ok: { status: 200, schema: meSchema },
    errors: [401],
  },
  {
    method: 'patch',
    path: '/users/me',
    summary: 'Update profile and preferences',
    auth: true,
    body: updateMeSchema,
    ok: { status: 200, schema: meSchema },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/health/live',
    summary: 'Process is up',
    auth: false,
    ok: { status: 200 },
    errors: [],
  },
  {
    method: 'get',
    path: '/health/ready',
    summary: 'Database and Redis reachable (internal only)',
    auth: false,
    ok: { status: 200 },
    errors: [503],
  },
  {
    method: 'get',
    path: '/openapi.json',
    summary: 'This document',
    auth: false,
    ok: { status: 200 },
    errors: [],
  },
];

// io:'input' documents what clients send (e.g. before email lowercasing).
const schema = (s: z.ZodType) => z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' });

export function buildOpenApi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of ROUTES) {
    const responses: Record<string, unknown> = {
      [r.ok.status]: r.ok.schema
        ? { description: 'OK', content: { 'application/json': { schema: schema(r.ok.schema) } } }
        : { description: 'OK' },
    };
    for (const code of r.errors) {
      responses[code] = {
        description: 'Error',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      };
    }
    paths[r.path] ??= {};
    paths[r.path]![r.method] = {
      summary: r.summary,
      security: r.auth ? [{ bearer: [] }] : [],
      ...(r.path.includes('{id}') && {
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
      }),
      ...(r.body && {
        requestBody: {
          required: true,
          content: { 'application/json': { schema: schema(r.body) } },
        },
      }),
      responses,
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'COMMIT API', version: '1' },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      schemas: { Error: schema(apiErrorSchema) },
    },
    paths,
  };
}

@Controller()
export class OpenApiController {
  private readonly doc = buildOpenApi();

  @Public()
  @Get('openapi.json')
  get() {
    return this.doc;
  }
}
