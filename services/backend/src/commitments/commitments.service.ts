import { Injectable } from '@nestjs/common';
import {
  applyTransition,
  type Commitment,
  type CommitmentAction,
  type CommitmentDetail,
  type CommitmentEvent,
  type CommitmentListQuery,
  type CreateCommitment,
  type Dashboard,
  type Deadline,
  deadlineCondition,
  type DeadlineInput,
  dueInstant,
  isActive,
  type Party,
  type PartyRef,
  PLAN_LIMITS,
  sumByCurrency,
  type TimelineQuery,
  type UpdateCommitment,
  canDo,
  type ViewerAccess,
} from '@commit/core';
import { ApiError } from '../common/http.js';
import { Prisma } from '../generated/prisma/client.js';
import { Storage } from '../evidence/storage.js';
import { PrismaService } from '../infra.js';
import { deadlineOf, notifyOthers, syncReminders } from '../notifications/notify.js';

type Tx = Prisma.TransactionClient;

const PENDING_INVITE = { acceptedAt: null, rejectedAt: null, revokedAt: null } as const;
const INCLUDE = {
  category: true,
  participants: { include: { contact: true }, orderBy: { position: 'asc' } },
  members: { select: { userId: true, access: true } },
  owner: { select: { profile: { select: { displayName: true } } } },
  _count: { select: { invitations: { where: PENDING_INVITE } } },
} satisfies Prisma.CommitmentInclude;
type Row = Prisma.CommitmentGetPayload<{ include: typeof INCLUDE }>;

/** Active = not cancelled, not completed (archived ones are always finished). */
const ACTIVE: Prisma.CommitmentWhereInput = {
  agreementState: { not: 'cancelled' },
  fulfillmentState: { not: 'completed' },
};

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Commitment not found');

/**
 * Every by-ID read and write goes through `access()`: the owner, or a member whose access level
 * allows the action. Anyone else gets 404 (threat T1); a member without the right level gets 403.
 */
