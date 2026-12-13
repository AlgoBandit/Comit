# COMMIT — Environment & external requirements

Real values never go in the repo. Local: `.env` (git-ignored) from `.env.example`. Staging/prod: secrets manager.

## Backend

Phase 1 uses: `APP_ENV`, `PORT`, `DATABASE_URL`, `REDIS_URL`, `SMTP_URL`, `EMAIL_FROM`, `APP_LINK_BASE_URL`, `TRUST_PROXY`, `LOG_LEVEL` (validated at startup in `services/backend/src/config.ts`; template in `services/backend/.env.example`). The rest are planned for later phases.

| Variable                                                                                                 | Purpose                                                                                                                           |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`, `APP_ENV` (`local/test/staging/production`)                                                  | environment                                                                                                                       |
| `APP_LINK_BASE_URL`                                                                                      | prefix for links in emails (Expo Go locally: `exp://127.0.0.1:8081/--/`; `commit://` in a dev build; universal-link domain later) |
| `PORT`, `TRUST_PROXY` (proxy hops in front of the API, for client IP)                                    | HTTP                                                                                                                              |
| `DATABASE_URL`                                                                                           | Postgres (TLS required outside local)                                                                                             |
| `REDIS_URL`                                                                                              | Redis                                                                                                                             |
| `DATA_ENCRYPTION_KEY` (or `KMS_KEY_ID`)                                                                  | envelope encryption for MFA secrets, captured raw text                                                                            |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT` (local MinIO), credentials via IAM role in prod                  | storage                                                                                                                           |
| `OPENAI_API_KEY`, `AI_PROVIDER`, `AI_EXTRACTION_MODEL`, `AI_ASSISTANT_MODEL`, `AI_DAILY_SPEND_LIMIT_USD` | AI                                                                                                                                |
| `APPLE_CLIENT_IDS` (bundle ID + services ID), `GOOGLE_CLIENT_IDS` (iOS, Android, web)                    | ID-token audience checks                                                                                                          |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_PRIVATE_KEY`, `APNS_BUNDLE_ID`, `APNS_ENV`                          | iOS push                                                                                                                          |
| `FCM_SERVICE_ACCOUNT_JSON`                                                                               | Android push                                                                                                                      |
| `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_WEBHOOK_AUTH`                                                   | billing                                                                                                                           |
| `SMTP_URL`, `EMAIL_FROM`                                                                                 | transactional email over SMTP (Mailpit locally; SES/Postmark SMTP in prod)                                                        |
| `SENTRY_DSN`, `LOG_LEVEL`                                                                                | monitoring                                                                                                                        |
| `ADMIN_SESSION_SECRET`, `ADMIN_IP_ALLOWLIST` (optional)                                                  | admin                                                                                                                             |

## Mobile (public by nature — never secrets)

Phase 2 uses `EXPO_PUBLIC_API_URL` (template `apps/mobile/.env.example`; local `http://localhost:3000/api/v1`, which the iOS Simulator reaches). Planned: `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_POSTHOG_KEY`, `EXPO_PUBLIC_POSTHOG_HOST`, RevenueCat **public** SDK keys (iOS, Android), Google OAuth client IDs.

## External accounts the owner must provide (blocking items)

| Needed for                                | Account / action                                                                                                                          | Blocks                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| iOS builds, Sign in with Apple, APNs, IAP | Apple Developer Program membership; App ID, Sign in with Apple capability, APNs key, App Store Connect subscriptions, Paid Apps agreement | Phase 2 (Apple sign-in), 5, 6 |
| Android release, Play Billing             | Google Play Console account; app + subscriptions created                                                                                  | Phase 6                       |
| Google Sign-In, FCM                       | Google Cloud / Firebase project                                                                                                           | Phase 2, 5                    |
| Billing                                   | RevenueCat project linked to both stores                                                                                                  | Phase 6                       |
| AI                                        | OpenAI API org + key; ask about zero-data-retention eligibility                                                                           | Phase 4                       |
| Email                                     | SES or Postmark, verified sending domain                                                                                                  | Phase 1 (verification emails) |
| Domain + TLS                              | e.g. `api.<domain>`, `admin.<domain>`                                                                                                     | staging                       |
| Hosting                                   | cloud account (see Decision D)                                                                                                            | staging                       |
| Monitoring                                | Sentry org, PostHog (EU) project                                                                                                          | Phase 1/2                     |
| Builds                                    | Expo account (EAS) — or local Android toolchain (JDK 17 + Android SDK, currently **not installed**)                                       | Phase 2                       |
| Source control                            | GitHub repository (+ `gh` CLI, not installed)                                                                                             | Phase 1 CI                    |
| Legal                                     | Privacy policy, terms, DPIA review by a lawyer                                                                                            | launch                        |
