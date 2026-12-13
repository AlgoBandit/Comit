import { z } from 'zod';
import { isValidTimeZone } from '../deadline.js';
import { AGREEMENT_STATES, FULFILLMENT_STATES, TRANSITION_ACTIONS } from '../lifecycle.js';
import { isValidCurrency } from '../money.js';

export const CATEGORY_KEYS = [
  'personal',
  'family',
  'relationship',
  'financial',
  'work',
  'business',
  'customer',
  'delivery',
  'service',
  'purchase',
  'other',
] as const;
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const RELATIONSHIPS = [
  'family',
  'partner',
  'friend',
  'colleague',
  'customer',
  'supplier',
  'other',
] as const;
/** Lifecycle actions plus archive/restore, which only hide or show finished commitments. */
export const COMMITMENT_ACTIONS = [...TRANSITION_ACTIONS, 'archive', 'restore'] as const;
export type CommitmentAction = (typeof COMMITMENT_ACTIONS)[number];

const uuid = z.uuid();
const tz = z.string().max(64).refine(isValidTimeZone, 'Unknown time zone');
const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => new Date(`${s}T00:00:00Z`).toISOString().startsWith(s), 'Invalid date');
const optionalText = (max: number) => z.string().trim().max(max).nullable();

// ---------- Contacts ----------

export const contactInputSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(120),
  email: z.email().max(254).nullable().optional(),
  phone: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, 'Use international format, e.g. +4915112345678')
    .nullable()
    .optional(),
  notes: optionalText(2000).optional(),
  relationship: z.enum(RELATIONSHIPS).nullable().optional(),
});
export const contactUpdateSchema = contactInputSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
export type ContactInput = z.infer<typeof contactInputSchema>;
export type ContactUpdate = z.infer<typeof contactUpdateSchema>;

export const contactSchema = z.object({
  id: uuid,
  displayName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  relationship: z.enum(RELATIONSHIPS).nullable(),
  /** Active commitments where this person is responsible (they owe) or the beneficiary (I owe). */
  activeTheyOwe: z.number().int(),
  activeIOwe: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Contact = z.infer<typeof contactSchema>;
export const contactListSchema = z.object({ items: z.array(contactSchema) });

// ---------- Commitments ----------

export const partyRefSchema = z.union([
  z.strictObject({ self: z.literal(true) }),
  z.strictObject({ contactId: uuid }),
]);
export type PartyRef = z.infer<typeof partyRefSchema>;

export const deadlineInputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('date'), date: ymd, tz }),
  z.strictObject({ kind: z.literal('datetime'), at: z.iso.datetime({ offset: true }), tz }),
]);
export type DeadlineInput = z.infer<typeof deadlineInputSchema>;

export const amountSchema = z.strictObject({
  minor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  currency: z.string().refine(isValidCurrency, 'Unknown currency'),
});

const partiesRule = (v: { responsible?: PartyRef[]; beneficiaries?: PartyRef[] }) => {
  const keys = [...(v.responsible ?? []), ...(v.beneficiaries ?? [])].map((p) =>
    'self' in p ? 'self' : p.contactId,
  );
  return new Set(keys).size === keys.length;
};
const PARTY_RULE_MSG = 'A person can be either responsible or beneficiary, once';

export const createCommitmentSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(200),
    description: optionalText(10_000).optional(),
    categoryId: uuid,
    priority: z.enum(PRIORITIES).default('normal'),
    responsible: z.array(partyRefSchema).min(1).max(10),
    beneficiaries: z.array(partyRefSchema).max(10).default([]),
    deadline: deadlineInputSchema.default({ kind: 'none' }),
    amount: amountSchema.nullable().optional(),
    conditions: optionalText(2000).optional(),
    dependsOn: z.array(uuid).max(20).default([]),
    /** false = still a draft: the other side has not agreed yet. */
    agreed: z.boolean().default(true),
    /** Where it came from; AI suggestions are saved through this same path after the user reviews them. */
    source: z.enum(['manual', 'ai_text', 'ai_image', 'share']).default('manual'),
  })
  .refine(partiesRule, PARTY_RULE_MSG);
export type CreateCommitmentInput = z.input<typeof createCommitmentSchema>;
export type CreateCommitment = z.output<typeof createCommitmentSchema>;

export const updateCommitmentSchema = z
  .strictObject({
    version: z.number().int().min(1),
    title: z.string().trim().min(1).max(200).optional(),
    description: optionalText(10_000).optional(),
    categoryId: uuid.optional(),
    priority: z.enum(PRIORITIES).optional(),
    responsible: z.array(partyRefSchema).min(1).max(10).optional(),
    beneficiaries: z.array(partyRefSchema).max(10).optional(),
    deadline: deadlineInputSchema.optional(),
    amount: amountSchema.nullable().optional(),
    conditions: optionalText(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 1, 'Nothing to update')
  .refine(partiesRule, PARTY_RULE_MSG);
export type UpdateCommitment = z.infer<typeof updateCommitmentSchema>;

export const transitionSchema = z.strictObject({
  action: z.enum(COMMITMENT_ACTIONS),
  version: z.number().int().min(1),
  note: z.string().trim().max(500).optional(),
});
export type TransitionInput = z.infer<typeof transitionSchema>;

export const partySchema = z.union([
  z.object({ self: z.literal(true) }),
  z.object({ contactId: uuid, name: z.string(), deleted: z.boolean() }),
]);
export type Party = z.infer<typeof partySchema>;

export const deadlineSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('date'), date: z.string(), tz: z.string() }),
  z.object({ kind: z.literal('datetime'), at: z.iso.datetime(), tz: z.string() }),
]);

