import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Worker } from 'bullmq';
import { Logger } from 'nestjs-pino';
import { CAPTURE_QUEUE, AiService, queueConnection } from './ai/ai.service.js';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';

/** Separate process from the API, same code. Runs capture jobs. */
async function main() {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(config), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  const ai = app.get(AiService);
  const worker = new Worker(
    CAPTURE_QUEUE,
    (job) => ai.processCapture((job.data as { id: string }).id),
    {
      connection: queueConnection(config),
      concurrency: 4,
    },
  );
  const stop = async () => {
    await worker.close();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop());
  process.on('SIGINT', () => void stop());
}

void main();
