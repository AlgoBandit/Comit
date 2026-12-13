import { z } from 'zod';
import { emailSchema } from './auth.js';

// ---------- Admin roles (least privilege; the server checks every route) ----------

export const ADMIN_ROLES = ['owner', 'support', 'billing', 'viewer'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_PERMISSIONS = {
  'metrics:read': ['owner', 'support', 'billing', 'viewer'], // dashboard, AI, system
  'security:read': ['owner', 'support'],
  'users:read': ['owner', 'support', 'billing'], // account metadata only, never commitment contents
  'users:suspend': ['owner', 'support'],
  'users:delete': ['owner'], // starts the same 30-day deletion a user can start
  'billing:read': ['owner', 'billing'],
  'billing:sync': ['owner', 'billing'],
  'support:read': ['owner', 'support'],
  'support:write': ['owner', 'support'],
  'admins:manage': ['owner'],
  'audit:read': ['owner'],
} as const satisfies Record<string, readonly AdminRole[]>;
export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;

export const can = (role: AdminRole, p: AdminPermission) =>
  (ADMIN_PERMISSIONS[p] as readonly AdminRole[]).includes(role);

const totpCode = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code');
const adminPassword = z.string().min(14).max(200);

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
  code: totpCode,
});
export type AdminLogin = z.infer<typeof adminLoginSchema>;

export const adminSetupSchema = z.object({
  token: z.string().min(20).max(200),
  password: adminPassword,
  code: totpCode,
});
export type AdminSetup = z.infer<typeof adminSetupSchema>;

export const adminInviteSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1).max(100),
  role: z.enum(ADMIN_ROLES),
});
export const adminUpdateSchema = z
  .object({ role: z.enum(ADMIN_ROLES), disabled: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change');

export const justificationSchema = z.object({
  justification: z.string().trim().min(10).max(500),
});

// ---------- Support ----------

export const SUPPORT_CATEGORIES = ['account', 'billing', 'bug', 'privacy', 'other'] as const;
export const SUPPORT_STATUSES = ['open', 'pending', 'closed'] as const;

const messageBody = z.string().trim().min(1).max(5000);
export const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  category: z.enum(SUPPORT_CATEGORIES),
  message: messageBody,
});
export type CreateTicket = z.infer<typeof createTicketSchema>;
export const supportMessageInputSchema = z.object({ body: messageBody });
export const adminReplySchema = z.object({
  body: messageBody,
  status: z.enum(SUPPORT_STATUSES).default('pending'),
});
export const adminTicketUpdateSchema = z
  .object({ status: z.enum(SUPPORT_STATUSES), assigneeAdminId: z.uuid().nullable() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change');

export const supportMessageSchema = z.object({
  id: z.string(),
  fromSupport: z.boolean(),
  authorName: z.string().nullable(), // support agent's first name; null for the user
  body: z.string(),
  createdAt: z.string(),
});
export const supportTicketSchema = z.object({
  id: z.string(),
  subject: z.string(),
  category: z.enum(SUPPORT_CATEGORIES),
  status: z.enum(SUPPORT_STATUSES),
  lastMessageAt: z.string(),
  createdAt: z.string(),
});
export type SupportTicket = z.infer<typeof supportTicketSchema>;
export const supportTicketDetailSchema = supportTicketSchema.extend({
  messages: z.array(supportMessageSchema),
});
export type SupportTicketDetail = z.infer<typeof supportTicketDetailSchema>;
