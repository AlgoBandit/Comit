# Graph Report - Comit  (2026-12-13)

## Corpus Check
- 115 files · ~47,781 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 8 file(s) not represented in the graph (top: (none) 3, .example 2, .jsonl 1)

## Summary
- 1133 nodes · 2875 edges · 58 communities (40 shown, 18 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 69 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `731cd75b`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- PrismaService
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
- user.ts
- .prettierrc.json
- CLAUDE.md
- commitment-form.tsx
- queries.ts
- mobile/package.json
- expo
- AuthContext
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
- @react-native-community/datetimepicker
- react-native-screens@~4.31.0
- zustand

## God Nodes (most connected - your core abstractions)
1. `T()` - 55 edges
2. `ErrorMessage()` - 44 edges
3. `AuthContext` - 40 edges
4. `Button()` - 39 edges
5. `Screen()` - 37 edges
6. `ApiError` - 35 edges
7. `CurrentAuth` - 35 edges
8. `CommitmentsService` - 33 edges
9. `Field()` - 32 edges
10. `react-i18next` - 27 edges

## Surprising Connections (you probably didn't know these)
- `Commitments — ✅ implemented in Phase 3 (owner only; sharing is Phase 5)` --references--> `deadlineCondition()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/deadline.ts
- `4. Technology decisions` --references--> `AiProvider`  [INFERRED]
  documentation/ARCHITECTURE.md → services/backend/src/ai/ai.provider.ts
- `Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set)` --references--> `checkSuggestion()`  [INFERRED]
  documentation/API_DOCUMENTATION.md → packages/core/src/validation/ai.ts
- `Phase 4 — AI & capture (2026-12-13)` --references--> `checkSuggestion()`  [INFERRED]
  documentation/IMPLEMENTATION_STATUS.md → packages/core/src/validation/ai.ts
- `Extraction evaluation` --references--> `checkSuggestion()`  [INFERRED]
  evaluation/README.md → packages/core/src/validation/ai.ts

## Import Cycles
- None detected.

## Communities (58 total, 18 thin omitted)

### Community 0 - "PrismaService"
Cohesion: 0.16
Nodes (3): RateLimitGuard, PrismaService, RedisService

### Community 1 - "openapi.ts"
Cohesion: 0.09
Nodes (22): categoryListSchema, commentInputSchema, commentListSchema, commentSchema, commitmentDetailSchema, commitmentListSchema, contactInputSchema, contactListSchema (+14 more)

### Community 2 - "auth.service.ts"
Cohesion: 0.05
Nodes (40): 5. Backend modules (NestJS), AuthTokens, authTokensSchema, emailSchema, LoginInput, loginSchema, messageSchema, passwordResetConfirmSchema (+32 more)

### Community 3 - "env"
Cohesion: 0.05
Nodes (40): env, runs-on, services, steps, timeout-minutes, DATABASE_URL, POSTGRES_DB, POSTGRES_PASSWORD (+32 more)

### Community 4 - "compilerOptions"
Cohesion: 0.05
Nodes (34): exclude, extends, compilerOptions, outDir, rootDir, types, extends, include (+26 more)

### Community 5 - "http.ts"
Cohesion: 0.13
Nodes (14): commitmentListQuerySchema, AI_BURST, Id, contactCommitmentsQuery, DEFAULT_RULE, AllExceptionsFilter, IS_PUBLIC, isBodyParserError() (+6 more)

### Community 6 - "COMMIT — Implementation status & roadmap"
Cohesion: 0.18
Nodes (11): COMMIT — Implementation status & roadmap, Decisions needed before Phase 1, Known limitations accepted in Phase 1, Known limitations accepted in Phase 2, Known limitations accepted in Phase 4, Limits of what the agent can verify, Phase 0 — Architecture ✅, Phase 1 — Foundation (2026-12-13) (+3 more)

### Community 7 - "package.json"
Cohesion: 0.08
Nodes (28): devDependencies, eslint@^10.17.0, prettier@^3.10.2, @types/node@^22.20.8, typescript@^5.9.3, typescript-eslint@^8.75.0, vitest@^5.1.2, engines (+20 more)

### Community 8 - "postgres"
Cohesion: 0.09
Nodes (22): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, image, ports (+14 more)

### Community 9 - "devDependencies"
Cohesion: 0.09
Nodes (19): @nestjs/testing, prisma, @swc/core, @types/express, @types/nodemailer, @types/supertest, unplugin-swc, devDependencies (+11 more)

### Community 10 - "Endpoints"
Cohesion: 0.15
Nodes (13): Admin (separate guard, MFA, permission per route, every call audit-logged), Auth — ✅ implemented in Phase 1 (public unless noted), Commitments — ✅ implemented in Phase 3 (owner only; sharing is Phase 5), Endpoints, Health, Meta, Notifications, People — ✅ implemented in Phase 3 (+5 more)

### Community 11 - "core/package.json"
Cohesion: 0.14
Nodes (14): dependencies, zod@^4.6.7, exports, zod, main, name, private, scripts (+6 more)

### Community 12 - "backend/package.json"
Cohesion: 0.08
Nodes (34): argon2, bullmq, ioredis, nodemailer, openai, pino, pino-http, @prisma/adapter-pg (+26 more)

### Community 13 - "COMMIT — Architecture (Phase 0, for review)"
Cohesion: 0.25
Nodes (8): 1. Repository inspection (2026-12-13), 2. System context, 3. Repository layout (as built in Phase 1), 4. Technology decisions, 7. Domain model essentials, 8. Environments, 9. What this architecture deliberately does not include (1.0), COMMIT — Architecture (Phase 0, for review)

### Community 14 - "Tables"
Cohesion: 0.15
Nodes (12): Billing & entitlements, Capture & AI, COMMIT — Database design (Phase 0, for review), Commitments, ERD (core), Identity, Integrity rules, People (+4 more)

### Community 15 - "commitments.service.ts"
Cohesion: 0.05
Nodes (48): allowedActions(), Deadline, applyTransition(), isActive(), CaptureJob, CommitmentAction, CommitmentDetail, CommitmentEvent (+40 more)

### Community 16 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:migrate, db:migrate:dev, eval, prisma:generate, start, start:worker (+2 more)

### Community 17 - "user.ts"
Cohesion: 0.08
Nodes (18): ApiError, createApiClient(), parse(), refreshOnce(), request(), send(), RequestOptions, TokenStore (+10 more)

### Community 20 - "commitment-form.tsx"
Cohesion: 0.07
Nodes (54): NewCommitment(), parseDraft(), SOURCES, Dashboard(), totals(), Home(), Timeline(), dayOf() (+46 more)

### Community 21 - "queries.ts"
Cohesion: 0.06
Nodes (108): CheckEmail(), ForgotPassword(), unstable_settings, FIELDS, Input, Login(), FIELDS, Input (+100 more)

### Community 22 - "mobile/package.json"
Cohesion: 0.20
Nodes (11): @expo/vector-icons@^15.0.2, devDependencies, @types/react@~19.3.0, typescript@~6.0.3, typescript, main, name, private (+3 more)

### Community 23 - "expo"
Cohesion: 0.08
Nodes (25): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, package, predictiveBackGestureEnabled, typedRoutes (+17 more)

### Community 24 - "AuthContext"
Cohesion: 0.07
Nodes (7): AiController, CommitmentsController, OverviewController, ContactsController, notFound(), AuthContext, CurrentAuth

### Community 25 - "ai.service.ts"
Cohesion: 0.12
Nodes (12): AssistantInput, CaptureInput, Extraction, AI_PROVIDER, AiProvider, AssistantTool, ChatMessage, createAiProvider() (+4 more)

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

### Community 34 - "ai.ts"
Cohesion: 0.11
Nodes (18): Capture & AI — ✅ implemented in Phase 4 (real extraction unverified until an OpenAI key is set), Extraction evaluation, AiUsage, aiUsageSchema, assistantInputSchema, assistantReplySchema, CAPTURE_SOURCES, CAPTURE_STATUSES (+10 more)

### Community 35 - "commitment.ts"
Cohesion: 0.07
Nodes (25): amountSchema, Category, categorySchema, Comment, COMMITMENT_ACTIONS, commitmentRefSchema, commitmentSchema, Contact (+17 more)

### Community 36 - "dependencies"
Cohesion: 0.15
Nodes (13): dependencies, expo-router@~58.1.0, expo-text-extractor@^2.0.0, @hookform/resolvers@^7.0.15, i18next@^27.2.12, react@19.3.0, react-hook-form@^7.93.0, react-i18next@^18.0.3 (+5 more)

### Community 37 - "harness.ts"
Cohesion: 0.10
Nodes (30): supertest, configureApp(), loadConfig(), bootstrap(), main(), Body, capture(), finished() (+22 more)

### Community 38 - "eval-extraction.mjs"
Cohesion: 0.20
Nodes (4): cases, matches(), provider, samePerson()

### Community 39 - "lifecycle.ts"
Cohesion: 0.18
Nodes (10): AGREEMENT_STATES, AgreementState, CommitmentState, FULFILLMENT_STATES, FulfillmentState, Rule, RULES, TRANSITION_ACTIONS (+2 more)

### Community 40 - "app.module.ts"
Cohesion: 0.24
Nodes (10): @nestjs/common, @nestjs/core, nestjs-pino, @nestjs/platform-express, reflect-metadata, AppModule, Config, CONFIG (+2 more)

### Community 41 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, ios, start, test, typecheck

## Knowledge Gaps
- **3 isolated node(s):** `expo/tsconfig.base`, `app`, `redis`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 384 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `COMMIT — Implementation status & roadmap` connect `COMMIT — Implementation status & roadmap` to `README.md`, `commitment-form.tsx`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `app`, `redis` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `openapi.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09090909090909091 - nodes in this community are weakly interconnected._
- **Why does `Phase 3 — Commitment engine (2026-12-13)` connect `commitment-form.tsx` to `COMMIT — Implementation status & roadmap`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `auth.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05095839177185601 - nodes in this community are weakly interconnected._
- **Why does `checkSuggestion()` connect `ai.ts` to `eval-extraction.mjs`, `COMMIT — Implementation status & roadmap`, `commitments.service.ts`, `commitment-form.tsx`, `ai.service.ts`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Should `env` be split into smaller, more focused modules?**
  _Cohesion score 0.04878048780487805 - nodes in this community are weakly interconnected._