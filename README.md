# COMMIT — Never lose a promise.

Personal commitment management: capture, track and fulfil promises between you and other people. iOS + Android (Expo/React Native), NestJS + PostgreSQL backend, AI-assisted capture, admin web dashboard.

**Status: Phase 3: commitment engine.** Create, track and complete commitments with people, deadlines, money, dependencies, comments and history, on iOS (Expo Go) against the local API. AI capture comes in Phase 4; sharing, reminders and evidence uploads in Phase 5. See [documentation/IMPLEMENTATION_STATUS.md](documentation/IMPLEMENTATION_STATUS.md).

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

Mobile app (iOS Simulator with Expo Go):

```bash
cp apps/mobile/.env.example apps/mobile/.env.local
npm run ios -w @commit/mobile
```

To open emailed links in Expo Go, set `APP_LINK_BASE_URL=exp://127.0.0.1:8081/--/` in `services/backend/.env` and restart the API.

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
