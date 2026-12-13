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

export { TICK_QUEUE };

/** Separate process from the API, same code: capture jobs, file scans, and a one-minute tick. */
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
    new Worker(TICK_QUEUE, () => tick(notifications, evidence), { connection: connection() }),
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

/** Fires due reminders, delivers push/email for new inbox rows, drops abandoned uploads. */
export async function tick(notifications: NotificationsService, evidence: EvidenceService) {
  while ((await notifications.fireReminders()) > 0); // drain in batches
  while ((await notifications.deliver()) > 0);
  await evidence.sweepAbandoned();
}

if (process.argv[1]?.endsWith('worker.js')) void main();
