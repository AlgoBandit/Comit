import { ADMIN_PERMISSIONS, type AdminPermission, type AdminRole, can } from '@commit/core';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AdminAuthService } from '../src/admin/admin-auth.service.js';
import { currentStep, fromBase32, totpAt } from '../src/admin/totp.js';
import {
  app,
  api,
  http,
  inbox,
  newEmail,
  PASSWORD,
  prisma,
  registeredAndVerified,
  tokenIn,
  useApp,
} from './harness.js';

type Body = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

useApp();
beforeAll(async () => {
  // Owners from earlier runs would hide the "last owner" rule; admins can't be deleted (audit FK), only disabled.
  await prisma.adminUser.updateMany({ data: { disabledAt: new Date() } });
});

const ADMIN_PASSWORD = 'a long admin password 123';
const A = '/api/v1/admin';

interface Session {
  id: string;
  email: string;
  secret: Buffer;
  cookie: string;
  csrf: string;
}

/** Invites, finishes setup through the real endpoints, then signs in with a fresh code. */
async function adminSession(role: AdminRole, ip = '10.9.0.1'): Promise<Session> {
  const email = `admin-${randomUUID()}@example.test`;
  const { admin } = await app.get(AdminAuthService).invite({ email, name: 'Alex Admin', role });
  const [mail] = await inbox(email);
  const token = tokenIn(mail!.text);
  const preview = await request(http)
    .post(`${A}/auth/setup/preview`)
    .set('X-Forwarded-For', ip)
    .send({ token })
    .expect(200);
  const secret = fromBase32((preview.body as Body).secret as string);
  const step = currentStep();
  await request(http)
    .post(`${A}/auth/setup`)
    .set('X-Forwarded-For', ip)
    .send({ token, password: ADMIN_PASSWORD, code: totpAt(secret, step) })
    .expect(204);
  const login = await request(http)
    .post(`${A}/auth/login`)
    .set('X-Forwarded-For', ip)
    .send({ email, password: ADMIN_PASSWORD, code: totpAt(secret, step + 1) })
    .expect(200);
  const cookie = (login.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
  return { id: admin.id, email, secret, cookie, csrf: (login.body as Body).csrfToken as string };
}

const call = (
  s: Session | null,
  method: 'get' | 'post' | 'patch',
  path: string,
  body?: object,
  csrf = true,
) => {
  const r = request(http)[method](`${A}${path}`).set('X-Forwarded-For', '10.9.0.1');
  if (s) r.set('Cookie', s.cookie);
  if (s && csrf && method !== 'get') r.set('X-CSRF-Token', s.csrf);
  return body ? r.send(body) : r;
};

describe('admin authentication', () => {
  it('setup link is single use; login needs password + a fresh code; cookie is locked down', async () => {
    const email = `admin-${randomUUID()}@example.test`;
    await app.get(AdminAuthService).invite({ email, name: 'Sam', role: 'viewer' });
    const token = tokenIn((await inbox(email))[0]!.text);
    const p1 = (await request(http).post(`${A}/auth/setup/preview`).send({ token }).expect(200))
      .body as Body;
    const p2 = (await request(http).post(`${A}/auth/setup/preview`).send({ token }).expect(200))
      .body as Body;
    expect(p2.secret).toBe(p1.secret); // reloading the page keeps the same secret
    expect(p1.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    const secret = fromBase32(p1.secret as string);
    const step = currentStep();
    await request(http)
      .post(`${A}/auth/setup`)
      .send({ token, password: ADMIN_PASSWORD, code: '000000' })
      .expect(400);
    await request(http)
      .post(`${A}/auth/setup`)
      .send({ token, password: 'short', code: totpAt(secret, step) })
      .expect(400);
    await request(http)
      .post(`${A}/auth/setup`)
      .send({ token, password: ADMIN_PASSWORD, code: totpAt(secret, step) })
      .expect(204);
    await request(http)
      .post(`${A}/auth/setup`)
      .send({ token, password: ADMIN_PASSWORD, code: totpAt(secret, step) })
      .expect(400);

    const login = (password: string, code: string) =>
      request(http)
        .post(`${A}/auth/login`)
        .set('X-Forwarded-For', '10.9.1.1')
        .send({ email, password, code });
    // The code used for setup can't be used again.
    expect((await login(ADMIN_PASSWORD, totpAt(secret, step)).expect(401)).body.error.code).toBe(
      'INVALID_CREDENTIALS',
    );
    await login('wrong password here', totpAt(secret, step + 1)).expect(401);
    const ok = await login(ADMIN_PASSWORD, totpAt(secret, step + 1)).expect(200);
    const cookie = (ok.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/^commit_admin=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/admin/);
    // Replay of the code that just worked.
    await login(ADMIN_PASSWORD, totpAt(secret, step + 1)).expect(401);
    const me = await request(http)
      .get(`${A}/auth/me`)
      .set('Cookie', cookie.split(';')[0]!)
      .expect(200);
    expect(me.body).toMatchObject({ email, role: 'viewer' });
    expect(JSON.stringify(me.body)).not.toMatch(/sessionId|passwordHash|totp/i);
  });

  it('locks out after 5 failures, expires idle sessions, and logout ends the session', async () => {
    const s = await adminSession('viewer');
    for (let i = 0; i < 5; i++)
      await request(http)
        .post(`${A}/auth/login`)
        .set('X-Forwarded-For', '10.9.2.1')
        .send({ email: s.email, password: 'nope nope nope', code: '123456' })
        .expect(401);
    await request(http)
      .post(`${A}/auth/login`)
      .set('X-Forwarded-For', '10.9.2.1')
      .send({ email: s.email, password: ADMIN_PASSWORD, code: totpAt(s.secret, currentStep() + 1) })
      .expect(429);

    await call(s, 'get', '/dashboard').expect(200);
    await prisma.adminSession.updateMany({
      where: { adminId: s.id },
      data: { lastSeenAt: new Date(Date.now() - 31 * 60_000) },
    });
    await call(s, 'get', '/dashboard').expect(401);

    const t = await adminSession('viewer');
    await call(t, 'post', '/auth/logout').expect(204);
    await call(t, 'get', '/dashboard').expect(401);
  });

  it('no session → 401; changes need the CSRF token', async () => {
    await call(null, 'get', '/dashboard').expect(401);
    await request(http)
      .get(`${A}/dashboard`)
      .set('Cookie', 'commit_admin=forged-token-value-123456')
      .expect(401);
    const s = await adminSession('owner');
    const r = await call(
      s,
      'post',
      '/admins',
      { email: newEmail(), name: 'X', role: 'viewer' },
      false,
    ).expect(403);
    expect((r.body as Body).error.code).toBe('CSRF_FAILED');
    await request(http)
      .post(`${A}/admins`)
      .set('Cookie', s.cookie)
      .set('X-CSRF-Token', 'wrong')
      .send({ email: newEmail(), name: 'X', role: 'viewer' })
      .expect(403);
    // A user's bearer token is not an admin session.
    const { tokens } = await registeredAndVerified();
    await request(http)
      .get(`${A}/dashboard`)
      .set('Authorization', `Bearer ${tokens.accessToken}`)
      .expect(401);
  });
});

describe('admin authorization and audit', () => {
  // One request per permission; each must be allowed exactly for the roles in ADMIN_PERMISSIONS.
  const probes: Record<AdminPermission, [method: 'get' | 'post', path: string, body?: object]> = {
    'metrics:read': ['get', '/dashboard'],
    'security:read': ['get', '/security'],
    'users:read': ['get', '/users'],
    'users:suspend': [
      'post',
      `/users/${randomUUID()}/suspend`,
      { justification: 'checking permissions only' },
    ],
    'users:delete': [
      'post',
      `/users/${randomUUID()}/delete`,
      { justification: 'checking permissions only' },
    ],
    'billing:read': ['get', '/subscriptions'],
    'billing:sync': ['post', `/users/${randomUUID()}/subscription/sync`],
    'support:read': ['get', '/support/tickets'],
    'support:write': ['post', `/support/tickets/${randomUUID()}/messages`, { body: 'hi' }],
    'admins:manage': ['get', '/admins'],
    'audit:read': ['get', '/audit-logs'],
  };

  it.each(['owner', 'support', 'billing', 'viewer'] as const)(
    'role %s gets exactly its permissions',
    async (role) => {
      const s = await adminSession(role);
      for (const [perm, [method, path, body]] of Object.entries(probes) as [
        AdminPermission,
        (typeof probes)[AdminPermission],
      ][]) {
        const res = await call(s, method, path, body);
        if (can(role, perm))
          expect([200, 404], `${role} ${perm}`).toContain(res.status); // 404: probe ids don't exist
        else expect(res.status, `${role} ${perm}`).toBe(403);
      }
      expect(Object.keys(probes).sort()).toEqual(Object.keys(ADMIN_PERMISSIONS).sort());
    },
  );

  it('every call is audited, refused ones too, and the log cannot be changed', async () => {
    const s = await adminSession('viewer');
    await call(s, 'get', '/dashboard').expect(200);
    await call(s, 'get', '/users').expect(403);
    const rows = await prisma.adminAuditLog.findMany({
      where: { adminId: s.id },
      orderBy: { id: 'asc' },
    });
    expect(rows.map((r) => [r.action, r.status])).toEqual([
      ['auth.setup', 200],
      ['auth.login', 200],
      ['GET /admin/dashboard', 200],
      ['GET /admin/users', 403],
    ]);
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE admin_audit_logs SET status = 200 WHERE id = '${rows[3]!.id}'`,
      ),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM admin_audit_logs WHERE id = '${rows[3]!.id}'`),
    ).rejects.toThrow(/append-only/);
  });
});

