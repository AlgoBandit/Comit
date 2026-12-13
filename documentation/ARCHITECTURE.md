# COMMIT — Architecture (Phase 0, for review)

Status: **proposal, nothing implemented.** Decisions marked **[DECISION]** need owner sign-off before Phase 1 (listed in `IMPLEMENTATION_STATUS.md`).

## 1. Repository inspection (2026-12-13)

| Item               | Finding                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project folder     | `/Users/hamodis/Documents/Comit` — empty except `CLAUDE.md` and `.claude/settings.json`. No source code, no git repo, no prior work to preserve. |
| Node / npm         | v22.14.0 / 10.9.2 (Node 22 is LTS — OK)                                                                                                          |
| pnpm / yarn        | not installed (npm workspaces chosen; pnpm available via `corepack` if preferred)                                                                |
| Docker             | 29.8.0 — used for local Postgres + Redis                                                                                                         |
| Postgres / Redis   | not installed locally — run in Docker                                                                                                            |
| Xcode              | 27.2 — iOS builds possible                                                                                                                       |
| Java / Android SDK | **missing** — Android local builds need JDK 17 + Android Studio, or EAS cloud builds                                                             |
| git / GitHub CLI   | git present, `gh` missing; folder is not a git repo yet                                                                                          |

Latest published versions seen on npm today (to be pinned to latest _stable_ at install time, Phase 1): expo 58, react-native 0.89, @nestjs/core 12, zod 4, bullmq 6, @tanstack/react-query 5, zustand 5, openai 7, react-native-purchases 12. Note: npm's `latest` tag for `prisma` currently shows an 8.0 **release candidate** — we will pin the newest non-RC release.

## 2. System context

```mermaid
flowchart LR
  subgraph Devices
    M[Mobile app<br/>iOS / Android<br/>Expo dev build]
    SH[iOS Share Extension /<br/>Android share intent]
  end
  A[Admin web<br/>React SPA]
  subgraph Backend [Backend - modular monolith]
    API[API service<br/>NestJS /api/v1]
    W[Worker<br/>BullMQ jobs]
  end
  PG[(PostgreSQL)]
  R[(Redis)]
  S3[(S3 private bucket)]
  OAI[OpenAI API]
  RC[RevenueCat<br/>→ App Store / Play Billing]
  APNS[APNs]
  FCM[FCM]
  MAIL[Transactional email]
  SEN[Sentry]
  PH[PostHog]

  SH --> M
  M -- HTTPS + bearer --> API
  A -- HTTPS + admin cookie + MFA --> API
  API --> PG & R & S3
  W --> PG & R & S3
  API -. enqueue .-> R
  W --> OAI
  API --> OAI
  RC -- signed webhook --> API
  API -- REST verify --> RC
  M -- purchase SDK --> RC
  W --> APNS & FCM & MAIL
  M & API & W & A --> SEN
  M --> PH
```

One API process and one worker process built from the same codebase (`services/api`, `services/worker` share `packages/*`). No microservices.

## 3. Repository layout (as built in Phase 1)

```
/apps/mobile          Expo app (Phase 2)
/apps/admin           Admin SPA, separate origin (Phase 7)
/services/backend     NestJS API now; BullMQ worker entry point added in the same package when first needed
  /prisma             schema + versioned migrations (Prisma 7)
/packages/core        Shared pure TS: lifecycle, deadline condition, money, plan limits, Zod schemas
/infrastructure/local Docker compose for local Postgres, Redis, Mailpit
/documentation        All docs
```

npm workspaces. Phase 1 merged the planned `domain`, `validation` and `db` packages into `packages/core` and `services/backend`, and API + worker into one backend package: fewer packages to configure, same separation of code. Business rules live once in `packages/core`; the backend uses them for decisions, the mobile app only for display. Phase 2 serves an OpenAPI document built from the same Zod schemas; the mobile API client is hand-written and typed by those schemas (no code generation). Phase 2 runs in Expo Go; a dev build (EAS or local Xcode + CocoaPods) is needed once native modules arrive in Phase 4.

## 4. Technology decisions

