# COMMIT — Database design (Phase 0, for review)

PostgreSQL 16+, Prisma migrations. Conventions: `id uuid` PK (`gen_random_uuid()`), `created_at/updated_at timestamptz NOT NULL DEFAULT now()`, all timestamps UTC, timezones as IANA names (`text`, validated in app against `Intl.supportedValuesOf('timeZone')`). Soft delete (`deleted_at`) only where noted. Ownership is always set server-side from the authenticated identity.

## ERD (core)

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--|| user_preferences : has
  users ||--o{ auth_identities : "password / apple / google"
  users ||--o{ refresh_tokens : sessions
  users ||--o{ contacts : owns
  users ||--o{ commitments : owns
  commitments ||--o{ commitment_participants : has
  contacts ||--o{ commitment_participants : "as party"
  users ||--o{ commitment_participants : "as party"
  commitments ||--o{ commitment_events : history
  commitments ||--o{ commitment_dependencies : "depends on"
  commitments ||--o{ commitment_evidence : evidence
  commitments ||--o{ commitment_comments : comments
  commitments ||--o{ commitment_confirmations : confirmations
  commitments ||--o{ reminders : schedules
  commitment_categories ||--o{ commitments : categorises
  users ||--o{ capture_jobs : submits
  capture_jobs ||--o{ ai_extraction_results : produces
  users ||--o{ notification_devices : registers
  reminders ||--o{ notification_deliveries : sends
  commitments ||--o{ invitations : "share invites"
  users ||--o{ subscriptions : buys
  subscriptions ||--o{ subscription_events : events
  users ||--o{ usage_counters : metered
  shared_workspaces ||--o{ workspace_members : members
  organizations ||--o{ organization_members : members
  organization_roles ||--o{ organization_members : role
  admin_users ||--o{ admin_audit_logs : actions
```

## Tables

### Identity

| Table                    | Key columns                                                                                                                                                                              | Constraints / notes                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `users`                  | id, email (citext, nullable for Apple-relay-less edge), email_verified_at, status (`active/suspended/pending_deletion/deleted`), last_login_at, deletion_scheduled_at, deletion_by_admin | UNIQUE(email) WHERE email IS NOT NULL; CHECK deletion_scheduled_at set iff status = pending_deletion (Phase 8) |
| `data_exports` (Phase 8) | user_id, status (`queued/building/ready/failed/expired`), object_key, size_bytes, created_at, finished_at, expires_at                                                                    | CHECK ready ⇒ object_key and expires_at set; UNIQUE(object_key)                                                |
| `auth_identities`        | user_id, provider (`password/apple/google`), provider_subject, password_hash (argon2id, password only)                                                                                   | UNIQUE(provider, provider_subject); CHECK password_hash present iff provider='password'                        |
| `refresh_tokens`         | user_id, family_id, token_hash (sha256), device_label, expires_at, revoked_at, replaced_by_id                                                                                            | UNIQUE(token_hash); index(user_id) — this is `user_sessions`                                                   |
| `email_tokens`           | user_id, purpose (`verify/reset`), token_hash, expires_at, used_at                                                                                                                       | single-use, ≤1h for reset                                                                                      |
| `mfa_factors`            | user_id, type (`totp`), secret_encrypted, confirmed_at                                                                                                                                   | secret encrypted with app KMS key                                                                              |
| `user_profiles`          | user_id PK/FK, display_name, avatar_object_key                                                                                                                                           |                                                                                                                |
| `user_preferences`       | user_id PK/FK, locale, timezone, date_format, onboarding_use_cases text[], marketing_consent_at, ai_processing_consent_at                                                                |                                                                                                                |

### People

| Table                   | Key columns                                                                                                                                               | Notes                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `contacts`              | owner_user_id, display_name, email, phone (E.164), avatar_object_key, notes, linked_user_id (nullable, set only after an accepted invitation), deleted_at | index(owner_user_id, display_name); trigram index on name for search |
| `contact_relationships` | contact_id, relationship_type (`family/partner/friend/colleague/customer/supplier/other`), label                                                          |                                                                      |

### Commitments

| Table                      | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                               | Constraints / notes                                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `commitment_categories`    | owner_user_id (NULL = system category), key, name                                                                                                                                                                                                                                                                                                                                                                                         | UNIQUE(owner_user_id, key); 11 system categories seeded                                                                                                                                                                                                                                                                                                            |
| `commitments`              | owner_user_id, workspace_id (nullable), title (1–200), description (≤10k), category_id, priority (`low/normal/high/urgent`), agreement_state, fulfillment_state, deadline_kind (`none/date/datetime`), deadline_date, deadline_at, deadline_tz, amount_minor bigint, currency char(3), conditions text, source (`manual/ai_text/ai_image/share/invite`), capture_job_id, version int, archived_at, deleted_at, completed_at, cancelled_at | CHECK deadline_kind='none' ⇒ both deadline cols NULL; 'date' ⇒ deadline_date NOT NULL; 'datetime' ⇒ deadline_at NOT NULL; CHECK (amount_minor IS NULL) = (currency IS NULL); CHECK amount_minor >= 0; indexes: (owner_user_id, agreement_state, fulfillment_state), (owner_user_id, deadline_at), (owner_user_id, deadline_date), GIN tsvector(title, description) |
| `commitment_participants`  | commitment_id, role (`responsible/beneficiary/observer`), user_id, contact_id, is_self bool, permissions (`view/comment/edit/upload_evidence/invite/confirm_changes/confirm_completion` as bool columns or text[]), status (`invited/active/removed`)                                                                                                                                                                                     | CHECK exactly one of (is_self, user_id, contact_id); index(user_id) for "shared with me"                                                                                                                                                                                                                                                                           |
| `commitment_events`        | commitment_id, actor_user_id, type (`created/updated/state_changed/deadline_changed/party_changed/evidence_added/comment_added/confirmed/disputed/completed/cancelled/archived/restored/...`), before jsonb, after jsonb, occurred_at                                                                                                                                                                                                     | append-only (trigger); index(commitment_id, occurred_at); index(actor_user_id, occurred_at) for timeline                                                                                                                                                                                                                                                           |
| `commitment_dependencies`  | commitment_id, depends_on_commitment_id                                                                                                                                                                                                                                                                                                                                                                                                   | UNIQUE pair; CHECK not self; cycle check in service (recursive CTE)                                                                                                                                                                                                                                                                                                |
| `commitment_evidence`      | commitment_id, uploaded_by, object_key, mime_type, size_bytes, sha256, scan_status (`pending/clean/rejected`), deleted_at                                                                                                                                                                                                                                                                                                                 | object_key server-generated                                                                                                                                                                                                                                                                                                                                        |
| `commitment_comments`      | commitment_id, author_user_id, body, edited_at, deleted_at                                                                                                                                                                                                                                                                                                                                                                                |                                                                                                                                                                                                                                                                                                                                                                    |
| `commitment_confirmations` | commitment_id, kind (`agreement/change/completion`), requested_by, responder_user_id, proposed jsonb, status (`pending/accepted/rejected/superseded`), responded_at                                                                                                                                                                                                                                                                       |                                                                                                                                                                                                                                                                                                                                                                    |

### Capture & AI

| Table                              | Key columns                                                                                                                                                                  | Notes                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `capture_sources`                  | user_id, kind (`text/share/image/document`), object_key (image only, nullable), text_sha256, purge_after                                                                     | raw text stored encrypted, purged after 30 days by default (`DATA_RETENTION.md`, later) |
| `capture_jobs`                     | user_id, capture_source_id, status (`queued/processing/ready/failed`), idempotency_key, error_code, attempts                                                                 | UNIQUE(user_id, idempotency_key)                                                        |
| `ai_extraction_results`            | capture_job_id, suggestions jsonb (validated schema), model, prompt_version, input_tokens, output_tokens, cost_micro_usd, user_decision (`pending/accepted/edited/rejected`) |                                                                                         |
| `ai_conversations` / `ai_messages` | user_id; role, content, cited_commitment_ids uuid[]                                                                                                                          | assistant history, user-deletable                                                       |

### Reminders & notifications

| Table                      | Key columns                                                                                                                             | Notes                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `reminders`                | commitment_id, user_id, kind (`before_deadline/due_today/overdue/custom`), offset_minutes, fire_at, status (`scheduled/sent/cancelled`) | index(status, fire_at)         |
| `notification_devices`     | user_id, platform (`ios/android`), push_token, app_version, disabled_at, last_seen_at                                                   | UNIQUE(push_token)             |
| `notification_preferences` | user_id, channel_type (`reminders/invitations/changes/weekly_summary/...`), enabled, quiet_hours                                        |                                |
| `notification_deliveries`  | reminder_id (nullable), event_ref, device_id, status, provider_message_id, error                                                        | UNIQUE(reminder_id, device_id) |

### Sharing & workspaces

| Table                  | Key columns                                                                                                                                                             | Notes                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `invitations`          | inviter_user_id, target (`commitment/workspace/organization`), target_id, invitee_email, token_hash, role/permissions, expires_at, accepted_by, accepted_at, revoked_at | token is 256-bit random, only hash stored, single use |
| `shared_workspaces`    | type (`family`), owner_user_id, name                                                                                                                                    |                                                       |
| `workspace_members`    | workspace_id, user_id, role (`owner/member`), joined_at                                                                                                                 | UNIQUE pair; max 5 enforced by entitlement            |
| `organizations`        | name, owner_user_id, seat_limit                                                                                                                                         | Business, separate tenant                             |
| `organization_roles`   | organization_id, key (`owner/admin/member/viewer`), permissions text[]                                                                                                  |                                                       |
| `organization_members` | organization_id, user_id, role_id                                                                                                                                       | UNIQUE pair                                           |

### Billing & entitlements

| Table                 | Key columns                                                                                                                                                                                                                                                                                   | Notes                                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `subscriptions`       | subject_type (`user/workspace/organization`), subject_id, provider (`revenuecat/stripe`), provider_customer_id, product_id, plan (`free/plus/premium/family/business`), status (`active/in_grace/in_billing_retry/cancelled_active/expired/refunded/revoked`), current_period_end, auto_renew | one active row per subject                                                                                        |
| `subscription_events` | provider, provider_event_id, type, raw jsonb, received_at, processed_at, error                                                                                                                                                                                                                | UNIQUE(provider, provider_event_id) → idempotency                                                                 |
| `entitlements`        | subject_type, subject_id, plan, features jsonb (resolved limits), source_subscription_id, valid_until, computed_at                                                                                                                                                                            | derived; recomputed on every billing event                                                                        |
| `usage_counters`      | subject_type, subject_id, metric (`ai_ops/storage_bytes/...`), period_start, used bigint                                                                                                                                                                                                      | UNIQUE(subject, metric, period_start); atomic `UPDATE … SET used = used + $n WHERE used + $n <= $limit RETURNING` |
| `usage_records`       | subject, metric, amount, ref (job id), created_at                                                                                                                                                                                                                                             | append-only ledger behind counters                                                                                |

### Privacy, ops, admin

| Table                                                  | Notes                                                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `integration_connections`, `integration_tokens`        | created in the phase that ships the first integration (not 1.0); tokens envelope-encrypted        |
| `data_export_jobs`                                     | user_id, status, object_key, expires_at                                                           |
| `account_deletion_jobs`                                | user_id, requested_at, scheduled_for (grace period), status, completed_at                         |
| `audit_logs`                                           | user-side security events: login, failed login, password change, session revoke, export, deletion |
| `support_tickets`, `support_messages`                  | user_id, category, status, assignee_admin_id                                                      |
| `admin_users`, `admin_roles`, `admin_role_permissions` | separate from users; MFA mandatory                                                                |
| `admin_audit_logs`                                     | admin_id, action, target_type, target_id, justification, ip, occurred_at — append-only            |

## Integrity rules

- Multi-record changes (state change + event + reminder recompute) in one transaction.
- Destructive migrations use expand → migrate → contract across two releases.
- Account deletion: hard-delete owned content and objects; shared commitments keep a tombstone participant ("Deleted user") so the other party's history stays intact; events anonymised (actor → NULL, payload scrubbed of PII). Billing records retained per legal retention period. Exact rules go in `DATA_RETENTION.md` (Phase 8, needs legal input).