@Injectable()
export class CommitmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: Storage,
  ) {}

  // ---------- reads ----------

  async viewerTz(userId: string): Promise<string> {
    const prefs = await this.prisma.userPreferences.findUnique({ where: { userId } });
    return prefs?.timezone ?? 'UTC';
  }

  async get(userId: string, id: string): Promise<CommitmentDetail> {
    await this.access(this.prisma, userId, id, 'view');
    const row = await this.prisma.commitment.findUniqueOrThrow({ where: { id }, include: INCLUDE });
    const [deps, tz] = await Promise.all([
      this.prisma.commitment.findUniqueOrThrow({
        where: { id },
        select: {
          dependsOn: { select: { dependsOn: { select: REF } }, orderBy: { createdAt: 'asc' } },
          blocks: { select: { commitment: { select: REF } }, orderBy: { createdAt: 'asc' } },
        },
      }),
      this.viewerTz(userId),
    ]);
    return {
      ...toDto(row, tz, new Date(), userId),
      dependsOn: deps.dependsOn.map((d) => d.dependsOn),
      blocks: deps.blocks.map((d) => d.commitment),
    };
  }

  async list(userId: string, q: CommitmentListQuery) {
    const offset = decodeCursor(q.cursor);
    const now = new Date();
    const tz = await this.viewerTz(userId);
    const where: Prisma.CommitmentWhereInput = {
      ownerUserId: userId,
      ...statusWhere(q.deadline && q.deadline !== 'none' ? 'active' : q.status),
      ...(q.categoryId && { categoryId: q.categoryId }),
      AND: [
        q.contactId ? { participants: { some: { contactId: q.contactId } } } : {},
        q.direction
          ? {
              participants: {
                some: {
                  isSelf: true,
                  role: q.direction === 'mine' ? 'responsible' : 'beneficiary',
                },
              },
            }
          : {},
        q.q
          ? {
              OR: [
                { title: { contains: q.q, mode: 'insensitive' } },
                { description: { contains: q.q, mode: 'insensitive' } },
                {
                  participants: {
                    some: { contact: { displayName: { contains: q.q, mode: 'insensitive' } } },
                  },
                },
              ],
            }
          : {},
        q.deadline === 'none' ? { deadlineKind: 'none' } : {},
        q.deadline === 'overdue' ? { dueAt: { lte: now } } : {},
        q.deadline === 'due_today' || q.deadline === 'upcoming' ? { dueAt: { gt: now } } : {},
      ],
    };
    const orderBy: Prisma.CommitmentOrderByWithRelationInput[] =
      q.sort === 'deadline'
        ? [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }, { id: 'asc' }]
        : [{ [q.sort === 'created' ? 'createdAt' : 'updatedAt']: 'desc' }, { id: 'asc' }];

    let rows: Row[];
    let more: boolean;
    if (q.deadline === 'due_today' || q.deadline === 'upcoming') {
      // "Today" depends on each deadline's zone, so this filter runs in memory over active commitments.
      // shortcut: loads all matching active rows (bounded by the plan limit, ≤10k); move to SQL if limits grow.
      const all = (
        await this.prisma.commitment.findMany({ where, include: INCLUDE, orderBy })
      ).filter((r) => deadlineCondition(deadlineOf(r), now, tz) === q.deadline);
      rows = all.slice(offset, offset + q.limit);
      more = all.length > offset + q.limit;
    } else {
      // shortcut: offset cursor; a commitment created while paging can shift a page by one row.
      const page = await this.prisma.commitment.findMany({
        where,
        include: INCLUDE,
        orderBy,
        skip: offset,
        take: q.limit + 1,
      });
      more = page.length > q.limit;
      rows = page.slice(0, q.limit);
    }
    return {
      items: rows.map((r) => toDto(r, tz, now, userId)),
      nextCursor: more ? encodeCursor(offset + q.limit) : null,
    };
  }

  async dashboard(userId: string): Promise<Dashboard> {
    const now = new Date();
    const tz = await this.viewerTz(userId);
    // shortcut: reads all active commitments (≤ plan limit); fine at 1.0 limits, aggregate in SQL beyond.
    const rows = await this.prisma.commitment.findMany({
      where: { ownerUserId: userId, ...ACTIVE },
      include: INCLUDE,
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
    });
    const items = rows.map((r) => toDto(r, tz, now, userId));
    const by = (c: Commitment['deadlineCondition']) =>
      items.filter((i) => i.deadlineCondition === c);
    const withMoney = rows.filter((r) => r.amountMinor !== null);
    const totals = (dir: Commitment['direction']) =>
      [
        ...sumByCurrency(
          withMoney
            .filter((r) => direction(r) === dir)
            .map((r) => ({ minor: r.amountMinor!, currency: r.currency! })),
        ),
      ].map(([currency, minor]) => ({ currency, minor: Number(minor) }));
    const overdue = by('overdue');
    const dueToday = by('due_today');
    const upcoming = by('upcoming');
    return {
      counts: {
        active: items.length,
        overdue: overdue.length,
        dueToday: dueToday.length,
        upcoming: upcoming.length,
        waiting: items.filter((i) => i.fulfillmentState === 'waiting_on_dependency').length,
        draft: items.filter(
          (i) => i.agreementState === 'draft' || i.agreementState === 'awaiting_confirmation',
        ).length,
        disputed: items.filter((i) => i.agreementState === 'disputed').length,
      },
      overdue: overdue.slice(0, 10),
      dueToday: dueToday.slice(0, 10),
      upcoming: upcoming.slice(0, 10),
      money: { owedToMe: totals('theirs'), iOwe: totals('mine') },
    };
  }

  async events(userId: string, id: string, page: { limit: number; cursor?: string }) {
    await this.access(this.prisma, userId, id, 'view');
    return this.eventPage({ commitmentId: id }, page);
  }

  timeline(userId: string, q: TimelineQuery) {
    return this.eventPage(
      {
        commitment: {
          ownerUserId: userId,
          ...(q.contactId && { participants: { some: { contactId: q.contactId } } }),
        },
        ...(q.type && { type: q.type }),
        ...((q.from || q.to) && {
          occurredAt: {
            ...(q.from && { gte: new Date(q.from) }),
            ...(q.to && { lt: new Date(q.to) }),
          },
        }),
      },
      q,
    );
  }

  private async eventPage(
    where: Prisma.CommitmentEventWhereInput,
    page: { limit: number; cursor?: string },
  ) {
    const cursor = page.cursor ? decodeEventCursor(page.cursor) : undefined;
    const rows = await this.prisma.commitmentEvent.findMany({
      where: {
        ...where,
        // Keyset: strictly older than the last item seen (newest first).
        ...(cursor && {
          OR: [{ occurredAt: { lt: cursor.at } }, { occurredAt: cursor.at, id: { lt: cursor.id } }],
        }),
      },
      include: { commitment: { select: { title: true } } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: page.limit + 1,
    });
    const items = rows.slice(0, page.limit);
    const last = items.at(-1);
    return {
      items: items.map((e): CommitmentEvent => ({
        id: e.id,
        commitmentId: e.commitmentId,
        commitmentTitle: e.commitment.title,
        type: e.type as CommitmentEvent['type'],
        before: e.before as CommitmentEvent['before'],
        after: e.after as CommitmentEvent['after'],
        note: e.note,
        occurredAt: e.occurredAt.toISOString(),
      })),
      nextCursor:
        rows.length > page.limit && last ? encodeEventCursor(last.occurredAt, last.id) : null,
    };
  }

  async comments(userId: string, id: string) {
    await this.access(this.prisma, userId, id, 'view');
    const rows = await this.prisma.commitmentComment.findMany({
      where: { commitmentId: id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 500, // shortcut: no paging for comments; personal notes stay far below this
    });
    return {
      items: rows.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString() })),
    };
  }

  // ---------- writes ----------

  async create(userId: string, input: CreateCommitment): Promise<CommitmentDetail> {
    const id = await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      await this.checkCategory(tx, userId, input.categoryId);
      await this.checkContacts(tx, userId, [...input.responsible, ...input.beneficiaries]);
      if (input.dependsOn.length) {
        const found = await tx.commitment.count({
          where: { id: { in: input.dependsOn }, ownerUserId: userId },
        });
        if (found !== new Set(input.dependsOn).size) {
          throw new ApiError(
            400,
            'UNKNOWN_COMMITMENT',
            'A commitment this depends on was not found',
          );
        }
      }
      await this.checkActiveLimit(tx, userId);
      const c = await tx.commitment.create({
        data: {
          ownerUserId: userId,
          title: input.title,
          description: input.description ?? null,
          categoryId: input.categoryId,
          priority: input.priority,
          agreementState: input.agreed ? 'confirmed' : 'draft',
          source: input.source,
          ...deadlineColumns(input.deadline),
          amountMinor: input.amount ? BigInt(input.amount.minor) : null,
          currency: input.amount?.currency ?? null,
          conditions: input.conditions ?? null,
          participants: { create: participantRows(input.responsible, input.beneficiaries) },
          dependsOn: {
            create: [...new Set(input.dependsOn)].map((dependsOnId) => ({ dependsOnId })),
          },
        },
      });
      await this.event(tx, c.id, userId, 'created', null, {
        title: c.title,
        agreementState: c.agreementState,
        fulfillmentState: c.fulfillmentState,
      });
      await syncReminders(tx, c.id);
      return c.id;
    });
    return this.get(userId, id);
  }

  async update(userId: string, id: string, input: UpdateCommitment): Promise<CommitmentDetail> {
    await this.prisma.$transaction(async (tx) => {
      const have = await this.access(tx, userId, id, 'edit');
      const row = await tx.commitment.findUniqueOrThrow({ where: { id }, include: INCLUDE });
      checkVersion(row, input.version);
      // Members edit the commitment itself; who is involved and the owner's categories stay the owner's.
      const ownerOnly = () => new ApiError(403, 'OWNER_ONLY', 'Only the owner can change this');
      if (row.agreementState === 'cancelled') {
        throw new ApiError(422, 'COMMITMENT_FROZEN', 'A cancelled commitment cannot be changed');
      }
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      const data: Prisma.CommitmentUncheckedUpdateManyInput = {};
      const change = (
        field: string,
        from: unknown,
        to: unknown,
        set: Prisma.CommitmentUncheckedUpdateManyInput,
      ) => {
        if (JSON.stringify(from) === JSON.stringify(to)) return;
        before[field] = from;
        after[field] = to;
        Object.assign(data, set);
      };
      if (input.title !== undefined)
        change('title', row.title, input.title, { title: input.title });
      if (input.description !== undefined)
        change('description', row.description, input.description, {
          description: input.description,
        });
      if (input.conditions !== undefined)
        change('conditions', row.conditions, input.conditions, { conditions: input.conditions });
      if (input.priority !== undefined)
        change('priority', row.priority, input.priority, { priority: input.priority });
      if (input.categoryId !== undefined && input.categoryId !== row.categoryId) {
        if (have !== 'owner') throw ownerOnly();
        await this.checkCategory(tx, userId, input.categoryId);
        change('categoryId', row.categoryId, input.categoryId, { categoryId: input.categoryId });
      }
      if (input.deadline !== undefined) {
        change(
          'deadline',
          deadlineJson(deadlineOf(row)),
          deadlineJson(fromInput(input.deadline)),
          deadlineColumns(input.deadline),
        );
      }
      if (input.amount !== undefined) {
        const was =
          row.amountMinor === null
            ? null
            : { minor: Number(row.amountMinor), currency: row.currency };
        change('amount', was, input.amount, {
          amountMinor: input.amount ? BigInt(input.amount.minor) : null,
          currency: input.amount?.currency ?? null,
        });
      }
      const parties = input.responsible !== undefined || input.beneficiaries !== undefined;
      if (parties) {
        const responsible =
          input.responsible ?? row.participants.filter((p) => p.role === 'responsible').map(toRef);
        const beneficiaries =
          input.beneficiaries ??
          row.participants.filter((p) => p.role === 'beneficiary').map(toRef);
        const keys = [...responsible, ...beneficiaries].map(refKey);
        if (new Set(keys).size !== keys.length) {
          throw new ApiError(
            400,
            'DUPLICATE_PARTY',
            'A person can be either responsible or beneficiary, once',
          );
        }
        const oldParties = {
          responsible: row.participants.filter((p) => p.role === 'responsible').map(toRef),
          beneficiaries: row.participants.filter((p) => p.role === 'beneficiary').map(toRef),
        };
        if (JSON.stringify(oldParties) !== JSON.stringify({ responsible, beneficiaries })) {
          if (have !== 'owner') throw ownerOnly();
          await this.checkContacts(tx, userId, [...responsible, ...beneficiaries]);
          before.parties = oldParties;
          after.parties = { responsible, beneficiaries };
          await tx.commitmentParticipant.deleteMany({ where: { commitmentId: id } });
          await tx.commitmentParticipant.createMany({
            data: participantRows(responsible, beneficiaries).map((p) => ({
              ...p,
              commitmentId: id,
            })),
          });
        }
      }
      if (!Object.keys(after).length) return; // nothing actually changed
      await this.bump(tx, row, data);
      await this.event(tx, id, userId, 'updated', before, after);
      if ('deadline' in after) await syncReminders(tx, id);
      await notifyOthers(
        tx,
        id,
        userId,
        'commitment_changed',
        `changed ${Object.keys(after).join(', ')}`,
      );
    });
    return this.get(userId, id);
  }

  async transition(
    userId: string,
    id: string,
    action: CommitmentAction,
    version: number,
    note?: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.access(tx, userId, id, NEEDS[action]);
      const row = await tx.commitment.findUniqueOrThrow({ where: { id } });
      checkVersion(row, version);
      const invalid = (reason: string) =>
        new ApiError(
          422,
          'INVALID_TRANSITION',
          `Cannot ${action.replace('_', ' ')} this commitment (${reason})`,
        );

      if (action === 'archive' || action === 'restore') {
        if (action === 'archive' && row.archivedAt) throw invalid('already archived');
        if (
          action === 'archive' &&
          isActive({ agreement: row.agreementState, fulfillment: row.fulfillmentState })
        )
          throw invalid('only completed or cancelled commitments can be archived');
        if (action === 'restore' && !row.archivedAt) throw invalid('not archived');
        await this.bump(tx, row, { archivedAt: action === 'archive' ? new Date() : null });
        await this.event(
          tx,
          id,
          userId,
          action === 'archive' ? 'archived' : 'restored',
          null,
          null,
          note,
        );
        await syncReminders(tx, id);
        return;
      }
      if (row.archivedAt) throw invalid('restore it first');
      const result = applyTransition(
        { agreement: row.agreementState, fulfillment: row.fulfillmentState },
        action,
      );
      if (!result.ok)
        throw invalid(
          result.reason === 'CANCELLED' ? 'it is cancelled' : `it is ${stateLabel(row)}`,
        );
      if (action === 'reopen') {
        // The limit is the owner's, whoever reopens it.
        await this.lockUser(tx, row.ownerUserId);
        await this.checkActiveLimit(tx, row.ownerUserId);
      }
      const next = result.state;
      await this.bump(tx, row, {
        agreementState: next.agreement,
        fulfillmentState: next.fulfillment,
        completedAt: next.fulfillment === 'completed' ? (row.completedAt ?? new Date()) : null,
        cancelledAt: next.agreement === 'cancelled' ? new Date() : null,
      });
      await this.event(
        tx,
        id,
        userId,
        'state_changed',
        { agreementState: row.agreementState, fulfillmentState: row.fulfillmentState },
        { agreementState: next.agreement, fulfillmentState: next.fulfillment, action },
        note,
      );
      await syncReminders(tx, id);
      await notifyOthers(tx, id, userId, 'commitment_changed', ACTION_TEXT[action]);
    });
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    // Hard delete by the owner; members lose access, and the evidence files go too.
    await this.access(this.prisma, userId, id, 'owner');
    const files = await this.prisma.commitmentEvidence.findMany({
      where: { commitmentId: id },
      select: { objectKey: true },
    });
    await this.prisma.commitment.delete({ where: { id } });
    await this.storage.remove(files.map((f) => f.objectKey));
  }

  async addComment(userId: string, id: string, body: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.access(tx, userId, id, 'comment');
      const c = await tx.commitmentComment.create({
        data: { commitmentId: id, authorUserId: userId, body },
      });
      await this.event(tx, id, userId, 'comment_added', null, { commentId: c.id });
      await notifyOthers(tx, id, userId, 'comment_added', `commented: ${body.slice(0, 120)}`);
      return { id: c.id, body: c.body, createdAt: c.createdAt.toISOString() };
    });
  }

  async addDependency(userId: string, id: string, dependsOnId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId); // two concurrent adds could otherwise close a cycle together
      await this.access(tx, userId, id, 'owner');
      const target = await tx.commitment.findFirst({
        where: { id: dependsOnId, ownerUserId: userId },
      });
      if (!target) throw new ApiError(400, 'UNKNOWN_COMMITMENT', 'That commitment was not found');
      if (dependsOnId === id)
        throw new ApiError(409, 'DEPENDENCY_CYCLE', 'A commitment cannot depend on itself');
      // Would `id` become reachable from itself? Walk what dependsOnId already depends on.
      const reach = await tx.$queryRaw<{ found: boolean }[]>`
        WITH RECURSIVE r(id) AS (
          SELECT depends_on_id FROM commitment_dependencies WHERE commitment_id = ${dependsOnId}::uuid
          UNION
          SELECT d.depends_on_id FROM commitment_dependencies d JOIN r ON d.commitment_id = r.id
        )
        SELECT EXISTS (SELECT 1 FROM r WHERE id = ${id}::uuid) AS found`;
      if (reach[0]?.found)
        throw new ApiError(
          409,
          'DEPENDENCY_CYCLE',
          'That would make the commitments wait on each other',
        );
      try {
        await tx.commitmentDependency.create({ data: { commitmentId: id, dependsOnId } });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          throw new ApiError(409, 'DEPENDENCY_EXISTS', 'This dependency already exists');
        }
        throw e;
      }
      await this.event(tx, id, userId, 'dependency_added', null, {
        dependsOnId,
        title: target.title,
      });
    });
    return this.get(userId, id);
  }

  async removeDependency(userId: string, id: string, dependsOnId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.access(tx, userId, id, 'owner');
      const { count } = await tx.commitmentDependency.deleteMany({
        where: { commitmentId: id, dependsOnId },
      });
      if (!count) throw new ApiError(404, 'NOT_FOUND', 'Dependency not found');
      await this.event(tx, id, userId, 'dependency_removed', { dependsOnId }, null);
    });
    return this.get(userId, id);
  }

  // ---------- helpers ----------

  /** The viewer's access, or 404 if they have none, or 403 if it is below `need`. */
  async access(
    db: Tx | PrismaService,
    userId: string,
    id: string,
    need: ViewerAccess,
  ): Promise<ViewerAccess> {
    const row = await db.commitment.findFirst({
      where: { id, OR: [{ ownerUserId: userId }, { members: { some: { userId } } }] },
      select: { ownerUserId: true, members: { where: { userId }, select: { access: true } } },
    });
    if (!row) throw notFound();
    const have: ViewerAccess = row.ownerUserId === userId ? 'owner' : row.members[0]!.access;
    if (!canDo(have, need))
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Your access to this shared commitment does not allow this',
      );
    return have;
  }

  /** Serialises a user's limit-sensitive writes, so parallel requests cannot pass the same check. */
  private async lockUser(tx: Tx, userId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
  }

  private async checkActiveLimit(tx: Tx, userId: string) {
    // shortcut: everyone is on Free until subscriptions arrive in Phase 6, which replaces this lookup.
    const limit = PLAN_LIMITS.free.activeCommitments;
    const active = await tx.commitment.count({ where: { ownerUserId: userId, ...ACTIVE } });
    if (active >= limit) {
      throw new ApiError(
        403,
        'PLAN_LIMIT_ACTIVE_COMMITMENTS',
        `Your plan allows ${limit} active commitments`,
      );
    }
  }

  private async checkCategory(tx: Tx, userId: string, categoryId: string) {
    const ok = await tx.commitmentCategory.count({
      where: { id: categoryId, OR: [{ ownerUserId: null }, { ownerUserId: userId }] },
    });
    if (!ok) throw new ApiError(400, 'UNKNOWN_CATEGORY', 'Category not found');
  }

  private async checkContacts(tx: Tx, userId: string, refs: PartyRef[]) {
    const ids = [...new Set(refs.flatMap((r) => ('contactId' in r ? [r.contactId] : [])))];
    if (!ids.length) return;
    const found = await tx.contact.count({
      where: { id: { in: ids }, ownerUserId: userId, deletedAt: null },
    });
    if (found !== ids.length) throw new ApiError(400, 'UNKNOWN_CONTACT', 'Person not found');
  }

  /** Writes only if nobody changed the row since it was read. */
  private async bump(
    tx: Tx,
    row: { id: string; version: number },
    data: Prisma.CommitmentUncheckedUpdateManyInput,
  ) {
    const { count } = await tx.commitment.updateMany({
      where: { id: row.id, version: row.version },
      data: { ...data, version: row.version + 1 },
    });
    if (!count) throw versionConflict();
  }

  private event(
    tx: Tx,
    commitmentId: string,
    actorUserId: string,
    type: CommitmentEvent['type'],
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
    note?: string,
  ) {
    return tx.commitmentEvent.create({
      data: {
        commitmentId,
        actorUserId,
        type,
        before: (before ?? Prisma.DbNull) as Prisma.InputJsonValue,
        after: (after ?? Prisma.DbNull) as Prisma.InputJsonValue,
        note: note ?? null,
      },
    });
  }
}

