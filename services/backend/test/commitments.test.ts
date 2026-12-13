import { randomUUID } from 'node:crypto';
import { localDate, PLAN_LIMITS } from '@commit/core';
import request from 'supertest';
import { api, http, prisma, registeredAndVerified, useApp } from './harness.js';

// Real Postgres and Redis; nothing mocked.
useApp();

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let categories: Record<string, string>;
const day = (offset: number) => localDate(new Date(Date.now() + offset * 86_400_000), 'UTC');

async function user() {
  const { tokens } = await registeredAndVerified();
  const token = tokens.accessToken;
  const me = (await api().get('/users/me', token).expect(200)).body as Body;
  return { token, id: me.id as string };
}
const create = (token: string, body: Body, key: string = randomUUID()) =>
  api().post('/commitments', { categoryId: categories.personal, ...body }, token, {
    'Idempotency-Key': key,
  });
const contact = async (token: string, displayName: string) =>
  (await api().post('/contacts', { displayName }, token).expect(201)).body as Body;
const act = (token: string, c: Body, action: string, extra: Body = {}) =>
  api().post(`/commitments/${c.id}/transitions`, { action, version: c.version, ...extra }, token);

beforeAll(async () => {
  const { token } = await user();
  const res = await api().get('/categories', token).expect(200);
  categories = Object.fromEntries((res.body.items as Body[]).map((c) => [c.key, c.id]));
});

describe('categories and people', () => {
  it('offers the 11 system categories in a fixed order', async () => {
    const { token } = await user();
    const res = await api().get('/categories', token).expect(200);
    expect((res.body.items as Body[]).map((c) => c.key)).toEqual([
      'personal',
      'family',
      'relationship',
      'financial',
      'work',
      'business',
      'customer',
      'delivery',
      'service',
      'purchase',
      'other',
    ]);
  });

  it('creates, searches, edits and soft-deletes people; old commitments keep the name', async () => {
    const { token } = await user();
    const anna = await contact(token, 'Anna Berg');
    await contact(token, 'Ben Cole');
    expect((await api().get('/contacts?q=ann', token).expect(200)).body.items).toHaveLength(1);
    await api()
      .patch(`/contacts/${anna.id}`, { phone: '+4915112345678', relationship: 'friend' }, token)
      .expect(200);
    await api().patch(`/contacts/${anna.id}`, { phone: '0151 123' }, token).expect(400);

    const c = (
      await create(token, {
        title: 'Lend Anna the tent',
        responsible: [{ self: true }],
        beneficiaries: [{ contactId: anna.id }],
      }).expect(201)
    ).body;
    expect((await api().get(`/contacts/${anna.id}`, token).expect(200)).body).toMatchObject({
      activeIOwe: 1,
      activeTheyOwe: 0,
    });

    await api().del(`/contacts/${anna.id}`, token).expect(204);
    await api().get(`/contacts/${anna.id}`, token).expect(404);
    expect((await api().get('/contacts', token).expect(200)).body.items).toHaveLength(1);
    const after = (await api().get(`/commitments/${c.id}`, token).expect(200)).body;
    expect(after.beneficiaries).toEqual([{ contactId: anna.id, name: 'Anna Berg', deleted: true }]);
    const res = await create(token, { title: 'x', responsible: [{ contactId: anna.id }] }).expect(
      400,
    );
    expect(res.body.error.code).toBe('UNKNOWN_CONTACT');
  });
});

