# COMMIT — Security policy

Last reviewed: 2026-12-13 (Phase 8). Threats and open findings: [THREAT_MODEL.md](THREAT_MODEL.md).

## Reporting a vulnerability

Report privately to the owner's security contact. **[OWNER TO PROVIDE: security@ address before launch]** Do not open a public GitHub issue. We aim to reply within 3 working days and to fix critical/high issues before anything else ships.

## Rules the code follows

- **Deny by default.** Every API route needs a signed-in user unless it is marked public. Every route that takes a record ID checks access to that record and answers 404 when access is missing.
- **The server decides.** Plans, limits, access and AI results are decided on the server, never by the app. AI only suggests: nothing is saved without the user confirming.
- **Secrets.** No secrets in the repository or the app bundle. `.env` files are git-ignored. CI runs gitleaks (pinned by digest) on every push. Production secrets go in a secrets manager (Phase 9).
- **Passwords and tokens.** Passwords are hashed with argon2id. Session, email and invitation tokens are random and stored only as hashes. On the phone, tokens live in the Keychain/Keystore.
- **Admins** use a separate account store, a password plus an authenticator app, roles with one permission per route, and short sessions. Every admin call is written to an append-only audit log. Admins cannot read commitment contents.
- **Files** are checked by type and content, scanned for malware before anyone can open them, kept in a private bucket and shared only through 5-minute links.
- **Logs** never hold passwords, tokens, query strings or commitment contents.
- **Dependencies.** The lockfile is installed with `npm ci`. CI fails on high or critical `npm audit` advisories. GitHub Actions are pinned by commit SHA. Dependabot opens weekly update PRs.
- **Data protection.** Data is kept only as long as [DATA_RETENTION.md](DATA_RETENTION.md) says. Users can export and delete their data in the app ([PRIVACY_AND_DATA_FLOW.md](PRIVACY_AND_DATA_FLOW.md)).

## Before every release

- [ ] All CI checks pass (format, lint, typecheck, tests, audit, gitleaks).
- [ ] No open critical/high finding in the register.
- [ ] Any new route has an access check and a test where another user gets 404.
- [ ] Any new stored data has a retention rule and is included in export and deletion.
