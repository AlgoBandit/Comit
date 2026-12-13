# COMMIT — Data retention

Last reviewed: 2026-12-13 (Phase 8). **The periods below are engineering defaults. They need legal review before launch.** The worker enforces them on its one-minute tick (`PrivacyService.sweepRetention`, `purgeDue`, `expireExports`).

| Data                                                                 | Kept for                                                                     | How it is removed                                                   |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Account and everything the user owns                                 | Until the user (or an admin) deletes the account, plus a 30-day grace period | Hard delete by the worker after the grace period (see below)        |
| Sign-in sessions (device label, IP, timestamps)                      | 30 days after they end (sign-out, revoke or expiry)                          | Daily sweep                                                         |
| Email links (verification, password reset), stored as hashes         | 30 days after they expire                                                    | Daily sweep                                                         |
| AI capture jobs (hold the extracted draft)                           | 30 days after they finish                                                    | Daily sweep. Saved commitments are not affected                     |
| Inbox notifications                                                  | 365 days                                                                     | Daily sweep                                                         |
| User security events (sign-in, password change, deletion requested…) | 400 days (about 13 months, so a year-on-year review is possible)             | Daily sweep                                                         |
| Data export ZIP                                                      | 24 hours                                                                     | File deleted from storage, row marked `expired`                     |
| Proof files                                                          | As long as their commitment exists                                           | Deleted from storage with the commitment or the account             |
| Support requests                                                     | Until the account is deleted                                                 | Deleted with the account                                            |
| Admin audit log                                                      | Kept (append-only, database trigger)                                         | Not deleted. Holds the user's ID and the admin's reason, no content |
| RevenueCat customer record                                           | Until the account is deleted                                                 | Deleted through the RevenueCat API when the account is purged       |
| Database backups                                                     | **Not set up yet (Phase 9)**                                                 | Must expire within 35 days so deleted accounts leave backups too    |

## Account deletion

1. The user enters their password in the app (Profile → Privacy & data → Delete account), or an owner-role admin deletes the account with a written reason.
2. Right away: status `pending_deletion`, every session is ended, sign-in is blocked, the user's pending invitations are revoked, people sharing the user's commitments get an inbox notice, and an email confirms the date.
3. Within 30 days: signing in with the password cancels a deletion the user started. A deletion an admin started can only be cancelled by an admin (Restore).
4. After 30 days the worker deletes, in one transaction: proof files and export files in storage (the deletion stops and retries if any file can't be deleted), the RevenueCat customer, then the user row. The database deletes everything that belongs to it. A final email confirms.
5. What stays: comments and history entries the user wrote on _other people's_ commitments. They keep a random user ID that no longer points to anyone. No name, email or profile is left. Plus the admin audit log and one `account_deleted` security event with the ID and the number of files removed.

Deleting the account does **not** cancel an App Store / Google Play subscription. Only the store can, so the app and the email tell the user.
