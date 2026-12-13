import { type Deadline, isActive, reminderTimes } from '@commit/core';
import type { Prisma } from '../generated/prisma/client.js';

type Tx = Prisma.TransactionClient;

export function deadlineOf(r: {
  deadlineKind: string;
  deadlineDate: Date | null;
  deadlineAt: Date | null;
  deadlineTz: string | null;
}): Deadline {
  if (r.deadlineKind === 'date')
    return { kind: 'date', date: r.deadlineDate!.toISOString().slice(0, 10), tz: r.deadlineTz! };
  if (r.deadlineKind === 'datetime')
    return { kind: 'datetime', at: r.deadlineAt!, tz: r.deadlineTz! };
  return { kind: 'none' };
}

/**
 * Rebuilds a commitment's reminders for the owner and every member. Runs in the same transaction
 * as the change. Times already passed are not recreated, so editing never repeats a sent reminder.
 */
export async function syncReminders(tx: Tx, commitmentId: string, now = new Date()) {
  const c = await tx.commitment.findUniqueOrThrow({
    where: { id: commitmentId },
    select: {
      ownerUserId: true,
      agreementState: true,
      fulfillmentState: true,
      archivedAt: true,
      deadlineKind: true,
      deadlineDate: true,
      deadlineAt: true,
      deadlineTz: true,
      members: { select: { userId: true } },
    },
  });
  await tx.reminder.deleteMany({ where: { commitmentId } });
  if (c.archivedAt || !isActive({ agreement: c.agreementState, fulfillment: c.fulfillmentState }))
    return;
  const users = [c.ownerUserId, ...c.members.map((m) => m.userId)];
  const times = reminderTimes(deadlineOf(c), now);
  if (!times.length) return;
  await tx.reminder.createMany({
    data: users.flatMap((userId) =>
      times.map((t) => ({ commitmentId, userId, kind: t.kind, fireAt: t.at })),
    ),
  });
}

export async function displayName(tx: Tx, userId: string): Promise<string> {
  const p = await tx.userProfile.findUnique({ where: { userId }, select: { displayName: true } });
  return p?.displayName ?? 'Someone';
}

/**
 * Tells everyone else on a commitment (owner and members, never the actor) about a change.
 * Inbox rows are written here; the worker delivers push and email for them.
 */
export async function notifyOthers(
  tx: Tx,
  commitmentId: string,
  actorUserId: string,
  type: 'commitment_changed' | 'comment_added',
  what: string,
) {
  const c = await tx.commitment.findUniqueOrThrow({
    where: { id: commitmentId },
    select: { title: true, ownerUserId: true, members: { select: { userId: true } } },
  });
  const others = [c.ownerUserId, ...c.members.map((m) => m.userId)].filter(
    (u) => u !== actorUserId,
  );
  if (!others.length) return;
  const wanted = await tx.userPreferences.findMany({
    where: { userId: { in: others }, notifyChanges: false },
    select: { userId: true },
  });
  const muted = new Set(wanted.map((w) => w.userId));
  const name = await displayName(tx, actorUserId);
  await tx.notification.createMany({
    data: others
      .filter((u) => !muted.has(u))
      .map((userId) => ({ userId, type, commitmentId, title: c.title, body: `${name} ${what}` })),
  });
}
