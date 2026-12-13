# COMMIT — Implementation status & roadmap

Last updated: 2026-12-13. **Honest status: Phase 1 (backend foundation + email/password auth) implemented and tested locally. CI is written but has never run on GitHub (no remote yet). No mobile app, no commitments, no AI, no billing yet.**

Legend: ⬜ not started · 🟨 in progress · 🟦 implemented, not fully tested · ✅ implemented and tested · ⛔ blocked (missing credential/approval)

## Decisions needed before Phase 1

| ID  | Decision                                                         | Recommendation                                       |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------- |
| A   | Auth                                                             | ✅ **Decided 2026-12-13: in-house**                  |
| B   | OCR                                                              | ✅ **Decided: on-device, server fallback for Plus+** |
| C   | Business plan billing channel                                    | Web/Stripe only, after App Store/Play policy review  |
| D   | Hosting                                                          | ✅ **Decided: AWS eu-central-1**                     |
| E   | Assistant on Free plan                                           | Yes, counts against 20 AI ops                        |
| F   | Family members get personal Premium                              | ✅ **Decided: yes**                                  |
| G   | Annual prices                                                    | Owner to provide                                     |
| H   | Malware scanning for uploads (ClamAV in worker vs cloud scanner) | ClamAV container in worker                           |

## Phase 0 — Architecture ✅

- ✅ Repository + environment inspection (`ARCHITECTURE.md §1`)
- ✅ Architecture, system & data-flow diagrams (`ARCHITECTURE.md`)
- ✅ Database design + ERD (`DATABASE_SCHEMA.md`)
- ✅ API contract summary (`API_DOCUMENTATION.md`)
- ✅ Plans & entitlement matrix (`ENTITLEMENT_MATRIX.md`)
- ✅ Threat model (`THREAT_MODEL.md`)
- ✅ Environment & external requirements (`ENVIRONMENT_VARIABLES.md`)
- 🟨 Owner decisions: A, B, D, F made; C, E, G, H open (none block Phase 1)

## Phase 1 — Foundation (2026-12-13)

| Item                                                                                                                                                                                              | Status | Evidence                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| git repo, npm workspaces, TS strict (+ `noUncheckedIndexedAccess`), ESLint, Prettier                                                                                                              | ✅     | `npm run lint`, `npm run format:check` clean                                                                                                       |
| `packages/core`: lifecycle state machine, deadline condition (time zones, DST), money per currency, plan limits, auth Zod schemas                                                                 | ✅     | 13 unit tests pass                                                                                                                                 |
| Docker compose: Postgres 17, Redis 7, Mailpit                                                                                                                                                     | ✅     | ports 54329 / 63799 / 1025 / 8025                                                                                                                  |
| Prisma 7 schema + migration `init_identity`: users, auth_identities, sessions, email_tokens, user_profiles, user_preferences, audit_logs, with CHECK constraints                                  | ✅     | applied to dev + test DBs                                                                                                                          |
| NestJS 12 skeleton: env validation, deny-by-default auth guard, Redis rate limiting, one error format, request IDs, pino JSON logs with credential redaction, 100 KB body limit, health endpoints | ✅     | integration tests                                                                                                                                  |
| Auth: register, email verification, resend, login, refresh rotation + reuse detection, logout, sessions list/revoke, password reset, failed-login lockout, audit log                              | ✅     | 15 integration tests against real Postgres, Redis and SMTP (Mailpit), no mocks. Mutation check: disabling the revocation check makes 4 tests fail. |
| Compiled server starts and serves requests                                                                                                                                                        | ✅     | `npm run build && npm start`, manual curl                                                                                                          |
| GitHub Actions CI: npm ci, audit, gitleaks, format, lint, typecheck, tests, build                                                                                                                 | 🟦     | same steps pass locally; **never run on GitHub**                                                                                                   |
| `npm audit`                                                                                                                                                                                       | ✅     | 0 vulnerabilities, after pinning `effect` 3.22.6 (Prisma CLI dependency had a high-severity ReDoS)                                                 |
| OpenAPI document + generated API client                                                                                                                                                           | ⬜     | moved to Phase 2 (`nestjs-zod` does not support NestJS 12 yet)                                                                                     |
| Apple / Google sign-in                                                                                                                                                                            | ⛔     | Phase 2; needs Apple Developer + Google Cloud accounts                                                                                             |
| MFA for users                                                                                                                                                                                     | ⬜     | later; admin MFA in Phase 7                                                                                                                        |
| Production email provider                                                                                                                                                                         | ⛔     | needs SES/Postmark account + domain; local uses Mailpit                                                                                            |

