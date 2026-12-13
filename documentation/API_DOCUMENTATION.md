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
- **Idempotency**: `Idempotency-Key` header required on POSTs that create records or spend usage (`/commitments`, `/capture`, `/invitations`, `/users/me/export`). Stored 24h per user; replays return the original response.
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

GET `/users/me` ✅ (id, email, emailVerified, displayName, locale, timezone, dateFormat, useCases, onboardingCompleted, createdAt); PATCH `/users/me` ✅ {displayName?, locale?, timezone?, dateFormat?, useCases?, onboardingCompleted?: true} — at least one field; preferences live here too (no separate `/users/me/preferences`).

Privacy — ✅ implemented in Phase 8 ([DATA_RETENTION.md](DATA_RETENTION.md)):

- POST `/users/me/delete` `{password}` → 202 `{scheduledFor}`. Ends every session at once; the account is deleted 30 days later. 403 `WRONG_PASSWORD`, 409 `INVALID_STATE` if already pending. Rate limit 5 per 15 min. Cancel by signing in again within 30 days (not for deletions an admin started).
- POST `/users/me/export` → 202 `{export}` (queued). 429 `EXPORT_LIMIT` (one per 24 h), 503 `EXPORT_UNAVAILABLE` without storage.
- GET `/users/me/export` → `{export: {id, status: queued|building|ready|failed|expired, sizeBytes, createdAt, expiresAt} | null}` (latest).
- GET `/users/me/export/:id/download` → `{url}`: 5-minute link to the ZIP. 404 unless it is the caller's, ready and unexpired.

### Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5)

Every by-ID route answers `404 NOT_FOUND` for anything the caller does not own, including malformed IDs. The OpenAPI document at `/openapi.json` lists exact request and response schemas.

| Method & path                                     | Notes                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /commitments                                  | query: `status=(active\|completed\|cancelled\|archived\|all)` (default active), `deadline=(overdue\|due_today\|upcoming\|none)` (overdue/today/upcoming imply active), `categoryId`, `contactId`, `direction=(mine\|theirs)`, `q` (title, details, person name; case-insensitive), `sort=(deadline\|created\|updated)`, `limit` ≤ 100, `cursor` |
| POST /commitments                                 | needs `Idempotency-Key` (8–100 URL-safe chars): a retry returns the first result for 24 h; other data with the same key → 422 `IDEMPOTENCY_KEY_REUSED`. Starts `confirmed` (or `draft` with `agreed:false`) + `not_started`. Over the active limit → 403 `PLAN_LIMIT_ACTIVE_COMMITMENTS`                                                        |
| GET /commitments/:id                              | record + `deadlineCondition` + `direction` + `dependsOn` + `blocks`                                                                                                                                                                                                                                                                             |
| PATCH /commitments/:id                            | `{version, …fields}`; stale version → 409 `VERSION_CONFLICT`; cancelled → 422 `COMMITMENT_FROZEN`. Sending `responsible`/`beneficiaries` replaces that list. Only real changes are recorded                                                                                                                                                     |
| POST /commitments/:id/transitions                 | `{action, version, note?}`; action is a lifecycle action or `archive`/`restore`. Archive only when completed or cancelled; an archived one must be restored before other actions. Not allowed → 422 `INVALID_TRANSITION`                                                                                                                        |
| DELETE /commitments/:id                           | hard delete with its history (nothing is shared yet)                                                                                                                                                                                                                                                                                            |
| GET /commitments/:id/events                       | newest first, keyset cursor                                                                                                                                                                                                                                                                                                                     |
| GET/POST /commitments/:id/comments                | oldest first; shortcut: no paging (max 500 returned)                                                                                                                                                                                                                                                                                            |
| POST /commitments/:id/dependencies                | `{dependsOnId}`; cycle → 409 `DEPENDENCY_CYCLE`, duplicate → 409 `DEPENDENCY_EXISTS`. Listed in the detail, so there is no separate GET                                                                                                                                                                                                         |
| DELETE /commitments/:id/dependencies/:dependsOnId | returns the updated detail                                                                                                                                                                                                                                                                                                                      |
| GET /dashboard                                    | counts (active, overdue, dueToday, upcoming, waiting, draft, disputed), the overdue/today/upcoming lists (10 each), money owed to me and by me per currency                                                                                                                                                                                     |
| GET /categories                                   | the 11 system categories (custom ones are a Plus feature, Phase 6)                                                                                                                                                                                                                                                                              |

Not built yet: evidence uploads (Phase 5, with malware scanning), reminders (Phase 5), participants beyond self and own contacts (Phase 5), `captureJobId`. `source` (`manual` default, `ai_text`, `ai_image`, `share`) is accepted on create and returned on reads since Phase 4.

`CommitmentCreate` (Zod schema `createCommitmentSchema` in `@commit/core`):