/** Who may do what: agreeing is for anyone who can comment, the work for editors, the rest for the owner. */
const NEEDS: Record<CommitmentAction, ViewerAccess> = {
  confirm: 'comment',
  dispute: 'comment',
  start: 'edit',
  wait: 'edit',
  resume: 'edit',
  complete: 'edit',
  reopen: 'edit',
  request_confirmation: 'owner',
  cancel: 'owner',
  archive: 'owner',
  restore: 'owner',
};
const ACTION_TEXT: Record<CommitmentAction, string> = {
  confirm: 'confirmed it',
  dispute: 'disputed it',
  start: 'started it',
  wait: 'marked it as waiting',
  resume: 'resumed it',
  complete: 'marked it done',
  reopen: 'reopened it',
  request_confirmation: 'asked for confirmation',
  cancel: 'cancelled it',
  archive: 'archived it',
  restore: 'restored it',
};

const REF = { id: true, title: true, agreementState: true, fulfillmentState: true } as const;

const versionConflict = () =>
  new ApiError(
    409,
    'VERSION_CONFLICT',
    'This commitment was changed meanwhile. Reload and try again.',
  );

function checkVersion(row: { version: number }, version: number) {
  if (row.version !== version) throw versionConflict();
}

function stateLabel(row: { agreementState: string; fulfillmentState: string }) {
  return `${row.agreementState.replace(/_/g, ' ')} / ${row.fulfillmentState.replace(/_/g, ' ')}`;
}

