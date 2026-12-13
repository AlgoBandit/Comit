import { PassThrough } from 'node:stream';
import { type DataExport, DELETION_GRACE_DAYS, EXPORT_TTL_HOURS } from '@commit/core';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import argon2 from 'argon2';
import { Queue } from 'bullmq';
import { ZipFile } from 'yazl';
import { queueConnection } from '../ai/ai.service.js';
import { MailService } from '../auth/mail.service.js';
import { REVENUECAT, type RevenueCatClient } from '../billing/revenuecat.js';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { Storage } from '../evidence/storage.js';
import type { DataExport as ExportRow, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra.js';

export const EXPORT_QUEUE = 'export';
const DAY = 86_400_000;
const PENDING_INVITE = { acceptedAt: null, rejectedAt: null, revokedAt: null } as const;
type Tx = Prisma.TransactionClient;

/** Account deletion (30-day grace, then a hard delete) and the personal data export. */
@Injectable()
export class PrivacyService implements OnModuleDestroy {
  private readonly log = new Logger(PrivacyService.name);
  private readonly queue: Queue;
  private readonly queueRedis: ReturnType<typeof queueConnection>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
    private readonly mail: MailService,
    @Inject(REVENUECAT) private readonly rc: RevenueCatClient | null,
    @Inject(CONFIG) config: Config,
  ) {
    this.queueRedis = queueConnection(config);
    this.queue = new Queue(EXPORT_QUEUE, { connection: this.queueRedis });
  }

  async onModuleDestroy() {
    await this.queue.close();
    this.queueRedis.disconnect(); // BullMQ never closes a connection it was handed
  }

  // ---- deletion --------------------------------------------------------------------------------

  /** The user asks. Needs their current password, so a stolen session alone can't do it. */
  async requestDeletion(userId: string, password: string, ip?: string) {
    const identity = await this.prisma.authIdentity.findUnique({
      where: { userId_provider: { userId, provider: 'password' } },
    });
    if (!identity?.passwordHash || !(await argon2.verify(identity.passwordHash, password)))
      throw new ApiError(403, 'WRONG_PASSWORD', 'Password is incorrect');
    return this.schedule(userId, false, ip);
  }

  /**
   * Blocks the account now and deletes it after the grace period. Signs out everywhere, closes
   * the user's open invitations and tells members of their shared commitments.
   */
  async schedule(userId: string, byAdmin: boolean, ip?: string) {
    const now = new Date();
    const when = new Date(now.getTime() + DELETION_GRACE_DAYS * DAY);
    const email = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        // An admin may also delete a suspended account; it stays blocked either way.
        where: { id: userId, status: { in: byAdmin ? ['active', 'suspended'] : ['active'] } },
        data: { status: 'pending_deletion', deletionScheduledAt: when, deletionByAdmin: byAdmin },
      });
      if (!count) {
        if (!(await tx.user.count({ where: { id: userId } })))
          throw new ApiError(404, 'NOT_FOUND', 'User not found');
        throw new ApiError(409, 'INVALID_STATE', 'This account is already being deleted');
      }
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'deletion_requested' },
      });
      await tx.invitation.updateMany({
        where: { inviterUserId: userId, ...PENDING_INVITE },
        data: { revokedAt: now },
      });
      await tx.auditLog.create({
        data: {
          userId,
          type: 'deletion_requested',
          ip: ip?.slice(0, 64),
          metadata: { by: byAdmin ? 'admin' : 'user', scheduledFor: when.toISOString() },
        },
      });
      const members = await tx.commitmentMember.findMany({
        where: { commitment: { ownerUserId: userId } },
        select: { userId: true, commitmentId: true, commitment: { select: { title: true } } },
      });
      if (members.length)
        await tx.notification.createMany({
          data: members.map((m) => ({
            userId: m.userId,
            type: 'owner_deleting',
            commitmentId: m.commitmentId,
            title: 'A shared commitment will be deleted',
            body: `"${m.commitment.title}" will be deleted on ${when.toISOString().slice(0, 10)}: its owner is deleting their account. Save anything you need before then.`,
          })),
        });
      return (await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } }))
        .email;
    });
    if (email) this.mail.sendDeletionScheduled(email, when, !byAdmin);
    return { scheduledFor: when.toISOString() };
  }

  /**
   * Back to active. Returns false when there was nothing to cancel (already deleted, or never
   * pending), so callers can refuse instead of signing in to a vanished account.
   */
  async cancel(tx: Tx, userId: string, by: 'user' | 'admin', ip?: string): Promise<boolean> {
    const { count } = await tx.user.updateMany({
      where: {
        id: userId,
        status: 'pending_deletion',
        ...(by === 'user' && { deletionByAdmin: false }),
      },
      data: { status: 'active', deletionScheduledAt: null, deletionByAdmin: false },
    });
    if (count)
      await tx.auditLog.create({
        data: { userId, type: 'deletion_cancelled', ip: ip?.slice(0, 64), metadata: { by } },
      });
    return count > 0;
  }

  /** Worker tick: permanently deletes accounts whose grace period has ended. */
  async purgeDue(now = new Date()): Promise<number> {
    const due = await this.prisma.user.findMany({
      where: { status: 'pending_deletion', deletionScheduledAt: { lte: now } },
      select: { id: true },
      take: 10,
    });
    for (const u of due) {
      try {
        await this.purge(u.id);
      } catch (err) {
        this.log.error({ err, userId: u.id }, 'account deletion failed; retrying next tick');
      }
    }
    return due.length;
  }

  private async purge(userId: string) {
    // Files first, under a row lock: a sign-in that would cancel waits, then finds nothing to cancel.
    const email = await this.prisma.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRaw<{ email: string | null }[]>`
          SELECT email FROM users WHERE id = ${userId}::uuid AND status = 'pending_deletion'
            AND deletion_scheduled_at <= now() FOR UPDATE`;
        if (!row) return undefined;
        const files = await tx.commitmentEvidence.findMany({
          where: { OR: [{ uploadedBy: userId }, { commitment: { ownerUserId: userId } }] },
          select: { objectKey: true },
        });
        const exports = await tx.dataExport.findMany({
          where: { userId, objectKey: { not: null } },
          select: { objectKey: true },
        });
        const keys = [...files.map((f) => f.objectKey), ...exports.map((e) => e.objectKey!)];
        if (keys.length && !this.storage.configured)
          throw new Error('storage is not configured, files cannot be deleted');
        const failed = await this.storage.remove(keys);
        if (failed) throw new Error(`${failed} files could not be deleted`);
        await this.rc?.deleteSubscriber(userId);
        // Cascades to everything the user owns. Their comments and history entries on other
        // people's commitments stay, without a link to them (no foreign key, no name).
        await tx.user.delete({ where: { id: userId } });
        await tx.auditLog.create({
          data: { userId: null, type: 'account_deleted', metadata: { userId, files: keys.length } },
        });
        return row.email;
      },
      { timeout: 120_000 },
    );
    if (email) this.mail.sendAccountDeleted(email);
  }

  // ---- export ----------------------------------------------------------------------------------

  async requestExport(userId: string, ip?: string): Promise<DataExport> {
    if (!this.storage.configured)
      throw new ApiError(503, 'EXPORT_UNAVAILABLE', 'Data export is not set up on this server');
    const row = await this.prisma.$transaction(async (tx) => {
      // One per day; a failed one doesn't count. Locking the user row serialises two quick taps.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const recent = await tx.dataExport.count({
        where: {
          userId,
          status: { not: 'failed' },
          createdAt: { gt: new Date(Date.now() - DAY) },
        },
      });
      if (recent) throw new ApiError(429, 'EXPORT_LIMIT', 'You can request one export per day');
      await tx.auditLog.create({
        data: { userId, type: 'export_requested', ip: ip?.slice(0, 64) },
      });
      return tx.dataExport.create({ data: { userId } });
    });
    await this.queue.add(
      'build',
      { id: row.id },
      { jobId: row.id, attempts: 3, backoff: { type: 'exponential', delay: 30_000 } },
    );
    return dto(row);
  }

  async latestExport(userId: string): Promise<{ export: DataExport | null }> {
    const row = await this.prisma.dataExport.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return { export: row ? dto(row) : null };
  }

  async exportUrl(userId: string, id: string) {
    const row = await this.prisma.dataExport.findFirst({ where: { id, userId } });
    if (!row || row.status !== 'ready' || !row.expiresAt || row.expiresAt <= new Date())
      throw new ApiError(404, 'NOT_FOUND', 'Export not found or expired');
    const name = `commit-export-${row.createdAt.toISOString().slice(0, 10)}.zip`;
    return { url: await this.storage.downloadUrl(row.objectKey!, 'application/zip', name) };
  }

  /** Worker: data.json plus the user's clean proof files, streamed to storage (no size limit in memory). */
  async buildExport(id: string, finalAttempt: boolean) {
    const row = await this.prisma.dataExport.findUnique({ where: { id } });
    if (!row || (row.status !== 'queued' && row.status !== 'building')) return;
    await this.prisma.dataExport.update({ where: { id }, data: { status: 'building' } });
    try {
      const data = await collect(this.prisma, row.userId);
      const files = await this.prisma.commitmentEvidence.findMany({
        where: {
          status: 'clean',
          OR: [{ uploadedBy: row.userId }, { commitment: { ownerUserId: row.userId } }],
        },
        select: { id: true, commitmentId: true, objectKey: true, fileName: true },
      });
      const zip = new ZipFile();
      const out = new PassThrough();
      zip.on('error', (err: Error) => out.destroy(err)); // fails the upload instead of hanging it
      let size = 0;
      zip.outputStream.on('data', (c: Buffer) => (size += c.length));
      zip.outputStream.pipe(out);
      zip.addBuffer(Buffer.from(JSON.stringify(data, jsonSafe, 2)), 'data.json');
      zip.addBuffer(Buffer.from(README), 'README.txt');
      for (const f of files) {
        // Photos and PDFs are already compressed. Names are server-built, so no path tricks.
        zip.addReadStreamLazy(
          `files/${f.commitmentId}/${f.id}-${safeName(f.fileName)}`,
          { compress: false },
          (cb) => {
            this.storage.stream(f.objectKey).then(
              (s) => void cb(null, s),
              (err: Error) => void cb(err, null as never),
            );
          },
        );
      }
      zip.end();
      const key = `exports/${row.userId}/${id}.zip`;
      await this.storage.put(key, out, 'application/zip');
      const now = new Date();
      await this.prisma
        .$transaction(async (tx) => {
          await tx.dataExport.update({
            where: { id },
            data: {
              status: 'ready',
              objectKey: key,
              sizeBytes: size,
              finishedAt: now,
              expiresAt: new Date(now.getTime() + EXPORT_TTL_HOURS * 3_600_000),
            },
          });
          await tx.notification.create({
            data: {
              userId: row.userId,
              type: 'export_ready',
              title: 'Your data export is ready',
              body: `Download it from Profile → Privacy & data within ${EXPORT_TTL_HOURS} hours.`,
            },
          });
        })
        .catch(async (err: unknown) => {
          await this.storage.remove([key]); // e.g. the account was deleted meanwhile: no orphan file
          throw err;
        });
    } catch (err) {
      if (!(await this.prisma.dataExport.count({ where: { id } }))) return; // account gone: nothing to retry
      if (finalAttempt)
        await this.prisma.dataExport.update({
          where: { id },
          data: { status: 'failed', finishedAt: new Date() },
        });
      throw err; // BullMQ retries until the last attempt
    }
  }

  /**
   * Worker tick: deletes what is no longer needed (DATA_RETENTION.md). Ended sessions and
   * email links after 30 days, finished AI capture jobs (they hold extracted text) after 30 days,
   * notifications after a year, user security events after 13 months.
   */
  async sweepRetention(now = new Date()) {
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const d30 = ago(30);
    await this.prisma.session.deleteMany({
      where: {
        OR: [
          { revokedAt: { lt: d30 } },
          { refreshExpiresAt: { lt: d30 } },
          { absoluteExpiresAt: { lt: d30 } },
        ],
      },
    });
    await this.prisma.emailToken.deleteMany({ where: { expiresAt: { lt: d30 } } });
    await this.prisma.captureJob.deleteMany({ where: { finishedAt: { lt: d30 } } });
    await this.prisma.notification.deleteMany({ where: { createdAt: { lt: ago(365) } } });
    await this.prisma.auditLog.deleteMany({ where: { createdAt: { lt: ago(400) } } });
  }

  /** Worker tick: deletes export files after their download window. */
  async expireExports(now = new Date()) {
    const old = await this.prisma.dataExport.findMany({
      where: { status: 'ready', expiresAt: { lte: now } },
      select: { id: true, objectKey: true },
      take: 100,
    });
    for (const e of old) {
      if (await this.storage.remove([e.objectKey!])) continue; // try again next tick
      await this.prisma.dataExport.update({
        where: { id: e.id },
        data: { status: 'expired', objectKey: null },
      });
    }
  }
}

