import { type AdminRole, PLAN_LIMITS } from '@commit/core';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { CAPTURE_QUEUE, queueConnection } from '../ai/ai.service.js';
import { aiPeriod } from '../billing/entitlements.js';
import { BillingService } from '../billing/billing.service.js';
import { ApiError } from '../common/http.js';
import { CONFIG, type Config } from '../config.js';
import { EVIDENCE_QUEUE } from '../evidence/evidence.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { EXPORT_QUEUE, PrivacyService } from '../privacy/privacy.service.js';
import { PrismaService, RedisService, TICK_QUEUE } from '../infra.js';
import { AdminAuthService } from './admin-auth.service.js';

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const PAGE = 50;
const notFound = () => new ApiError(404, 'NOT_FOUND', 'User not found');
const liveSub = (now = new Date()): Prisma.SubscriptionWhereInput => ({
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }, { gracePeriodExpiresAt: { gt: now } }],
});

/** Admin reads are metadata only: counts, status, plan. Commitment contents are never selected here. */
@Injectable()
export class AdminService implements OnModuleDestroy {
  private readonly queueRedis;
  private readonly queues: Queue[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly billing: BillingService,
    private readonly auth: AdminAuthService,
    private readonly privacy: PrivacyService,
    @Inject(CONFIG) private readonly config: Config,
  ) {
    this.queueRedis = queueConnection(config);
    this.queues = [CAPTURE_QUEUE, EVIDENCE_QUEUE, EXPORT_QUEUE, TICK_QUEUE].map(
      (n) => new Queue(n, { connection: this.queueRedis }),
    );
  }

  async onModuleDestroy() {
    await Promise.all(this.queues.map((q) => q.close()));
    this.queueRedis.disconnect();
  }

  async dashboard() {
    const db = this.prisma;
    const notDeleted = { status: { not: 'deleted' } } as const;
    const [
      total,
      verified,
      new7,
      new30,
      signedIn30,
      suspended,
      subs,
      activeCommitments,
      created7,
      ai,
      open,
      pending,
    ] = await Promise.all([
      db.user.count({ where: notDeleted }),
      db.user.count({ where: { ...notDeleted, emailVerifiedAt: { not: null } } }),
      db.user.count({ where: { createdAt: { gte: ago(7) } } }),
      db.user.count({ where: { createdAt: { gte: ago(30) } } }),
      db.user.count({ where: { lastLoginAt: { gte: ago(30) } } }),
      db.user.count({ where: { status: 'suspended' } }),
      db.subscription.groupBy({ by: ['plan'], where: liveSub(), _count: true }),
      db.commitment.count({
        where: { agreementState: { not: 'cancelled' }, fulfillmentState: { not: 'completed' } },
      }),
      db.commitment.count({ where: { createdAt: { gte: ago(7) } } }),
      db.aiUsage.aggregate({ where: { period: aiPeriod() }, _sum: { ops: true } }),
      db.supportTicket.count({ where: { status: 'open' } }),
      db.supportTicket.count({ where: { status: 'pending' } }),
    ]);
    const paid = Object.fromEntries(subs.map((s) => [s.plan, s._count]));
    return {
      users: { total, verified, new7d: new7, new30d: new30, signedIn30d: signedIn30, suspended },
      plans: { plus: paid.plus ?? 0, premium: paid.premium ?? 0 },
      commitments: { active: activeCommitments, created7d: created7 },
      aiOpsThisMonth: ai._sum.ops ?? 0,
      support: { open, pending },
      // Revenue is in RevenueCat; this server never stores prices, so it can't report it honestly.
      revenue: null,
    };
  }