```ts
{
  title: string(1..200), description?: string(..10000) | null,
  categoryId: uuid, priority?: 'low'|'normal'|'high'|'urgent',        // default normal
  responsible: PartyRef[1..10], beneficiaries?: PartyRef[..10],       // PartyRef = {self:true} | {contactId}; each party once
  deadline?: {kind:'none'} | {kind:'date', date:'YYYY-MM-DD', tz} | {kind:'datetime', at: ISO8601 with offset, tz},
  amount?: { minor: integer>=0, currency: ISO4217 } | null,
  conditions?: string(..2000) | null, dependsOn?: uuid[..20], agreed?: boolean  // default true
}
```

### People — ✅ implemented in Phase 3

GET `/contacts?q`, POST `/contacts`, GET/PATCH/DELETE `/contacts/:id` (delete is soft: past commitments keep the name), GET `/contacts/:id/commitments` (same query as GET /commitments). Each contact carries `activeTheyOwe` and `activeIOwe`.

### Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set)

Without `OPENAI_API_KEY`/`OPENAI_MODEL` on the server, POST /capture and POST /assistant answer **503 `AI_UNAVAILABLE`** and charge nothing.

| Method & path     | Notes                                                                        |
| ----------------- | ---------------------------------------------------------------------------- |
| GET /ai/usage     | `{period:'2026-12', used, limit, available}`; period = calendar month in UTC |
| POST /capture     | `Idempotency-Key` required. `{text (3..8000), source:'ai_text'               | 'ai_image'                                                                                                                                                                                        | 'share'}`→ 202 job. Reserves 1 AI op (403`PLAN_LIMIT_AI_OPS` at the limit); the op is given back if the job fails. Images are read on the phone |
| GET /capture/{id} | `{id, status:'queued'                                                        | 'running'                                                                                                                                                                                         | 'succeeded'                                                                                                                                     | 'failed', source, suggestions[], rejected, errorCode, createdAt}`; owner only (404 otherwise). The input text is deleted when the job finishes |
| POST /assistant   | `{messages:[{role:'user'                                                     | 'assistant', content}] (1..20, last from user)}`→`{reply}`. 1 AI op, given back on failure (502 `AI_FAILED`). Read-only tools: `list_commitments`, `get_commitment`, `get_overview`, owner-scoped |

