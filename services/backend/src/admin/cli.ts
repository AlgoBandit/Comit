import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { adminInviteSchema } from '@commit/core';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { loadConfig } from '../config.js';
import { PrismaService } from '../infra.js';
import { AdminAuthService } from './admin-auth.service.js';

/**
 * Creates the first owner on the server (there is no admin sign-up):
 *   npm run admin:create-owner -- --email you@example.com --name "Your Name"
 * Works only while no owner exists; later admins are invited from the console.
 */
async function main() {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const input = adminInviteSchema.parse({ ...values, role: 'owner' });
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(loadConfig()), {
    logger: false,
  });
  try {
    if (await app.get(PrismaService).adminUser.count({ where: { role: 'owner' } }))
      throw new Error('An owner already exists. Invite more admins from the admin console.');
    const { link } = await app.get(AdminAuthService).invite(input);
    await app
      .get(AdminAuthService)
      .audit({ adminId: null, action: 'cli.create_owner', status: 201 });
    // Printed for the operator who ran this on the server; it was also emailed.
    console.log(`Owner created. Setup link (single use, 48 hours):\n${link}`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
