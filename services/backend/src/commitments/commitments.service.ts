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
} from '@commit/core';
import { ApiError } from '../common/http.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../infra.js';

type Tx = Prisma.TransactionClient;

const INCLUDE = {
  category: true,
  participants: { include: { contact: true }, orderBy: { position: 'asc' } },
} satisfies Prisma.CommitmentInclude;
type Row = Prisma.CommitmentGetPayload<{ include: typeof INCLUDE }>;

/** Active = not cancelled, not completed (archived ones are always finished). */
const ACTIVE: Prisma.CommitmentWhereInput = {
  agreementState: { not: 'cancelled' },
  fulfillmentState: { not: 'completed' },
};

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Commitment not found');

/**
 * Every by-ID read and write goes through `owned()`, which scopes by owner and answers 404
 * for anything else (threat T1). Phase 5 widens it to shared participants in this one place.
 */
@Injectable()
export class CommitmentsService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- reads ----------

  async viewerTz(userId: string): Promise<string> {
    const prefs = await this.prisma.userPreferences.findUnique({ where: { userId } });
    return prefs?.timezone ?? 'UTC';
  }

  async get(userId: string, id: string): Promise<CommitmentDetail> {
    const row = await this.owned(this.prisma, userId, id, INCLUDE);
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
      ...toDto(row, tz, new Date()),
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
      items: rows.map((r) => toDto(r, tz, now)),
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
    const items = rows.map((r) => toDto(r, tz, now));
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
    await this.owned(this.prisma, userId, id);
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
    await this.owned(this.prisma, userId, id);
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
      return c.id;
    });
    return this.get(userId, id);
  }

  async update(userId: string, id: string, input: UpdateCommitment): Promise<CommitmentDetail> {
    await this.prisma.$transaction(async (tx) => {
      const row = await this.owned(tx, userId, id, INCLUDE);
      checkVersion(row, input.version);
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
      if (input.categoryId !== undefined) {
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
        await this.checkContacts(tx, userId, [...responsible, ...beneficiaries]);
        const oldParties = {
          responsible: row.participants.filter((p) => p.role === 'responsible').map(toRef),
          beneficiaries: row.participants.filter((p) => p.role === 'beneficiary').map(toRef),
        };
        if (JSON.stringify(oldParties) !== JSON.stringify({ responsible, beneficiaries })) {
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
      const row = await this.owned(tx, userId, id);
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
        await this.lockUser(tx, userId);
        await this.checkActiveLimit(tx, userId);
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
    });
    return this.get(userId, id);
  }

  async remove(userId: string, id: string): Promise<void> {
    // Hard delete: nothing is shared before Phase 5. History goes with it.
    const { count } = await this.prisma.commitment.deleteMany({
      where: { id, ownerUserId: userId },
    });
    if (!count) throw notFound();
  }

  async addComment(userId: string, id: string, body: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.owned(tx, userId, id);
      const c = await tx.commitmentComment.create({
        data: { commitmentId: id, authorUserId: userId, body },
      });
      await this.event(tx, id, userId, 'comment_added', null, { commentId: c.id });
      return { id: c.id, body: c.body, createdAt: c.createdAt.toISOString() };
    });
  }

  async addDependency(userId: string, id: string, dependsOnId: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId); // two concurrent adds could otherwise close a cycle together
      await this.owned(tx, userId, id);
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
      await this.owned(tx, userId, id);
      const { count } = await tx.commitmentDependency.deleteMany({
        where: { commitmentId: id, dependsOnId },
      });
      if (!count) throw new ApiError(404, 'NOT_FOUND', 'Dependency not found');
      await this.event(tx, id, userId, 'dependency_removed', { dependsOnId }, null);
    });
    return this.get(userId, id);
  }

  // ---------- helpers ----------

  private async owned<I extends Prisma.CommitmentInclude | undefined = undefined>(
    db: Tx | PrismaService,
    userId: string,
    id: string,
    include?: I,
  ) {
    const row = await db.commitment.findFirst({
      where: { id, ownerUserId: userId },
      include: include as I,
    });
    if (!row) throw notFound();
    return row as Prisma.CommitmentGetPayload<{ include: I }>;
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

function deadlineOf(r: {
  deadlineKind: string;
  deadlineDate: Date | null;
  deadlineAt: Date | null;
  deadlineTz: string | null;
}): Deadline {
  if (r.deadlineKind === 'date')
    return { kind: 'date', date: r.deadlineDate!.toISOString().slice(0, 10), tz: r.deadlineTz! };
  if (r.deadlineKind === 'datetime')
    return { kind: 'datetime', at: r.deadlineAt!, tz: r.deadlineTz! };
  return { kind: 'none' };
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

export function toDto(r: Row, tz: string, now: Date): Commitment {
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