describe('creating and reading commitments', () => {
  it('stores parties, deadline and amount, computes direction and deadline condition, and records history', async () => {
    const { token } = await user();
    const sam = await contact(token, 'Sam');
    const res = await create(token, {
      title: 'Sam pays back the concert ticket',
      responsible: [{ contactId: sam.id }],
      beneficiaries: [{ self: true }],
      deadline: { kind: 'date', date: day(-1), tz: 'UTC' },
      amount: { minor: 4500, currency: 'EUR' },
      priority: 'high',
    }).expect(201);
    expect(res.body).toMatchObject({
      direction: 'theirs',
      agreementState: 'confirmed',
      fulfillmentState: 'not_started',
      deadlineCondition: 'overdue',
      amount: { minor: 4500, currency: 'EUR' },
      responsible: [{ contactId: sam.id, name: 'Sam', deleted: false }],
      beneficiaries: [{ self: true }],
      category: { key: 'personal' },
      version: 1,
      dependsOn: [],
    });
    const draft = (
      await create(token, { title: 'Maybe', responsible: [{ self: true }], agreed: false }).expect(
        201,
      )
    ).body;
    expect(draft.agreementState).toBe('draft');
    const events = (await api().get(`/commitments/${res.body.id}/events`, token).expect(200)).body;
    expect(events.items.map((e: Body) => e.type)).toEqual(['created']);
  });

  it('rejects bad input and unknown categories', async () => {
    const { token } = await user();
    for (const body of [
      { title: 'x', responsible: [] },
      { title: 'x', responsible: [{ self: true }], beneficiaries: [{ self: true }] },
      { title: 'x', responsible: [{ self: true }], amount: { minor: 1, currency: 'ABC' } },
      {
        title: 'x',
        responsible: [{ self: true }],
        deadline: { kind: 'date', date: '2026-02-30', tz: 'UTC' },
      },
      { title: 'x', responsible: [{ self: true }], ownerUserId: randomUUID() },
    ]) {
      await create(token, body).expect(400);
    }
    const res = await create(token, {
      title: 'x',
      responsible: [{ self: true }],
      categoryId: randomUUID(),
    }).expect(400);
    expect(res.body.error.code).toBe('UNKNOWN_CATEGORY');
  });

  it('is idempotent per key: a retry returns the first result; the key cannot be reused for other data', async () => {
    const { token, id } = await user();
    const key = randomUUID();
    const body = { title: 'Water the plants', responsible: [{ self: true }] };
    const first = (await create(token, body, key).expect(201)).body;
    const again = (await create(token, body, key).expect(201)).body;
    expect(again.id).toBe(first.id);
    expect(await prisma.commitment.count({ where: { ownerUserId: id } })).toBe(1);
    expect(
      (await create(token, { ...body, title: 'Other' }, key).expect(422)).body.error.code,
    ).toBe('IDEMPOTENCY_KEY_REUSED');
    const noKey = await api()
      .post('/commitments', { ...body, categoryId: categories.personal }, token)
      .expect(400);
    expect(noKey.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('enforces the Free active-commitment limit on create and on reopen', async () => {
    const { token, id } = await user();
    const limit = PLAN_LIMITS.free.activeCommitments;
    const done = (await create(token, { title: 'done', responsible: [{ self: true }] }).expect(201))
      .body;
    const completed = (await act(token, done, 'complete').expect(200)).body;
    await prisma.commitment.createMany({
      data: Array.from({ length: limit }, (_, i) => ({
        ownerUserId: id,
        title: `filler ${i}`,
        categoryId: categories.other!,
        agreementState: 'confirmed' as const,
      })),
    });
    const res = await create(token, {
      title: 'one too many',
      responsible: [{ self: true }],
    }).expect(403);
    expect(res.body.error.code).toBe('PLAN_LIMIT_ACTIVE_COMMITMENTS');
    expect((await act(token, completed, 'reopen').expect(403)).body.error.code).toBe(
      'PLAN_LIMIT_ACTIVE_COMMITMENTS',
    );
  });
});

describe('editing and lifecycle', () => {
  it('edits with optimistic concurrency and records what changed', async () => {
    const { token } = await user();
    const c = (
      await create(token, { title: 'Fix the bike', responsible: [{ self: true }] }).expect(201)
    ).body;
    const edited = (
      await api()
        .patch(
          `/commitments/${c.id}`,
          {
            version: 1,
            title: 'Fix the bike brakes',
            deadline: { kind: 'datetime', at: '2030-01-01T10:00:00+01:00', tz: 'Europe/Berlin' },
          },
          token,
        )
        .expect(200)
    ).body;
    expect(edited).toMatchObject({
      version: 2,
      title: 'Fix the bike brakes',
      deadline: { kind: 'datetime', at: '2030-01-01T09:00:00.000Z', tz: 'Europe/Berlin' },
      deadlineCondition: 'upcoming',
    });
    const stale = await api()
      .patch(`/commitments/${c.id}`, { version: 1, title: 'Lost update' }, token)
      .expect(409);
    expect(stale.body.error.code).toBe('VERSION_CONFLICT');
    const same = (
      await api()
        .patch(`/commitments/${c.id}`, { version: 2, title: 'Fix the bike brakes' }, token)
        .expect(200)
    ).body;
    expect(same.version).toBe(2); // nothing changed, no new version

    const events = (await api().get(`/commitments/${c.id}/events`, token).expect(200)).body
      .items as Body[];
    expect(events[0]).toMatchObject({
      type: 'updated',
      before: { title: 'Fix the bike', deadline: { kind: 'none' } },
      after: { title: 'Fix the bike brakes' },
    });
  });

  it('follows the lifecycle, refuses invalid transitions, freezes cancelled ones, and archives only finished ones', async () => {
    const { token } = await user();
    let c = (
      await create(token, { title: 'Paint the fence', responsible: [{ self: true }] }).expect(201)
    ).body;
    expect((await act(token, c, 'archive').expect(422)).body.error.code).toBe('INVALID_TRANSITION');
    c = (await act(token, c, 'start').expect(200)).body;
    expect(c.fulfillmentState).toBe('in_progress');
    c = (await act(token, c, 'complete', { note: 'Done on Sunday' }).expect(200)).body;
    expect(c.completedAt).not.toBeNull();
    expect((await act(token, c, 'complete').expect(422)).body.error.code).toBe(
      'INVALID_TRANSITION',
    );
    expect((await act(token, { ...c, version: 1 }, 'reopen').expect(409)).body.error.code).toBe(
      'VERSION_CONFLICT',
    );
    c = (await act(token, c, 'archive').expect(200)).body;
    expect(
      (await api().get('/commitments?status=archived', token).expect(200)).body.items,
    ).toHaveLength(1);
    expect((await act(token, c, 'reopen').expect(422)).body.error.code).toBe('INVALID_TRANSITION');
    c = (await act(token, c, 'restore').expect(200)).body;
    c = (await act(token, c, 'reopen').expect(200)).body;
    expect(c).toMatchObject({ fulfillmentState: 'in_progress', completedAt: null });

    c = (await act(token, c, 'cancel').expect(200)).body;
    expect(c.cancelledAt).not.toBeNull();
    expect((await act(token, c, 'start').expect(422)).body.error.code).toBe('INVALID_TRANSITION');
    expect(
      (
        await api()
          .patch(`/commitments/${c.id}`, { version: c.version, title: 'x' }, token)
          .expect(422)
      ).body.error.code,
    ).toBe('COMMITMENT_FROZEN');

    const events = (await api().get(`/commitments/${c.id}/events?limit=3`, token).expect(200)).body;
    expect(events.items[0]).toMatchObject({
      type: 'state_changed',
      after: { agreementState: 'cancelled', action: 'cancel' },
    });
    const older = (
      await api()
        .get(`/commitments/${c.id}/events?limit=50&cursor=${events.nextCursor}`, token)
        .expect(200)
    ).body;
    expect(older.items.map((e: Body) => e.type)).toContain('created');
    expect(older.items.find((e: Body) => e.note === 'Done on Sunday')).toBeTruthy();
    expect(new Set([...events.items, ...older.items].map((e: Body) => e.id)).size).toBe(
      events.items.length + older.items.length,
    );
  });

  it('keeps history append-only, but deleting a commitment removes it with its history', async () => {
    const { token } = await user();
    const c = (await create(token, { title: 'Secret', responsible: [{ self: true }] }).expect(201))
      .body;
    await expect(
      prisma.$executeRaw`UPDATE commitment_events SET type = 'x' WHERE commitment_id = ${c.id}::uuid`,
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRaw`DELETE FROM commitment_events WHERE commitment_id = ${c.id}::uuid`,
    ).rejects.toThrow(/append-only/);
    await api().del(`/commitments/${c.id}`, token).expect(204);
    await api().get(`/commitments/${c.id}`, token).expect(404);
    expect(await prisma.commitmentEvent.count({ where: { commitmentId: c.id } })).toBe(0);
  });

  it('manages dependencies without cycles', async () => {
    const { token } = await user();
    const a = (await create(token, { title: 'A', responsible: [{ self: true }] }).expect(201)).body;
    const b = (
      await create(token, { title: 'B', responsible: [{ self: true }], dependsOn: [a.id] }).expect(
        201,
      )
    ).body;
    const c = (await create(token, { title: 'C', responsible: [{ self: true }] }).expect(201)).body;
    expect(b.dependsOn).toEqual([
      { id: a.id, title: 'A', agreementState: 'confirmed', fulfillmentState: 'not_started' },
    ]);
    await api().post(`/commitments/${c.id}/dependencies`, { dependsOnId: b.id }, token).expect(200); // C → B → A
    for (const [from, to] of [
      [a, c],
      [a, b],
      [b, c],
      [a, a],
    ] as const) {
      const res = await api()
        .post(`/commitments/${from.id}/dependencies`, { dependsOnId: to.id }, token)
        .expect(409);
      expect(res.body.error.code).toBe('DEPENDENCY_CYCLE');
    }
    expect(
      (
        await api()
          .post(`/commitments/${c.id}/dependencies`, { dependsOnId: b.id }, token)
          .expect(409)
      ).body.error.code,
    ).toBe('DEPENDENCY_EXISTS');
    expect((await api().get(`/commitments/${a.id}`, token).expect(200)).body.blocks).toEqual([
      expect.objectContaining({ id: b.id }),
    ]);
    await api().del(`/commitments/${c.id}/dependencies/${b.id}`, token).expect(200);
    await api().del(`/commitments/${c.id}/dependencies/${b.id}`, token).expect(404);
    await api().post(`/commitments/${a.id}/dependencies`, { dependsOnId: c.id }, token).expect(200);
  });

  it('adds and lists comments', async () => {
    const { token } = await user();
    const c = (
      await create(token, { title: 'Call the plumber', responsible: [{ self: true }] }).expect(201)
    ).body;
    await api()
      .post(`/commitments/${c.id}/comments`, { body: 'Left a voicemail' }, token)
      .expect(201);
    await api().post(`/commitments/${c.id}/comments`, { body: '   ' }, token).expect(400);
    const list = (await api().get(`/commitments/${c.id}/comments`, token).expect(200)).body;
    expect(list.items.map((x: Body) => x.body)).toEqual(['Left a voicemail']);
  });
});

describe('lists, dashboard and timeline', () => {
  it('filters by status, direction, person, text and deadline, and pages with a cursor', async () => {
    const { token } = await user();
    const mia = await contact(token, 'Mia Lopez');
    await create(token, {
      title: 'Overdue',
      responsible: [{ self: true }],
      deadline: { kind: 'date', date: day(-2), tz: 'UTC' },
    }).expect(201);
    await create(token, {
      title: 'Today',
      responsible: [{ self: true }],
      deadline: { kind: 'date', date: day(0), tz: 'UTC' },
    }).expect(201);
    await create(token, {
      title: 'Later',
      responsible: [{ contactId: mia.id }],
      beneficiaries: [{ self: true }],
      deadline: { kind: 'date', date: day(30), tz: 'UTC' },
    }).expect(201);
    const done = (
      await create(token, { title: 'No date', responsible: [{ self: true }] }).expect(201)
    ).body;
    await act(token, done, 'complete').expect(200);

    const titles = async (qs: string) =>
      ((await api().get(`/commitments?${qs}`, token).expect(200)).body.items as Body[]).map(
        (c) => c.title,
      );
    expect(await titles('')).toEqual(['Overdue', 'Today', 'Later']);
    expect(await titles('status=completed')).toEqual(['No date']);
    expect(await titles('status=all&deadline=none')).toEqual(['No date']);
    expect(await titles('deadline=overdue')).toEqual(['Overdue']);
    expect(await titles('deadline=due_today')).toEqual(['Today']);
    expect(await titles('deadline=upcoming')).toEqual(['Later']);
    expect(await titles('direction=theirs')).toEqual(['Later']);
    expect(await titles(`contactId=${mia.id}`)).toEqual(['Later']);
    expect(await titles('q=lopez')).toEqual(['Later']);
    expect(
      (
        (await api().get(`/contacts/${mia.id}/commitments`, token).expect(200)).body.items as Body[]
      ).map((c) => c.title),
    ).toEqual(['Later']);

    const p1 = (await api().get('/commitments?limit=2', token).expect(200)).body;
    const p2 = (await api().get(`/commitments?limit=2&cursor=${p1.nextCursor}`, token).expect(200))
      .body;
    expect([...p1.items, ...p2.items].map((c: Body) => c.title)).toEqual([
      'Overdue',
      'Today',
      'Later',
    ]);
    expect(p2.nextCursor).toBeNull();
    expect(
      (await api().get('/commitments?cursor=garbage', token).expect(400)).body.error.code,
    ).toBe('INVALID_CURSOR');
    await api().get('/commitments?limit=1000', token).expect(400);
  });

  it('builds the dashboard from real data, with money kept per currency', async () => {
    const { token } = await user();
    const leo = await contact(token, 'Leo');
    await create(token, {
      title: 'Leo owes rent share',
      responsible: [{ contactId: leo.id }],
      beneficiaries: [{ self: true }],
      amount: { minor: 30000, currency: 'EUR' },
      deadline: { kind: 'date', date: day(-1), tz: 'UTC' },
    }).expect(201);
    await create(token, {
      title: 'Leo owes for pizza',
      responsible: [{ contactId: leo.id }],
      beneficiaries: [{ self: true }],
      amount: { minor: 1250, currency: 'EUR' },
    }).expect(201);
    await create(token, {
      title: 'I owe Leo',
      responsible: [{ self: true }],
      beneficiaries: [{ contactId: leo.id }],
      amount: { minor: 2000, currency: 'USD' },
      deadline: { kind: 'date', date: day(0), tz: 'UTC' },
    }).expect(201);
    await create(token, {
      title: 'Draft idea',
      responsible: [{ self: true }],
      agreed: false,
    }).expect(201);
    const dash = (await api().get('/dashboard', token).expect(200)).body;
    expect(dash.counts).toEqual({
      active: 4,
      overdue: 1,
      dueToday: 1,
      upcoming: 0,
      waiting: 0,
      draft: 1,
      disputed: 0,
    });
    expect(dash.overdue.map((c: Body) => c.title)).toEqual(['Leo owes rent share']);
    expect(dash.dueToday.map((c: Body) => c.title)).toEqual(['I owe Leo']);
    expect(dash.money).toEqual({
      owedToMe: [{ currency: 'EUR', minor: 31250 }],
      iOwe: [{ currency: 'USD', minor: 2000 }],
    });
  });

  it('shows a newest-first timeline across commitments, filterable by person', async () => {
    const { token } = await user();
    const zoe = await contact(token, 'Zoe');
    const a = (
      await create(token, { title: 'With Zoe', responsible: [{ contactId: zoe.id }] }).expect(201)
    ).body;
    await create(token, { title: 'Alone', responsible: [{ self: true }] }).expect(201);
    await act(token, a, 'start').expect(200);
    const all = (await api().get('/timeline', token).expect(200)).body.items as Body[];
    expect(all.map((e) => [e.type, e.commitmentTitle])).toEqual([
      ['state_changed', 'With Zoe'],
      ['created', 'Alone'],
      ['created', 'With Zoe'],
    ]);
    const zoes = (await api().get(`/timeline?contactId=${zoe.id}`, token).expect(200)).body
      .items as Body[];
    expect(zoes.every((e) => e.commitmentTitle === 'With Zoe')).toBe(true);
    const page = (await api().get('/timeline?limit=1', token).expect(200)).body;
    const next = (await api().get(`/timeline?limit=5&cursor=${page.nextCursor}`, token).expect(200))
      .body;
    expect(next.items.map((e: Body) => e.id)).toEqual(all.slice(1).map((e) => e.id));
  });
});

describe('access control (IDOR suite)', () => {
  it("never shows or changes another user's commitments, people or history, and answers 404", async () => {
    const owner = await user();
    const other = await user();
    const ann = await contact(owner.token, 'Ann');
    const c = (
      await create(owner.token, {
        title: 'Private',
        responsible: [{ contactId: ann.id }],
        beneficiaries: [{ self: true }],
      }).expect(201)
    ).body;
    const dep = (
      await create(owner.token, { title: 'Dep', responsible: [{ self: true }] }).expect(201)
    ).body;
    const mine = (
      await create(other.token, { title: 'Mine', responsible: [{ self: true }] }).expect(201)
    ).body;
    const t = other.token;

    const denied = [
      api().get(`/commitments/${c.id}`, t),
      api().patch(`/commitments/${c.id}`, { version: 1, title: 'pwned' }, t),
      api().post(`/commitments/${c.id}/transitions`, { action: 'cancel', version: 1 }, t),
      api().del(`/commitments/${c.id}`, t),
      api().get(`/commitments/${c.id}/events`, t),
      api().get(`/commitments/${c.id}/comments`, t),
      api().post(`/commitments/${c.id}/comments`, { body: 'hi' }, t),
      api().post(`/commitments/${c.id}/dependencies`, { dependsOnId: mine.id }, t),
      api().del(`/commitments/${c.id}/dependencies/${dep.id}`, t),
      api().get(`/contacts/${ann.id}`, t),
      api().patch(`/contacts/${ann.id}`, { displayName: 'pwned' }, t),
      api().del(`/contacts/${ann.id}`, t),
      api().get(`/contacts/${ann.id}/commitments`, t),
      api().get('/commitments/not-a-uuid', t),
    ];
    for (const res of await Promise.all(denied)) {
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
    // Their IDs cannot be smuggled into my own records either.
    expect(
      (await create(t, { title: 'x', responsible: [{ contactId: ann.id }] }).expect(400)).body.error
        .code,
    ).toBe('UNKNOWN_CONTACT');
    expect(
      (
        await create(t, { title: 'x', responsible: [{ self: true }], dependsOn: [c.id] }).expect(
          400,
        )
      ).body.error.code,
    ).toBe('UNKNOWN_COMMITMENT');
    expect(
      (
        await api()
          .post(`/commitments/${mine.id}/dependencies`, { dependsOnId: c.id }, t)
          .expect(400)
      ).body.error.code,
    ).toBe('UNKNOWN_COMMITMENT');

    // Lists, dashboard, timeline and people contain only my own data.
    const list = (await api().get('/commitments?status=all', t).expect(200)).body.items as Body[];
    expect(list.map((x) => x.id)).toEqual([mine.id]);
    expect((await api().get('/dashboard', t).expect(200)).body.counts.active).toBe(1);
    const timeline = (await api().get(`/timeline?contactId=${ann.id}`, t).expect(200)).body.items;
    expect(timeline).toEqual([]);
    expect((await api().get('/contacts', t).expect(200)).body.items).toEqual([]);

    // And nothing of the owner's changed.
    const still = (await api().get(`/commitments/${c.id}`, owner.token).expect(200)).body;
    expect(still).toMatchObject({ title: 'Private', version: 1, agreementState: 'confirmed' });
    expect((await api().get(`/contacts/${ann.id}`, owner.token).expect(200)).body.displayName).toBe(
      'Ann',
    );
  });

  it('requires a session for every new route', async () => {
    for (const path of ['/commitments', '/dashboard', '/timeline', '/categories', '/contacts']) {
      const res = await request(http).get(`/api/v1${path}`);
      expect(res.status).toBe(401);
    }
  });
});