export const categorySchema = z.object({ id: uuid, key: z.string(), name: z.string() });
export type Category = z.infer<typeof categorySchema>;
export const categoryListSchema = z.object({ items: z.array(categorySchema) });

export const commitmentSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string().nullable(),
  category: categorySchema,
  priority: z.enum(PRIORITIES),
  agreementState: z.enum(AGREEMENT_STATES),
  fulfillmentState: z.enum(FULFILLMENT_STATES),
  deadline: deadlineSchema,
  /** Computed for the viewer's time zone; 'none' once completed or cancelled. */
  deadlineCondition: z.enum(['none', 'upcoming', 'due_today', 'overdue']),
  amount: z.object({ minor: z.number(), currency: z.string() }).nullable(),
  conditions: z.string().nullable(),
  responsible: z.array(partySchema),
  beneficiaries: z.array(partySchema),
  /** From my side: I am responsible ('mine'), someone owes me ('theirs'), or neither. */
  direction: z.enum(['mine', 'theirs', 'other']),
  source: z.enum(['manual', 'ai_text', 'ai_image', 'share', 'invite']),
  /** What the signed-in user may do here; parties are written from the owner's side. */
  access: z.enum(['owner', 'view', 'comment', 'edit']),
  sharedBy: z.string().nullable(), // owner's name when the viewer is a member
  shared: z.boolean(), // has members or pending invitations
  version: z.number().int(),
  archivedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Commitment = z.infer<typeof commitmentSchema>;

export const commitmentRefSchema = z.object({
  id: uuid,
  title: z.string(),
  agreementState: z.enum(AGREEMENT_STATES),
  fulfillmentState: z.enum(FULFILLMENT_STATES),
});
export const commitmentDetailSchema = commitmentSchema.extend({
  dependsOn: z.array(commitmentRefSchema),
  blocks: z.array(commitmentRefSchema),
});
export type CommitmentDetail = z.infer<typeof commitmentDetailSchema>;

export const LIST_STATUSES = ['active', 'completed', 'cancelled', 'archived', 'all'] as const;
export const commitmentListQuerySchema = z.strictObject({
  status: z.enum(LIST_STATUSES).default('active'),
  deadline: z.enum(['overdue', 'due_today', 'upcoming', 'none']).optional(),
  categoryId: uuid.optional(),
  contactId: uuid.optional(),
  direction: z.enum(['mine', 'theirs']).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(['deadline', 'created', 'updated']).default('deadline'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(200).optional(),
});
export type CommitmentListQuery = z.infer<typeof commitmentListQuerySchema>;
export const commitmentListSchema = z.object({
  items: z.array(commitmentSchema),
  nextCursor: z.string().nullable(),
});

export const dependencyInputSchema = z.strictObject({ dependsOnId: uuid });

export const commentInputSchema = z.strictObject({ body: z.string().trim().min(1).max(5000) });
export const commentSchema = z.object({ id: uuid, body: z.string(), createdAt: z.iso.datetime() });
export type Comment = z.infer<typeof commentSchema>;
export const commentListSchema = z.object({ items: z.array(commentSchema) });

export const EVENT_TYPES = [
  'created',
  'updated',
  'state_changed',
  'archived',
  'restored',
  'comment_added',
  'dependency_added',
  'dependency_removed',
  'invitation_sent',
  'invitation_accepted',
  'invitation_rejected',
  'member_removed',
  'member_left',
  'evidence_added',
  'evidence_rejected',
  'evidence_removed',
] as const;
export const eventSchema = z.object({
  id: uuid,
  commitmentId: uuid,
  commitmentTitle: z.string(),
  type: z.enum(EVENT_TYPES),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  note: z.string().nullable(),
  occurredAt: z.iso.datetime(),
});
export type CommitmentEvent = z.infer<typeof eventSchema>;
export const eventListSchema = z.object({
  items: z.array(eventSchema),
  nextCursor: z.string().nullable(),
});

export const timelineQuerySchema = z.strictObject({
  contactId: uuid.optional(),
  type: z.enum(EVENT_TYPES).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(200).optional(),
});
export type TimelineQuery = z.infer<typeof timelineQuerySchema>;
export const pageQuerySchema = timelineQuerySchema.pick({ limit: true, cursor: true });

const moneyTotals = z.array(z.object({ currency: z.string(), minor: z.number() }));
export const dashboardSchema = z.object({
  counts: z.object({
    active: z.number().int(),
    overdue: z.number().int(),
    dueToday: z.number().int(),
    upcoming: z.number().int(),
    waiting: z.number().int(),
    draft: z.number().int(),
    disputed: z.number().int(),
  }),
  overdue: z.array(commitmentSchema),
  dueToday: z.array(commitmentSchema),
  upcoming: z.array(commitmentSchema),
  money: z.object({ owedToMe: moneyTotals, iOwe: moneyTotals }),
});
export type Dashboard = z.infer<typeof dashboardSchema>;
