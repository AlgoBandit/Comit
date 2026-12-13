import { Controller, Get } from '@nestjs/common';
import {
  aiUsageSchema,
  apiErrorSchema,
  assistantInputSchema,
  assistantReplySchema,
  captureInputSchema,
  captureJobSchema,
  categoryListSchema,
  commentInputSchema,
  commentListSchema,
  commentSchema,
  commitmentDetailSchema,
  commitmentListQuerySchema,
  commitmentListSchema,
  contactInputSchema,
  contactListSchema,
  contactSchema,
  contactUpdateSchema,
  createCommitmentSchema,
  dashboardSchema,
  dependencyInputSchema,
  eventListSchema,
  pageQuerySchema,
  timelineQuerySchema,
  transitionSchema,
  updateCommitmentSchema,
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
  query?: z.ZodObject;
  idempotent?: boolean;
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
  // ---------- Commitments (Phase 3) ----------
  {
    method: 'get',
    path: '/commitments',
    summary: 'List my commitments. Deadline filters match active ones only.',
    auth: true,
    query: commitmentListQuerySchema,
    ok: { status: 200, schema: commitmentListSchema },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/commitments',
    summary: 'Create a commitment (needs Idempotency-Key)',
    auth: true,
    idempotent: true,
    body: createCommitmentSchema,
    ok: { status: 201, schema: commitmentDetailSchema },
    errors: [400, 401, 403, 409, 422],
  },
  {
    method: 'get',
    path: '/commitments/{id}',
    summary: 'One commitment with dependencies',
    auth: true,
    ok: { status: 200, schema: commitmentDetailSchema },
    errors: [401, 404],
  },
  {
    method: 'patch',
    path: '/commitments/{id}',
    summary: 'Edit; send the version you read (409 VERSION_CONFLICT if stale)',
    auth: true,
    body: updateCommitmentSchema,
    ok: { status: 200, schema: commitmentDetailSchema },
    errors: [400, 401, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/commitments/{id}/transitions',
    summary: 'Change state (422 INVALID_TRANSITION when not allowed)',
    auth: true,
    body: transitionSchema,
    ok: { status: 200, schema: commitmentDetailSchema },
    errors: [400, 401, 403, 404, 409, 422],
  },
  {
    method: 'delete',
    path: '/commitments/{id}',
    summary: 'Delete for good, with its history',
    auth: true,
    ok: { status: 204 },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/commitments/{id}/events',
    summary: 'History, newest first',
    auth: true,
    query: pageQuerySchema,
    ok: { status: 200, schema: eventListSchema },
    errors: [400, 401, 404],
  },
  {
    method: 'get',
    path: '/commitments/{id}/comments',
    summary: 'Comments, oldest first',
    auth: true,
    ok: { status: 200, schema: commentListSchema },
    errors: [401, 404],
  },
  {
    method: 'post',
    path: '/commitments/{id}/comments',
    summary: 'Add a comment',
    auth: true,
    body: commentInputSchema,
    ok: { status: 201, schema: commentSchema },
    errors: [400, 401, 404],
  },
  {
    method: 'post',
    path: '/commitments/{id}/dependencies',
    summary: 'Make this wait on another commitment (409 DEPENDENCY_CYCLE)',
    auth: true,
    body: dependencyInputSchema,
    ok: { status: 200, schema: commitmentDetailSchema },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'delete',
    path: '/commitments/{id}/dependencies/{dependsOnId}',
    summary: 'Remove a dependency',
    auth: true,
    ok: { status: 200, schema: commitmentDetailSchema },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/dashboard',
    summary: 'Home: counts, overdue/today/upcoming, money per currency',
    auth: true,
    ok: { status: 200, schema: dashboardSchema },
    errors: [401],
  },
  {
    method: 'get',
    path: '/timeline',
    summary: 'History across my commitments, newest first',
    auth: true,
    query: timelineQuerySchema,
    ok: { status: 200, schema: eventListSchema },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/categories',
    summary: 'Categories I can use',
    auth: true,
    ok: { status: 200, schema: categoryListSchema },
    errors: [401],
  },
  // ---------- People ----------
  {
    method: 'get',
    path: '/contacts',
    summary: 'My people, by name',
    auth: true,
    query: z.strictObject({ q: z.string().optional() }),
    ok: { status: 200, schema: contactListSchema },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/contacts',
    summary: 'Add a person',
    auth: true,
    body: contactInputSchema,
    ok: { status: 201, schema: contactSchema },
    errors: [400, 401],
  },
  {
    method: 'get',
    path: '/contacts/{id}',
    summary: 'One person',
    auth: true,
    ok: { status: 200, schema: contactSchema },
    errors: [401, 404],
  },
  {
    method: 'patch',
    path: '/contacts/{id}',
    summary: 'Edit a person',
    auth: true,
    body: contactUpdateSchema,
    ok: { status: 200, schema: contactSchema },
    errors: [400, 401, 404],
  },
  {
    method: 'delete',
    path: '/contacts/{id}',
    summary: 'Remove a person (past commitments keep the name)',
    auth: true,
    ok: { status: 204 },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/contacts/{id}/commitments',
    summary: 'Commitments with this person',
    auth: true,
    query: commitmentListQuerySchema.omit({ contactId: true }),
    ok: { status: 200, schema: commitmentListSchema },
    errors: [400, 401, 404],
  },
  // ---------- AI (Phase 4) ----------
  {
    method: 'get',
    path: '/ai/usage',
    summary: 'AI operations used this month (UTC) and whether AI is configured',
    auth: true,
    ok: { status: 200, schema: aiUsageSchema },
    errors: [401],
  },
  {
    method: 'post',
    path: '/capture',
    summary:
      'Find commitments in text (needs Idempotency-Key). Costs 1 AI operation; given back if it fails',
    auth: true,
    idempotent: true,
    body: captureInputSchema,
    ok: { status: 202, schema: captureJobSchema },
    errors: [400, 401, 403, 409, 422, 429, 503],
  },
  {
    method: 'get',
    path: '/capture/{id}',
    summary: 'Capture job status and checked suggestions',
    auth: true,
    ok: { status: 200, schema: captureJobSchema },
    errors: [401, 404],
  },
  {
    method: 'post',
    path: '/assistant',
    summary: 'Ask about your commitments (read-only). Costs 1 AI operation',
    auth: true,
    body: assistantInputSchema,
    ok: { status: 200, schema: assistantReplySchema },
    errors: [400, 401, 403, 429, 502, 503],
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
      parameters: [
        ...[...r.path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
          name,
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        })),
        ...Object.entries(r.query?.shape ?? {}).map(([name, s]) => ({
          name,
          in: 'query',
          required: false,
          schema: schema(s as z.ZodType),
        })),
        ...(r.idempotent
          ? [
              {
                name: 'Idempotency-Key',
                in: 'header',
                required: true,
                schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,100}$' },
              },
            ]
          : []),
      ],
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