function statusWhere(status: CommitmentListQuery['status']): Prisma.CommitmentWhereInput {
  switch (status) {
    case 'active':
      return { ...ACTIVE, archivedAt: null };
    case 'completed':
      return {
        fulfillmentState: 'completed',
        agreementState: { not: 'cancelled' },
        archivedAt: null,
      };
    case 'cancelled':
      return { agreementState: 'cancelled', archivedAt: null };
    case 'archived':
      return { archivedAt: { not: null } };
    case 'all':
      return {};
  }
}

function participantRows(responsible: PartyRef[], beneficiaries: PartyRef[]) {
  const row = (role: 'responsible' | 'beneficiary') => (p: PartyRef, position: number) => ({
    role,
    position,
    isSelf: 'self' in p,
    contactId: 'contactId' in p ? p.contactId : null,
  });
  return [...responsible.map(row('responsible')), ...beneficiaries.map(row('beneficiary'))];
}

const toRef = (p: { isSelf: boolean; contactId: string | null }): PartyRef =>
  p.isSelf ? { self: true } : { contactId: p.contactId! };
const refKey = (p: PartyRef) => ('self' in p ? 'self' : p.contactId);

function fromInput(d: DeadlineInput): Deadline {
  return d.kind === 'datetime' ? { kind: 'datetime', at: new Date(d.at), tz: d.tz } : d;
}

