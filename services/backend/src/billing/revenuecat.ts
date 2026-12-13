import { z } from 'zod';
import type { Config } from '../config.js';

const date = z.string().nullable().optional();
const subscriberSchema = z.object({
  subscriber: z.object({
    entitlements: z.record(
      z.string(),
      z.object({
        expires_date: date,
        grace_period_expires_date: date,
        product_identifier: z.string(),
      }),
    ),
    subscriptions: z.record(
      z.string(),
      z.object({
        store: z.string(),
        is_sandbox: z.boolean().optional(),
        unsubscribe_detected_at: date,
        billing_issues_detected_at: date,
        refunded_at: date,
      }),
    ),
    management_url: z.string().nullable().optional(),
  }),
});
export type RcSubscriber = z.infer<typeof subscriberSchema>['subscriber'];

export interface RevenueCatClient {
  subscriber(appUserId: string): Promise<RcSubscriber>;
  /** Removes RevenueCat's copy of the customer. Does not cancel the store subscription. */
  deleteSubscriber(appUserId: string): Promise<void>;
}
export const REVENUECAT = Symbol('REVENUECAT');

/** RevenueCat REST v1 with the secret key (server only). UNVERIFIED: no key was available. */
export class HttpRevenueCat implements RevenueCatClient {
  constructor(private readonly key: string) {}

  async subscriber(appUserId: string): Promise<RcSubscriber> {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      { headers: { authorization: `Bearer ${this.key}` }, signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
    return subscriberSchema.parse(await res.json()).subscriber;
  }

  async deleteSubscriber(appUserId: string): Promise<void> {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${this.key}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok && res.status !== 404) throw new Error(`RevenueCat ${res.status}`); // 404 = already gone
  }
}

export const revenueCatFrom = (config: Config): RevenueCatClient | null =>
  config.REVENUECAT_SECRET_API_KEY ? new HttpRevenueCat(config.REVENUECAT_SECRET_API_KEY) : null;

/** RevenueCat entitlement identifier → our plan. Best first. Set these up exactly in RevenueCat. */
export const ENTITLEMENT_PLANS = [
  ['premium', 'premium'],
  ['plus', 'plus'],
] as const;

export interface SubscriptionRow {
  plan: string;
  productId: string;
  store: string;
  expiresAt: Date | null;
  gracePeriodExpiresAt: Date | null;
  willRenew: boolean;
  billingIssue: boolean;
  isSandbox: boolean;
  managementUrl: string | null;
}

const d = (v: string | null | undefined) => (v ? new Date(v) : null);

/**
 * What the user is entitled to right now, from RevenueCat's view. null = nothing live (Free).
 * A refunded purchase never counts, whatever its dates say.
 */
export function fromSubscriber(s: RcSubscriber, now = new Date()): SubscriptionRow | null {
  for (const [entitlement, plan] of ENTITLEMENT_PLANS) {
    const e = s.entitlements[entitlement];
    if (!e) continue;
    const sub = s.subscriptions[e.product_identifier];
    const expiresAt = d(e.expires_date);
    const grace = d(e.grace_period_expires_date);
    const live = !expiresAt || expiresAt > now || (!!grace && grace > now);
    if (!live || sub?.refunded_at) continue;
    return {
      plan,
      productId: e.product_identifier,
      store: sub?.store ?? 'unknown',
      expiresAt,
      gracePeriodExpiresAt: grace,
      willRenew: !sub?.unsubscribe_detected_at,
      billingIssue: !!sub?.billing_issues_detected_at,
      isSandbox: !!sub?.is_sandbox,
      managementUrl: s.management_url ?? null,
    };
  }
  return null;
}
