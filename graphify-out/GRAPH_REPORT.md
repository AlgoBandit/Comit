# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 179 files · ~91,606 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonl 1)

## Summary
- 1903 nodes · 5298 edges · 99 communities (76 shown, 23 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 191 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `849ff8f9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ai.service.ts
- pages.tsx
- CommitmentsService
- env
- compilerOptions
- backend/package.json
- deadline.ts
- package.json
- postgres
- queries.ts
- Endpoints
- core/package.json
- dependencies
- COMMIT — Architecture (Phase 0, for review)
- Tables
- PrivacyController
- scripts
- admin/package.json
- .prettierrc.json
- CLAUDE.md
- index.ts
- T
- mobile/package.json
- expo
- CurrentAuth
- app.module.ts
- README.md
- mobile/tsconfig.json
- AGENTS.md
- 6. Key data flows
- COMMIT — Plans & entitlement matrix (Phase 0, for review)
- openapi.ts
- privacy.test.ts
- billing.service.ts
- ai.ts
- commitment.ts
- dependencies
- api
- eval-extraction.mjs
- lifecycle.ts
- app.module.ts
- scripts
- updates
- redis
- SharingService
- (tabs)/index.tsx
- billing.test.ts
- revenuecat.ts
- AdminController
- admin.controller.ts
- admin.test.ts
- ApiError
- session.ts
- admin.guard.ts
- ui.tsx
- PrismaService
- auth.controller.ts
- commitments.service.ts
- sharing.ts
- NotificationsController
- env.ts
- profile.tsx
- RateLimit
- AuthContext
- ContactsController
- COMMIT — Threat model
- COMMIT — Privacy and data flow
- expo-share-intent
- commitment/new.tsx
- privacy.ts
- capture.tsx
- .sweepRetention
- COMMIT — Security policy
- AuthContext
- EvidenceController
- sharing.test.ts
- PrivacyService
- nodemailer
- RateLimitGuard
- expo-dev-client@~58.0.23
- @tanstack/react-query@^5.108.7
- expo-constants
- AiService
- core/tsconfig.json
- compilerOptions
- backend/tsconfig.json
- compilerOptions
- backend/tsconfig.build.json
- COMMIT — Environment & external requirements
- @aws-sdk/s3-request-presigner
- expo@~58.1.3
- zod@^4.6.7
- expo-document-picker
- expo-localization
- (tabs)/_layout.tsx
- expo-secure-store
- @prisma/client
- react-native-screens@~4.31.0

## God Nodes (most connected - your core abstractions)
1. `ApiError` - 80 edges
2. `AuthContext` - 77 edges
3. `T()` - 76 edges
4. `CurrentAuth` - 72 edges
5. `ErrorMessage()` - 65 edges
6. `Button()` - 60 edges
7. `Screen()` - 53 edges
8. `PrismaService` - 39 edges
9. `Field()` - 39 edges
10. `CommitmentsService` - 37 edges

## Surprising Connections (you probably didn't know these)
- `4. Technology decisions` --references--> `AiProvider`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/ai/ai.provider.ts
- `Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5)` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set)` --references--> `checkSuggestion()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/validation/ai.ts
- `Phase 3 — Commitment engine (2026-12-13)` --references--> `currencyDigits()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/money.ts
- `Phase 4 — AI & capture (2026-12-13)` --references--> `checkSuggestion()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/validation/ai.ts

## Import Cycles
- 2-file cycle: `apps/admin/src/App.tsx -> apps/admin/src/pages.tsx -> apps/admin/src/App.tsx`

## Communities (99 total, 23 thin omitted)

### Community 0 - "ai.service.ts"
Cohesion: 0.12
Nodes (19): Evidence, bullmq, ioredis, CAPTURE_QUEUE, queueConnection(), aiPeriod(), limitsOf(), Config (+11 more)

### Community 1 - "pages.tsx"
Cohesion: 0.11
Nodes (35): adminApi(), AdminApiError, setCsrf(), App(), Link(), Login(), submit(), Me (+27 more)

### Community 2 - "CommitmentsService"
Cohesion: 0.11
Nodes (16): CommitmentAction, CommitmentDetail, CommitmentEvent, CreateCommitment, PartyRef, UpdateCommitment, checkVersion(), CommitmentsService (+8 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.17
Nodes (12): compilerOptions, declaration, esModuleInterop, isolatedModules, module, moduleResolution, noImplicitOverride, noUncheckedIndexedAccess (+4 more)

### Community 5 - "backend/package.json"
Cohesion: 0.12
Nodes (21): @nestjs/testing, prisma, @swc/core, @types/express, @types/nodemailer, @types/supertest, @types/yazl, devDependencies (+13 more)

### Community 6 - "deadline.ts"
Cohesion: 0.05
Nodes (40): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Known limitations accepted in Phase 3, Known limitations accepted in Phase 4, Known limitations accepted in Phase 5, Known limitations accepted in Phase 6 (+32 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.06
Nodes (33): image, ports, volumes, POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries (+25 more)

### Community 9 - "queries.ts"
Cohesion: 0.08
Nodes (53): Comments(), CommitmentScreen(), run(), CONFIRM, Dependencies(), EvidenceSection(), add(), open() (+45 more)

### Community 10 - "Endpoints"
Cohesion: 0.12
Nodes (16): Admin — ✅ implemented in Phase 7 (separate identity store, MFA, one permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), COMMIT — API design (Phase 0, for review), Conventions, Endpoints, Evidence — ✅ implemented in Phase 5, Health, Meta (+8 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "dependencies"
Cohesion: 0.09
Nodes (23): @aws-sdk/client-s3, @aws-sdk/lib-storage, openai, pino, rxjs, yazl, dependencies, argon2@^0.45.3 (+15 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.14
Nodes (10): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 5. Backend modules (NestJS), 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0) (+2 more)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 16 - "scripts"
Cohesion: 0.18
Nodes (11): scripts, admin:create-owner, build, db:migrate, db:migrate:dev, eval, prisma:generate, start (+3 more)

### Community 17 - "admin/package.json"
Cohesion: 0.06
Nodes (38): dependencies, @commit/core@*, react@19.3.0, react-dom@19.3.0, @tanstack/react-query@^5.108.7, devDependencies, @types/react@~19.3.0, @types/react-dom@~19.3.0 (+30 more)

### Community 20 - "index.ts"
Cohesion: 0.12
Nodes (36): EditCommitment(), Inbox(), confirm(), Privacy(), download(), Ticket(), Support(), Timeline() (+28 more)

### Community 21 - "T"
Cohesion: 0.18
Nodes (30): CheckEmail(), ForgotPassword(), FIELDS, Input, Login(), FIELDS, Input, Register() (+22 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.14
Nodes (15): expo-text-extractor@^2.0.0, @react-native-community/datetimepicker@9.2.1, zustand@^5.1.0, devDependencies, @types/react@~19.3.0, typescript@~6.0.3, @types/react, typescript (+7 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (25): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, typedRoutes (+17 more)

### Community 24 - "CurrentAuth"
Cohesion: 0.14
Nodes (6): commentInputSchema, dependencyInputSchema, transitionSchema, CommitmentsController, OverviewController, CurrentAuth

### Community 25 - "app.module.ts"
Cohesion: 0.10
Nodes (21): Extraction, extractionSchema, @nestjs/core, nestjs-pino, @nestjs/platform-express, reflect-metadata, main(), AI_PROVIDER (+13 more)

### Community 26 - "README.md"
Cohesion: 0.36
Nodes (3): COMMIT — Never lose a promise., Documentation, Local development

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

### Community 31 - "openapi.ts"
Cohesion: 0.08
Nodes (32): ADMIN_ROLES, adminLoginSchema, adminPassword, AdminPermission, adminReplySchema, adminSetupSchema, adminTicketUpdateSchema, adminUpdateSchema (+24 more)

### Community 32 - "privacy.test.ts"
Cohesion: 0.13
Nodes (17): ADMIN_PERMISSIONS, supertest, supertest@^7.3.2, Body, Session, app, http, inbox() (+9 more)

### Community 33 - "billing.service.ts"
Cohesion: 0.08
Nodes (27): Plan, PLAN_LIMITS, PlanLimits, PLANS, limitsSchema, PLANS_FOR_SALE, SubscriptionStatus, subscriptionStatusSchema (+19 more)

### Community 34 - "ai.ts"
Cohesion: 0.11
Nodes (19): Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set), Extraction evaluation, isValidCurrency(), Money, aiUsageSchema, assistantInputSchema, assistantReplySchema, CAPTURE_SOURCES (+11 more)

### Community 35 - "commitment.ts"
Cohesion: 0.06
Nodes (28): amountSchema, Category, categorySchema, Comment, commentSchema, COMMITMENT_ACTIONS, commitmentRefSchema, commitmentSchema (+20 more)

### Community 36 - "dependencies"
Cohesion: 0.10
Nodes (20): dependencies, @commit/core@*, expo-crypto@~58.0.9, expo-image-picker@~58.0.10, expo-linking@~58.0.17, expo-router@~58.1.0, expo-status-bar@~58.0.6, @hookform/resolvers@^7.0.15 (+12 more)

### Community 37 - "api"
Cohesion: 0.09
Nodes (23): ChatMessage, Body, capture(), finished(), script, standIn, used(), user() (+15 more)

### Community 38 - "eval-extraction.mjs"
Cohesion: 0.20
Nodes (4): cases, matches(), provider, samePerson()

### Community 39 - "lifecycle.ts"
Cohesion: 0.14
Nodes (14): allowedActions(), mine(), AGREEMENT_STATES, AgreementState, applyTransition(), CommitmentState, FULFILLMENT_STATES, FulfillmentState (+6 more)

### Community 40 - "app.module.ts"
Cohesion: 0.10
Nodes (24): commitmentListQuerySchema, @nestjs/common, AI_BURST, Id, contactCommitmentsQuery, DEFAULT_RULE, AllExceptionsFilter, IS_PUBLIC (+16 more)

### Community 41 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, ios, start, test, typecheck

### Community 43 - "updates"
Cohesion: 0.18
Nodes (10): minor-and-patch, update-types, interval, updates, directory, groups, open-pull-requests-limit, package-ecosystem (+2 more)

### Community 45 - "SharingService"
Cohesion: 0.21
Nodes (5): deadlineOf(), displayName(), syncReminders(), SharingService, status()

### Community 46 - "(tabs)/index.tsx"
Cohesion: 0.22
Nodes (12): ContactScreen(), Bell(), Dashboard(), Home(), CommitmentRow(), counterpart(), others(), partyName() (+4 more)

### Community 47 - "billing.test.ts"
Cohesion: 0.24
Nodes (9): RcSubscriber, Body, iso(), revenueCat, state, subscriber(), user(), webhook() (+1 more)

### Community 48 - "revenuecat.ts"
Cohesion: 0.18
Nodes (9): d(), date, ENTITLEMENT_PLANS, fromSubscriber(), HttpRevenueCat, REVENUECAT, revenueCatFrom(), subscriberSchema (+1 more)

### Community 49 - "AdminController"
Cohesion: 0.06
Nodes (22): AdminRole, CreateTicket, SupportTicket, SupportTicketDetail, AdminContext, AdminAuthController, AdminController, me() (+14 more)

### Community 50 - "admin.controller.ts"
Cohesion: 0.11
Nodes (19): adminInviteSchema, AdminLogin, AdminSetup, ADMIN_IDLE_MS, ADMIN_SESSION_MS, AuditEntry, auditQuery, cursor (+11 more)

### Community 51 - "admin.test.ts"
Cohesion: 0.30
Nodes (11): RFC-6238, base32(), currentStep(), fromBase32(), newTotpSecret(), open(), otpauthUrl(), seal() (+3 more)

### Community 52 - "ApiError"
Cohesion: 0.23
Nodes (3): notFound(), ApiError, notFound()

### Community 53 - "session.ts"
Cohesion: 0.11
Nodes (22): header, RootLayout(), RootNavigator(), num(), planOfPackage(), Plans(), UsageCard(), ensurePurchases() (+14 more)

### Community 54 - "admin.guard.ts"
Cohesion: 0.17
Nodes (4): AdminAuthService, readCookie(), same(), hashToken()

### Community 55 - "ui.tsx"
Cohesion: 0.22
Nodes (20): unstable_settings, Message, Commitments(), DIRECTIONS, STATUSES, People(), CONDITION_COLOR, AddButton() (+12 more)

### Community 56 - "PrismaService"
Cohesion: 0.11
Nodes (8): argon2, HealthController, ACCESS_TTL_MS, LOGIN_MAX_FAILURES, TOKEN_TTL_MS, Tx, PrismaService, RedisService

### Community 57 - "auth.controller.ts"
Cohesion: 0.15
Nodes (17): authTokensSchema, emailSchema, LoginInput, loginSchema, messageSchema, passwordResetConfirmSchema, passwordResetRequestSchema, passwordSchema (+9 more)

### Community 58 - "commitments.service.ts"
Cohesion: 0.09
Nodes (27): Commitments — ✅ implemented in Phase 3 (shared access added in Phase 5), deadlineCondition(), sumByCurrency(), CommitmentListQuery, Dashboard, DeadlineInput, Party, TimelineQuery (+19 more)

### Community 59 - "sharing.ts"
Cohesion: 0.07
Nodes (29): ACCESS_LEVELS, AccessLevel, AppNotification, CreatedEvidence, createdEvidenceSchema, CreatedInvitation, createdInvitationSchema, createEvidenceSchema (+21 more)

### Community 60 - "NotificationsController"
Cohesion: 0.11
Nodes (3): NotificationPreferences, RegisterDevice, NotificationsController

### Community 61 - "env.ts"
Cohesion: 0.32
Nodes (3): unplugin-swc, unplugin-swc@^2.0.0, testEnv

### Community 62 - "profile.tsx"
Cohesion: 0.24
Nodes (15): Onboarding(), NotificationSettings(), PlanButton(), Profile(), ProfileForm(), ALL_ZONES, DateFormat, DateFormatPicker() (+7 more)

### Community 63 - "RateLimit"
Cohesion: 0.06
Nodes (17): AuthTokens, AuthController, client(), AuthService, canCancelDeletion(), hashPassword(), invalidRefresh(), isUniqueViolation() (+9 more)

### Community 66 - "COMMIT — Threat model"
Cohesion: 0.33
Nodes (6): Assets, COMMIT — Threat model, Phase 8 review against the code (2026-12-13), Security findings register, Threats and mitigations (STRIDE), Trust boundaries

### Community 67 - "COMMIT — Privacy and data flow"
Cohesion: 0.40
Nodes (5): COMMIT — Privacy and data flow, Data flow, User rights in the app, What we store, Who else receives data (subprocessors)

### Community 69 - "commitment/new.tsx"
Cohesion: 0.33
Nodes (6): NewCommitment(), parseDraft(), SOURCES, Draft, Suggestion, suggestionSchema

### Community 70 - "privacy.ts"
Cohesion: 0.25
Nodes (6): DataExport, dataExportSchema, deleteAccountSchema, DELETION_GRACE_DAYS, EXPORT_TTL_HOURS, dto()

### Community 71 - "capture.tsx"
Cohesion: 0.17
Nodes (13): Capture(), pickImage(), readImage(), Source, SuggestionCard(), totals(), formatMoney(), refreshUsage() (+5 more)

### Community 73 - "COMMIT — Security policy"
Cohesion: 0.50
Nodes (4): Before every release, COMMIT — Security policy, Reporting a vulnerability, Rules the code follows

### Community 76 - "sharing.test.ts"
Cohesion: 0.11
Nodes (13): NotificationsService, REMINDER_TEXT, b64url(), jwt(), ProviderPushSender, PUSH_SENDER, PushMessage, PushResult (+5 more)

### Community 77 - "PrivacyService"
Cohesion: 0.07
Nodes (10): RevenueCatClient, Storage, collect(), jsonSafe(), PrivacyService, safeName(), main(), connection() (+2 more)

### Community 78 - "nodemailer"
Cohesion: 0.20
Nodes (6): nodemailer, pino-http, @prisma/adapter-pg, nodemailer@^10.6.6, pino-http@^11.0.0, @prisma/adapter-pg@^7.10.1

### Community 83 - "AiService"
Cohesion: 0.11
Nodes (9): AiUsage, AssistantInput, CaptureInput, CaptureJob, AiController, AssistantTool, AiService, toDto() (+1 more)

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

### Community 97 - "(tabs)/_layout.tsx"
Cohesion: 0.20
Nodes (12): expo-notifications@~58.1.11, @expo/vector-icons@^15.0.2, Icon, TABS, TabsLayout(), commitmentOf(), usePush(), registerDevice() (+4 more)

## Knowledge Gaps
- **3 isolated node(s):** `expo/tsconfig.base`, `redis`, `RFC-6238`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 569 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PrivacyService` connect `PrivacyService` to `ai.service.ts`, `privacy.test.ts`, `privacy.ts`, `app.module.ts`, `.sweepRetention`, `sharing.test.ts`, `PrivacyController`, `ApiError`, `PrismaService`, `app.module.ts`, `RateLimit`?**
  _High betweenness centrality (0.047) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `redis`, `RFC-6238` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ai.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12317073170731707 - nodes in this community are weakly interconnected._
- **Why does `AuthContext` connect `AuthContext` to `ContactsController`, `deadline.ts`, `app.module.ts`, `.job`, `EvidenceController`, `AuthContext`, `COMMIT — Architecture (Phase 0, for review)`, `PrivacyController`, `AdminController`, `AiService`, `PrismaService`, `auth.controller.ts`, `NotificationsController`, `CurrentAuth`, `RateLimit`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `pages.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11285846438482887 - nodes in this community are weakly interconnected._
- **Why does `ApiError` connect `ApiError` to `ai.service.ts`, `billing.service.ts`, `CommitmentsService`, `ContactsController`, `privacy.ts`, `app.module.ts`, `sharing.test.ts`, `COMMIT — Architecture (Phase 0, for review)`, `SharingService`, `RateLimitGuard`, `AdminController`, `admin.controller.ts`, `AiService`, `admin.guard.ts`, `PrismaService`, `commitments.service.ts`, `NotificationsController`, `RateLimit`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Should `CommitmentsService` be split into smaller, more focused modules?**
  _Cohesion score 0.1140819964349376 - nodes in this community are weakly interconnected._