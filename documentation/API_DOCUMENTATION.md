# COMMIT — API design (Phase 0, for review)

Base: `/api/v1`. JSON only. OpenAPI 3.1 generated from the NestJS controllers + Zod schemas in `packages/validation` (single source of truth); `packages/api-client` is generated from it. This file is the contract summary; the generated spec becomes authoritative once Phase 1 lands.

## Conventions

- **Auth**: `Authorization: Bearer <opaque access token>` (15 min). Every route requires auth unless marked _public_. Admin routes use a separate cookie session + MFA and a separate guard.
- **Authorization**: every route that takes a record ID calls an access check for _that_ record and the current user. Not found and not permitted both return `404` (no existence leak).
- **Errors** (all non-2xx):
  ```json
  {
    "error": {
      "code": "COMMITMENT_LIMIT_REACHED",
      "message": "human readable",
      "requestId": "…",
      "details": {}
    }
  }
  ```
  No stack traces. `requestId` also in `X-Request-Id` header.
- **Status codes**: 200, 201 (created), 202 (async job accepted), 204, 400 (validation), 401, 402-style limits use **403** with `code` `PLAN_LIMIT_*` / `FEATURE_NOT_IN_PLAN`, 404, 409 (version conflict / duplicate), 422 (invalid transition), 429 (rate limit, `Retry-After`), 503 (dependency down, e.g. AI).
- **Pagination**: cursor-based: `?limit=50&cursor=…` → `{ items, nextCursor }`. Max limit 100.
- **Idempotency**: `Idempotency-Key` header required on POSTs that create records or spend usage (`/commitments`, `/capture/*`, `/ai/*`, `/invitations`, `/users/me/export`). Stored 24h per user; replays return the original response.
- **Concurrency**: PATCH bodies carry `version`; stale → `409 VERSION_CONFLICT` with current record.
- **Mass assignment**: request schemas are explicit allowlists; owner/ids/state fields are never accepted from bodies except through dedicated transition endpoints.
- **Rate limits** (Redis, per IP + per user): auth 10/min/IP, email-sending routes 5/15 min/IP, 5 failed logins/15 min/email; general 300/min/IP (implemented); AI 30/min/user; general 300/min/user.

## Endpoints

### Auth — ✅ implemented in Phase 1 (public unless noted)

Tokens: `{ accessToken, accessTokenExpiresIn (seconds), refreshToken }`, both opaque 256-bit random strings. Clients must not run two refreshes with the same refresh token at once: the second one is treated as token reuse and signs the device out.

| Method & path                              | Body → Response                                                                                                                                                                                                                                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /auth/register                        | {email, password (10–200 chars), displayName} → 202 always, same body whether or not the email exists. New or unverified account: verification email (a repeat sign-up replaces the password and kills older links). Verified account: "someone tried to sign up" email. Limit 5 / 15 min / IP. |
| POST /auth/verify/resend                   | {email} → 202 always                                                                                                                                                                                                                                                                            |
| POST /auth/verify                          | {token} → 200 tokens. 400 `INVALID_TOKEN` (used, expired, unknown). Token valid 24 h, single use.                                                                                                                                                                                               |
| POST /auth/login                           | {email, password} → 200 tokens · 401 `INVALID_CREDENTIALS` (unknown email and wrong password look the same) · 403 `EMAIL_NOT_VERIFIED` / `ACCOUNT_UNAVAILABLE` (only after a correct password) · 429 `TOO_MANY_ATTEMPTS` after 5 failures for that email in 15 min                              |
| POST /auth/refresh                         | {refreshToken} → 200 rotated tokens · 401 `INVALID_REFRESH_TOKEN`. Replaying the previous refresh token revokes the session.                                                                                                                                                                    |
| POST /auth/logout _(auth)_                 | → 204, current session revoked immediately                                                                                                                                                                                                                                                      |
| POST /auth/password-reset/request          | {email} → 202 always; link valid 1 h                                                                                                                                                                                                                                                            |
| POST /auth/password-reset/confirm          | {token, newPassword} → 204; signs out every session, marks email verified                                                                                                                                                                                                                       |
| GET /auth/sessions _(auth)_                | → {items: [{id, deviceLabel, createdAt, lastUsedAt, current}]}                                                                                                                                                                                                                                  |
| DELETE /auth/sessions/:id _(auth)_         | → 204 · 404 if not one of your active sessions                                                                                                                                                                                                                                                  |
| POST /auth/oauth/apple, /auth/oauth/google | ⬜ Phase 2: {idToken, nonce} → tokens; links to an existing account by verified email only                                                                                                                                                                                                      |

