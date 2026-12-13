import { z } from 'zod';

/** Days between a deletion request and the permanent delete. Signing in again cancels it. */
export const DELETION_GRACE_DAYS = 30;
/** Hours an export file can be downloaded. */
export const EXPORT_TTL_HOURS = 24;

// Any non-empty string: the server checks it against the stored hash, so no strength rules here.
export const deleteAccountSchema = z.object({ password: z.string().min(1).max(200) });
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;

export const dataExportSchema = z.object({
  id: z.uuid(),
  status: z.enum(['queued', 'building', 'ready', 'failed', 'expired']),
  sizeBytes: z.number().nullable(),
  createdAt: z.string(),
  expiresAt: z.string().nullable(),
});
export type DataExport = z.infer<typeof dataExportSchema>;