function deadlineColumns(d: DeadlineInput) {
  const deadline = fromInput(d);
  return {
    deadlineKind: deadline.kind,
    deadlineDate: deadline.kind === 'date' ? new Date(`${deadline.date}T00:00:00Z`) : null,
    deadlineAt: deadline.kind === 'datetime' ? deadline.at : null,
    deadlineTz: deadline.kind === 'none' ? null : deadline.tz,
    dueAt: dueInstant(deadline),
  };
}

function deadlineJson(d: Deadline): Commitment['deadline'] {
  return d.kind === 'datetime' ? { kind: 'datetime', at: d.at.toISOString(), tz: d.tz } : d;
}

function direction(r: Pick<Row, 'participants'>): Commitment['direction'] {
  const self = r.participants.find((p) => p.isSelf);
  if (!self) return 'other';
  return self.role === 'responsible' ? 'mine' : 'theirs';
}

function party(p: Row['participants'][number]): Party {
  return p.isSelf
    ? { self: true }
    : {
        contactId: p.contactId!,
        name: p.contact!.displayName,
        deleted: p.contact!.deletedAt !== null,
      };
}

export function toDto(r: Row, tz: string, now: Date, viewerId: string): Commitment {
  const deadline = deadlineOf(r);
  const active = isActive({ agreement: r.agreementState, fulfillment: r.fulfillmentState });
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: { id: r.category.id, key: r.category.key, name: r.category.name },
    priority: r.priority,
    agreementState: r.agreementState,
    fulfillmentState: r.fulfillmentState,
    deadline: deadlineJson(deadline),
    deadlineCondition: active ? deadlineCondition(deadline, now, tz) : 'none',
    amount: r.amountMinor === null ? null : { minor: Number(r.amountMinor), currency: r.currency! },
    conditions: r.conditions,
    responsible: r.participants.filter((p) => p.role === 'responsible').map(party),
    beneficiaries: r.participants.filter((p) => p.role === 'beneficiary').map(party),
    direction: direction(r),
    source: r.source,
    access:
      r.ownerUserId === viewerId
        ? 'owner'
        : (r.members.find((m) => m.userId === viewerId)?.access ?? 'view'),
    sharedBy: r.ownerUserId === viewerId ? null : (r.owner.profile?.displayName ?? 'Someone'),
    shared: r.members.length > 0 || r._count.invitations > 0,
    version: r.version,
    archivedAt: r.archivedAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    cancelledAt: r.cancelledAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

const invalidCursor = () => new ApiError(400, 'INVALID_CURSOR', 'Invalid cursor');

function encodeCursor(offset: number) {
  return Buffer.from(JSON.stringify({ o: offset })).toString('base64url');
}
function decodeCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const { o } = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as { o: unknown };
    if (Number.isInteger(o) && (o as number) >= 0 && (o as number) <= 100_000) return o as number;
  } catch {
    /* fall through */
  }
  throw invalidCursor();
}
function encodeEventCursor(at: Date, id: string) {
  return Buffer.from(JSON.stringify({ t: at.toISOString(), i: id })).toString('base64url');
}
function decodeEventCursor(cursor: string): { at: Date; id: string } {
  try {
    const { t, i } = JSON.parse(Buffer.from(cursor, 'base64url').toString()) as {
      t: string;
      i: string;
    };
    const at = new Date(t);
    if (!Number.isNaN(at.getTime()) && /^[0-9a-f-]{36}$/.test(i)) return { at, id: i };
  } catch {
    /* fall through */
  }
  throw invalidCursor();
}
