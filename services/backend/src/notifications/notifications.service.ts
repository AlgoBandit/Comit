import type { AppNotification, NotificationPreferences, RegisterDevice } from '@commit/core';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { MailService } from '../auth/mail.service.js';
import { ApiError } from '../common/http.js';
import { PrismaService } from '../infra.js';
import { PUSH_SENDER, type PushSender } from './push.js';

const BATCH = 200;
const REMINDER_TEXT = { heads_up: 'Due soon', overdue: 'Overdue' } as const;

@Injectable()
export class NotificationsService {
  private readonly log = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
  ) {}

  // ---------- API ----------

  async inbox(userId: string, cursor?: string) {
    const rows = await this.prisma.notification.findMany({
      where: { userId, ...(cursor && { id: { lt: cursor } }) },
      orderBy: { id: 'desc' }, // uuid v7: time-ordered
      take: 51,
    });
    const items = rows.slice(0, 50);
    return {
      items: items.map((n): AppNotification => ({
        id: n.id,
        type: n.type as AppNotification['type'],
        commitmentId: n.commitmentId,
        title: n.title,
        body: n.body,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
      unread: await this.prisma.notification.count({ where: { userId, readAt: null } }),
      nextCursor: rows.length > 50 ? items.at(-1)!.id : null,
    };
  }

  /** Marks one notification, or all when id is omitted, as read. */
  async markRead(userId: string, id?: string) {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(id && { id }) },
      data: { readAt: new Date() },
    });
    if (id && !count) {
      const exists = await this.prisma.notification.count({ where: { id, userId } });
      if (!exists) throw new ApiError(404, 'NOT_FOUND', 'Notification not found');
    }
  }

  async preferences(userId: string): Promise<NotificationPreferences> {
    const p = await this.prisma.userPreferences.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
    return {
      reminders: p.notifyReminders,
      changes: p.notifyChanges,
      push: p.notifyPush,
      email: p.notifyEmail,
    };
  }

  async updatePreferences(userId: string, input: Partial<NotificationPreferences>) {
    const data = {
      ...(input.reminders !== undefined && { notifyReminders: input.reminders }),
      ...(input.changes !== undefined && { notifyChanges: input.changes }),
      ...(input.push !== undefined && { notifyPush: input.push }),
      ...(input.email !== undefined && { notifyEmail: input.email }),
    };
    await this.prisma.userPreferences.upsert({
      where: { userId },
      update: data,
      create: { userId, ...data },
    });
    return this.preferences(userId);
  }

  /** A token moves to whoever signs in on that phone last. */
  async registerDevice(userId: string, input: RegisterDevice) {
    await this.prisma.notificationDevice.upsert({
      where: { pushToken: input.pushToken },
      update: {
        userId,
        platform: input.platform,
        appVersion: input.appVersion ?? null,
        disabledAt: null,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        platform: input.platform,
        pushToken: input.pushToken,
        appVersion: input.appVersion ?? null,
      },
    });
  }

  async unregisterDevice(userId: string, pushToken: string) {
    await this.prisma.notificationDevice.deleteMany({ where: { userId, pushToken } });
  }

  // ---------- worker ----------

  /** Due reminders become inbox rows. Rows are claimed with SKIP LOCKED, so parallel workers never double up. */
  async fireReminders(now = new Date()): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const due = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM reminders WHERE sent_at IS NULL AND fire_at <= ${now}
        ORDER BY fire_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED`;
      if (!due.length) return 0;
      const rows = await tx.reminder.findMany({
        where: { id: { in: due.map((d) => d.id) } },
        include: {
          commitment: {
            select: { title: true, agreementState: true, fulfillmentState: true, archivedAt: true },
          },
          user: { select: { preferences: { select: { notifyReminders: true } } } },
        },
      });
      await tx.reminder.updateMany({
        where: { id: { in: due.map((d) => d.id) } },
        data: { sentAt: now },
      });
      const wanted = rows.filter(
        (r) =>
          r.user.preferences?.notifyReminders !== false &&
          !r.commitment.archivedAt &&
          r.commitment.agreementState !== 'cancelled' &&
          r.commitment.fulfillmentState !== 'completed', // re-checked: it may have changed since scheduling
      );
      await tx.notification.createMany({
        data: wanted.map((r) => ({
          userId: r.userId,
          type: `reminder_${r.kind}`,
          commitmentId: r.commitmentId,
          title: r.commitment.title,
          body: REMINDER_TEXT[r.kind],
        })),
      });
      return due.length; // claimed, whether or not each one produced a notification
    });
  }

  /**
   * Sends push and email for new inbox rows, each row once. A failed push or email is logged and not
   * retried (the inbox still has it). shortcut: no retry queue for deliveries; add one if failures matter.
   */
  async deliver(): Promise<number> {
    const rows = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM notifications WHERE delivered_at IS NULL
        ORDER BY created_at LIMIT ${BATCH} FOR UPDATE SKIP LOCKED`;
      if (!claimed.length) return [];
      const ids = claimed.map((c) => c.id);
      await tx.notification.updateMany({
        where: { id: { in: ids } },
        data: { deliveredAt: new Date() },
      });
      return tx.notification.findMany({
        where: { id: { in: ids } },
        include: {
          user: {
            select: {
              email: true,
              status: true,
              preferences: { select: { notifyPush: true, notifyEmail: true } },
              devices: {
                where: { disabledAt: null },
                select: { id: true, platform: true, pushToken: true },
              },
            },
          },
        },
      });
    });
    for (const n of rows) {
      if (n.user.status !== 'active') continue;
      const msg = { title: n.title, body: n.body, commitmentId: n.commitmentId };
      if (n.user.preferences?.notifyPush !== false) {
        for (const d of n.user.devices) {
          const result = await this.push.send(d.platform, d.pushToken, msg);
          if (result === 'gone')
            await this.prisma.notificationDevice.update({
              where: { id: d.id },
              data: { disabledAt: new Date() },
            });
          else if (result === 'failed') this.log.warn({ deviceId: d.id }, 'push failed');
        }
      }
      if (n.user.preferences?.notifyEmail && n.user.email) {
        await this.mail
          .sendNotification(n.user.email, n.title, n.body)
          .catch((err: unknown) => this.log.warn({ err, notificationId: n.id }, 'email failed'));
      }
    }
    return rows.length;
  }
}