describe('admin CRM', () => {
  it('user lookup is metadata only; suspend signs out and blocks; restore needs a reason too', async () => {
    const { email, tokens } = await registeredAndVerified();
    const categoryId = (
      (await api().get('/categories', tokens.accessToken).expect(200)).body.items as Body[]
    )[0]!.id;
    await api()
      .post(
        '/commitments',
        {
          categoryId,
          title: 'SECRET-TITLE-xyz',
          description: 'SECRET-NOTE',
          responsible: [{ self: true }],
        },
        tokens.accessToken,
        { 'Idempotency-Key': randomUUID() },
      )
      .expect(201);
    const s = await adminSession('support');
    const list = (await call(s, 'get', `/users?q=${encodeURIComponent(email)}`).expect(200))
      .body as Body;
    expect(list.items).toHaveLength(1);
    const id = list.items[0].id as string;
    const detail = (await call(s, 'get', `/users/${id}`).expect(200)).body as Body;
    expect(detail).toMatchObject({
      email,
      status: 'active',
      verified: true,
      usage: { used: { activeCommitments: 1 } },
    });
    expect(JSON.stringify(detail)).not.toMatch(/SECRET-/);

    await call(s, 'post', `/users/${id}/suspend`, {}).expect(400);
    await call(s, 'post', `/users/${id}/suspend`, {
      justification: 'Reported abuse, ticket 42',
    }).expect(200);
    await api().get('/users/me', tokens.accessToken).expect(401);
    expect(
      (await api().post('/auth/login', { email, password: PASSWORD }).expect(403)).body.error.code,
    ).toBe('ACCOUNT_UNAVAILABLE');
    await call(s, 'post', `/users/${id}/suspend`, {
      justification: 'Reported abuse, ticket 42',
    }).expect(409);
    const audit = await prisma.adminAuditLog.findFirstOrThrow({
      where: { adminId: s.id, action: 'POST /admin/users/:id/suspend', status: 200 },
    });
    expect(audit).toMatchObject({
      targetType: 'users',
      justification: 'Reported abuse, ticket 42',
    });

    await call(s, 'post', `/users/${id}/restore`, {
      justification: 'Reviewed, no abuse found',
    }).expect(200);
    await api().post('/auth/login', { email, password: PASSWORD }).expect(200);
  });

  it('dashboard counts are real; revenue is not invented', async () => {
    const s = await adminSession('viewer');
    const d = (await call(s, 'get', '/dashboard').expect(200)).body as Body;
    expect(d.users.total).toBe(await prisma.user.count({ where: { status: { not: 'deleted' } } }));
    expect(d.revenue).toBeNull();
    const sys = (await call(s, 'get', '/system').expect(200)).body as Body;
    expect(sys).toMatchObject({ database: true, redis: true, env: 'test' });
    expect(JSON.stringify(sys)).not.toContain('sk_not_a_real_key');
  });

  it('support: user asks, admin replies, user is notified and can answer; others see nothing', async () => {
    const u = (await registeredAndVerified()).tokens.accessToken;
    const other = (await registeredAndVerified()).tokens.accessToken;
    const t = (
      await api()
        .post(
          '/support/tickets',
          {
            subject: 'Cannot share',
            category: 'bug',
            message: '<img src=x onerror=alert(1)> help',
          },
          u,
        )
        .expect(201)
    ).body as Body;
    expect(t).toMatchObject({
      status: 'open',
      messages: [{ fromSupport: false, authorName: null }],
    });
    await api().get(`/support/tickets/${t.id}`, other).expect(404);
    await api().post(`/support/tickets/${t.id}/messages`, { body: 'me too' }, other).expect(404);

    const s = await adminSession('support');
    const queue = (await call(s, 'get', '/support/tickets?status=open').expect(200)).body as Body;
    expect(queue.items.map((i: Body) => i.id)).toContain(t.id);
    await call(s, 'patch', `/support/tickets/${t.id}`, { assigneeAdminId: s.id }).expect(200);
    const viewer = await adminSession('viewer');
    await call(s, 'patch', `/support/tickets/${t.id}`, { assigneeAdminId: viewer.id }).expect(400);
    await call(s, 'post', `/support/tickets/${t.id}/messages`, {
      body: 'Try updating the app.',
    }).expect(201);

    const seen = (await api().get(`/support/tickets/${t.id}`, u).expect(200)).body as Body;
    expect(seen.status).toBe('pending');
    expect(seen.messages[1]).toMatchObject({
      fromSupport: true,
      authorName: 'Alex',
      body: 'Try updating the app.',
    });
    const inboxItems = (await api().get('/notifications', u).expect(200)).body.items as Body[];
    expect(inboxItems[0]).toMatchObject({ type: 'support_reply', commitmentId: null });
    await api().post(`/support/tickets/${t.id}/messages`, { body: 'Still broken' }, u).expect(201);
    expect((await api().get(`/support/tickets/${t.id}`, u).expect(200)).body.status).toBe('open');
  });

  it('admin management: invite by email, no self-change, always one active owner', async () => {
    const owner = await adminSession('owner');
    const email = newEmail();
    const invited = (
      await call(owner, 'post', '/admins', { email, name: 'New Person', role: 'billing' }).expect(
        201,
      )
    ).body as Body;
    expect(invited).toMatchObject({ email, role: 'billing', setupComplete: false });
    expect(JSON.stringify(invited)).not.toMatch(/token/i);
    expect((await inbox(email))[0]!.text).toContain('http://localhost:5173/setup?token=');
    await call(owner, 'post', '/admins', { email, name: 'Again', role: 'viewer' }).expect(409);

    await call(owner, 'patch', `/admins/${owner.id}`, { role: 'viewer' }).expect(409);
    const second = await adminSession('owner');
    await call(second, 'patch', `/admins/${owner.id}`, { disabled: true }).expect(200);
    await call(owner, 'get', '/admins').expect(401); // their sessions ended
    expect(
      (await call(second, 'patch', `/admins/${invited.id}`, { role: 'owner' }).expect(200)).body
        .role,
    ).toBe('owner');
    await call(second, 'patch', `/admins/${invited.id}`, { disabled: true }).expect(200);
    // `second` is now the only active owner; no one can remove them, and they can't remove themselves.
    await call(second, 'patch', `/admins/${second.id}`, { disabled: true }).expect(409);
    expect(await prisma.adminUser.findUniqueOrThrow({ where: { id: second.id } })).toMatchObject({
      disabledAt: null,
    });
  });
});
