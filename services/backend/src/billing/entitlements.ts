import { PLAN_LIMITS, type Plan, type PlanLimits } from '@commit/core';
import type { Prisma } from '../generated/prisma/client.js';

type Db = Prisma.TransactionClient;

/** A paid plan counts while unexpired or inside the store's grace period. */
export function isLive(
  s: { expiresAt: Date | null; gracePeriodExpiresAt: Date | null },
  now = new Date(),
): boolean {
  return (
    !s.expiresAt || s.expiresAt > now || (!!s.gracePeriodExpiresAt && s.gracePeriodExpiresAt > now)
  );
}

/** The only place a user's plan is decided; clients never send it. */
export async function planOf(db: Db, userId: string, now = new Date()): Promise<Plan> {
  const s = await db.subscription.findUnique({
    where: { userId },
    select: { plan: true, expiresAt: true, gracePeriodExpiresAt: true },
  });
  return s && isLive(s, now) ? (s.plan as Plan) : 'free';
}

export async function limitsOf(db: Db, userId: string): Promise<PlanLimits> {
  return PLAN_LIMITS[await planOf(db, userId)];
}

// ---------- what counts against the limits (one definition each) ----------

export const ACTIVE: Prisma.CommitmentWhereInput = {
  agreementState: { not: 'cancelled' },
  fulfillmentState: { not: 'completed' },
};

export const PENDING_INVITE = { acceptedAt: null, rejectedAt: null, revokedAt: null } as const;

/** Shared = has a member or a live pending invitation. */
export const sharedWhere = (now = new Date()): Prisma.CommitmentWhereInput => ({
  OR: [
    { members: { some: {} } },
    { invitations: { some: { ...PENDING_INVITE, expiresAt: { gt: now } } } },
  ],
});

export const countActive = (db: Db, userId: string) =>
  db.commitment.count({ where: { ownerUserId: userId, ...ACTIVE } });

export const countShared = (db: Db, userId: string) =>
  db.commitment.count({
    where: { ownerUserId: userId, archivedAt: null, ...ACTIVE, ...sharedWhere() },
  });

/** The owner's files, whoever uploaded them; rejected files are already deleted. */
export async function storageUsed(db: Db, userId: string): Promise<number> {
  const r = await db.commitmentEvidence.aggregate({
    where: { commitment: { ownerUserId: userId }, status: { not: 'rejected' } },
    _sum: { sizeBytes: true },
  });
  return r._sum.sizeBytes ?? 0;
}

/** AI operations are counted per calendar month in UTC. */
export const aiPeriod = (at = new Date()) => at.toISOString().slice(0, 7);
