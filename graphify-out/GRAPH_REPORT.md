# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 131 files · ~62,744 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonl 1)

## Summary
- 1402 nodes · 3719 edges · 87 communities (61 shown, 26 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 120 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c96f9bc3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RedisService
- openapi.ts
- auth.service.ts
- env
- compilerOptions
- http.ts
- COMMIT — Implementation status & roadmap
- package.json
- postgres
- queries.ts
- Endpoints
- core/package.json
- backend/package.json
- COMMIT — Architecture (Phase 0, for review)
- Tables
- CommitmentsService
- scripts
- api-client.ts
- .prettierrc.json
- CLAUDE.md
- index.ts
- T
- mobile/package.json
- expo
- CurrentAuth
- ai.service.ts
- README.md
- mobile/tsconfig.json
- AGENTS.md
- 6. Key data flows
- COMMIT — Plans & entitlement matrix (Phase 0, for review)
- COMMIT — Threat model (Phase 0, design-level)
- COMMIT — Environment & external requirements
- plans.ts
- ai.ts
- commitment.ts
- dependencies
- harness.ts
- eval-extraction.mjs
- lifecycle.ts
- app.module.ts
- scripts
- expo-share-intent
- OpenApiController
- redis
- @commit/core@*
- expo@~58.1.3
- expo-constants@~58.0.16
- expo-crypto
- expo-dev-client@~58.0.23
- expo-image-picker
- expo-linking@~58.0.17
- expo-localization
- expo-secure-store
- expo-status-bar
- ui.tsx
- react-native-screens@~4.31.0
- zustand
- commitments.service.ts
- sharing.ts
- NotificationsController
- sharing.service.ts
- profile.tsx
- RateLimit
- AuthContext
- ContactsController
- core.test.ts
- auth.controller.ts
- ApiError
- commitments.controller.ts
- loadConfig
- commitment-form.tsx
- .capture
- MailService
- notifications.controller.ts
- EvidenceController
- notifications/push.ts
- Storage
- Me
- NotificationsService
- Capture
- ContactScreen
- src/push.ts
- commitment/new.tsx
- i18next
- expo-notifications
- expo-text-extractor

## God Nodes (most connected - your core abstractions)
1. `T()` - 63 edges
2. `AuthContext` - 63 edges
3. `CurrentAuth` - 58 edges
4. `ApiError` - 54 edges
5. `ErrorMessage()` - 52 edges
6. `Button()` - 46 edges
7. `Screen()` - 41 edges
8. `CommitmentsService` - 37 edges
9. `Field()` - 33 edges
10. `react-i18next` - 29 edges

## Surprising Connections (you probably didn't know these)
- `Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5)` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `Known limitations accepted in Phase 4` --references--> `localWallTime()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/deadline.ts
- `4. Technology decisions` --references--> `AiProvider`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/ai/ai.provider.ts
- `Phase 5 — Sharing & notifications (2026-12-13)` --references--> `localWallTime()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/deadline.ts
- `Phase 3 — Commitment engine (2026-12-13)` --references--> `currencyDigits()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/money.ts

## Import Cycles
- None detected.

## Communities (87 total, 26 thin omitted)

### Community 1 - "openapi.ts"
Cohesion: 0.11
Nodes (19): categoryListSchema, commentListSchema, commentSchema, commitmentDetailSchema, commitmentListSchema, contactListSchema, contactSchema, dashboardSchema (+11 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.13
Nodes (13): AuthTokens, LoginInput, ACCESS_TTL_MS, AuthService, hashPassword(), hashToken(), invalidRefresh(), LOGIN_MAX_FAILURES (+5 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "http.ts"
Cohesion: 0.13
Nodes (10): 5. Backend modules (NestJS), AuthGuard, DEFAULT_RULE, RateLimitGuard, AllExceptionsFilter, IS_PUBLIC, isBodyParserError(), RATE_LIMIT (+2 more)

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.15
Nodes (13): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Known limitations accepted in Phase 4, Known limitations accepted in Phase 5, Limits of what the agent can verify, Phase 0 — Architecture ✅ (+5 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.06
Nodes (33): image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries (+25 more)

### Community 9 - "queries.ts"
Cohesion: 0.10
Nodes (39): Comments(), CONFIRM, EvidenceSection(), add(), open(), pickPdf(), pickPhoto(), MIME_BY_EXT (+31 more)

### Community 10 - "Endpoints"
Cohesion: 0.14
Nodes (14): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5), Endpoints, Evidence — ✅ implemented in Phase 5, Health, Meta, Notifications — ✅ implemented in Phase 5 (real push delivery unverified: no keys) (+6 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "backend/package.json"
Cohesion: 0.05
Nodes (55): argon2, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, ioredis, @nestjs/core, nestjs-pino, @nestjs/platform-express, @nestjs/testing (+47 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "CommitmentsService"
Cohesion: 0.11
Nodes (15): CommitmentAction, CommitmentDetail, CommitmentEvent, UpdateCommitment, checkVersion(), CommitmentsService, deadlineColumns(), encodeEventCursor() (+7 more)

### Community 16 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:migrate, db:migrate:dev, eval, prisma:generate, start, start:worker (+2 more)

### Community 17 - "api-client.ts"
Cohesion: 0.11
Nodes (12): ApiError, createApiClient(), parse(), refreshOnce(), request(), send(), RequestOptions, TokenStore (+4 more)

### Community 20 - "index.ts"
Cohesion: 0.12
Nodes (34): CommitmentScreen(), run(), History(), Inbox(), Bell(), Dashboard(), totals(), Home() (+26 more)

### Community 21 - "T"
Cohesion: 0.15
Nodes (36): CheckEmail(), ForgotPassword(), FIELDS, Input, Login(), FIELDS, Input, Register() (+28 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.24
Nodes (9): devDependencies, @types/react@~19.3.0, typescript@~6.0.3, typescript, main, name, private, version (+1 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (25): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, typedRoutes (+17 more)

### Community 24 - "CurrentAuth"
Cohesion: 0.17
Nodes (3): CommitmentsController, OverviewController, CurrentAuth

### Community 25 - "ai.service.ts"
Cohesion: 0.08
Nodes (24): Draft, AiUsage, CaptureInput, CaptureJob, Extraction, Suggestion, AI_PROVIDER, AiProvider (+16 more)

### Community 26 - "README.md"
Cohesion: 0.22
Nodes (5): COMMIT — API design (Phase 0, for review), Conventions, COMMIT — Never lose a promise., Documentation, Local development

### Community 27 - "mobile/tsconfig.json"
Cohesion: 0.25
Nodes (7): compilerOptions, noUncheckedIndexedAccess, paths, strict, extends, include, expo/tsconfig.base

### Community 28 - "AGENTS.md"
Cohesion: 0.33
Nodes (5): Building with EAS, Commands, Expo has changed — do not trust your training data, Navigation & Routing, Rules

### Community 29 - "6. Key data flows"
Cohesion: 0.33
Nodes (6): 6.1 AI capture (text, share sheet, screenshot), 6.2 Assistant, 6.3 Reminders, 6.4 Subscriptions, 6.5 Offline, 6. Key data flows

### Community 30 - "COMMIT — Plans & entitlement matrix (Phase 0, for review)"
Cohesion: 0.29
Nodes (6): 1. Launch scope (recommended), 2. Limits, 3. Features, 4. Enforcement rules, 5. Open product questions, COMMIT — Plans & entitlement matrix (Phase 0, for review)

### Community 31 - "COMMIT — Threat model (Phase 0, design-level)"
Cohesion: 0.33
Nodes (5): Assets, COMMIT — Threat model (Phase 0, design-level), Security findings register, Threats and mitigations (STRIDE), Trust boundaries

### Community 32 - "COMMIT — Environment & external requirements"
Cohesion: 0.40
Nodes (4): Backend, COMMIT — Environment & external requirements, External accounts the owner must provide (blocking items), Mobile (public by nature — never secrets)

### Community 33 - "plans.ts"
Cohesion: 0.50
Nodes (3): Plan, PlanLimits, PLANS

### Community 34 - "ai.ts"
Cohesion: 0.12
Nodes (17): submit(), Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set), Extraction evaluation, isValidCurrency(), Money, aiUsageSchema, assistantReplySchema, CAPTURE_SOURCES (+9 more)

### Community 35 - "commitment.ts"
Cohesion: 0.06
Nodes (32): amountSchema, Category, categorySchema, Comment, COMMITMENT_ACTIONS, commitmentListQuerySchema, commitmentRefSchema, commitmentSchema (+24 more)

### Community 36 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, expo-document-picker@~58.0.5, expo-router@~58.1.0, @expo/vector-icons@^15.0.2, @hookform/resolvers@^7.0.15, react@19.3.0, react-hook-form@^7.93.0, react-i18next@^18.0.3 (+6 more)

### Community 37 - "harness.ts"
Cohesion: 0.11
Nodes (28): PLAN_LIMITS, supertest, user(), act(), Body, contact(), create(), day() (+20 more)

### Community 38 - "eval-extraction.mjs"
Cohesion: 0.20
Nodes (4): cases, matches(), provider, samePerson()

### Community 39 - "lifecycle.ts"
Cohesion: 0.18
Nodes (10): AGREEMENT_STATES, AgreementState, CommitmentState, FULFILLMENT_STATES, FulfillmentState, Rule, RULES, TRANSITION_ACTIONS (+2 more)

### Community 40 - "app.module.ts"
Cohesion: 0.11
Nodes (16): Evidence, bullmq, @nestjs/common, queueConnection(), Config, CONFIG, schema, dto() (+8 more)

### Community 41 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, ios, start, test, typecheck

### Community 55 - "ui.tsx"
Cohesion: 0.16
Nodes (27): unstable_settings, Source, Message, Commitments(), DIRECTIONS, STATUSES, Icon, TABS (+19 more)

### Community 58 - "commitments.service.ts"
Cohesion: 0.09
Nodes (25): allowedActions(), mine(), deadlineCondition(), applyTransition(), sumByCurrency(), DeadlineInput, canDo(), ACTION_TEXT (+17 more)

### Community 59 - "sharing.ts"
Cohesion: 0.08
Nodes (25): ACCESS_LEVELS, AppNotification, CreatedEvidence, createdEvidenceSchema, CreatedInvitation, createdInvitationSchema, CreateInvitation, createInvitationSchema (+17 more)

### Community 60 - "NotificationsController"
Cohesion: 0.11
Nodes (3): NotificationPreferences, RegisterDevice, NotificationsController

### Community 61 - "sharing.service.ts"
Cohesion: 0.14
Nodes (12): AccessLevel, Invitation, InvitationPreview, Sharing, deadlineOf(), displayName(), syncReminders(), ACTIVE (+4 more)

### Community 62 - "profile.tsx"
Cohesion: 0.21
Nodes (17): Onboarding(), NotificationSettings(), Profile(), ProfileForm(), ALL_ZONES, DateFormat, DateFormatPicker(), deviceTimeZone() (+9 more)

### Community 63 - "RateLimit"
Cohesion: 0.32
Nodes (5): AuthController, client(), AppRequest, Public(), RateLimit()

### Community 66 - "core.test.ts"
Cohesion: 0.19
Nodes (14): Known limitations accepted in Phase 3, Phase 3 — Commitment engine (2026-12-13), Deadline, DeadlineCondition, dueInstant(), isValidTimeZone(), localWallTime(), REMINDER_HOUR (+6 more)

### Community 67 - "auth.controller.ts"
Cohesion: 0.15
Nodes (16): authTokensSchema, emailSchema, loginSchema, messageSchema, passwordResetConfirmSchema, passwordResetRequestSchema, passwordSchema, refreshSchema (+8 more)

### Community 68 - "ApiError"
Cohesion: 0.20
Nodes (4): unavailable(), notFound(), ApiError, notFound()

### Community 69 - "commitments.controller.ts"
Cohesion: 0.14
Nodes (14): assistantInputSchema, captureInputSchema, commentInputSchema, CommitmentListQuery, createCommitmentSchema, dependencyInputSchema, pageQuerySchema, TimelineQuery (+6 more)

### Community 70 - "loadConfig"
Cohesion: 0.21
Nodes (10): reflect-metadata, reflect-metadata@^0.2.2, AppModule, configureApp(), loadConfig(), bootstrap(), main(), connection() (+2 more)

### Community 71 - "commitment-form.tsx"
Cohesion: 0.21
Nodes (11): EditCommitment(), CommitmentForm(), deadline(), DeadlineKind, initialWho(), Who, WHO, useCategories() (+3 more)

### Community 73 - "MailService"
Cohesion: 0.22
Nodes (3): RegisterInput, isUniqueViolation(), MailService

### Community 74 - "notifications.controller.ts"
Cohesion: 0.15
Nodes (9): CreateEvidence, createEvidenceSchema, registerDeviceSchema, updateNotificationPreferencesSchema, Id, ZodPipe, UPLOAD_LIMIT, inboxQuery (+1 more)

### Community 76 - "notifications/push.ts"
Cohesion: 0.23
Nodes (6): b64url(), jwt(), ProviderPushSender, PushMessage, PushResult, PushSender

### Community 78 - "Me"
Cohesion: 0.25
Nodes (3): Me, UpdateMeInput, UsersController

### Community 79 - "NotificationsService"
Cohesion: 0.25
Nodes (3): NotificationsService, tick(), tick_()

### Community 80 - "Capture"
Cohesion: 0.29
Nodes (6): Capture(), pickImage(), readImage(), SuggestionCard(), useAiUsage(), useCaptureJob()

### Community 81 - "ContactScreen"
Cohesion: 0.33
Nodes (4): ContactScreen(), NewContact(), ContactForm(), useContact()

### Community 82 - "src/push.ts"
Cohesion: 0.47
Nodes (5): commitmentOf(), usePush(), registerDevice(), pushState, queryClient

### Community 83 - "commitment/new.tsx"
Cohesion: 0.50
Nodes (4): NewCommitment(), parseDraft(), SOURCES, suggestionSchema

## Knowledge Gaps
- **2 isolated node(s):** `expo/tsconfig.base`, `redis`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 455 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `COMMIT — Architecture (Phase 0, for review)` connect `COMMIT — Architecture (Phase 0, for review)` to `README.md`, `6. Key data flows`, `http.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `redis` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10952380952380952 - nodes in this community are weakly interconnected._
- **Why does `Endpoints` connect `Endpoints` to `README.md`, `ai.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12701612903225806 - nodes in this community are weakly interconnected._
- **Why does `COMMIT — Implementation status & roadmap` connect `COMMIT — Implementation status & roadmap` to `README.md`, `core.test.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `env` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._