import { type AdminLogin, type AdminRole, type AdminSetup } from '@commit/core';
import { Inject, Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';
import { hashToken, newToken } from '../auth/auth.service.js';
import { MailService } from '../auth/mail.service.js';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { PrismaService, RedisService } from '../infra.js';
import { base32, newTotpSecret, open, otpauthUrl, seal, verifyTotp } from './totp.js';

const MIN = 60_000;
export const ADMIN_SESSION_MS = 12 * 60 * MIN; // absolute
export const ADMIN_IDLE_MS = 30 * MIN;
const SETUP_TTL_MS = 48 * 60 * MIN;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_SEC = 15 * 60;

export interface AdminContext {
  adminId: string;
  sessionId: string;
  role: AdminRole;
  name: string;
  email: string;
  csrfToken: string;
}

export interface AuditEntry {
  adminId: string | null;
  action: string;
  status: number;
  targetType?: string | null;
  targetId?: string | null;
  justification?: string | null;
  ip?: string | null;
}

@Injectable()
export class AdminAuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mail: MailService,
    @Inject(CONFIG) private readonly config: Config,
  ) {}

  private key(): Buffer {
    if (!this.config.ADMIN_SECRET_KEY)
      throw new ApiError(
        503,
        'ADMIN_UNAVAILABLE',
        'The admin console is not set up on this server',
      );
    return Buffer.from(this.config.ADMIN_SECRET_KEY, 'base64');
  }

  audit(e: AuditEntry) {
    return this.prisma.adminAuditLog.create({
      data: {
        adminId: e.adminId,
        action: e.action.slice(0, 120),
        status: e.status,
        targetType: e.targetType ?? null,
        targetId: e.targetId?.slice(0, 100) ?? null,
        justification: e.justification ?? null,
        ip: e.ip?.slice(0, 64) ?? null,
      },
    });
  }

  /** Creates an admin who must finish setup (password + authenticator) through a one-time link. */
  async invite(input: { email: string; name: string; role: AdminRole }) {
    this.key();
    const token = newToken();
    const admin = await this.prisma.adminUser
      .create({
        data: {
          ...input,
          setupTokenHash: hashToken(token),
          setupExpiresAt: new Date(Date.now() + SETUP_TTL_MS),
        },
      })
      .catch((err: unknown) => {
        if ((err as { code?: string }).code === 'P2002')
          throw new ApiError(409, 'ADMIN_EXISTS', 'An admin with this email already exists');
        throw err;
      });
    const link = `${this.config.ADMIN_BASE_URL!.replace(/\/$/, '')}/setup?token=${encodeURIComponent(token)}`;
    await this.mail.sendAdminSetup(admin.email, admin.name, link);
    return { admin, link };
  }

  private async bySetupToken(token: string) {
    const admin = await this.prisma.adminUser.findUnique({
      where: { setupTokenHash: hashToken(token) },
    });
    if (!admin || admin.disabledAt || !admin.setupExpiresAt || admin.setupExpiresAt < new Date())
      throw new ApiError(400, 'INVALID_TOKEN', 'This setup link is invalid or has expired');
    return admin;
  }

  /** Shows the authenticator secret. The same secret is returned until setup finishes. */
  async setupPreview(token: string) {
    const key = this.key();
    let admin = await this.bySetupToken(token);
    if (!admin.totpSecretEnc)
      admin = await this.prisma.adminUser.update({
        where: { id: admin.id },
        data: { totpSecretEnc: seal(key, newTotpSecret()) },
      });
    const secret = open(key, admin.totpSecretEnc!);
    return {
      email: admin.email,
      name: admin.name,
      secret: base32(secret),
      otpauthUrl: otpauthUrl(admin.email, secret),
    };
  }

  async completeSetup(input: AdminSetup, ip?: string) {
    const key = this.key();
    const admin = await this.bySetupToken(input.token);
    if (!admin.totpSecretEnc)
      throw new ApiError(400, 'SETUP_NOT_STARTED', 'Open the setup page first');
    const step = verifyTotp(open(key, admin.totpSecretEnc), input.code);
    if (step === null)
      throw new ApiError(
        400,
        'INVALID_CODE',
        'That code is not right. Check the time on your phone.',
      );
    const { count } = await this.prisma.adminUser.updateMany({
      where: { id: admin.id, setupTokenHash: hashToken(input.token) }, // single use under races
      data: {
        passwordHash: await argon2.hash(input.password, { type: argon2.argon2id }),
        totpLastStep: BigInt(step),
        setupTokenHash: null,
        setupExpiresAt: null,
      },
    });
    if (!count)
      throw new ApiError(400, 'INVALID_TOKEN', 'This setup link is invalid or has expired');
    await this.audit({ adminId: admin.id, action: 'auth.setup', status: 200, ip });
  }

  /** Password and authenticator code in one step; every failure gives the same answer. */
  async login(input: AdminLogin, ip?: string) {
    const key = this.key();
    const failKey = `adminfail:${hashToken(input.email)}`;
    if (Number(await this.redis.get(failKey)) >= MAX_FAILURES)
      throw new ApiError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many failed sign-in attempts. Try again in 15 minutes.',
      );

    const admin = await this.prisma.adminUser.findUnique({ where: { email: input.email } });
    this.dummyHash ??= argon2.hash(newToken(), { type: argon2.argon2id });
    const passwordOk = await argon2.verify(
      admin?.passwordHash ?? (await this.dummyHash),
      input.password,
    );
    const step =
      passwordOk && admin?.totpSecretEnc
        ? verifyTotp(open(key, admin.totpSecretEnc), input.code)
        : null;
    // A step not newer than the last accepted one is a replayed code.
    const fresh =
      step !== null &&
      admin !== null &&
      (
        await this.prisma.adminUser.updateMany({
          where: {
            id: admin.id,
            disabledAt: null,
            passwordHash: { not: null },
            OR: [{ totpLastStep: null }, { totpLastStep: { lt: BigInt(step) } }],
          },
          data: { totpLastStep: BigInt(step), lastLoginAt: new Date() },
        })
      ).count === 1;

    if (!admin || !fresh) {
      await this.redis.multi().incr(failKey).expire(failKey, FAILURE_WINDOW_SEC, 'NX').exec();
      await this.audit({
        adminId: admin?.id ?? null,
        action: 'auth.login_failed',
        status: 401,
        ip,
      });
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email, password or code is incorrect');
    }
    await this.redis.del(failKey);

    const token = newToken();
    const now = new Date();
    const session = await this.prisma.adminSession.create({
      data: {
        adminId: admin.id,
        tokenHash: hashToken(token),
        csrfToken: newToken(),
        ip: ip?.slice(0, 64),
        expiresAt: new Date(now.getTime() + ADMIN_SESSION_MS),
        lastSeenAt: now,
      },
    });
    await this.audit({ adminId: admin.id, action: 'auth.login', status: 200, ip });
    return { token, context: this.context(admin, session) };
  }

  async authenticate(token: string): Promise<AdminContext | null> {
    const now = new Date();
    const s = await this.prisma.adminSession.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { admin: true },
    });
    if (
      !s ||
      s.revokedAt ||
      s.expiresAt <= now ||
      s.lastSeenAt.getTime() + ADMIN_IDLE_MS <= now.getTime() ||
      s.admin.disabledAt
    )
      return null;
    if (now.getTime() - s.lastSeenAt.getTime() > MIN)
      await this.prisma.adminSession.update({ where: { id: s.id }, data: { lastSeenAt: now } });
    return this.context(s.admin, s);
  }

  async logout(sessionId: string) {
    await this.prisma.adminSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private context(
    a: { id: string; role: AdminRole; name: string; email: string },
    s: { id: string; csrfToken: string },
  ): AdminContext {
    return {
      adminId: a.id,
      sessionId: s.id,
      role: a.role,
      name: a.name,
      email: a.email,
      csrfToken: s.csrfToken,
    };
  }
}
