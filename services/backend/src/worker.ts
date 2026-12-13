import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Queue, Worker } from 'bullmq';
import { Logger } from 'nestjs-pino';
import { AiService, CAPTURE_QUEUE, queueConnection } from './ai/ai.service.js';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { TICK_QUEUE } from './infra.js';
import { EVIDENCE_QUEUE, EvidenceService } from './evidence/evidence.service.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { EXPORT_QUEUE, PrivacyService } from './privacy/privacy.service.js';

export { TICK_QUEUE };

/** Separate process from the API, same code: capture jobs, file scans, exports, and a one-minute tick. */
async function main() {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(config), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  const ai = app.get(AiService);
  const evidence = app.get(EvidenceService);
  const notifications = app.get(NotificationsService);
  const privacy = app.get(PrivacyService);
  const connection = () => queueConnection(config);

  // One scheduled job per minute, however many workers run (BullMQ dedupes the scheduler).
  const tickQueue = new Queue(TICK_QUEUE, { connection: connection() });
  await tickQueue.upsertJobScheduler('every-minute', { every: 60_000 }, { name: 'tick' });

  const workers = [
    new Worker(CAPTURE_QUEUE, (job) => ai.processCapture((job.data as { id: string }).id), {
      connection: connection(),
      concurrency: 4,
    }),
    new Worker(EVIDENCE_QUEUE, (job) => evidence.scan((job.data as { id: string }).id), {
      connection: connection(),
      concurrency: 2,
    }),
    new Worker(
      EXPORT_QUEUE,
      (job) =>
        privacy.buildExport(
          (job.data as { id: string }).id,
          job.attemptsMade + 1 >= (job.opts.attempts ?? 1),
        ),
      { connection: connection(), concurrency: 1 }, // one ZIP at a time: they can be large
    ),
    new Worker(TICK_QUEUE, () => tick(notifications, evidence, privacy), {
      connection: connection(),
    }),
  ];
  const stop = async () => {
    await Promise.all(workers.map((w) => w.close()));
    await tickQueue.close();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
}

/**
 * Fires due reminders, delivers push/email for new inbox rows, drops abandoned uploads, deletes
 * accounts whose grace period ended, export files past their download window, and old data
 * past its retention period.
 */
export async function tick(
  notifications: NotificationsService,
  evidence: EvidenceService,
  privacy: PrivacyService,
) {
  while ((await notifications.fireReminders()) > 0); // drain in batches
  while ((await notifications.deliver()) > 0);
  await evidence.sweepAbandoned();
  await privacy.purgeDue(); // at most 10 a minute; failures retry next tick
  await privacy.expireExports();
  await privacy.sweepRetention();
}

if (process.argv[1]?.endsWith('worker.js')) void main();
