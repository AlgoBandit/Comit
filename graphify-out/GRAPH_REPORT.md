# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 140 files · ~67,151 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonl 1)

## Summary
- 1485 nodes · 3984 edges · 77 communities (63 shown, 14 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 125 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `821a726a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RedisService
- devDependencies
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
- dependencies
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
- ai.test.ts
- README.md
- mobile/tsconfig.json
- AGENTS.md
- 6. Key data flows
- COMMIT — Plans & entitlement matrix (Phase 0, for review)
- COMMIT — Threat model (Phase 0, design-level)
- backend/package.json
- sharing.service.ts
- ai.ts
- commitment.ts
- dependencies
- harness.ts
- eval-extraction.mjs
- lifecycle.ts
- app.module.ts
- scripts
- (tabs)/_layout.tsx
- OpenApiController
- redis
- plans.tsx
- AuthGuard
- env.ts
- .eventPage
- @aws-sdk/s3-request-presigner
- pino-http
- rxjs
- session.ts
- ui.tsx
- commitments.service.ts
- sharing.ts
- NotificationsController
- ApiError
- profile.tsx
- RateLimit
- AuthContext
- ContactsController
- core.test.ts
- auth.controller.ts
- commitments.controller.ts
- app.module.ts
- commitment-form.tsx
- CurrentAuth
- MailService
- EvidenceController
- notifications/push.ts
- Storage
- NotificationsService
- Capture
- ContactScreen
- src/push.ts
- AiService

## God Nodes (most connected - your core abstractions)
1. `AuthContext` - 67 edges
2. `T()` - 66 edges
3. `CurrentAuth` - 62 edges
4. `ApiError` - 57 edges
5. `ErrorMessage()` - 55 edges
6. `Button()` - 50 edges
7. `Screen()` - 43 edges
8. `CommitmentsService` - 37 edges
9. `Field()` - 33 edges
10. `react-i18next` - 30 edges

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

## Communities (77 total, 14 thin omitted)

### Community 1 - "devDependencies"
Cohesion: 0.12
Nodes (16): @nestjs/testing, prisma, @swc/core, @types/express, @types/nodemailer, @types/supertest, devDependencies, @nestjs/testing@^12.6.3 (+8 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.14
Nodes (14): AuthTokens, ACCESS_TTL_MS, AuthService, ClientInfo, hashPassword(), hashToken(), invalidRefresh(), isUniqueViolation() (+6 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "http.ts"
Cohesion: 0.23
Nodes (7): DEFAULT_RULE, AllExceptionsFilter, IS_PUBLIC, isBodyParserError(), RATE_LIMIT, RateLimitRule, STATUS_CODES

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.13
Nodes (15): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Known limitations accepted in Phase 4, Known limitations accepted in Phase 5, Known limitations accepted in Phase 6, Limits of what the agent can verify (+7 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.06
Nodes (33): image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries (+25 more)

### Community 9 - "queries.ts"
Cohesion: 0.09
Nodes (41): Comments(), CONFIRM, Dependencies(), EvidenceSection(), add(), open(), pickPdf(), pickPhoto() (+33 more)

### Community 10 - "Endpoints"
Cohesion: 0.14
Nodes (14): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5), Endpoints, Evidence — ✅ implemented in Phase 5, Health, Meta, Notifications — ✅ implemented in Phase 5 (real push delivery unverified: no keys) (+6 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "dependencies"
Cohesion: 0.11
Nodes (18): argon2, nodemailer, pino, dependencies, argon2@^0.45.3, bullmq@^6.7.14, @commit/core@^0.0.0, ioredis@^6.1.1 (+10 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "CommitmentsService"
Cohesion: 0.12
Nodes (10): CommitmentDetail, UpdateCommitment, checkVersion(), CommitmentsService, deadlineColumns(), fromInput(), participantRows(), refKey() (+2 more)

### Community 16 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:migrate, db:migrate:dev, eval, prisma:generate, start, start:worker (+2 more)

### Community 17 - "api-client.ts"
Cohesion: 0.08
Nodes (18): ApiError, createApiClient(), parse(), refreshOnce(), request(), send(), RequestOptions, TokenStore (+10 more)

### Community 20 - "index.ts"
Cohesion: 0.14
Nodes (31): CommitmentScreen(), run(), History(), Inbox(), Bell(), Dashboard(), totals(), Home() (+23 more)

### Community 21 - "T"
Cohesion: 0.20
Nodes (27): CheckEmail(), ForgotPassword(), FIELDS, Input, Login(), FIELDS, Input, Register() (+19 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.09
Nodes (23): @commit/core@*, expo@~58.1.3, expo-linking@~58.0.17, expo-status-bar@~58.0.6, expo-text-extractor@^2.0.0, @react-native-community/datetimepicker@9.2.1, react-native-screens@~4.31.0, devDependencies (+15 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (25): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, typedRoutes (+17 more)

### Community 24 - "CurrentAuth"
Cohesion: 0.15
Nodes (3): CommitmentsController, OverviewController, AuthContext

### Community 25 - "ai.test.ts"
Cohesion: 0.12
Nodes (15): Extraction, AI_PROVIDER, AiProvider, AssistantTool, ChatMessage, ExtractContext, OpenAiProvider, CAPTURE_QUEUE (+7 more)

### Community 26 - "README.md"
Cohesion: 0.14
Nodes (9): COMMIT — API design (Phase 0, for review), Conventions, Backend, COMMIT — Environment & external requirements, External accounts the owner must provide (blocking items), Mobile (public by nature — never secrets), COMMIT — Never lose a promise., Documentation (+1 more)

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

### Community 32 - "backend/package.json"
Cohesion: 0.15
Nodes (12): @aws-sdk/client-s3, openai, @prisma/adapter-pg, @prisma/client, @aws-sdk/client-s3@^3.1189.0, openai@^7.74.0, @prisma/adapter-pg@^7.10.1, @prisma/client@^7.10.1 (+4 more)

### Community 33 - "sharing.service.ts"
Cohesion: 0.08
Nodes (28): Plan, PLAN_LIMITS, PlanLimits, PLANS, limitsSchema, PLANS_FOR_SALE, SubscriptionStatus, subscriptionStatusSchema (+20 more)

### Community 34 - "ai.ts"
Cohesion: 0.12
Nodes (15): Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set), Extraction evaluation, Money, aiUsageSchema, assistantReplySchema, CAPTURE_SOURCES, CAPTURE_STATUSES, captureJobSchema (+7 more)

### Community 35 - "commitment.ts"
Cohesion: 0.07
Nodes (31): amountSchema, Category, categorySchema, Comment, COMMITMENT_ACTIONS, commitmentListQuerySchema, commitmentRefSchema, commitmentSchema (+23 more)

### Community 36 - "dependencies"
Cohesion: 0.11
Nodes (19): dependencies, expo-crypto@~58.0.9, expo-dev-client@~58.0.23, expo-document-picker@~58.0.5, expo-image-picker@~58.0.10, expo-localization@~58.0.5, expo-router@~58.1.0, @hookform/resolvers@^7.0.15 (+11 more)

### Community 37 - "harness.ts"
Cohesion: 0.09
Nodes (36): supertest, RcSubscriber, PushSender, finished(), Body, iso(), revenueCat, state (+28 more)

### Community 38 - "eval-extraction.mjs"
Cohesion: 0.20
Nodes (4): cases, matches(), provider, samePerson()

### Community 39 - "lifecycle.ts"
Cohesion: 0.18
Nodes (10): AGREEMENT_STATES, AgreementState, CommitmentState, FULFILLMENT_STATES, FulfillmentState, Rule, RULES, TRANSITION_ACTIONS (+2 more)

### Community 40 - "app.module.ts"
Cohesion: 0.11
Nodes (15): bullmq, ioredis, @nestjs/common, queueConnection(), Config, CONFIG, schema, EVIDENCE_QUEUE (+7 more)

### Community 41 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, ios, start, test, typecheck

### Community 42 - "(tabs)/_layout.tsx"
Cohesion: 0.20
Nodes (8): expo-share-intent@^9.0.0, @expo/vector-icons@^15.0.2, Icon, TABS, TabsLayout(), usePendingInvite, expo-share-intent, @expo/vector-icons

### Community 45 - "plans.tsx"
Cohesion: 0.32
Nodes (9): num(), planOfPackage(), Plans(), UsageCard(), ensurePurchases(), purchasesAvailable, useSyncSubscription(), useUsage() (+1 more)

### Community 46 - "AuthGuard"
Cohesion: 0.22
Nodes (3): 5. Backend modules (NestJS), AuthGuard, RateLimitGuard

### Community 47 - "env.ts"
Cohesion: 0.32
Nodes (3): unplugin-swc, unplugin-swc@^2.0.0, testEnv

### Community 53 - "session.ts"
Cohesion: 0.22
Nodes (9): expo-secure-store@~58.0.4, zustand@^5.1.0, resetPurchases(), clear(), SECURE, SessionState, signOut(), expo-secure-store (+1 more)

### Community 55 - "ui.tsx"
Cohesion: 0.15
Nodes (27): unstable_settings, Source, header, RootLayout(), Message, Commitments(), DIRECTIONS, STATUSES (+19 more)

### Community 58 - "commitments.service.ts"
Cohesion: 0.08
Nodes (34): allowedActions(), mine(), applyTransition(), isActive(), sumByCurrency(), Commitment, CommitmentAction, CommitmentEvent (+26 more)

### Community 59 - "sharing.ts"
Cohesion: 0.06
Nodes (31): ACCESS_LEVELS, AccessLevel, AppNotification, CreatedEvidence, createdEvidenceSchema, CreatedInvitation, createdInvitationSchema, CreateInvitation (+23 more)

### Community 60 - "NotificationsController"
Cohesion: 0.11
Nodes (3): NotificationPreferences, RegisterDevice, NotificationsController

### Community 61 - "ApiError"
Cohesion: 0.12
Nodes (9): Evidence, notFound(), ApiError, dto(), EvidenceService, notFound(), displayName(), SharingService (+1 more)

### Community 62 - "profile.tsx"
Cohesion: 0.21
Nodes (19): Onboarding(), NotificationSettings(), PlanButton(), Profile(), ProfileForm(), ContactPicker(), ALL_ZONES, DateFormat (+11 more)

### Community 63 - "RateLimit"
Cohesion: 0.32
Nodes (4): AuthController, client(), AppRequest, Public()

### Community 66 - "core.test.ts"
Cohesion: 0.22
Nodes (13): Known limitations accepted in Phase 3, Phase 3 — Commitment engine (2026-12-13), Deadline, DeadlineCondition, deadlineCondition(), dueInstant(), isValidTimeZone(), localWallTime() (+5 more)

### Community 67 - "auth.controller.ts"
Cohesion: 0.09
Nodes (30): authTokensSchema, emailSchema, LoginInput, loginSchema, messageSchema, passwordResetConfirmSchema, passwordResetRequestSchema, passwordSchema (+22 more)

### Community 69 - "commitments.controller.ts"
Cohesion: 0.10
Nodes (19): assistantInputSchema, captureInputSchema, commentInputSchema, CommitmentListQuery, createCommitmentSchema, dependencyInputSchema, pageQuerySchema, TimelineQuery (+11 more)

### Community 70 - "app.module.ts"
Cohesion: 0.12
Nodes (20): @nestjs/core, nestjs-pino, @nestjs/platform-express, reflect-metadata, createAiProvider(), AppModule, configureApp(), d() (+12 more)

### Community 71 - "commitment-form.tsx"
Cohesion: 0.17
Nodes (16): EditCommitment(), CommitmentForm(), deadline(), submit(), DeadlineKind, initialWho(), Who, WHO (+8 more)

### Community 72 - "CurrentAuth"
Cohesion: 0.13
Nodes (4): AiController, BillingController, CurrentAuth, RateLimit()

### Community 76 - "notifications/push.ts"
Cohesion: 0.24
Nodes (6): b64url(), jwt(), ProviderPushSender, PUSH_SENDER, PushMessage, PushResult

### Community 79 - "NotificationsService"
Cohesion: 0.20
Nodes (5): NotificationsService, main(), connection(), tick(), tick_()

### Community 80 - "Capture"
Cohesion: 0.33
Nodes (5): Capture(), pickImage(), readImage(), SuggestionCard(), useCaptureJob()

### Community 81 - "ContactScreen"
Cohesion: 0.33
Nodes (4): ContactScreen(), NewContact(), ContactForm(), useContact()

### Community 82 - "src/push.ts"
Cohesion: 0.24
Nodes (9): expo-constants@~58.0.16, expo-notifications@~58.1.11, commitmentOf(), usePush(), registerDevice(), pushState, queryClient, expo-constants (+1 more)

### Community 83 - "AiService"
Cohesion: 0.12
Nodes (13): NewCommitment(), parseDraft(), SOURCES, Draft, AiUsage, AssistantInput, CaptureInput, CaptureJob (+5 more)

## Knowledge Gaps
- **2 isolated node(s):** `expo/tsconfig.base`, `redis`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 473 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **14 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@nestjs/common` connect `app.module.ts` to `backend/package.json`, `sharing.service.ts`, `auth.service.ts`, `auth.controller.ts`, `commitment.ts`, `commitments.controller.ts`, `app.module.ts`, `http.ts`, `CurrentAuth`, `dependencies`, `commitments.service.ts`, `sharing.ts`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `redis` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `devDependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._
- **Why does `COMMIT — Implementation status & roadmap` connect `COMMIT — Implementation status & roadmap` to `README.md`, `core.test.ts`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13763440860215054 - nodes in this community are weakly interconnected._
- **Why does `PrismaService` connect `app.module.ts` to `RedisService`, `sharing.service.ts`, `auth.service.ts`, `commitment.ts`, `ContactsController`, `commitments.controller.ts`, `app.module.ts`, `harness.ts`, `Storage`, `CommitmentsService`, `NotificationsService`, `api-client.ts`, `commitments.service.ts`, `ApiError`?**
  _High betweenness centrality (0.040) - this node is a cross-community bridge._
- **Should `env` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._