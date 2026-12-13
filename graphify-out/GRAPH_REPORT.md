# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 165 files · ~82,085 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonl 1)

## Summary
- 1785 nodes · 4944 edges · 106 communities (73 shown, 33 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 167 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2be89c39`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- RedisService
- pages.tsx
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
- admin/package.json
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
- admin.controller.ts
- AdminService
- ai.service.ts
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
- plans.tsx
- support.service.ts
- env.ts
- .eventPage
- AdminController
- .login
- admin.test.ts
- sharing.service.ts
- session.ts
- admin.guard.ts
- ui.tsx
- revenuecat.ts
- auth.controller.ts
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
- users.controller.ts
- commitments.controller.ts
- harness.ts
- commitment-form.tsx
- billing.controller.ts
- MailService
- AuthContext
- EvidenceController
- notifications/push.ts
- Storage
- AdminAuthService
- NotificationsService
- Capture
- ref_zod
- expo-constants
- AiService
- core/tsconfig.json
- compilerOptions
- backend/tsconfig.json
- compilerOptions
- backend/tsconfig.build.json
- COMMIT — Environment & external requirements
- @commit/core@*
- expo@~58.1.3
- expo-dev-client@~58.0.23
- expo-document-picker
- expo-image-picker
- expo-linking@~58.0.17
- expo-localization
- expo-notifications
- expo-secure-store
- expo-status-bar
- expo-text-extractor
- react@19.3.0
- @react-native-community/datetimepicker
- react-native-screens@~4.31.0
- @tanstack/react-query@^5.108.7
- zustand

## God Nodes (most connected - your core abstractions)
1. `ApiError` - 75 edges
2. `T()` - 72 edges
3. `AuthContext` - 72 edges
4. `CurrentAuth` - 67 edges
5. `ErrorMessage()` - 61 edges
6. `Button()` - 56 edges
7. `Screen()` - 49 edges
8. `Field()` - 37 edges
9. `CommitmentsService` - 37 edges
10. `PrismaService` - 37 edges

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
- 2-file cycle: `apps/admin/src/App.tsx -> apps/admin/src/pages.tsx -> apps/admin/src/App.tsx`

## Communities (106 total, 33 thin omitted)

### Community 1 - "pages.tsx"
Cohesion: 0.11
Nodes (37): react-dom@19.3.0, adminApi(), AdminApiError, setCsrf(), App(), Link(), Login(), submit() (+29 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.13
Nodes (13): AuthTokens, ACCESS_TTL_MS, AuthService, ClientInfo, hashPassword(), invalidRefresh(), isUniqueViolation(), LOGIN_MAX_FAILURES (+5 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.17
Nodes (12): compilerOptions, declaration, esModuleInterop, isolatedModules, module, moduleResolution, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 5 - "http.ts"
Cohesion: 0.13
Nodes (10): 5. Backend modules (NestJS), AuthGuard, DEFAULT_RULE, RateLimitGuard, AllExceptionsFilter, IS_PUBLIC, isBodyParserError(), RATE_LIMIT (+2 more)

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.12
Nodes (17): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Known limitations accepted in Phase 4, Known limitations accepted in Phase 5, Known limitations accepted in Phase 6, Known limitations accepted in Phase 7 (+9 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.06
Nodes (33): image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries (+25 more)

### Community 9 - "queries.ts"
Cohesion: 0.07
Nodes (55): Comments(), CommitmentScreen(), run(), CONFIRM, EvidenceSection(), add(), open(), pickPdf() (+47 more)

### Community 10 - "Endpoints"
Cohesion: 0.13
Nodes (15): Admin — ✅ implemented in Phase 7 (separate identity store, MFA, one permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5), Endpoints, Evidence — ✅ implemented in Phase 5, Health, Meta, Notifications — ✅ implemented in Phase 5 (real push delivery unverified: no keys) (+7 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "backend/package.json"
Cohesion: 0.05
Nodes (53): argon2, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, ioredis, nestjs-pino, @nestjs/testing, nodemailer, openai (+45 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "CommitmentsService"
Cohesion: 0.15
Nodes (11): CommitmentDetail, checkVersion(), CommitmentsService, deadlineColumns(), fromInput(), participantRows(), stateLabel(), versionConflict() (+3 more)

### Community 16 - "scripts"
Cohesion: 0.18
Nodes (11): scripts, admin:create-owner, build, db:migrate, db:migrate:dev, eval, prisma:generate, start (+3 more)

### Community 17 - "admin/package.json"
Cohesion: 0.06
Nodes (37): dependencies, @commit/core@*, react@19.3.0, @tanstack/react-query@^5.108.7, devDependencies, @types/react@~19.3.0, @types/react-dom@~19.3.0, vite@^8.4.2 (+29 more)

### Community 20 - "index.ts"
Cohesion: 0.21
Nodes (22): History(), Inbox(), Ticket(), Support(), Bell(), Home(), Timeline(), dayOf() (+14 more)

### Community 21 - "T"
Cohesion: 0.19
Nodes (29): CheckEmail(), ForgotPassword(), FIELDS, Input, Login(), FIELDS, Input, Register() (+21 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.24
Nodes (9): devDependencies, @types/react@~19.3.0, typescript@~6.0.3, @types/react, typescript, main, name, private (+1 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (25): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, typedRoutes (+17 more)

### Community 25 - "ai.test.ts"
Cohesion: 0.13
Nodes (15): Extraction, AI_PROVIDER, AiProvider, AssistantTool, ChatMessage, createAiProvider(), ExtractContext, OpenAiProvider (+7 more)

### Community 26 - "README.md"
Cohesion: 0.13
Nodes (10): COMMIT — API design (Phase 0, for review), Conventions, Assets, COMMIT — Threat model (Phase 0, design-level), Security findings register, Threats and mitigations (STRIDE), Trust boundaries, COMMIT — Never lose a promise. (+2 more)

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

### Community 31 - "admin.controller.ts"
Cohesion: 0.08
Nodes (26): ADMIN_PERMISSIONS, ADMIN_ROLES, adminInviteSchema, AdminLogin, adminLoginSchema, adminPassword, AdminSetup, adminSetupSchema (+18 more)

### Community 32 - "AdminService"
Cohesion: 0.10
Nodes (8): SubscriptionStatus, adminDto(), AdminService, count(), ago(), liveSub(), notFound(), digest()

### Community 33 - "ai.service.ts"
Cohesion: 0.09
Nodes (28): PLAN_LIMITS, Usage, CreateEvidence, bullmq, CAPTURE_QUEUE, queueConnection(), BillingService, KNOWN_EVENTS (+20 more)

### Community 34 - "ai.ts"
Cohesion: 0.11
Nodes (18): submit(), Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set), Extraction evaluation, isValidCurrency(), Money, aiUsageSchema, assistantReplySchema, CAPTURE_SOURCES (+10 more)

### Community 35 - "commitment.ts"
Cohesion: 0.06
Nodes (35): amountSchema, Category, categorySchema, Comment, COMMITMENT_ACTIONS, CommitmentAction, CommitmentEvent, commitmentListQuerySchema (+27 more)

### Community 36 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, expo-crypto@~58.0.9, expo-router@~58.1.0, @expo/vector-icons@^15.0.2, @hookform/resolvers@^7.0.15, i18next@^27.2.12, react-hook-form@^7.93.0, react-i18next@^18.0.3 (+5 more)

### Community 37 - "harness.ts"
Cohesion: 0.09
Nodes (31): supertest, supertest@^7.3.2, user(), Body, iso(), revenueCat, state, subscriber() (+23 more)

### Community 38 - "eval-extraction.mjs"
Cohesion: 0.20
Nodes (4): cases, matches(), provider, samePerson()

### Community 39 - "lifecycle.ts"
Cohesion: 0.18
Nodes (10): AGREEMENT_STATES, AgreementState, CommitmentState, FULFILLMENT_STATES, FulfillmentState, Rule, RULES, TRANSITION_ACTIONS (+2 more)

### Community 40 - "app.module.ts"
Cohesion: 0.12
Nodes (11): @nestjs/common, @nestjs/core, ADMIN_IDLE_MS, AuditEntry, Config, CONFIG, schema, PrismaService (+3 more)

### Community 41 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, ios, start, test, typecheck

### Community 45 - "plans.tsx"
Cohesion: 0.35
Nodes (8): num(), planOfPackage(), Plans(), UsageCard(), ensurePurchases(), purchasesAvailable, useSyncSubscription(), useUsage()

### Community 46 - "support.service.ts"
Cohesion: 0.14
Nodes (11): CreateTicket, SupportTicket, SupportTicketDetail, firstName(), messageDto(), MessageRow, notFound(), SupportService (+3 more)

### Community 47 - "env.ts"
Cohesion: 0.32
Nodes (3): unplugin-swc, unplugin-swc@^2.0.0, testEnv

### Community 49 - "AdminController"
Cohesion: 0.20
Nodes (7): adminReplySchema, adminUpdateSchema, AdminContext, AdminController, me(), AdminCan(), CurrentAdmin

### Community 50 - ".login"
Cohesion: 0.19
Nodes (3): AdminAuthController, AdminRequest, setSessionCookie()

### Community 51 - "admin.test.ts"
Cohesion: 0.20
Nodes (15): RFC-6238, base32(), currentStep(), fromBase32(), newTotpSecret(), open(), otpauthUrl(), seal() (+7 more)

### Community 52 - "sharing.service.ts"
Cohesion: 0.16
Nodes (8): Invitation, InvitationPreview, Sharing, displayName(), PENDING, SharingService, status(), Tx

### Community 53 - "session.ts"
Cohesion: 0.14
Nodes (16): header, RootLayout(), RootNavigator(), resetPurchases(), commitmentOf(), usePush(), registerDevice(), clear() (+8 more)

### Community 54 - "admin.guard.ts"
Cohesion: 0.14
Nodes (9): ADMIN_SESSION_MS, ADMIN_COOKIE, AdminAuditInterceptor, AdminGuard, allowedIp(), COOKIE_PATH, readCookie(), SAFE (+1 more)

### Community 55 - "ui.tsx"
Cohesion: 0.18
Nodes (23): unstable_settings, Message, Commitments(), DIRECTIONS, STATUSES, Icon, TABS, TabsLayout() (+15 more)

### Community 56 - "revenuecat.ts"
Cohesion: 0.15
Nodes (11): d(), date, ENTITLEMENT_PLANS, fromSubscriber(), HttpRevenueCat, RcSubscriber, REVENUECAT, RevenueCatClient (+3 more)

### Community 57 - "auth.controller.ts"
Cohesion: 0.21
Nodes (13): LoginInput, loginSchema, passwordResetConfirmSchema, passwordResetRequestSchema, passwordSchema, refreshSchema, RegisterInput, registerSchema (+5 more)

### Community 58 - "commitments.service.ts"
Cohesion: 0.10
Nodes (24): deadlineCondition(), sumByCurrency(), CommitmentListQuery, Dashboard, ACTION_TEXT, ACTIVE, totals(), deadlineJson() (+16 more)

### Community 59 - "sharing.ts"
Cohesion: 0.07
Nodes (27): ACCESS_LEVELS, AccessLevel, AppNotification, CreatedEvidence, createdEvidenceSchema, CreatedInvitation, createdInvitationSchema, createEvidenceSchema (+19 more)

### Community 60 - "NotificationsController"
Cohesion: 0.11
Nodes (3): NotificationPreferences, RegisterDevice, NotificationsController

### Community 61 - "ApiError"
Cohesion: 0.20
Nodes (5): Evidence, notFound(), ApiError, dto(), notFound()

### Community 62 - "profile.tsx"
Cohesion: 0.22
Nodes (16): Onboarding(), NotificationSettings(), PlanButton(), Profile(), ProfileForm(), ALL_ZONES, DateFormat, DateFormatPicker() (+8 more)

### Community 63 - "RateLimit"
Cohesion: 0.32
Nodes (5): AuthController, client(), AppRequest, Public(), RateLimit()

### Community 66 - "core.test.ts"
Cohesion: 0.14
Nodes (18): allowedActions(), mine(), Known limitations accepted in Phase 3, Phase 3 — Commitment engine (2026-12-13), Deadline, DeadlineCondition, dueInstant(), isValidTimeZone() (+10 more)

### Community 67 - "auth.controller.ts"
Cohesion: 0.09
Nodes (23): AdminPermission, authTokensSchema, messageSchema, sessionListSchema, categoryListSchema, commentListSchema, commentSchema, commitmentDetailSchema (+15 more)

### Community 68 - "users.controller.ts"
Cohesion: 0.26
Nodes (3): Me, UpdateMeInput, UsersController

### Community 69 - "commitments.controller.ts"
Cohesion: 0.10
Nodes (19): assistantInputSchema, captureInputSchema, commentInputSchema, createCommitmentSchema, dependencyInputSchema, pageQuerySchema, TimelineQuery, timelineQuerySchema (+11 more)

### Community 70 - "harness.ts"
Cohesion: 0.24
Nodes (11): @nestjs/platform-express, reflect-metadata, main(), AppModule, configureApp(), loadConfig(), bootstrap(), MailSummary (+3 more)

### Community 71 - "commitment-form.tsx"
Cohesion: 0.11
Nodes (23): EditCommitment(), NewCommitment(), parseDraft(), SOURCES, NewContact(), CommitmentForm(), deadline(), ContactPicker() (+15 more)

### Community 76 - "notifications/push.ts"
Cohesion: 0.23
Nodes (6): b64url(), jwt(), ProviderPushSender, PushMessage, PushResult, PushSender

### Community 79 - "NotificationsService"
Cohesion: 0.25
Nodes (3): NotificationsService, tick(), tick_()

### Community 80 - "Capture"
Cohesion: 0.22
Nodes (10): Capture(), pickImage(), readImage(), Source, SuggestionCard(), refreshUsage(), useAiUsage(), useAssistant() (+2 more)

### Community 81 - "ref_zod"
Cohesion: 0.22
Nodes (7): Plan, PlanLimits, PLANS, limitsSchema, PLANS_FOR_SALE, subscriptionStatusSchema, usageSchema

### Community 83 - "AiService"
Cohesion: 0.13
Nodes (8): AiUsage, AssistantInput, CaptureInput, CaptureJob, AiController, AiService, toDto(), unavailable()

### Community 84 - "core/tsconfig.json"
Cohesion: 0.20
Nodes (8): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include

### Community 85 - "compilerOptions"
Cohesion: 0.25
Nodes (8): compilerOptions, declaration, jsx, lib, module, moduleResolution, noEmit, types

### Community 86 - "backend/tsconfig.json"
Cohesion: 0.29
Nodes (4): extends, include, extends, include

### Community 87 - "compilerOptions"
Cohesion: 0.29
Nodes (7): compilerOptions, emitDecoratorMetadata, experimentalDecorators, outDir, rootDir, strictPropertyInitialization, types

### Community 88 - "backend/tsconfig.build.json"
Cohesion: 0.33
Nodes (5): compilerOptions, declaration, rootDir, extends, include

### Community 89 - "COMMIT — Environment & external requirements"
Cohesion: 0.40
Nodes (4): Backend, COMMIT — Environment & external requirements, External accounts the owner must provide (blocking items), Mobile (public by nature — never secrets)

## Knowledge Gaps
- **3 isolated node(s):** `expo/tsconfig.base`, `RFC-6238`, `redis`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 534 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react-dom` connect `pages.tsx` to `admin/package.json`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `RFC-6238`, `redis` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `pages.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10714285714285714 - nodes in this community are weakly interconnected._
- **Why does `AuthContext` connect `AuthContext` to `AuthContext`, `ContactsController`, `auth.service.ts`, `commitment.ts`, `ai.service.ts`, `commitments.controller.ts`, `http.ts`, `users.controller.ts`, `billing.controller.ts`, `EvidenceController`, `support.service.ts`, `AiService`, `CurrentAuth`, `auth.controller.ts`, `sharing.ts`, `NotificationsController`, `RateLimit`?**
  _High betweenness centrality (0.042) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1310344827586207 - nodes in this community are weakly interconnected._
- **Why does `CurrentAuth` connect `AuthContext` to `ContactsController`, `ai.service.ts`, `commitment.ts`, `users.controller.ts`, `commitments.controller.ts`, `http.ts`, `billing.controller.ts`, `AuthContext`, `EvidenceController`, `support.service.ts`, `AiService`, `CurrentAuth`, `auth.controller.ts`, `sharing.ts`, `NotificationsController`, `RateLimit`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `env` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._