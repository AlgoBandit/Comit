import { z } from 'zod';
import { PLANS } from '../plans.js';

/** Plans sold in 1.0 (decision: monthly only, Premium = higher limits). Family/Business are modelled, not sold. */
export const PLANS_FOR_SALE = ['plus', 'premium'] as const;

export const subscriptionStatusSchema = z.object({
  plan: z.enum(PLANS),
  /** active: renews · cancelled: ends at expiresAt · billing_issue: store is retrying (grace) · none: Free */
  status: z.enum(['active', 'cancelled', 'billing_issue', 'none']),
  expiresAt: z.string().nullable(),
  store: z.string().nullable(),
  managementUrl: z.string().nullable(),
  /** false when this server has no RevenueCat key: purchases can't be confirmed. */
  billingAvailable: z.boolean(),
});
export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

const limitsSchema = z.object({
  activeCommitments: z.number().int(),
  aiOpsPerMonth: z.number().int(),
  activeSharedCommitments: z.number().int(),
  storageBytes: z.number().int(),
});
export const usageSchema = z.object({
  plan: z.enum(PLANS),
  limits: limitsSchema,
  used: limitsSchema,
});
export type Usage = z.infer<typeof usageSchema>;
