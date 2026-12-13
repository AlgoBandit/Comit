# COMMIT — Never lose a promise.

Personal commitment management: capture, track and fulfil promises between you and other people. iOS + Android (Expo/React Native), NestJS + PostgreSQL backend, AI-assisted capture, admin web dashboard.

**Status: Phase 4: AI & capture.** Paste, share or scan text and get commitment suggestions you review before saving, plus a read-only assistant, on an iOS dev build against the local API. AI answers need `OPENAI_API_KEY` and `OPENAI_MODEL` in `services/backend/.env` (without them the app says AI is not set up); extraction quality is not measured yet. Run the worker with `npm run start:worker -w @commit/backend`. Sharing, reminders and evidence uploads come in Phase 5. See [documentation/IMPLEMENTATION_STATUS.md](documentation/IMPLEMENTATION_STATUS.md).

## Local development

Needs Node 22.12+ and Docker.

```bash
npm ci
docker compose -f infrastructure/local/docker-compose.yml up -d --wait
cp services/backend/.env.example services/backend/.env
npm run db:migrate -w @commit/backend
npm run build && npm start -w @commit/backend   # API on http://localhost:3000/api/v1
```

Emails (verification, password reset) land in Mailpit: http://localhost:8025.

AI capture worker (needs `OPENAI_API_KEY` and `OPENAI_MODEL` in `services/backend/.env`):

```bash
npm run start:worker -w @commit/backend
```

Mobile app: since Phase 4 it uses native modules (share extension, on-device OCR), so it runs as a development build, not in Expo Go. Needs Xcode and CocoaPods (`brew install cocoapods`):

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
cd apps/mobile && npx expo run:ios
```

`ios/` and `android/` are generated from `app.json` by `expo prebuild` and are not committed. Emailed links open with `APP_LINK_BASE_URL=commit://` in `services/backend/.env`.

Checks (same as CI): `npm run format:check && npm run lint && npm run typecheck && npm test`. Tests need the Docker services running; they use the `commit_test` database and Redis db 1.

## Documentation

- [Architecture](documentation/ARCHITECTURE.md)
- [Database design](documentation/DATABASE_SCHEMA.md)
- [API design](documentation/API_DOCUMENTATION.md)
- [Plans & entitlements](documentation/ENTITLEMENT_MATRIX.md)
- [Threat model](documentation/THREAT_MODEL.md)
- [Environment & external requirements](documentation/ENVIRONMENT_VARIABLES.md)
- [Implementation status & roadmap](documentation/IMPLEMENTATION_STATUS.md)

Other documents required by the brief (privacy, retention, deployment, testing strategy, guides, release checklist) are written in the phase that implements what they describe, so they document real behaviour.
