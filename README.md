# COMMIT — Never lose a promise.

Personal commitment management: capture, track and fulfil promises between you and other people. iOS + Android (Expo/React Native), NestJS + PostgreSQL backend, AI-assisted capture, admin web dashboard.

**Status: Phase 8: security and privacy.** Users can download all their data as a ZIP and delete their account in the app (Profile → Privacy & data; 30 days to change their mind by signing in); old data is removed on a schedule. Phase 7: a separate admin console (password + authenticator app) to look up accounts (never commitment contents), suspend, restore or delete them, and answer support requests. Earlier phases: Share a commitment by email or link, with view/comment/edit access; reminders before and after deadlines (time-zone and DST correct); an in-app inbox with push and email by preference; proof files (photo or PDF) scanned for malware before anyone can open them. AI answers need `OPENAI_API_KEY` and `OPENAI_MODEL`; real push needs APNs/FCM keys in `services/backend/.env` (without them the inbox and email still work). Run the worker with `npm run start:worker -w @commit/backend`: it handles AI capture, file scans, data exports and the one-minute tick (reminders, account purges, retention). See [documentation/IMPLEMENTATION_STATUS.md](documentation/IMPLEMENTATION_STATUS.md).

## Local development

Needs Node 22.12+ and Docker.

```bash
npm ci
docker compose -f infrastructure/local/docker-compose.yml up -d --wait
cp services/backend/.env.example services/backend/.env
npm run db:migrate -w @commit/backend
npm run build && npm start -w @commit/backend   # API on http://localhost:3000/api/v1
```

Emails (verification, password reset, invitations, notifications) land in Mailpit: http://localhost:8025. Local S3 storage (SeaweedFS) and ClamAV start with the same compose file; ClamAV needs 1–2 minutes on first start to load its signatures.

Worker (AI capture, file scans, reminders and notification delivery; AI needs `OPENAI_API_KEY` and `OPENAI_MODEL`):

```bash
npm run start:worker -w @commit/backend
```

Mobile app: since Phase 4 it uses native modules (share extension, on-device OCR), so it runs as a development build, not in Expo Go. Needs Xcode and CocoaPods (`brew install cocoapods`):

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
cd apps/mobile && npx expo run:ios
```

Admin console (needs `ADMIN_SECRET_KEY` and `ADMIN_BASE_URL=http://localhost:5173` in `services/backend/.env`). Create the first owner once; the setup link is printed and emailed (Mailpit):

```bash
npm run build -w @commit/backend && npm run admin:create-owner -w @commit/backend -- --email you@example.com --name "Your Name"
npm run dev -w @commit/admin   # http://localhost:5173, proxies /api to the local API
```

`ios/` and `android/` are generated from `app.json` by `expo prebuild` and are not committed. Emailed links open with `APP_LINK_BASE_URL=commit://` in `services/backend/.env`.

Checks (same as CI): `npm run format:check && npm run lint && npm run typecheck && npm test`. Tests need the Docker services running; they use the `commit_test` database and Redis db 1.

## Documentation

- [Architecture](documentation/ARCHITECTURE.md)
- [Database design](documentation/DATABASE_SCHEMA.md)
- [API design](documentation/API_DOCUMENTATION.md)
- [Plans & entitlements](documentation/ENTITLEMENT_MATRIX.md)
- [Threat model & findings register](documentation/THREAT_MODEL.md)
- [Security policy](documentation/SECURITY_POLICY.md)
- [Privacy & data flow](documentation/PRIVACY_AND_DATA_FLOW.md)
- [Data retention](documentation/DATA_RETENTION.md)
- [Environment & external requirements](documentation/ENVIRONMENT_VARIABLES.md)
- [Implementation status & roadmap](documentation/IMPLEMENTATION_STATUS.md)

Other documents required by the brief (privacy, retention, deployment, testing strategy, guides, release checklist) are written in the phase that implements what they describe, so they document real behaviour.