Suggestion (model output is validated by the provider's JSON schema and again by Zod, then `checkSuggestion` drops any suggestion whose `quote` is not in the input and any invalid date, time, amount or currency):

```ts
{ title, details: string|null, direction: 'i_owe'|'they_owe'|'personal', personName: string|null,
  deadlineDate: 'YYYY-MM-DD'|null, deadlineTime: 'HH:MM'|null, amount: {minor, currency}|null,
  categoryKey, quote }
```

Saving: the app opens the normal create form filled with the suggestion; the user reviews and saves through POST /commitments with `source` set. AI never writes commitments.

Not built (planned): server-side image fallback for Plus+, `/ai/summary`, rejecting suggestions on the server, duplicate detection, assistant citations.

### Sharing — ✅ implemented in Phase 5

Owner only unless noted. Access levels: `view` < `comment` (confirm, dispute, comment, add proof) < `edit` (start, wait, resume, complete, reopen, edit fields). Parties, category, cancel, archive, delete, dependencies and sharing stay with the owner (403 `OWNER_ONLY`/`FORBIDDEN`); anyone else gets 404. Commitment responses carry `access`, `sharedBy`, `shared`.

- GET `/commitments/{id}/sharing` → `{members, invitations}` (pending only).
- POST `/commitments/{id}/invitations` {access = comment, contactId?, email?} → 201 with `link` (returned once; the token is stored only as a hash). Emails the link when an address is known. A draft becomes `awaiting_confirmation`. Free: 5 active shared commitments → 403 `PLAN_LIMIT_SHARED`. Rate limit 20/hour.
- DELETE `/commitments/{id}/invitations/{invitationId}` → 204 (revoke).
- DELETE `/commitments/{id}/members/{userId}` → 204 (owner removes, or a member leaves).
- GET `/shared-commitments` → `{items}` shared with me.
- GET `/invitations/{token}` (signed in) → preview from the invitee's side; `commitmentId` only once they accepted.
- POST `/invitations/{token}/accept` → `{commitmentId}`; confirms a pending agreement, notifies the owner. 409 `OWN_INVITATION`/`ALREADY_MEMBER`, 410 `INVITATION_CLOSED` (used, revoked, rejected, expired).
- POST `/invitations/{token}/reject` → 204.

### Evidence — ✅ implemented in Phase 5

1. POST `/commitments/{id}/evidence` {fileName, mimeType: image/jpeg|png|heic or application/pdf, sizeBytes ≤ 10 MB} (comment access) → 201 with `uploadUrl` (PUT, 15 minutes, send the same `Content-Type`). Owner storage limit → 403 `PLAN_LIMIT_STORAGE`. 503 `EVIDENCE_UNAVAILABLE` without storage/ClamAV.
2. PUT the bytes to `uploadUrl`.
3. POST `/commitments/{id}/evidence/{evidenceId}/complete` → status `scanning`; the worker checks ClamAV, size and real type → `clean` or `rejected` (file deleted, uploader notified).

GET `/commitments/{id}/evidence` (view) → `{items}`; GET `.../{evidenceId}/url` → 5-minute download link, clean files only (409 `EVIDENCE_NOT_READY`); DELETE `.../{evidenceId}` (owner or uploader).

### Timeline — ✅ implemented in Phase 3

GET `/timeline?contactId&type&from&to&limit&cursor` → events on my commitments, newest first, keyset cursor. Grouping by day happens in the app; `granularity` and `q` are not built.

### Notifications — ✅ implemented in Phase 5 (real push delivery unverified: no keys)

- PUT `/devices` {platform: ios|android, pushToken (native APNs/FCM token), appVersion?} → 204; a token moves to the latest account. DELETE `/devices` {pushToken} → 204.
- GET `/notifications?cursor` → `{items, unread, nextCursor}`; POST `/notifications/read` (all) and `/notifications/{id}/read` → 204.
- GET / PATCH `/notifications/preferences` {reminders, changes, push, email}.

Reminders: heads-up at 09:00 local on the due date (1 h before a timed deadline) and overdue at 09:00 local the next day (at the deadline for timed), for the owner and members. The worker's one-minute tick turns due reminders into inbox rows and sends push/email by preference. Push payload: `{aps: {alert: {title, body}}, commitmentId}`.

### Subscriptions — ✅ implemented in Phase 6 (real RevenueCat calls unverified: no keys)

GET `/subscriptions` → `{plan, status: active|cancelled|billing_issue|none, expiresAt, store, managementUrl, billingAvailable}`. GET `/subscriptions/usage` → `{plan, limits, used}` (active commitments, AI ops this UTC month, shared commitments, storage bytes). POST `/subscriptions/restore` (200, 20/hour): the server re-reads the user from RevenueCat and stores what is live; the app calls it after a purchase or an SDK restore; 503 `BILLING_UNAVAILABLE` without a key. POST `/subscriptions/webhooks/revenuecat` _(public; `Authorization` must equal `REVENUECAT_WEBHOOK_AUTH`, compared in constant time; idempotent on `event.id`; the event only triggers a re-read)_ → `{received: true}`; 401 bad secret, 400 not an event. The client never sends a plan, price or entitlement. Limit errors keep their codes (`PLAN_LIMIT_ACTIVE_COMMITMENTS`, `PLAN_LIMIT_AI_OPS`, `PLAN_LIMIT_SHARED`, `PLAN_LIMIT_STORAGE`), now against the user's plan.

### Workspaces / organizations (built behind feature flags, launched later)

`/workspaces`, `/workspaces/:id/members`, `/organizations`, `/organizations/:id/members`, `/organizations/:id/commitments`.

### Support — ✅ implemented in Phase 7

POST `/support/tickets` `{subject, category: account|billing|bug|privacy|other, message}` → 201 ticket with messages (10/hour). GET `/support/tickets` (newest 100). GET `/support/tickets/:id` (only your own; others 404). POST `/support/tickets/:id/messages` `{body}` → 201, reopens the ticket. Messages show support agents by first name only.

### Admin — ✅ implemented in Phase 7 (separate identity store, MFA, one permission per route, every call audit-logged)

Auth: POST `/admin/auth/setup/preview` `{token}` (POST so the token stays out of logs) → authenticator key; POST `/admin/auth/setup` `{token, password, code}` → 204; POST `/admin/auth/login` `{email, password, code}` → sets the `commit_admin` cookie (HttpOnly, SameSite=Strict, Path=/api/v1/admin), returns `{id, email, name, role, csrfToken}`; GET `/admin/auth/me`; POST `/admin/auth/logout`. Every non-GET admin call needs header `X-CSRF-Token`. Errors: 401 `UNAUTHENTICATED`, 403 `FORBIDDEN` / `CSRF_FAILED`, 503 `ADMIN_UNAVAILABLE` without `ADMIN_SECRET_KEY`.

Routes and permissions (roles in `packages/core/src/validation/admin.ts`): `metrics:read` GET `/admin/dashboard`, `/admin/ai`, `/admin/system` · `security:read` GET `/admin/security` · `users:read` GET `/admin/users?q&status&cursor`, `/admin/users/:id` (account metadata only, **never commitment contents**) · `users:suspend` POST `/admin/users/:id/suspend|restore` `{justification}` (10–500 chars, saved in the audit log) · `billing:read` GET `/admin/subscriptions?plan&cursor` · `billing:sync` POST `/admin/users/:id/subscription/sync` · `support:read` GET `/admin/support/tickets?status&assignee=me|none|id`, `/admin/support/tickets/:id` · `support:write` POST `/admin/support/tickets/:id/messages` `{body, status}`, PATCH `/admin/support/tickets/:id` `{status?, assigneeAdminId?}` · `admins:manage` GET/POST `/admin/admins`, PATCH `/admin/admins/:id` `{role?, disabled?}` · `audit:read` GET `/admin/audit-logs?adminId&cursor`. `users:delete` (owner only, Phase 8) POST `/admin/users/:id/delete` `{justification}` → schedules deletion in 30 days (active or suspended accounts); `users:suspend` restore also cancels a pending deletion.

### Health

GET `/health/live` (public), GET `/health/ready` (checks DB + Redis, 503 if either fails). ✅ Both implemented; `ready` must be restricted to the internal network at the load balancer.
