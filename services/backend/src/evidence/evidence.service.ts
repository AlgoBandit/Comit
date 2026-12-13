import { randomUUID } from 'node:crypto';
import { type CreateEvidence, EVIDENCE_TYPES, type Evidence } from '@commit/core';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { queueConnection } from '../ai/ai.service.js';
import { CommitmentsService } from '../commitments/commitments.service.js';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import type { CommitmentEvidence } from '../generated/prisma/client.js';
import { limitsOf, storageUsed } from '../billing/entitlements.js';
import { PrismaService } from '../infra.js';
import { displayName, notifyOthers } from '../notifications/notify.js';
import { sniff, Storage } from './storage.js';

export const EVIDENCE_QUEUE = 'evidence';
const notFound = () => new ApiError(404, 'NOT_FOUND', 'Evidence not found');

@Injectable()
export class EvidenceService implements OnModuleDestroy {
  private readonly log = new Logger(EvidenceService.name);
  private readonly queue: Queue;
  private readonly queueRedis: ReturnType<typeof queueConnection>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly commitments: CommitmentsService,
    private readonly storage: Storage,
    @Inject(CONFIG) config: Config,
  ) {
    this.queueRedis = queueConnection(config);
    this.queue = new Queue(EVIDENCE_QUEUE, { connection: this.queueRedis });
  }

  async onModuleDestroy() {
    await this.queue.close();
    this.queueRedis.disconnect(); // BullMQ never closes a connection it was handed
  }

  private ready() {
    if (!this.storage.available)
      throw new ApiError(503, 'EVIDENCE_UNAVAILABLE', 'File uploads are not set up on this server');
  }

  async list(userId: string, commitmentId: string): Promise<{ items: Evidence[] }> {
    await this.commitments.access(this.prisma, userId, commitmentId, 'view');
    const rows = await this.prisma.commitmentEvidence.findMany({
      where: { commitmentId, OR: [{ status: { not: 'awaiting_upload' } }, { uploadedBy: userId }] },
      include: { uploader: { select: { profile: { select: { displayName: true } } } } },
      orderBy: { createdAt: 'asc' },
    });
    return { items: rows.map((r) => dto(r, r.uploader.profile?.displayName ?? 'Someone')) };
  }

  /** Step 1: reserve storage and hand out a 15-minute upload link. Anyone who can comment may add proof. */
  async create(userId: string, commitmentId: string, input: CreateEvidence) {
    this.ready();
    const row = await this.prisma.$transaction(async (tx) => {
      await this.commitments.access(tx, userId, commitmentId, 'comment');
      const { ownerUserId } = await tx.commitment.findUniqueOrThrow({
        where: { id: commitmentId },
        select: { ownerUserId: true },
      });
      // The owner's storage is what counts, whoever uploads; locked so parallel uploads can't overshoot.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ownerUserId}, 0))`;
      const limit = (await limitsOf(tx, ownerUserId)).storageBytes;
      if ((await storageUsed(tx, ownerUserId)) + input.sizeBytes > limit)
        throw new ApiError(403, 'PLAN_LIMIT_STORAGE', 'The storage for this plan is full');
      return tx.commitmentEvidence.create({
        data: {
          commitmentId,
          uploadedBy: userId,
          objectKey: `evidence/${commitmentId}/${randomUUID()}.${EVIDENCE_TYPES[input.mimeType]}`,
          fileName: input.fileName.replace(/[\u0000-\u001f/\\]/g, '_'),
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
        },
      });
    });
    const uploadUrl = await this.storage.uploadUrl(row.objectKey, row.mimeType);
    return { ...dto(row, await displayName(this.prisma, userId)), uploadUrl };
  }

  /** Step 2: the app says the upload finished; the file is checked before anyone can open it. */
  async complete(userId: string, commitmentId: string, id: string) {
    this.ready();
    await this.commitments.access(this.prisma, userId, commitmentId, 'comment');
    const row = await this.prisma.commitmentEvidence.findFirst({
      where: { id, commitmentId, uploadedBy: userId },
    });
    if (!row) throw notFound();
    if (row.status !== 'awaiting_upload')
      throw new ApiError(409, 'ALREADY_UPLOADED', 'This file was already submitted');
    const size = await this.storage.size(row.objectKey);
    if (size === null) throw new ApiError(409, 'UPLOAD_MISSING', 'The file has not arrived yet');
    const { count } = await this.prisma.commitmentEvidence.updateMany({
      where: { id, status: 'awaiting_upload' },
      data: { status: 'scanning' },
    });
    if (count)
      await this.queue.add(
        'scan',
        { id },
        {
          jobId: id,
          attempts: 5,
          backoff: { type: 'exponential', delay: 10_000 },
          removeOnComplete: true,
        },
      );
    return this.list(userId, commitmentId).then((l) => l.items.find((e) => e.id === id)!);
  }

  /** Worker: ClamAV, size, then real type. Anything wrong is deleted, never served. */
  async scan(id: string) {
    const row = await this.prisma.commitmentEvidence.findUnique({ where: { id } });
    if (!row || row.status !== 'scanning') return;
    let reason: string | null = null;
    const data = await this.storage.read(row.objectKey);
    const found = await this.storage.scan(data); // throws if clamd is down: BullMQ retries
    if (found) {
      reason = 'malware';
      this.log.warn({ evidenceId: id, signature: found }, 'malware rejected');
    } else if (data.length !== row.sizeBytes) reason = 'size_mismatch';
    else if (!sniff(data, row.mimeType)) reason = 'type_mismatch';
    await this.prisma.$transaction(async (tx) => {
      await tx.commitmentEvidence.update({
        where: { id },
        data: reason ? { status: 'rejected', rejectReason: reason } : { status: 'clean' },
      });
      await tx.commitmentEvent.create({
        data: {
          commitmentId: row.commitmentId,
          actorUserId: row.uploadedBy,
          type: reason ? 'evidence_rejected' : 'evidence_added',
          after: { evidenceId: id, fileName: row.fileName, ...(reason && { reason }) },
        },
      });
      if (reason) {
        await tx.notification.create({
          data: {
            userId: row.uploadedBy,
            type: 'evidence_rejected',
            commitmentId: row.commitmentId,
            title: row.fileName,
            body: REASONS[reason] ?? 'The file was rejected',
          },
        });
      } else {
        await notifyOthers(
          tx,
          row.commitmentId,
          row.uploadedBy,
          'commitment_changed',
          `added proof: ${row.fileName}`,
        );
      }
    });
    if (reason) await this.storage.remove([row.objectKey]);
  }

  async url(userId: string, commitmentId: string, id: string) {
    this.ready();
    await this.commitments.access(this.prisma, userId, commitmentId, 'view');
    const row = await this.prisma.commitmentEvidence.findFirst({ where: { id, commitmentId } });
    if (!row) throw notFound();
    if (row.status !== 'clean')
      throw new ApiError(409, 'EVIDENCE_NOT_READY', 'This file is not available');
    return { url: await this.storage.downloadUrl(row.objectKey, row.mimeType, row.fileName) };
  }

  /** The uploader or the owner removes a file. */
  async remove(userId: string, commitmentId: string, id: string) {
    const key = await this.prisma.$transaction(async (tx) => {
      const have = await this.commitments.access(tx, userId, commitmentId, 'view');
      const row = await tx.commitmentEvidence.findFirst({ where: { id, commitmentId } });
      if (!row) throw notFound();
      if (have !== 'owner' && row.uploadedBy !== userId)
        throw new ApiError(403, 'FORBIDDEN', 'Only the owner or the uploader can remove this file');
      await tx.commitmentEvidence.delete({ where: { id } });
      if (row.status === 'clean')
        await tx.commitmentEvent.create({
          data: {
            commitmentId,
            actorUserId: userId,
            type: 'evidence_removed',
            before: { fileName: row.fileName },
          },
        });
      return row.objectKey;
    });
    await this.storage.remove([key]);
  }

  /** Worker: uploads never finished within an hour are dropped. */
  async sweepAbandoned(now = new Date()) {
    const stale = await this.prisma.commitmentEvidence.findMany({
      where: { status: 'awaiting_upload', createdAt: { lt: new Date(now.getTime() - 3_600_000) } },
      select: { id: true, objectKey: true },
      take: 500,
    });
    if (!stale.length) return;
    await this.storage.remove(stale.map((s) => s.objectKey));
    await this.prisma.commitmentEvidence.deleteMany({
      where: { id: { in: stale.map((s) => s.id) } },
    });
  }
}

const REASONS: Record<string, string> = {
  malware: 'The file was rejected by the malware scan and deleted',
  type_mismatch: 'The file is not the type it claims to be and was deleted',
  size_mismatch: 'The upload was incomplete and was deleted',
};

function dto(r: CommitmentEvidence, uploadedBy: string): Evidence {
  return {
    id: r.id,
    fileName: r.fileName,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    status: r.status,
    uploadedBy,
    uploaderId: r.uploadedBy,
    createdAt: r.createdAt.toISOString(),
  };
}