| Area          | Choice                                                                                                                                                                                                                                                                                                                                                                                                                              | Why / note                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Mobile        | Expo SDK (latest stable) + dev builds, expo-router, TanStack Query, Zustand, RHF + Zod, expo-secure-store                                                                                                                                                                                                                                                                                                                           | Per brief. Share extension, IAP, ML Kit need native modules → dev builds, not Expo Go. |
| Share capture | `expo-share-intent` (iOS share extension + Android intent)                                                                                                                                                                                                                                                                                                                                                                          | Verify compatibility with the pinned Expo SDK in Phase 4 before committing.            |
| Backend       | NestJS + Prisma + PostgreSQL 16+ + Redis + BullMQ                                                                                                                                                                                                                                                                                                                                                                                   | Per brief.                                                                             |
| Auth          | **Decided (A): in-house.** argon2id passwords; **opaque** access tokens (15 min) and rotating refresh tokens (30-day idle, 90-day absolute), SHA-256 hashes stored in `sessions`. Every request checks its session row, so logout, revocation and suspension apply immediately (this replaced the planned JWTs: no signing keys to manage). Apple/Google sign-in (Phase 2): backend verifies provider ID tokens against their JWKS. |
| Admin auth    | Separate `admin_users` table, separate cookie (HttpOnly, Secure, SameSite=Strict), mandatory TOTP MFA (WebAuthn later), CSRF token, IP allowlist option.                                                                                                                                                                                                                                                                            |
| AI            | OpenAI via a provider interface (`AiProvider`), model name in config. Structured outputs (JSON schema) **and** Zod re-validation on our side.                                                                                                                                                                                                                                                                                       |
| OCR           | **[DECISION B]** Recommended: on-device OCR (ML Kit text recognition, works on iOS and Android) → only text leaves the phone. Fallback: server-side vision model for images the device can't read.                                                                                                                                                                                                                                  |
| Push          | expo-notifications to obtain **native** device tokens; backend sends directly to APNs (HTTP/2, token auth) and FCM (firebase-admin). No Expo push relay (avoids an extra data processor).                                                                                                                                                                                                                                           |
| Billing       | RevenueCat over App Store + Play Billing. Backend trusts only RevenueCat webhooks (shared-secret auth header) + server-side `GET /subscribers` re-fetch. **[DECISION C]** Business plan billing channel (see `ENTITLEMENT_MATRIX.md §5`).                                                                                                                                                                                           |
| Storage       | S3-compatible private bucket, server-generated keys, presigned PUT (upload) / GET (≤5 min).                                                                                                                                                                                                                                                                                                                                         |
| Email         | Transactional provider (SES or Postmark) **[DECISION D, with hosting]**.                                                                                                                                                                                                                                                                                                                                                            |
| Hosting       | **[DECISION D]** Recommended: AWS eu-central-1 (RDS Postgres, ElastiCache, S3, ECS Fargate, Secrets Manager), Terraform. EU region simplifies GDPR; Israel recognises EU adequacy. Cheaper alternative for early stage: Fly.io/Render + managed Postgres/Redis.                                                                                                                                                                     |
| Monitoring    | Sentry (all apps), PostHog (EU cloud, no commitment content), structured JSON logs (pino) with request IDs.                                                                                                                                                                                                                                                                                                                         |
| i18n          | i18next + react-i18next; English first; RTL-ready layouts (logical start/end styles).                                                                                                                                                                                                                                                                                                                                               |

## 5. Backend modules (NestJS)

`auth`, `users`, `contacts`, `commitments` (incl. events, evidence, dependencies, comments, confirmations), `search`, `timeline`, `capture`, `ai` (extraction, assistant, summaries), `sharing` (invitations, participants), `reminders`, `notifications`, `billing` (RevenueCat webhooks, subscriptions), `entitlements` (single `EntitlementService.check(subject, feature)` and `UsageService.reserve(subject, metric, n)`), `workspaces` (family/org), `storage`, `privacy` (export, deletion), `support`, `admin`, `health`.

Cross-cutting: global `AuthGuard` (deny by default, `@Public()` opt-out), per-resource policy checks via `CommitmentAccessService.assert(userId, commitmentId, permission)`, global exception filter (stable error shape, no stack traces), Zod validation pipe, rate limiter (Redis), request-ID middleware, audit interceptor for sensitive operations.

## 6. Key data flows