### Known limitations accepted in Phase 1

- Emails are sent without retries (logged on failure; user can resend). Moves to the worker queue in Phase 5.
- Refresh reuse detection remembers only the previous token.
- Rate limiting is per IP; `TRUST_PROXY` must match the real number of proxies in production or every client shares one IP.

## Roadmap (milestone COMMIT 1.0 = individuals on Free/Plus/Premium)

| Phase                     | Scope                                                                                                                                                                                                                                                                                                                                               | Exit criteria                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1 Foundation              | git + monorepo, TS strict, lint/format, `packages/validation`, `packages/domain` (lifecycle, deadline, money, plans + unit tests), Prisma schema + migrations, Docker compose (Postgres, Redis, MinIO, Mailpit), NestJS skeleton, error filter, logging, request IDs, auth (email + verify + login + refresh + reset + sessions), GitHub Actions CI | Auth integration tests pass against real Postgres; CI green                   |
| 2 Mobile foundation       | Expo dev build, design tokens, i18n, navigation (5 tabs + quick capture), onboarding, auth screens, secure storage, profile/preferences, Home shell wired to real API; Apple/Google sign-in                                                                                                                                                         | Runs on iOS simulator + Android emulator against local API                    |
| 3 Commitment engine       | commitments, participants, categories, contacts, transitions, events, dependencies, evidence upload, comments, search, timeline, Home dashboard queries                                                                                                                                                                                             | IDOR suite + lifecycle tests pass                                             |
| 4 AI & capture            | provider interface, extraction prompt + schema, evaluation dataset (synthetic, `/evaluation`), capture jobs, share extension/intent, on-device OCR, review UI, usage metering, assistant (read-only tools)                                                                                                                                          | Eval precision/recall reported in `AI_EVALUATION.md`; AI isolation tests pass |
| 5 Sharing & notifications | invitations, shared permissions, APNs/FCM, reminder scheduler, preferences                                                                                                                                                                                                                                                                          | Two real test accounts complete shared flow; reminder DST tests               |
| 6 Subscriptions           | RevenueCat, webhooks, entitlement engine, limits, pricing/paywall, restore                                                                                                                                                                                                                                                                          | Sandbox purchase/renew/cancel/refund/expire scenarios pass                    |
| 7 Admin CRM               | admin auth + MFA, roles, dashboard (real metrics or "Data unavailable"), users, subscriptions, AI, system, audit, support                                                                                                                                                                                                                           | Admin authz + XSS/CSRF tests                                                  |
| 8 Security & compliance   | full review, findings register closed for critical/high, privacy docs, retention, export, deletion                                                                                                                                                                                                                                                  | Findings register                                                             |
| 9 Production readiness    | E2E, device testing, perf, backup restore drill, store prep, release checklist                                                                                                                                                                                                                                                                      | `RELEASE_CHECKLIST.md` all verified                                           |
| Later                     | Family, Business, voice, email/calendar integrations, light theme                                                                                                                                                                                                                                                                                   | Each passes own test plan before being sold                                   |

## Limits of what the agent can verify

Real-device testing, App Store/Play submission, real purchases in store sandboxes, and push delivery to physical devices need the owner's accounts and hardware. These will be reported as "implemented, not verified" until done with evidence.