const dto = (r: ExportRow): DataExport => ({
  id: r.id,
  status: r.status,
  sizeBytes: r.sizeBytes === null ? null : Number(r.sizeBytes),
  createdAt: r.createdAt.toISOString(),
  expiresAt: r.expiresAt?.toISOString() ?? null,
});

const jsonSafe = (_k: string, v: unknown) => (typeof v === 'bigint' ? v.toString() : v);
const safeName = (n: string) => n.replace(/[^\w.\- ]+/g, '_').slice(0, 100) || 'file';

const README = `COMMIT data export

data.json  everything stored about you, in JSON: account, profile, preferences, people,
           categories, the commitments you own (with parties, history, comments, links,
           sharing and proof-file details), the commitments shared with you, comments you wrote
           on other people's commitments, reminders, notifications, devices, subscription,
           AI usage, capture jobs, support conversations, security events and past exports.
files/     your proof files, in folders named by commitment id.

Not included: passwords and sign-in tokens (stored only as one-way hashes), push tokens, and
other people's private data.
`;

/** Everything about one user. Secrets (password hashes, token hashes, push tokens) are never selected. */
async function collect(db: PrismaService, userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      emailVerifiedAt: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      identities: { select: { provider: true, createdAt: true } },
      profile: { select: { displayName: true } },
      preferences: { omit: { userId: true } },
      contacts: { omit: { ownerUserId: true } },
      categories: { omit: { ownerUserId: true } },
      commitments: {
        omit: { ownerUserId: true },
        include: {
          participants: true,
          events: { orderBy: { occurredAt: 'asc' } },
          comments: { orderBy: { createdAt: 'asc' } },
          dependsOn: { select: { dependsOnId: true, createdAt: true } },
          evidence: { omit: { objectKey: true } },
          members: { select: { access: true, createdAt: true } },
          invitations: { omit: { tokenHash: true } },
        },
      },
      memberships: {
        select: {
          access: true,
          createdAt: true,
          commitment: { select: { id: true, title: true } },
        },
      },
      reminders: true,
      notifications: true,
      devices: { omit: { pushToken: true, userId: true } },
      subscription: true,
      aiUsage: true,
      captureJobs: true,
      supportTickets: {
        omit: { assigneeAdminId: true },
        include: {
          messages: {
            select: { body: true, createdAt: true, adminId: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
      auditLogs: {
        select: { type: true, ip: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      },
      dataExports: { select: { status: true, createdAt: true, finishedAt: true } },
    },
  });
  const commentsElsewhere = await db.commitmentComment.findMany({
    where: { authorUserId: userId, commitment: { ownerUserId: { not: userId } } },
    select: { commitmentId: true, body: true, createdAt: true },
  });
  return {
    exportedAt: new Date().toISOString(),
    ...user,
    supportTickets: user.supportTickets.map((t) => ({
      ...t,
      // Which admin answered is internal; only "you" or "support" is the user's data.
      messages: t.messages.map(({ adminId, ...m }) => ({
        ...m,
        from: adminId ? 'support' : 'you',
      })),
    })),
    commentsOnSharedCommitments: commentsElsewhere,
  };
}
