# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 83 files · ~23,999 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 3, .example 2, .toml 1)

## Summary
- 721 nodes · 1439 edges · 37 communities (31 shown, 6 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `139c0189`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.module.ts
- auth.controller.ts
- auth.service.ts
- env
- compilerOptions
- AuthController
- COMMIT — Implementation status & roadmap
- package.json
- postgres
- devDependencies
- Endpoints
- core/package.json
- dependencies
- COMMIT — Architecture (Phase 0, for review)
- Tables
- backend/package.json
- scripts
- api-client.ts
- .prettierrc.json
- CLAUDE.md
- @commit/core@^0.0.0
- ui.tsx
- mobile/package.json
- expo
- user.ts
- not-yet.tsx
- README.md
- mobile/tsconfig.json
- AGENTS.md
- 6. Key data flows
- COMMIT — Plans & entitlement matrix (Phase 0, for review)
- COMMIT — Threat model (Phase 0, design-level)
- COMMIT — Environment & external requirements
- plans.ts
- prisma
- nodemailer
- pino-http

## God Nodes (most connected - your core abstractions)
1. `T()` - 30 edges
2. `Screen()` - 25 edges
3. `AuthService` - 23 edges
4. `react-i18next` - 22 edges
5. `Button()` - 21 edges
6. `ErrorMessage()` - 20 edges
7. `Field()` - 16 edges
8. `expo` - 14 edges
9. `AuthController` - 14 edges
10. `Public()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Commitments` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `5. Backend modules (NestJS)` --references--> `AuthGuard`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/common/guards.ts
- `Home()` --calls--> `formatDateOnly()`  [EXTRACTED]
  apps/mobile/src/app/(tabs)/index.tsx → packages/core/src/deadline.ts
- `Home()` --calls--> `localDate()`  [EXTRACTED]
  apps/mobile/src/app/(tabs)/index.tsx → packages/core/src/deadline.ts
- `Home()` --calls--> `localHour()`  [EXTRACTED]
  apps/mobile/src/app/(tabs)/index.tsx → packages/core/src/deadline.ts

## Import Cycles
- None detected.

## Communities (37 total, 6 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.06
Nodes (33): 5. Backend modules (NestJS), @nestjs/common, @nestjs/core, nestjs-pino, @nestjs/platform-express, reflect-metadata, AppModule, configureApp() (+25 more)

### Community 1 - "auth.controller.ts"
Cohesion: 0.06
Nodes (38): AGREEMENT_STATES, AgreementState, applyTransition(), CommitmentState, FULFILLMENT_STATES, FulfillmentState, isActive(), Rule (+30 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.10
Nodes (15): AuthTokens, ACCESS_TTL_MS, AuthService, hashPassword(), hashToken(), invalidRefresh(), isUniqueViolation(), LOGIN_MAX_FAILURES (+7 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "AuthController"
Cohesion: 0.18
Nodes (7): AuthController, client(), AppRequest, AuthContext, CurrentAuth, Public(), RateLimit()

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.20
Nodes (9): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Limits of what the agent can verify, Phase 0 — Architecture ✅, Phase 1 — Foundation (2026-12-13), Phase 2 — Mobile foundation (2026-12-13) (+1 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.09
Nodes (22): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, image, ports (+14 more)

### Community 9 - "devDependencies"
Cohesion: 0.13
Nodes (15): @nestjs/testing, supertest, @swc/core, @types/express, @types/nodemailer, unplugin-swc, devDependencies, @nestjs/testing@^12.6.3 (+7 more)

### Community 10 - "Endpoints"
Cohesion: 0.12
Nodes (16): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Capture & AI, COMMIT — API design (Phase 0, for review), Commitments, Conventions, Endpoints, Health (+8 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "dependencies"
Cohesion: 0.12
Nodes (16): ioredis, @prisma/adapter-pg, @prisma/client, rxjs, dependencies, ioredis@^6.1.1, @nestjs/common@^12.6.3, @nestjs/core@^12.6.3 (+8 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.22
Nodes (9): Billing & entitlements, Capture & AI, Commitments, Identity, People, Privacy, ops, admin, Reminders & notifications, Sharing & workspaces (+1 more)

### Community 15 - "backend/package.json"
Cohesion: 0.18
Nodes (10): argon2, pino, @types/supertest, argon2@^0.45.3, pino@^10.4.0, @types/supertest@^7.2.1, name, private (+2 more)

### Community 16 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:migrate, db:migrate:dev, keys, prisma:generate, start, test (+1 more)

### Community 17 - "api-client.ts"
Cohesion: 0.12
Nodes (10): ApiError, createApiClient(), parse(), refreshOnce(), request(), send(), RequestOptions, TokenStore (+2 more)

### Community 21 - "ui.tsx"
Cohesion: 0.08
Nodes (69): CheckEmail(), ForgotPassword(), unstable_settings, FIELDS, Input, Login(), FIELDS, Input (+61 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.06
Nodes (45): dependencies, @commit/core@*, expo@~58.1.3, expo-constants@~58.0.16, expo-linking@~58.0.17, expo-localization@~58.0.5, expo-router@~58.1.0, expo-secure-store@~58.0.4 (+37 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (23): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, predictiveBackGestureEnabled, typedRoutes, expo (+15 more)

### Community 24 - "user.ts"
Cohesion: 0.14
Nodes (9): apiErrorSchema, DATE_FORMATS, Me, meSchema, SUPPORTED_LOCALES, UpdateMeInput, updateMeSchema, USE_CASES (+1 more)

### Community 25 - "not-yet.tsx"
Cohesion: 0.38
Nodes (5): Screen(), Screen(), Screen(), Screen(), NotYet()

### Community 26 - "README.md"
Cohesion: 0.20
Nodes (6): COMMIT — Database design (Phase 0, for review), ERD (core), Integrity rules, COMMIT — Never lose a promise., Documentation, Local development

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
Cohesion: 0.33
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

## Knowledge Gaps
- **1 isolated node(s):** `expo/tsconfig.base`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 292 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AuthGuard` connect `app.module.ts` to `auth.service.ts`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.058823529411764705 - nodes in this community are weakly interconnected._
- **Why does `COMMIT — Architecture (Phase 0, for review)` connect `COMMIT — Architecture (Phase 0, for review)` to `app.module.ts`, `README.md`, `6. Key data flows`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Should `auth.controller.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06105457909343201 - nodes in this community are weakly interconnected._
- **Why does `5. Backend modules (NestJS)` connect `app.module.ts` to `COMMIT — Architecture (Phase 0, for review)`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09830866807610994 - nodes in this community are weakly interconnected._