  async users(q: { q?: string; status?: string; cursor?: string }) {
    const term = q.q?.trim();
    const rows = await this.prisma.user.findMany({
      where: {
        ...(term
          ? {
              OR: [
                { email: { contains: term.toLowerCase() } },
                { profile: { displayName: { contains: term, mode: 'insensitive' } } },
                ...(/^[0-9a-f-]{36}$/i.test(term) ? [{ id: term }] : []),
              ],
            }
          : {}),
        ...(q.status ? { status: q.status as 'active' } : {}),
        ...(q.cursor ? { id: { lt: q.cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: PAGE + 1,
      select: {
        id: true,
        email: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        lastLoginAt: true,
        profile: { select: { displayName: true } },
        subscription: { select: { plan: true, expiresAt: true, gracePeriodExpiresAt: true } },
      },
    });
    const now = new Date();
    const items = rows.slice(0, PAGE).map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.profile?.displayName ?? null,
      status: u.status,
      verified: !!u.emailVerifiedAt,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      plan:
        u.subscription &&
        (!u.subscription.expiresAt ||
          u.subscription.expiresAt > now ||
          (u.subscription.gracePeriodExpiresAt && u.subscription.gracePeriodExpiresAt > now))
          ? u.subscription.plan
          : 'free',
    }));
    return { items, nextCursor: rows.length > PAGE ? items.at(-1)!.id : null };
  }

  async user(id: string) {
    const u = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        status: true,
        deletionScheduledAt: true,
        deletionByAdmin: true,
        emailVerifiedAt: true,
        createdAt: true,
        lastLoginAt: true,
        profile: { select: { displayName: true } },
        preferences: { select: { timezone: true, locale: true } },
      },
    });
    if (!u) throw notFound();
    const now = new Date();
    const [usage, subscription, sessions, security, tickets] = await Promise.all([
      this.billing.usage(id),
      this.billing.status(id),
      this.prisma.session.count({
        where: {
          userId: id,
          revokedAt: null,
          absoluteExpiresAt: { gt: now },
          refreshExpiresAt: { gt: now },
        },
      }),
      this.prisma.auditLog.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { type: true, createdAt: true }, // no IPs: not needed to help a user
      }),
      this.prisma.supportTicket.findMany({
        where: { userId: id },
        orderBy: { lastMessageAt: 'desc' },
        take: 20,
        select: { id: true, subject: true, status: true, lastMessageAt: true },
      }),
    ]);
    return {
      id: u.id,
      email: u.email,
      displayName: u.profile?.displayName ?? null,
      timezone: u.preferences?.timezone ?? null,
      locale: u.preferences?.locale ?? null,
      status: u.status,
      deletionScheduledAt: u.deletionScheduledAt,
      deletionByAdmin: u.deletionByAdmin,
      verified: !!u.emailVerifiedAt,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      subscription,
      usage,
      activeSessions: sessions,
      securityEvents: security,
      tickets,
    };
  }

  /** Signs the user out everywhere and blocks sign-in. Their data is untouched. */
  async suspend(id: string) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id, status: 'active' },
        data: { status: 'suspended' },
      });
      if (!count) {
        if (!(await tx.user.count({ where: { id } }))) throw notFound();
        throw new ApiError(409, 'INVALID_STATE', 'Only an active account can be suspended');
      }
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'admin_suspend' },
      });
      await tx.auditLog.create({ data: { userId: id, type: 'account_suspended' } });
    });
    return this.user(id);
  }

  /** Suspended → active, or cancels a pending deletion (whoever started it). */
  async restore(id: string) {
    await this.prisma.$transaction(async (tx) => {
      if (await this.privacy.cancel(tx, id, 'admin')) return;
      const { count } = await tx.user.updateMany({
        where: { id, status: 'suspended' },
        data: { status: 'active' },
      });
      if (!count) {
        if (!(await tx.user.count({ where: { id } }))) throw notFound();
        throw new ApiError(
          409,
          'INVALID_STATE',
          'Only a suspended account or one waiting for deletion can be restored',
        );
      }
      await tx.auditLog.create({ data: { userId: id, type: 'account_restored' } });
    });
    return this.user(id);
  }

  /** Same 30-day deletion a user can start; only an admin can cancel it (Restore). */
  async deleteUser(id: string) {
    await this.privacy.schedule(id, true);
    return this.user(id);
  }

  async syncSubscription(id: string) {
    if (!(await this.prisma.user.count({ where: { id } }))) throw notFound();
    return this.billing.sync(id);
  }

  async subscriptions(q: { plan?: string; cursor?: string }) {
    const rows = await this.prisma.subscription.findMany({
      where: {
        ...liveSub(),
        ...(q.plan ? { plan: q.plan } : {}),
        ...(q.cursor ? { userId: { lt: q.cursor } } : {}),
      },
      orderBy: { userId: 'desc' },
      take: PAGE + 1,
      include: { user: { select: { email: true } } },
    });
    const items = rows.slice(0, PAGE).map((s) => ({
      userId: s.userId,
      email: s.user.email,
      plan: s.plan,
      store: s.store,
      expiresAt: s.expiresAt,
      willRenew: s.willRenew,
      billingIssue: s.billingIssue,
      isSandbox: s.isSandbox,
      syncedAt: s.syncedAt,
    }));
    const recentEvents = await this.prisma.billingEvent.findMany({
      orderBy: { receivedAt: 'desc' },
      take: 20,
      select: {
        id: true,
        type: true,
        userId: true,
        known: true,
        receivedAt: true,
        processedAt: true,
      },
    });
    return {
      items,
      nextCursor: rows.length > PAGE ? items.at(-1)!.userId : null,
      recentEvents,
      billingAvailable: !!this.config.REVENUECAT_SECRET_API_KEY,
    };
  }

  async ai() {
    const period = aiPeriod();
    const [usage, users, jobs, failures] = await Promise.all([
      this.prisma.aiUsage.aggregate({ where: { period }, _sum: { ops: true } }),
      this.prisma.aiUsage.count({ where: { period, ops: { gt: 0 } } }),
      this.prisma.captureJob.groupBy({
        by: ['status'],
        where: { createdAt: { gte: ago(7) } },
        _count: true,
      }),
      this.prisma.captureJob.groupBy({
        by: ['errorCode'],
        where: { createdAt: { gte: ago(7) }, errorCode: { not: null } },
        _count: true,
      }),
    ]);
    // Users at the Free limit; paid users rarely hit theirs and are counted in the dashboard instead.
    const atFreeLimit = await this.prisma.aiUsage.count({
      where: { period, ops: { gte: PLAN_LIMITS.free.aiOpsPerMonth } },
    });
    return {
      period,
      configured: !!this.config.OPENAI_API_KEY,
      model: this.config.OPENAI_MODEL ?? null,
      opsThisMonth: usage._sum.ops ?? 0,
      usersThisMonth: users,
      atFreeLimit,
      captureJobs7d: Object.fromEntries(jobs.map((j) => [j.status, j._count])),
      errors7d: Object.fromEntries(failures.map((f) => [f.errorCode!, f._count])),
    };
  }

  async system() {
    const check = (p: Promise<unknown>) => p.then(() => true).catch(() => false);
    const [database, redis] = await Promise.all([
      check(this.prisma.$queryRaw`SELECT 1`),
      check(this.redis.ping()),
    ]);
    const queues = await Promise.all(
      this.queues.map(async (q) => ({
        name: q.name,
        counts: await q
          .getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed')
          .catch(() => null), // null = unavailable, shown as such
      })),
    );
    const c = this.config;
    return {
      env: c.APP_ENV,
      uptimeSec: Math.round(process.uptime()),
      database,
      redis,
      queues,
      // Whether each integration is configured. Values are never returned.
      integrations: {
        openai: !!c.OPENAI_API_KEY,
        storage: !!c.S3_BUCKET,
        malwareScan: !!c.CLAMAV_HOST,
        apns: !!c.APNS_KEY_ID,
        fcm: !!c.FCM_SERVICE_ACCOUNT_JSON,
        revenuecat: !!c.REVENUECAT_SECRET_API_KEY,
        adminIpAllowlist: !!c.ADMIN_IP_ALLOWLIST,
      },
    };
  }

  async security() {
    const count = (type: string, days: number) =>
      this.prisma.auditLog.count({ where: { type, createdAt: { gte: ago(days) } } });
    const [failed24h, reuse7d, suspended, adminFailed24h, adminLogins] = await Promise.all([
      count('login_failed', 1),
      count('refresh_token_reuse', 7),
      this.prisma.user.count({ where: { status: 'suspended' } }),
      this.prisma.adminAuditLog.count({
        where: { action: 'auth.login_failed', createdAt: { gte: ago(1) } },
      }),
      this.prisma.adminAuditLog.findMany({
        where: { action: { in: ['auth.login', 'auth.login_failed'] } },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { action: true, createdAt: true, ip: true, admin: { select: { email: true } } },
      }),
    ]);
    return {
      userFailedLogins24h: failed24h,
      refreshTokenReuse7d: reuse7d,
      suspendedUsers: suspended,
      adminFailedLogins24h: adminFailed24h,
      recentAdminSignIns: adminLogins.map((l) => ({
        ok: l.action === 'auth.login',
        email: l.admin?.email ?? null,
        ip: l.ip,
        at: l.createdAt,
      })),
    };
  }

  async auditLogs(q: { adminId?: string; cursor?: string }) {
    const rows = await this.prisma.adminAuditLog.findMany({
      where: {
        ...(q.adminId ? { adminId: q.adminId } : {}),
        ...(q.cursor ? { id: { lt: q.cursor } } : {}),
      },
      orderBy: { id: 'desc' },
      take: PAGE + 1,
      include: { admin: { select: { email: true } } },
    });
    const items = rows
      .slice(0, PAGE)
      .map(({ admin, ...r }) => ({ ...r, adminEmail: admin?.email ?? null }));
    return { items, nextCursor: rows.length > PAGE ? items.at(-1)!.id : null };
  }

  async admins() {
    const rows = await this.prisma.adminUser.findMany({ orderBy: { createdAt: 'asc' } });
    return { items: rows.map(adminDto) };
  }

  async invite(input: { email: string; name: string; role: AdminRole }) {
    const { admin } = await this.auth.invite(input); // the link goes by email only
    return adminDto(admin);
  }

  async updateAdmin(actorId: string, id: string, input: { role?: AdminRole; disabled?: boolean }) {
    if (id === actorId)
      throw new ApiError(409, 'SELF_CHANGE', 'Ask another owner to change your own access');
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin-owners', 0))`;
      const a = await tx.adminUser.findUnique({ where: { id } });
      if (!a) throw new ApiError(404, 'NOT_FOUND', 'Admin not found');
      const losesOwner =
        a.role === 'owner' &&
        !a.disabledAt &&
        (input.disabled || (input.role && input.role !== 'owner'));
      if (
        losesOwner &&
        (await tx.adminUser.count({ where: { role: 'owner', disabledAt: null } })) <= 1
      )
        throw new ApiError(409, 'LAST_OWNER', 'There must always be one active owner');
      const updated = await tx.adminUser.update({
        where: { id },
        data: {
          ...(input.role ? { role: input.role } : {}),
          ...(input.disabled !== undefined
            ? { disabledAt: input.disabled ? new Date() : null }
            : {}),
        },
      });
      if (input.disabled || input.role)
        await tx.adminSession.updateMany({
          where: { adminId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      return adminDto(updated);
    });
  }
}

const adminDto = (a: {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  passwordHash: string | null;
  disabledAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}) => ({
  id: a.id,
  email: a.email,
  name: a.name,
  role: a.role,
  setupComplete: a.passwordHash !== null,
  disabled: a.disabledAt !== null,
  lastLoginAt: a.lastLoginAt,
  createdAt: a.createdAt,
});