### Meta

GET `/openapi.json` ✅ public; OpenAPI 3.1 built from the shared Zod schemas. A test keeps it in step with the controllers.

### Users

GET `/users/me` ✅ (id, email, emailVerified, displayName, locale, timezone, dateFormat, useCases, onboardingCompleted, createdAt); PATCH `/users/me` ✅ {displayName?, locale?, timezone?, dateFormat?, useCases?, onboardingCompleted?: true} — at least one field; preferences live here too (no separate `/users/me/preferences`); POST `/users/me/export` → 202 job, GET `/users/me/export/:jobId`, POST `/users/me/delete` {confirmation:"DELETE", password|reauthToken} → 202 (grace period, cancellable), DELETE `/users/me/delete` (cancel).

### Commitments

| Method & path                                    | Notes                                                                                                                                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /commitments                                 | filters: `agreementState, fulfillmentState, deadline=(overdue                                                                                                                | due_today | upcoming | none), categoryId, contactId, role=(mine | theirs), archived, q, from, to, sort=(deadline | created | updated)`; returns owned + shared-with-me |
| POST /commitments                                | `CommitmentCreate` (below) → 201; checks active-commitment limit                                                                                                             |
| GET /commitments/:id                             | full record + participants + `deadlineCondition` (computed) + `myPermissions`                                                                                                |
| PATCH /commitments/:id                           | {version, title?, description?, categoryId?, priority?, deadline?, amount?, conditions?} → writes events                                                                     |
| POST /commitments/:id/transitions                | {action: `start                                                                                                                                                              | wait      | resume   | complete                                 | request_confirmation                           | confirm | dispute                                   | cancel | archive | restore`, note?} → 200 or 422 `INVALID_TRANSITION`. (The brief's `/complete`, `/dispute`, `/cancel` are aliases routed here.) |
| DELETE /commitments/:id                          | owner only; hard delete for unshared, leave-share for shared                                                                                                                 |
| GET /commitments/:id/events                      | paginated history                                                                                                                                                            |
| POST/DELETE /commitments/:id/participants[/:pid] | responsible/beneficiary changes                                                                                                                                              |
| GET/POST /commitments/:id/evidence               | POST → {filename, mimeType, sizeBytes} → presigned PUT URL + evidenceId; POST /evidence/:eid/complete verifies size/MIME/magic bytes; GET /evidence/:eid/url → 5-min GET URL |
| GET/POST/DELETE /commitments/:id/dependencies    | rejects cycles (`409 DEPENDENCY_CYCLE`)                                                                                                                                      |
| GET/POST /commitments/:id/comments               |                                                                                                                                                                              |
| GET/POST/PUT /commitments/:id/reminders          |                                                                                                                                                                              |

`CommitmentCreate`:

```ts
{
  title: string(1..200), description?: string(..10000),
  categoryId: uuid, priority: 'low'|'normal'|'high'|'urgent',
  responsible: PartyRef[], beneficiaries: PartyRef[],   // PartyRef = {self:true} | {contactId}
  deadline: {kind:'none'} | {kind:'date', date:'YYYY-MM-DD', tz} | {kind:'datetime', at: ISO8601, tz},
  amount?: { minor: integer>=0, currency: ISO4217 },
  conditions?: string(..2000), dependsOn?: uuid[],
  source: 'manual'|'ai_text'|'ai_image'|'share', captureJobId?: uuid,
  reminders?: {kind, offsetMinutes}[]
}
```

### People

GET/POST `/contacts`, GET/PATCH/DELETE `/contacts/:id`, GET `/contacts/:id/commitments?direction=(they_owe|i_owe|all)`.

### Capture & AI

| Method & path                 | Notes                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------ |
| POST /capture/text            | {text(..20k chars), source:'paste'                                                               | 'share'                                                                                                        | 'ocr' | 'manual'} → 202 {jobId}; reserves 1 AI op |
| POST /capture/image           | presigned upload of image for server-side vision fallback (Plus+) → 202 {jobId}                  |
| GET /capture/status/:jobId    | {status, suggestions?: ExtractionSuggestion[], error?}                                           |
| POST /capture/:jobId/decision | {suggestionIndex, decision:'rejected'} (accepts happen via POST /commitments with captureJobId)  |
| POST /ai/assistant            | {conversationId?, message} → {answer, citations:[{commitmentId,title}], proposedActions?: [...]} |
| POST /ai/summary              | {period:'daily'                                                                                  | 'weekly'} → generated from DB facts (Plus+); daily briefing _counts_ on Home are plain SQL, free for all plans |
| GET /ai/usage                 | used / limit / period reset                                                                      |

`ExtractionSuggestion` (validated twice: provider JSON schema + our Zod):

```ts
{ kind: 'promise'|'request'|'suggestion'|'question'|'hypothetical'|'casual'|'completed_action'|'expectation'|'uncertain_agreement',
  isCommitment: boolean, title, description, action,
  responsible: {who:'speaker'|'recipient'|'named', name?}, beneficiary: {...same},
  deadline: {text, resolved?: {kind, date?, at?, tz}} | null,
  amount: {minor, currency} | null, conditions: string[], dependencies: string[],
  category, confidence: 'high'|'medium'|'low', uncertainFields: string[],
  sourceQuote: string /* exact substring of input, verified server-side */, explanation,
  possibleDuplicateOf?: uuid }
```

### Sharing

POST `/invitations` {commitmentId, contactId|email, permissions} → 201 (link sent by email/push; link carries the token); GET `/invitations/:token/preview` (auth required — shows only proposed commitment to the logged-in invitee); POST `/invitations/:token/accept|reject|suggest-changes`; DELETE `/invitations/:id` (revoke); GET `/shared-commitments`.

### Timeline

GET `/timeline?from&to&granularity=(day|week|month)&type&contactId&q` → events the user may see, cursor-paginated.

### Notifications

POST/DELETE `/devices` {platform, pushToken}; GET/PUT `/notifications/preferences`; GET `/notifications` (in-app inbox).

### Subscriptions

GET `/subscriptions` (current status, renewal, provider, management URL), GET `/subscriptions/entitlements`, GET `/subscriptions/usage`, POST `/subscriptions/restore` (asks backend to re-sync from RevenueCat; client restore via SDK first), POST `/subscriptions/webhooks/revenuecat` _(public, auth header secret, constant-time compare)_.

### Workspaces / organizations (built behind feature flags, launched later)

`/workspaces`, `/workspaces/:id/members`, `/organizations`, `/organizations/:id/members`, `/organizations/:id/commitments`.

### Admin (separate guard, MFA, permission per route, every call audit-logged)

`/admin/auth/*`, `/admin/dashboard`, `/admin/users` (search returns account + subscription metadata, **never commitment contents**), `/admin/users/:id/suspend|restore|delete`, `/admin/subscriptions`, `/admin/ai`, `/admin/system`, `/admin/security`, `/admin/audit-logs`, `/admin/support/tickets`.

### Health

GET `/health/live` (public), GET `/health/ready` (checks DB + Redis, 503 if either fails). ✅ Both implemented; `ready` must be restricted to the internal network at the load balancer.
