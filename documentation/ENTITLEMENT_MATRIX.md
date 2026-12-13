# COMMIT — Plans & entitlement matrix (Phase 0, for review)

The backend is the only authority. Plan definitions live in one versioned config in `packages/domain/plans.ts`; `entitlements` rows are derived from verified subscriptions. Prices below are the brief's; store prices are set in App Store Connect / Play Console and only _displayed_ from RevenueCat offerings.

## 1. Launch scope (recommended)

| Plan     | Price          | 1.0 launch                                                                  |
| -------- | -------------- | --------------------------------------------------------------------------- |
| Free     | $0             | ✅                                                                          |
| Plus     | $5.99/mo       | ✅                                                                          |
| Premium  | $9.99/mo       | ✅ — but only features that exist (see §3)                                  |
| Family   | $14.99/mo      | ⏸ modelled + enforced in code, not sold until family workflows pass testing |
| Business | from $29.99/mo | ⏸ same                                                                      |

## 2. Limits

| Metric (enforced server-side) | Free   | Plus  | Premium | Family              | Business          |
| ----------------------------- | ------ | ----- | ------- | ------------------- | ----------------- |
| Active commitments¹           | 50     | 1,000 | 5,000   | 10,000 (workspace)  | 5,000 (org)       |
| AI operations / month²        | 20     | 500   | 2,000   | 3,000 (pooled)      | 2,000 (pooled)    |
| Active shared commitments     | 5      | 100   | 500     | per member: Premium | per seat: Premium |
| Attachment storage            | 100 MB | 5 GB  | 20 GB   | 30 GB pooled        | 20 GB pooled      |
| Members / seats               | 1      | 1     | 1       | 5                   | 3 (+ purchasable) |

¹ Active = agreement_state ∉ {cancelled} AND fulfillment_state ≠ completed AND not archived/deleted.
² One AI op = one extraction job, one assistant message, or one generated summary. Period = calendar month in UTC (documented to the user).

## 3. Features

| Feature                                                                                             | Free              | Plus  | Premium  | Family   | Business | 1.0?      |
| --------------------------------------------------------------------------------------------------- | ----------------- | ----- | -------- | -------- | -------- | --------- |
| Manual commitments, people, categories, basic timeline, standard reminders, dashboard, basic search | ✅                | ✅    | ✅       | ✅       | ✅       | yes       |
| AI text extraction (paste/share/on-device OCR text)                                                 | ✅ (limited)      | ✅    | ✅       | ✅       | ✅       | yes       |
| Server-side image (vision) extraction                                                               | –                 | ✅    | ✅       | ✅       | ✅       | yes       |
| Custom categories                                                                                   | –                 | ✅    | ✅       | ✅       | ✅       | yes       |
| Advanced reminders (custom offsets, multiple)                                                       | –                 | ✅    | ✅       | ✅       | ✅       | yes       |
| Full history, advanced search/filters, advanced timeline filters                                    | –                 | ✅    | ✅       | ✅       | ✅       | yes       |
| AI daily/weekly summaries                                                                           | –                 | ✅    | ✅       | ✅       | ✅       | yes       |
| Data export (JSON/CSV)                                                                              | **✅ all plans**³ | ✅    | ✅       | ✅       | ✅       | yes       |
| AI assistant                                                                                        | basic⁴            | basic | advanced | advanced | advanced | basic yes |
| Dependency visualization, relationship analytics                                                    | –                 | –     | ✅       | ✅       | ✅       | later     |
| Voice transcription                                                                                 | –                 | –     | ✅       | ✅       | ✅       | later     |
| Email / calendar integrations                                                                       | –                 | –     | ✅       | ✅       | ✅       | later     |
| Family workspace, shared household view, privacy controls                                           | –                 | –     | –        | ✅       | –        | later     |
| Org workspace, roles, team dashboards, customer sharing                                             | –                 | –     | –        | –        | ✅       | later     |

³ **Deviation from brief:** the brief puts data export in Plus. A data-portability export (GDPR Art. 20) must be free for everyone, so the basic export is available on all plans; Plus can get richer formats (CSV/PDF reports).
⁴ **[DECISION E]** whether Free gets the assistant at all (counts against 20 AI ops) — recommended yes, so users can try it.

Premium is not sold in 1.0 with "later" features listed as included. Store listing and pricing screen show only shipped features.

## 4. Enforcement rules

- `EntitlementService.check(subject, feature)` before any gated action → `403 FEATURE_NOT_IN_PLAN`.
- Counted limits use atomic reservation (`UPDATE … WHERE used + n <= limit RETURNING`), refunded on job failure. Active-commitment limit is checked inside the create transaction with a per-user advisory lock to stop concurrent bypass.
- Hitting a limit **never** deletes or hides data. Over-limit after downgrade: existing records stay readable/editable/completable; only _new_ creates are blocked.
- Entitlement lifecycle (from RevenueCat events): INITIAL_PURCHASE / RENEWAL / UNCANCELLATION → active; CANCELLATION → active until period end; BILLING_ISSUE → grace period (store's grace window) then billing retry → no paid features; EXPIRATION → free; refund → revoked immediately; PRODUCT_CHANGE → applied per store semantics. Unknown event types are stored and alerted, not guessed.
- Webhooks are a trigger only: after any event, the backend re-fetches the subscriber from RevenueCat REST and recomputes from that.
- Clients cannot send plan, price or entitlement values on any endpoint.

## 5. Open product questions

- **[DECISION C] Business billing channel.** Selling Business inside the iOS/Android app requires store billing; selling it on the web via Stripe and only _unlocking_ it in the app has App Store / Play policy implications that must be checked against the current guidelines before launch. Recommendation: Business sold on web (Stripe) only, app shows no Business purchase UI. Needs policy review.
- **[DECISION F] Family members' personal entitlement.** Does a Family member get Premium features for their _personal_ records, or only inside the family workspace? Recommended: yes, personal Premium for all 5 members (matches "everything in Premium"). Note this differs from Apple's own Family Sharing, which we'd disable for these products to avoid double-entitlement.
- Annual prices: not specified in the brief. Need numbers before store setup.
