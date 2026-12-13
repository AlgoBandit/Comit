# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 45 files · ~15,394 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 2, .example 1, .toml 1)

## Summary
- 485 nodes · 778 edges · 24 communities (17 shown, 7 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- app.module.ts
- auth.controller.ts
- auth.service.ts
- env
- compilerOptions
- AuthController
- README.md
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
- env.ts
- .prettierrc.json
- CLAUDE.md
- @commit/core
- ioredis
- @prisma/adapter-pg
- vitest@^5.1.2

## God Nodes (most connected - your core abstractions)
1. `AuthService` - 23 edges
2. `AuthController` - 14 edges
3. `Endpoints` - 13 edges
4. `AuthContext` - 12 edges
5. `Public()` - 12 edges
6. `compilerOptions` - 12 edges
7. `MailService` - 11 edges
8. `ApiError` - 11 edges
9. `RedisService` - 11 edges
10. `PrismaService` - 10 edges

## Surprising Connections (you probably didn't know these)
- `5. Backend modules (NestJS)` --references--> `AuthGuard`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/common/guards.ts
- `Commitments` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `bootstrap()` --calls--> `configureApp()`  [EXTRACTED]
  services/backend/src/main.ts → services/backend/src/app.module.ts
- `invalidRefresh()` --calls--> `ApiError`  [EXTRACTED]
  services/backend/src/auth/auth.service.ts → services/backend/src/common/http.ts
- `bootstrap()` --calls--> `loadConfig()`  [EXTRACTED]
  services/backend/src/main.ts → services/backend/src/config.ts

## Import Cycles
- None detected.

## Communities (24 total, 7 thin omitted)

### Community 0 - "app.module.ts"
Cohesion: 0.06
Nodes (30): 5. Backend modules (NestJS), @nestjs/common, @nestjs/core, nestjs-pino, @nestjs/platform-express, reflect-metadata, reflect-metadata@^0.2.2, AppModule (+22 more)

### Community 1 - "auth.controller.ts"
Cohesion: 0.05
Nodes (40): Commitments, Deadline, DeadlineCondition, deadlineCondition(), isValidTimeZone(), localDate(), AGREEMENT_STATES, AgreementState (+32 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.10
Nodes (16): AuthTokens, ACCESS_TTL_MS, AuthService, ClientInfo, hashPassword(), hashToken(), invalidRefresh(), isUniqueViolation() (+8 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "AuthController"
Cohesion: 0.14
Nodes (9): HealthController, UsersController, AuthController, client(), AppRequest, AuthContext, CurrentAuth, Public() (+1 more)

### Community 6 - "README.md"
Cohesion: 0.06
Nodes (25): 1. Launch scope (recommended), 2. Limits, 3. Features, 4. Enforcement rules, 5. Open product questions, COMMIT — Plans & entitlement matrix (Phase 0, for review), Backend, COMMIT — Environment & external requirements (+17 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.09
Nodes (22): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, image, ports (+14 more)

### Community 9 - "devDependencies"
Cohesion: 0.12
Nodes (15): @nestjs/testing, prisma, supertest, @types/express, @types/nodemailer, @types/supertest, unplugin-swc, devDependencies (+7 more)

### Community 10 - "Endpoints"
Cohesion: 0.13
Nodes (14): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Capture & AI, COMMIT — API design (Phase 0, for review), Conventions, Endpoints, Health, Notifications (+6 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "dependencies"
Cohesion: 0.13
Nodes (15): argon2, nodemailer, @prisma/client, rxjs, dependencies, argon2@^0.45.3, @nestjs/common@^12.6.3, @nestjs/core@^12.6.3 (+7 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.14
Nodes (14): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 6.1 AI capture (text, share sheet, screenshot), 6.2 Assistant, 6.3 Reminders, 6.4 Subscriptions (+6 more)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "backend/package.json"
Cohesion: 0.18
Nodes (10): pino, pino-http, @swc/core, pino@^10.4.0, pino-http@^11.0.0, @swc/core@^1.16.30, name, private (+2 more)

### Community 16 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:migrate, db:migrate:dev, keys, prisma:generate, start, test (+1 more)

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `COMMIT — Architecture (Phase 0, for review)` connect `COMMIT — Architecture (Phase 0, for review)` to `app.module.ts`, `README.md`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Should `app.module.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06240084611316764 - nodes in this community are weakly interconnected._
- **Why does `AuthGuard` connect `app.module.ts` to `auth.service.ts`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `auth.controller.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05254901960784314 - nodes in this community are weakly interconnected._
- **Why does `5. Backend modules (NestJS)` connect `app.module.ts` to `COMMIT — Architecture (Phase 0, for review)`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09830866807610994 - nodes in this community are weakly interconnected._
- **Should `env` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._