### 6.1 AI capture (text, share sheet, screenshot)

```mermaid
sequenceDiagram
  participant App
  participant API
  participant Q as Redis/BullMQ
  participant W as Worker
  participant AI as OpenAI
  App->>App: (image) on-device OCR → text
  App->>API: POST /capture/text {text, source, Idempotency-Key}
  API->>API: auth, validate size, entitlement check
  API->>API: UsageService.reserve(ai_ops,1) (atomic)
  API->>Q: enqueue capture_job
  API-->>App: 202 {jobId}
  W->>AI: extraction prompt (content fenced as untrusted data, no tools)
  AI-->>W: JSON
  W->>W: Zod validate; invalid → 1 retry → mark failed, refund usage
  W->>W: duplicate search (same user, similar title/party/deadline)
  W->>API: store ai_extraction_results (status=ready)
  App->>API: GET /capture/status/:jobId → suggestions
  App->>App: user edits / confirms / rejects
  App->>API: POST /commitments (normal create path, source=ai)
```

AI never writes commitments. The save goes through the same endpoint, validation and permission checks as a manual create.

### 6.2 Assistant

Model gets **read-only tools** we define (`search_commitments`, `get_commitment`, `list_contacts`, `summarize_counts`). Tool handlers take `userId` from the authenticated request, never from model arguments, and run normal access-checked queries. Answers cite record IDs; app renders them as links. Any write ("create a commitment from this") returns a _proposal_ the user confirms in the UI.

### 6.3 Reminders

`reminders` rows (`fire_at` UTC) are recomputed in the same transaction as any deadline / state / timezone change. A worker tick every minute claims due rows (`FOR UPDATE SKIP LOCKED`), re-checks the commitment is still active, and enqueues delivery with `jobId = reminder_id:fire_at` (dedupe). `notification_deliveries` has a unique key per (reminder, device). Expired tokens (APNs 410 / FCM `UNREGISTERED`) disable the device row.

### 6.4 Subscriptions

Purchase on device (RevenueCat SDK) → RevenueCat webhook → API verifies auth header, stores raw event idempotently (`subscription_events.provider_event_id` unique), re-fetches the subscriber from RevenueCat REST, recomputes `entitlements`. The app reads `/subscriptions/entitlements`; it never sends "I am premium".

### 6.5 Offline

TanStack Query persisted cache for read views. Creates/edits made offline go to a local outbox (each with a client-generated `Idempotency-Key`), shown as "Pending sync". Edits carry the record `version`; server rejects stale versions with `409` and the app shows both versions for the user to choose. Server applies all permission and limit checks on sync.

## 7. Domain model essentials

- Commitment state is **three separate dimensions**: `agreement_state` (draft, awaiting_confirmation, confirmed, disputed, cancelled), `fulfillment_state` (not_started, in_progress, waiting_on_dependency, completed), and **computed** `deadline_condition` (none, upcoming, due_today, overdue) — computed, never stored, so it can't go stale.
- Deadline: `deadline_kind` (none | date | datetime). Date-only deadlines are interpreted in the commitment's IANA timezone and become overdue after that local day ends. Datetime deadlines are stored as `timestamptz`. "Due today" uses the viewer's timezone.
- Money: `amount_minor` (bigint, minor units) + ISO-4217 `currency`. Totals are grouped per currency; no FX conversion in 1.0.
- Allowed transitions live in `packages/domain/lifecycle.ts` with unit tests; every transition writes a `commitment_events` row in the same DB transaction.
- `commitment_events` is append-only (DB trigger blocks UPDATE/DELETE; account deletion anonymises payload via a privileged function).
- Optimistic concurrency: `commitments.version` integer.

## 8. Environments

local (Docker compose) → CI (ephemeral Postgres/Redis containers) → staging (prod-like, provider sandboxes: StoreKit sandbox, Play test tracks, RevenueCat sandbox) → production. Separate credentials, buckets and databases per environment. Production deploys need a manual approval step.

## 9. What this architecture deliberately does not include (1.0)

Email/calendar integrations, voice transcription, enterprise SSO, light theme (tokens ready, theme not built), FX conversion, public API. These are Premium/Business roadmap items and stay out of 1.0 so nothing is sold that doesn't work.
