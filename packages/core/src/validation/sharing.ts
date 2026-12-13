import { z } from 'zod';

export const ACCESS_LEVELS = ['view', 'comment', 'edit'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
/** What the viewer may do on a commitment: the owner, or a member with an access level. */
export type ViewerAccess = 'owner' | AccessLevel;
const RANK: Record<ViewerAccess, number> = { view: 0, comment: 1, edit: 2, owner: 3 };
export const canDo = (have: ViewerAccess, need: ViewerAccess) => RANK[have] >= RANK[need];

export const createInvitationSchema = z.strictObject({
  access: z.enum(ACCESS_LEVELS).default('comment'),
  /** The person on this commitment the invitation is for; their email is used if none is given. */
  contactId: z.uuid().optional(),
  /** Sends the link by email. Without it the app shares the link itself (share sheet). */
  email: z.email().max(254).toLowerCase().optional(),
});
export type CreateInvitation = z.infer<typeof createInvitationSchema>;

export const invitationSchema = z.object({
  id: z.uuid(),
  access: z.enum(ACCESS_LEVELS),
  email: z.string().nullable(),
  contactName: z.string().nullable(),
  status: z.enum(['pending', 'accepted', 'rejected', 'revoked', 'expired']),
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type Invitation = z.infer<typeof invitationSchema>;
/** Returned once, at creation: the token is not stored, only its hash. */
export const createdInvitationSchema = invitationSchema.extend({ link: z.string() });
export type CreatedInvitation = z.infer<typeof createdInvitationSchema>;

export const memberSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  access: z.enum(ACCESS_LEVELS),
  joinedAt: z.iso.datetime(),
});
export type Member = z.infer<typeof memberSchema>;
export const sharingSchema = z.object({
  members: z.array(memberSchema),
  invitations: z.array(invitationSchema),
});
export type Sharing = z.infer<typeof sharingSchema>;

export const invitationPreviewSchema = z.object({
  status: z.enum(['pending', 'accepted', 'rejected', 'revoked', 'expired']),
  ownerName: z.string(),
  access: z.enum(ACCESS_LEVELS),
  title: z.string(),
  description: z.string().nullable(),
  /** From the invitee's side. */
  direction: z.enum(['i_owe', 'they_owe', 'other']),
  deadline: z.string().nullable(), // human text in the commitment's zone, e.g. "2026-12-18" or "2026-12-18 18:30"
  amount: z.object({ minor: z.number(), currency: z.string() }).nullable(),
  commitmentId: z.uuid().nullable(), // set once accepted by this user
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;
export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

// ---------- Notifications ----------

export const NOTIFICATION_TYPES = [
  'reminder_heads_up',
  'reminder_overdue',
  'invitation_accepted',
  'invitation_rejected',
  'commitment_changed',
  'comment_added',
  'evidence_rejected',
  'support_reply',
  'owner_deleting',
  'export_ready',
] as const;
export const notificationSchema = z.object({
  id: z.uuid(),
  type: z.enum(NOTIFICATION_TYPES),
  commitmentId: z.uuid().nullable(),
  title: z.string(),
  body: z.string(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type AppNotification = z.infer<typeof notificationSchema>;

export const notificationPreferencesSchema = z.object({
  reminders: z.boolean(),
  changes: z.boolean(),
  push: z.boolean(),
  email: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export const updateNotificationPreferencesSchema = notificationPreferencesSchema.partial().strict();

export const registerDeviceSchema = z.strictObject({
  platform: z.enum(['ios', 'android']),
  /** Native APNs device token (hex) or FCM registration token. */
  pushToken: z
    .string()
    .min(32)
    .max(4096)
    .regex(/^[A-Za-z0-9:_.-]+$/),
  appVersion: z.string().max(40).optional(),
});
export type RegisterDevice = z.infer<typeof registerDeviceSchema>;

// ---------- Evidence ----------

export const EVIDENCE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'application/pdf': 'pdf',
} as const;
export const MAX_EVIDENCE_BYTES = 10 * 1024 ** 2;
export const createEvidenceSchema = z.strictObject({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.enum(Object.keys(EVIDENCE_TYPES) as [keyof typeof EVIDENCE_TYPES]),
  sizeBytes: z.number().int().min(1).max(MAX_EVIDENCE_BYTES),
});
export type CreateEvidence = z.infer<typeof createEvidenceSchema>;
export const evidenceSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  /** Files are never served until the scan says clean. */
  status: z.enum(['awaiting_upload', 'scanning', 'clean', 'rejected']),
  uploadedBy: z.string(),
  uploaderId: z.uuid(),
  createdAt: z.iso.datetime(),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export const createdEvidenceSchema = evidenceSchema.extend({
  /** Presigned PUT, valid 15 minutes; send the file with this exact Content-Type. */
  uploadUrl: z.string(),
});
export type CreatedEvidence = z.infer<typeof createdEvidenceSchema>;
