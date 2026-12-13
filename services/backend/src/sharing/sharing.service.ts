import { createHash, randomBytes } from 'node:crypto';
import {
  type AccessLevel,
  type CreateInvitation,
  dueInstant,
  type Invitation,
  type InvitationPreview,
  localDate,
  PLAN_LIMITS,
  type Sharing,
} from '@commit/core';
import { Injectable } from '@nestjs/common';
import { MailService } from '../auth/mail.service.js';
import { CommitmentsService } from '../commitments/commitments.service.js';
import { ApiError } from '../common/http.js';
import type { Invitation as InvitationRow, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra.js';
import { deadlineOf, displayName, syncReminders } from '../notifications/notify.js';

type Tx = Prisma.TransactionClient;
const TTL_MS = 14 * 86_400_000;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const PENDING = { acceptedAt: null, rejectedAt: null, revokedAt: null } as const;
const ACTIVE = {
  agreementState: { not: 'cancelled' },
  fulfillmentState: { not: 'completed' },
} as const;

function status(i: InvitationRow, now = new Date()): Invitation['status'] {
  if (i.acceptedAt) return 'accepted';
  if (i.rejectedAt) return 'rejected';
  if (i.revokedAt) return 'revoked';
  return i.expiresAt <= now ? 'expired' : 'pending';
}

@Injectable()
export class SharingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commitments: CommitmentsService,
    private readonly mail: MailService,
  ) {}

  async sharing(userId: string, commitmentId: string): Promise<Sharing> {
    await this.commitments.access(this.prisma, userId, commitmentId, 'owner');
    const [members, invitations] = await Promise.all([
      this.prisma.commitmentMember.findMany({
        where: { commitmentId },
        include: { user: { select: { profile: { select: { displayName: true } } } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.invitation.findMany({
        where: { commitmentId, ...PENDING, expiresAt: { gt: new Date() } },
        include: { contact: { select: { displayName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return {
      members: members.map((m) => ({
        userId: m.userId,
        name: m.user.profile?.displayName ?? 'COMMIT user',
        access: m.access,
        joinedAt: m.createdAt.toISOString(),
      })),
      invitations: invitations.map((i) => this.dto(i, i.contact?.displayName ?? null)),
    };
  }

  async invite(userId: string, commitmentId: string, input: CreateInvitation) {
    const token = randomBytes(32).toString('base64url');
    const created = await this.prisma.$transaction(async (tx) => {
      await this.commitments.access(tx, userId, commitmentId, 'owner');
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
      const c = await tx.commitment.findUniqueOrThrow({ where: { id: commitmentId } });
      if (c.agreementState === 'cancelled')
        throw new ApiError(422, 'COMMITMENT_FROZEN', 'A cancelled commitment cannot be shared');
      let contactName: string | null = null;
      let email = input.email ?? null;
      if (input.contactId) {
        const contact = await tx.contact.findFirst({
          where: {
            id: input.contactId,
            ownerUserId: userId,
            deletedAt: null,
            participants: { some: { commitmentId } },
          },
        });
        if (!contact)
          throw new ApiError(400, 'UNKNOWN_CONTACT', 'That person is not on this commitment');
        contactName = contact.displayName;
        email ??= contact.email?.toLowerCase() ?? null;
      }
      await this.checkSharedLimit(tx, userId, commitmentId);
      const inv = await tx.invitation.create({
        data: {
          commitmentId,
          inviterUserId: userId,
          contactId: input.contactId ?? null,
          email,
          tokenHash: hash(token),
          access: input.access,
          expiresAt: new Date(Date.now() + TTL_MS),
        },
      });
      // Sharing is how the other side confirms: a draft now waits for them.
      if (c.agreementState === 'draft') {
        await tx.commitment.update({
          where: { id: commitmentId },
          data: { agreementState: 'awaiting_confirmation', version: { increment: 1 } },
        });
      }
      await tx.commitmentEvent.create({
        data: {
          commitmentId,
          actorUserId: userId,
          type: 'invitation_sent',
          after: { invitationId: inv.id, access: inv.access, to: contactName ?? email ?? 'link' },
        },
      });
      return { inv, contactName, title: c.title, inviter: await displayName(tx, userId) };
    });
    const link = this.mail.link('invite', token);
    if (created.inv.email)
      this.mail.sendInvitation(created.inv.email, created.inviter, created.title, link);
    return { ...this.dto(created.inv, created.contactName), link };
  }

  /** Free plan: 5 active shared commitments. Counting is under the owner's lock. */
  private async checkSharedLimit(tx: Tx, userId: string, commitmentId: string) {
    const sharedWhere = {
      OR: [
        { members: { some: {} } },
        { invitations: { some: { ...PENDING, expiresAt: { gt: new Date() } } } },
      ],
    };
    const already = await tx.commitment.count({ where: { id: commitmentId, ...sharedWhere } });
    if (already) return;
    // shortcut: everyone is on Free until subscriptions (Phase 6).
    const limit = PLAN_LIMITS.free.activeSharedCommitments;
    const shared = await tx.commitment.count({
      where: { ownerUserId: userId, archivedAt: null, ...ACTIVE, ...sharedWhere },
    });
    if (shared >= limit)
      throw new ApiError(
        403,
        'PLAN_LIMIT_SHARED',
        `Your plan allows ${limit} active shared commitments`,
      );
  }

  async revoke(userId: string, commitmentId: string, invitationId: string) {
    await this.commitments.access(this.prisma, userId, commitmentId, 'owner');
    const { count } = await this.prisma.invitation.updateMany({
      where: { id: invitationId, commitmentId, ...PENDING },
      data: { revokedAt: new Date() },
    });
    if (!count) throw new ApiError(404, 'NOT_FOUND', 'Invitation not found');
  }

  /** The owner removes a member, or a member leaves. */
  async removeMember(userId: string, commitmentId: string, memberId: string) {
    await this.prisma.$transaction(async (tx) => {
      const have = await this.commitments.access(tx, userId, commitmentId, 'view');
      if (have !== 'owner' && memberId !== userId)
        throw new ApiError(403, 'OWNER_ONLY', 'Only the owner can remove people');
      const { count } = await tx.commitmentMember.deleteMany({
        where: { commitmentId, userId: memberId },
      });
      if (!count) throw new ApiError(404, 'NOT_FOUND', 'Member not found');
      await tx.commitmentEvent.create({
        data: {
          commitmentId,
          actorUserId: userId,
          type: memberId === userId ? 'member_left' : 'member_removed',
          before: { userId: memberId },
        },
      });
      await syncReminders(tx, commitmentId);
    });
  }

  async preview(userId: string, token: string): Promise<InvitationPreview> {
    const inv = await this.byToken(this.prisma, token);
    const c = await this.prisma.commitment.findUniqueOrThrow({
      where: { id: inv.commitmentId },
      include: { participants: true },
    });
    const deadline = deadlineOf(c);
    // The invitee is the contact the invitation names; from their side the direction flips.
    const theirRole = c.participants.find(
      (p) => inv.contactId && p.contactId === inv.contactId,
    )?.role;
    return {
      status: status(inv),
      ownerName: await displayName(this.prisma, c.ownerUserId),
      access: inv.access,
      title: c.title,
      description: c.description,
      direction:
        theirRole === 'responsible' ? 'i_owe' : theirRole === 'beneficiary' ? 'they_owe' : 'other',
      deadline:
        deadline.kind === 'none'
          ? null
          : deadline.kind === 'date'
            ? deadline.date
            : `${localDate(dueInstant(deadline)!, deadline.tz)} ${new Intl.DateTimeFormat('en-GB', { timeZone: deadline.tz, hour: '2-digit', minute: '2-digit' }).format(deadline.at)}`,
      amount:
        c.amountMinor === null ? null : { minor: Number(c.amountMinor), currency: c.currency! },
      commitmentId: inv.acceptedByUserId === userId ? c.id : null,
    };
  }

  async accept(userId: string, token: string): Promise<{ commitmentId: string }> {
    return this.prisma.$transaction(async (tx) => {
      const inv = await this.claim(tx, token);
      const c = await tx.commitment.findUniqueOrThrow({ where: { id: inv.commitmentId } });
      if (c.ownerUserId === userId)
        throw new ApiError(409, 'OWN_INVITATION', 'This is your own commitment');
      const exists = await tx.commitmentMember.findUnique({
        where: { commitmentId_userId: { commitmentId: c.id, userId } },
      });
      if (exists) throw new ApiError(409, 'ALREADY_MEMBER', 'You already have this commitment');
      await tx.invitation.update({
        where: { id: inv.id },
        data: { acceptedAt: new Date(), acceptedByUserId: userId },
      });
      await tx.commitmentMember.create({
        data: { commitmentId: c.id, userId, access: inv.access },
      });
      const confirms = c.agreementState === 'awaiting_confirmation' || c.agreementState === 'draft';
      if (confirms) {
        await tx.commitment.update({
          where: { id: c.id },
          data: { agreementState: 'confirmed', version: { increment: 1 } },
        });
      }
      await tx.commitmentEvent.create({
        data: {
          commitmentId: c.id,
          actorUserId: userId,
          type: 'invitation_accepted',
          before: confirms ? { agreementState: c.agreementState } : undefined,
          after: { access: inv.access, ...(confirms && { agreementState: 'confirmed' }) },
        },
      });
      await syncReminders(tx, c.id);
      await tx.notification.create({
        data: {
          userId: c.ownerUserId,
          type: 'invitation_accepted',
          commitmentId: c.id,
          title: c.title,
          body: `${await displayName(tx, userId)} accepted${confirms ? ' and confirmed it' : ''}`,
        },
      });
      return { commitmentId: c.id };
    });
  }

  async reject(userId: string, token: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.claim(tx, token);
      const c = await tx.commitment.findUniqueOrThrow({ where: { id: inv.commitmentId } });
      if (c.ownerUserId === userId)
        throw new ApiError(409, 'OWN_INVITATION', 'This is your own commitment');
      await tx.invitation.update({ where: { id: inv.id }, data: { rejectedAt: new Date() } });
      await tx.commitmentEvent.create({
        data: { commitmentId: c.id, actorUserId: userId, type: 'invitation_rejected' },
      });
      await tx.notification.create({
        data: {
          userId: c.ownerUserId,
          type: 'invitation_rejected',
          commitmentId: c.id,
          title: c.title,
          body: `${await displayName(tx, userId)} declined the invitation`,
        },
      });
    });
  }

  async sharedWithMe(userId: string) {
    const ids = await this.prisma.commitmentMember.findMany({
      where: { userId },
      select: { commitmentId: true },
      orderBy: { createdAt: 'desc' },
      take: 500, // shortcut: no paging; Premium allows 500 shared commitments per owner
    });
    return {
      items: await Promise.all(ids.map((m) => this.commitments.get(userId, m.commitmentId))),
    };
  }

  private async byToken(db: Tx | PrismaService, token: string) {
    const inv = await db.invitation.findUnique({ where: { tokenHash: hash(token) } });
    if (!inv) throw new ApiError(404, 'NOT_FOUND', 'Invitation not found');
    return inv;
  }

  /** Locks the invitation row so two accepts of one link cannot both win. */
  private async claim(tx: Tx, token: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM invitations WHERE token_hash = ${hash(token)} FOR UPDATE`;
    if (!rows[0]) throw new ApiError(404, 'NOT_FOUND', 'Invitation not found');
    const inv = await tx.invitation.findUniqueOrThrow({ where: { id: rows[0].id } });
    const s = status(inv);
    if (s !== 'pending') throw new ApiError(410, 'INVITATION_CLOSED', `This invitation is ${s}`);
    return inv;
  }

  private dto(i: InvitationRow, contactName: string | null): Invitation {
    return {
      id: i.id,
      access: i.access as AccessLevel,
      email: i.email,
      contactName,
      status: status(i),
      expiresAt: i.expiresAt.toISOString(),
      createdAt: i.createdAt.toISOString(),
    };
  }
}
