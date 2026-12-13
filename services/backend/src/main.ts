import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule, configureApp } from './app.module.js';
import { loadConfig } from './config.js';

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    bufferLogs: true,
    bodyParser: false, // re-added with a size limit in configureApp
  });
  app.useLogger(app.get(Logger));
  configureApp(app, config.TRUST_PROXY);
  await app.listen(config.PORT);
}

await bootstrap();
