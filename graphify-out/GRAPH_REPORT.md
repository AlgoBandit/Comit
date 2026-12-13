# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 104 files · ~40,578 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 2, .toml 1)

## Summary
- 994 nodes · 2476 edges · 45 communities (41 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 54 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `397819a6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- openapi.ts
- auth.service.ts
- env
- compilerOptions
- http.ts
- COMMIT — Implementation status & roadmap
- package.json
- postgres
- devDependencies
- Endpoints
- core/package.json
- backend/package.json
- COMMIT — Architecture (Phase 0, for review)
- Tables
- commitments.service.ts
- scripts
- api-client.ts
- .prettierrc.json
- CLAUDE.md
- [id]/index.tsx
- ErrorMessage
- mobile/package.json
- expo
- AuthContext
- ui.tsx
- README.md
- mobile/tsconfig.json
- AGENTS.md
- 6. Key data flows
- COMMIT — Plans & entitlement matrix (Phase 0, for review)
- COMMIT — Threat model (Phase 0, design-level)
- COMMIT — Environment & external requirements
- plans.ts
- queries.ts
- commitment.ts
- T
- harness.ts
- index.ts
- lifecycle.ts
- openapi.test.ts
- user.ts
- env.ts
- app
- redis

## God Nodes (most connected - your core abstractions)
1. `T()` - 52 edges
2. `ErrorMessage()` - 40 edges
3. `Screen()` - 35 edges
4. `Button()` - 35 edges
5. `AuthContext` - 35 edges
6. `CommitmentsService` - 31 edges
7. `CurrentAuth` - 30 edges
8. `ApiError` - 29 edges
9. `Field()` - 28 edges
10. `react-i18next` - 27 edges

## Surprising Connections (you probably didn't know these)
- `Commitments — ✅ implemented in Phase 3 (owner only; sharing is Phase 5)` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `Phase 3 — Commitment engine (2026-12-13)` --references--> `currencyDigits()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/money.ts
- `5. Backend modules (NestJS)` --references--> `AuthGuard`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/common/guards.ts
- `Phase 3 — Commitment engine (2026-12-13)` --references--> `startOfLocalDay()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/deadline.ts
- `Phase 3 — Commitment engine (2026-12-13)` --references--> `dueInstant()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/deadline.ts

## Import Cycles
- None detected.

## Communities (45 total, 4 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.14
Nodes (7): @nestjs/common, HealthController, Config, CONFIG, schema, PrismaService, RedisService

### Community 1 - "openapi.ts"
Cohesion: 0.10
Nodes (27): authTokensSchema, emailSchema, loginSchema, messageSchema, passwordResetConfirmSchema, passwordResetRequestSchema, passwordSchema, refreshSchema (+19 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.07
Nodes (21): AuthTokens, LoginInput, RegisterInput, AuthController, client(), ACCESS_TTL_MS, AuthService, hashPassword() (+13 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "http.ts"
Cohesion: 0.10
Nodes (13): 5. Backend modules (NestJS), AuthGuard, DEFAULT_RULE, RateLimitGuard, AllExceptionsFilter, AppRequest, IS_PUBLIC, isBodyParserError() (+5 more)

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.22
Nodes (9): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Limits of what the agent can verify, Phase 0 — Architecture ✅, Phase 1 — Foundation (2026-12-13), Phase 2 — Mobile foundation (2026-12-13) (+1 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.09
Nodes (22): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, image, ports (+14 more)

### Community 9 - "devDependencies"
Cohesion: 0.12
Nodes (16): @nestjs/testing, prisma, @swc/core, @types/express, @types/nodemailer, @types/supertest, devDependencies, @nestjs/testing@^12.6.3 (+8 more)

### Community 10 - "Endpoints"
Cohesion: 0.15
Nodes (13): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Capture & AI, Endpoints, Health, Meta, Notifications, People — ✅ implemented in Phase 3 (+5 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "backend/package.json"
Cohesion: 0.08
Nodes (33): argon2, ioredis, @nestjs/core, nestjs-pino, @nestjs/platform-express, nodemailer, pino, pino-http (+25 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "commitments.service.ts"
Cohesion: 0.07
Nodes (39): Commitments — ✅ implemented in Phase 3 (owner only; sharing is Phase 5), deadlineCondition(), sumByCurrency(), CommitmentAction, CommitmentDetail, CommitmentEvent, CommitmentListQuery, CreateCommitment (+31 more)

### Community 16 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:migrate, db:migrate:dev, keys, prisma:generate, start, test (+1 more)

### Community 17 - "api-client.ts"
Cohesion: 0.16
Nodes (9): ApiError, createApiClient(), parse(), refreshOnce(), request(), send(), RequestOptions, TokenStore (+1 more)

### Community 20 - "[id]/index.tsx"
Cohesion: 0.12
Nodes (35): CommitmentScreen(), run(), CONFIRM, History(), Dashboard(), totals(), Home(), Timeline() (+27 more)

### Community 21 - "ErrorMessage"
Cohesion: 0.14
Nodes (31): CheckEmail(), ForgotPassword(), FIELDS, Input, Login(), FIELDS, Input, Register() (+23 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.05
Nodes (47): dependencies, @commit/core@*, expo@~58.1.3, expo-constants@~58.0.16, expo-crypto@~58.0.9, expo-linking@~58.0.17, expo-localization@~58.0.5, expo-router@~58.1.0 (+39 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (23): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, predictiveBackGestureEnabled, typedRoutes, expo (+15 more)

### Community 24 - "AuthContext"
Cohesion: 0.08
Nodes (9): Me, CommitmentsController, OverviewController, ContactsController, notFound(), AuthContext, CurrentAuth, UsersController (+1 more)

### Community 25 - "ui.tsx"
Cohesion: 0.17
Nodes (21): unstable_settings, Screen(), Icon, TABS, NotYet(), ALL_ZONES, DateFormat, deviceTimeZone() (+13 more)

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
Cohesion: 0.40
Nodes (4): Plan, PLAN_LIMITS, PlanLimits, PLANS

### Community 34 - "queries.ts"
Cohesion: 0.09
Nodes (34): EditCommitment(), Comments(), NewCommitment(), ContactScreen(), NewContact(), CommitmentForm(), deadline(), submit() (+26 more)

### Community 35 - "commitment.ts"
Cohesion: 0.07
Nodes (33): amountSchema, CATEGORY_KEYS, categorySchema, Comment, commentInputSchema, COMMITMENT_ACTIONS, commitmentListQuerySchema, commitmentRefSchema (+25 more)

### Community 36 - "T"
Cohesion: 0.20
Nodes (22): Dependencies(), Onboarding(), Profile(), ProfileForm(), Commitments(), DIRECTIONS, STATUSES, People() (+14 more)

### Community 37 - "harness.ts"
Cohesion: 0.18
Nodes (15): supertest, act(), contact(), create(), day(), user(), api(), http (+7 more)

### Community 38 - "index.ts"
Cohesion: 0.16
Nodes (13): Known limitations accepted in Phase 3, Phase 3 — Commitment engine (2026-12-13), Deadline, DeadlineCondition, dueInstant(), isValidTimeZone(), localHour(), startOfLocalDay() (+5 more)

### Community 39 - "lifecycle.ts"
Cohesion: 0.15
Nodes (13): allowedActions(), AGREEMENT_STATES, AgreementState, applyTransition(), CommitmentState, FULFILLMENT_STATES, FulfillmentState, isActive() (+5 more)

### Community 40 - "openapi.test.ts"
Cohesion: 0.27
Nodes (9): reflect-metadata, AppModule, configureApp(), loadConfig(), bootstrap(), ROUTES, useApp(), controllerRoutes() (+1 more)

### Community 41 - "user.ts"
Cohesion: 0.17
Nodes (8): apiErrorSchema, DATE_FORMATS, meSchema, SUPPORTED_LOCALES, UpdateMeInput, updateMeSchema, USE_CASES, ZodPipe

### Community 42 - "env.ts"
Cohesion: 0.32
Nodes (3): unplugin-swc, unplugin-swc@^2.0.0, testEnv

## Knowledge Gaps
- **3 isolated node(s):** `expo/tsconfig.base`, `app`, `redis`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 341 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `@nestjs/common` connect `app.module.ts` to `openapi.ts`, `auth.service.ts`, `commitment.ts`, `http.ts`, `openapi.test.ts`, `user.ts`, `backend/package.json`, `commitments.service.ts`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `app`, `redis` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14333333333333334 - nodes in this community are weakly interconnected._
- **Why does `Phase 3 — Commitment engine (2026-12-13)` connect `index.ts` to `[id]/index.tsx`, `COMMIT — Implementation status & roadmap`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09885057471264368 - nodes in this community are weakly interconnected._
- **Why does `COMMIT — Implementation status & roadmap` connect `COMMIT — Implementation status & roadmap` to `README.md`, `index.ts`?**
  _High betweenness centrality (0.046) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06820119352088662 - nodes in this community are weakly interconnected._