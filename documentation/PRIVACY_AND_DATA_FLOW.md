# COMMIT — Privacy and data flow

Last reviewed: 2026-12-13 (Phase 8). This describes what the code does. It is **not** a privacy policy: the public policy text, the legal basis per purpose and the data processing agreements are for the owner and a lawyer **[OWNER TO PROVIDE before launch]**.

## What we store

| Data                                                                | Why                                 | Who can see it                                                                     |
| ------------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------- |
| Email, password hash, display name, time zone, language             | Account                             | The user. Admins see email, name and metadata                                      |
| Commitments, notes, people (contacts), comments, history, reminders | The product                         | The owner, and people they explicitly share a commitment with. **Never admins**    |
| Proof files (photo/PDF)                                             | Evidence on a commitment            | Same as the commitment. Scanned for malware first                                  |
| Captured text/screenshot text and AI drafts                         | Turning a message into a commitment | The user. Sent to OpenAI for extraction. Drafts deleted 30 days after the job ends |
| Push tokens, device label                                           | Notifications                       | The server only                                                                    |
| Sessions with IP address; security events                           | Account security                    | The user (sessions list). Admins see event types and times, not IPs                |
| Plan and purchase events                                            | Subscriptions                       | The user. Admins with billing roles                                                |
| Support requests                                                    | Help                                | The user and support admins                                                        |

## Who else receives data (subprocessors)

| Service                       | What it receives                                                                                    | Status                 |
| ----------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------- |
| OpenAI                        | Text the user captures or asks the assistant about, with only the user's own commitments as context | Needs `OPENAI_API_KEY` |
| RevenueCat (+ Apple / Google) | User ID (UUID), purchases. Deleted when the account is purged                                       | Needs keys, unverified |
| Apple Push / Firebase         | Push token, notification title and body                                                             | Needs keys, unverified |
| Email provider (SMTP)         | Email address, email content                                                                        | Mailpit locally        |
| Object storage (AWS S3)       | Proof files, export ZIPs                                                                            | SeaweedFS locally      |
| Hosting (AWS eu-central-1)    | Everything above (encryption at rest to be set up)                                                  | Not deployed (Phase 9) |

ClamAV runs on our own servers, so files are not sent to a third party for scanning. There is no analytics or crash-reporting SDK.

## User rights in the app

- **Access / portability:** Profile → Privacy & data → Prepare my data. The worker builds a ZIP with `data.json` (account, sign-in methods, profile, preferences, people, categories, own commitments with their history and comments, commitments shared with the user (title and access level), own comments on other people's commitments, reminders, notifications, devices without push tokens, plan, AI usage and capture jobs, support conversations, security events with IPs, past exports) and the proof files. A 24-hour link appears in the app and the inbox. Limit: one export per 24 hours. No password hashes, tokens or storage keys are included (tested).
- **Erasure:** Profile → Privacy & data → Delete account (password required). See [DATA_RETENTION.md](DATA_RETENTION.md#account-deletion).
- **Rectification:** name, time zone, language and all commitment data can be edited in the app. Changing the email address is not built yet.
- **Sharing:** the owner decides who sees a commitment and can revoke access at any time.

## Data flow

```
Phone ──HTTPS──▶ API ──▶ Postgres (all records)
  │               ├──▶ Redis (rate limits, queues; no content stored long-term)
  │               ├──▶ S3 (proof files, exports; private, 5-minute links)
  │               └──▶ Worker ──▶ OpenAI (capture text) · ClamAV (files) · SMTP · APNs/FCM · RevenueCat
  └──▶ RevenueCat SDK (purchases)
Admin browser ──HTTPS + cookie + TOTP──▶ API /admin (metadata only, every call audited)
```
