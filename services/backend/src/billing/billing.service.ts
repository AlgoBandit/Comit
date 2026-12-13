import { createHash, timingSafeEqual } from 'node:crypto';
import { PLAN_LIMITS, type SubscriptionStatus, type Usage } from '@commit/core';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { PrismaService } from '../infra.js';
import { aiPeriod, countActive, countShared, isLive, planOf, storageUsed } from './entitlements.js';
import { fromSubscriber, REVENUECAT, type RevenueCatClient } from './revenuecat.js';

/** Event types we expect; anything else is stored and logged as a warning, then handled the same way. */
const KNOWN_EVENTS = new Set([
  'TEST',
  'INITIAL_PURCHASE',
  'RENEWAL',
  'CANCELLATION',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_PAUSED',
  'EXPIRATION',
  'BILLING_ISSUE',
  'PRODUCT_CHANGE',
  'SUBSCRIPTION_EXTENDED',
  'REFUND_REVERSED',
  'TRANSFER',
]);

export const webhookSchema = z.object({
  event: z.object({
    id: z.string().min(1).max(100),
    type: z.string().min(1).max(60),
    app_user_id: z.string().max(200).optional(),
    original_app_user_id: z.string().max(200).optional(),
    aliases: z.array(z.string().max(200)).max(100).optional(),
    transferred_to: z.array(z.string().max(200)).max(100).optional(),
    transferred_from: z.array(z.string().max(200)).max(100).optional(),
  }),
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest = (v: string) => createHash('sha256').update(v).digest();

@Injectable()
export class BillingService {
  private readonly log = new Logger(BillingService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(REVENUECAT) private readonly rc: RevenueCatClient | null,
  ) {}

  async status(userId: string, now = new Date()): Promise<SubscriptionStatus> {
    const s = await this.prisma.subscription.findUnique({ where: { userId } });
    const billingAvailable = this.rc !== null;
    if (!s || !isLive(s, now))
      return {
        plan: 'free',
        status: 'none',
        expiresAt: null,
        store: null,
        managementUrl: null,
        billingAvailable,
      };
    return {
      plan: s.plan as SubscriptionStatus['plan'],
      status: s.billingIssue ? 'billing_issue' : s.willRenew ? 'active' : 'cancelled',
      expiresAt: s.expiresAt?.toISOString() ?? null,
      store: s.store,
      managementUrl: s.managementUrl,
      billingAvailable,
    };
  }

  async usage(userId: string): Promise<Usage> {
    const db = this.prisma;
    const [plan, active, shared, storage, ai] = await Promise.all([
      planOf(db, userId),
      countActive(db, userId),
      countShared(db, userId),
      storageUsed(db, userId),
      db.aiUsage.findUnique({ where: { userId_period: { userId, period: aiPeriod() } } }),
    ]);
    const l = PLAN_LIMITS[plan];
    return {
      plan,
      limits: {
        activeCommitments: l.activeCommitments,
        aiOpsPerMonth: l.aiOpsPerMonth,
        activeSharedCommitments: l.activeSharedCommitments,
        storageBytes: l.storageBytes,
      },
      used: {
        activeCommitments: active,
        aiOpsPerMonth: ai?.ops ?? 0,
        activeSharedCommitments: shared,
        storageBytes: storage,
      },
    };
  }

  /** Re-reads the user from RevenueCat and stores what they are entitled to. Used after purchase/restore and by webhooks. */
  async sync(userId: string): Promise<SubscriptionStatus> {
    if (!this.rc)
      throw new ApiError(503, 'BILLING_UNAVAILABLE', 'Purchases are not set up on this server');
    const row = fromSubscriber(await this.rc.subscriber(userId));
    if (row) {
      const data = { ...row, syncedAt: new Date() };
      await this.prisma.subscription.upsert({
        where: { userId },
        update: data,
        create: { userId, ...data },
      });
    } else {
      // Nothing live (expired, refunded, never bought): Free. Data is never deleted or hidden.
      await this.prisma.subscription.deleteMany({ where: { userId } });
    }
    return this.status(userId);
  }

  /** RevenueCat webhook. Authenticated with a shared secret; the event only triggers a re-fetch. */
  async webhook(authorization: string | undefined, body: unknown): Promise<void> {
    const secret = this.config.REVENUECAT_WEBHOOK_AUTH;
    if (!secret) throw new ApiError(503, 'BILLING_UNAVAILABLE', 'Webhooks are not set up');
    if (!authorization || !timingSafeEqual(digest(authorization), digest(secret)))
      throw new ApiError(401, 'UNAUTHORIZED', 'Bad webhook authorization');
    const parsed = webhookSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, 'VALIDATION_FAILED', 'Not a RevenueCat event');
    const e = parsed.data.event;

    // Our app user id is the user's uuid; anonymous RevenueCat ids are ignored.
    const ids = [
      e.app_user_id,
      e.original_app_user_id,
      ...(e.aliases ?? []),
      ...(e.transferred_to ?? []),
      ...(e.transferred_from ?? []),
    ].filter((v): v is string => !!v && UUID.test(v));
    const users = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: [...new Set(ids)] } },
          select: { id: true },
        })
      : [];
    const known = KNOWN_EVENTS.has(e.type);
    if (!known) this.log.warn({ eventId: e.id, type: e.type }, 'unknown RevenueCat event type');

    const { count } = await this.prisma.billingEvent.createMany({
      data: [
        {
          id: e.id,
          type: e.type,
          appUserId: e.app_user_id ?? '',
          userId: users[0]?.id ?? null,
          known,
        },
      ],
      skipDuplicates: true,
    });
    if (!count) {
      const seen = await this.prisma.billingEvent.findUnique({ where: { id: e.id } });
      if (seen?.processedAt) return; // retry of a finished event
    }
    // A transfer can move a purchase between two of our users: re-read both.
    for (const u of users) await this.sync(u.id); // throws → 5xx → RevenueCat retries
    await this.prisma.billingEvent.update({
      where: { id: e.id },
      data: { processedAt: new Date() },
    });
  }
}
