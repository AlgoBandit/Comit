import {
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
import request from 'supertest';

useApp();

describe('registration and verification', () => {
  it('registers, verifies by emailed link, and reaches a protected route', async () => {
    const { email, tokens } = await registeredAndVerified();
    const me = await api().get('/users/me', tokens.accessToken).expect(200);
    expect(me.body).toMatchObject({
      email,
      emailVerified: true,
      displayName: 'Test User',
      timezone: 'UTC',
    });
  });

  it('answers identically for an existing email and sends "already registered" instead', async () => {
    const { email } = await registeredAndVerified();
    const fresh = await api().post('/auth/register', {
      email: newEmail(),
      password: PASSWORD,
      displayName: 'A',
    });
    const dupe = await api().post('/auth/register', {
      email: email.toUpperCase(),
      password: PASSWORD,
      displayName: 'A',
    });
    expect(dupe.status).toBe(fresh.status);
    expect(dupe.body).toEqual(fresh.body);
    const mails = await inbox(email, 2);
    expect(mails[0]!.subject).toBe('COMMIT sign-up attempt');
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('blocks pre-registration takeover: a later sign-up kills earlier links and sets the password', async () => {
    const email = newEmail();
    await api()
      .post('/auth/register', { email, password: 'attacker password', displayName: 'X' })
      .expect(202);
    const [attackerMail] = await inbox(email);
    await api()
      .post('/auth/register', { email, password: PASSWORD, displayName: 'Owner' })
      .expect(202);
    const [ownerMail] = await inbox(email, 2);
    await api()
      .post('/auth/verify', { token: tokenIn(attackerMail!.text) })
      .expect(400);
    await api()
      .post('/auth/verify', { token: tokenIn(ownerMail!.text) })
      .expect(200);
    await api().post('/auth/login', { email, password: 'attacker password' }).expect(401);
    await api().post('/auth/login', { email, password: PASSWORD }).expect(200);
  });

  it('verification tokens are single use', async () => {
    const email = newEmail();
    await api().post('/auth/register', { email, password: PASSWORD, displayName: 'A' });
    const token = tokenIn((await inbox(email))[0]!.text);
    await api().post('/auth/verify', { token }).expect(200);
    const again = await api().post('/auth/verify', { token }).expect(400);
    expect(again.body.error.code).toBe('INVALID_TOKEN');
  });
});

describe('login', () => {
  it('requires verified email, and gives the same error for unknown email and wrong password', async () => {
    const email = newEmail();
    await api().post('/auth/register', { email, password: PASSWORD, displayName: 'A' });
    expect(
      (await api().post('/auth/login', { email, password: PASSWORD }).expect(403)).body.error.code,
    ).toBe('EMAIL_NOT_VERIFIED');
    const wrong = await api()
      .post('/auth/login', { email, password: 'wrong password' })
      .expect(401);
    const unknown = await api()
      .post('/auth/login', { email: newEmail(), password: 'wrong password' })
      .expect(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.error.code).toBe(wrong.body.error.code);
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('locks an email after 5 failures, even with the right password, for unknown emails too', async () => {
    const { email } = await registeredAndVerified();
    const ghost = newEmail();
    for (let i = 0; i < 5; i++) {
      await api(`10.1.0.${i}`)
        .post('/auth/login', { email, password: 'wrong password' })
        .expect(401);
      await api(`10.2.0.${i}`)
        .post('/auth/login', { email: ghost, password: 'wrong password' })
        .expect(401);
    }
    const locked = await api('10.3.0.1')
      .post('/auth/login', { email, password: PASSWORD })
      .expect(429);
    expect(locked.body.error.code).toBe('TOO_MANY_ATTEMPTS');
    await api('10.3.0.2').post('/auth/login', { email: ghost, password: PASSWORD }).expect(429);
  });

  it('rate-limits auth routes per IP', async () => {
    for (let i = 0; i < 10; i++)
      await api('10.9.9.9').post('/auth/login', { email: newEmail(), password: 'x' });
    const res = await api('10.9.9.9')
      .post('/auth/login', { email: newEmail(), password: 'x' })
      .expect(429);
    expect(res.headers['retry-after']).toBeDefined();
    await api('10.9.9.10').post('/auth/login', { email: newEmail(), password: 'x' }).expect(401);
  });
});

describe('sessions', () => {
  it('rotates refresh tokens and revokes the session when an old refresh token is replayed', async () => {
    const { tokens } = await registeredAndVerified();
    const r1 = (
      await api().post('/auth/refresh', { refreshToken: tokens.refreshToken }).expect(200)
    ).body;
    await api().get('/users/me', tokens.accessToken).expect(401); // old access token replaced
    await api().get('/users/me', r1.accessToken).expect(200);

    const replay = await api()
      .post('/auth/refresh', { refreshToken: tokens.refreshToken })
      .expect(401);
    expect(replay.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    await api().get('/users/me', r1.accessToken).expect(401); // whole session revoked
    await api().post('/auth/refresh', { refreshToken: r1.refreshToken }).expect(401);
  });

  it('logout revokes immediately', async () => {
    const { tokens } = await registeredAndVerified();
    await api().post('/auth/logout', undefined, tokens.accessToken).expect(204);
    await api().get('/users/me', tokens.accessToken).expect(401);
    await api().post('/auth/refresh', { refreshToken: tokens.refreshToken }).expect(401);
  });

  it('lists own sessions, revokes another device, and cannot touch other users sessions', async () => {
    const { email, tokens: phone } = await registeredAndVerified();
    const laptop = (await api().post('/auth/login', { email, password: PASSWORD }).expect(200))
      .body;
    const list = (await api().get('/auth/sessions', phone.accessToken).expect(200)).body.items;
    expect(list).toHaveLength(2);
    const laptopSession = list.find((s: { current: boolean }) => !s.current);

    const other = await registeredAndVerified();
    await api().del(`/auth/sessions/${laptopSession.id}`, other.tokens.accessToken).expect(404);
    await api().get('/users/me', laptop.accessToken).expect(200);

    await api().del(`/auth/sessions/${laptopSession.id}`, phone.accessToken).expect(204);
    await api().get('/users/me', laptop.accessToken).expect(401);
    await api().get('/users/me', phone.accessToken).expect(200);
  });

  it('a suspended account loses access at once', async () => {
    const { email, tokens } = await registeredAndVerified();
    await prisma.user.update({ where: { email }, data: { status: 'suspended' } });
    await api().get('/users/me', tokens.accessToken).expect(401);
    expect(
      (await api().post('/auth/login', { email, password: PASSWORD }).expect(403)).body.error.code,
    ).toBe('ACCOUNT_UNAVAILABLE');
  });
});

describe('password reset', () => {
  it('resets via emailed link, signs out everywhere, and the link works once', async () => {
    const { email, tokens } = await registeredAndVerified();
    await api().post('/auth/password-reset/request', { email }).expect(202);
    const unknown = await api()
      .post('/auth/password-reset/request', { email: newEmail() })
      .expect(202);
    expect(unknown.body.message).toMatch(/If an account/);

    const [mail] = await inbox(email, 2);
    expect(mail!.subject).toBe('Reset your COMMIT password');
    const token = tokenIn(mail!.text);
    await api()
      .post('/auth/password-reset/confirm', { token, newPassword: 'a brand new password' })
      .expect(204);

    await api().get('/users/me', tokens.accessToken).expect(401);
    await api().post('/auth/login', { email, password: PASSWORD }).expect(401);
    await api().post('/auth/login', { email, password: 'a brand new password' }).expect(200);
    await api()
      .post('/auth/password-reset/confirm', { token, newPassword: 'another new password' })
      .expect(400);
  });
});

describe('profile and preferences', () => {
  const patch = (body: object, token: string) =>
    request(http)
      .patch('/api/v1/users/me')
      .set('X-Forwarded-For', '10.0.0.1')
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  it('starts with defaults, updates fields, and records onboarding completion once', async () => {
    const { tokens } = await registeredAndVerified();
    const before = (await api().get('/users/me', tokens.accessToken).expect(200)).body;
    expect(before).toMatchObject({
      locale: 'en',
      timezone: 'UTC',
      dateFormat: 'DMY',
      useCases: [],
      onboardingCompleted: false,
    });

    const after = (
      await patch(
        {
          displayName: '  Noor ',
          timezone: 'Asia/Jerusalem',
          dateFormat: 'YMD',
          useCases: ['family', 'work'],
          onboardingCompleted: true,
        },
        tokens.accessToken,
      ).expect(200)
    ).body;
    expect(after).toMatchObject({
      displayName: 'Noor',
      timezone: 'Asia/Jerusalem',
      dateFormat: 'YMD',
      useCases: ['family', 'work'],
      onboardingCompleted: true,
    });

    const row1 = await prisma.userPreferences.findFirstOrThrow({
      where: { user: { id: after.id } },
    });
    await patch({ onboardingCompleted: true }, tokens.accessToken).expect(200);
    const row2 = await prisma.userPreferences.findFirstOrThrow({
      where: { user: { id: after.id } },
    });
    expect(row2.onboardingCompletedAt).toEqual(row1.onboardingCompletedAt);
  });

  it('rejects invalid values, empty updates and fields the client may not set', async () => {
    const { tokens } = await registeredAndVerified();
    for (const body of [
      { timezone: 'Mars/Base' },
      { locale: 'xx' },
      { dateFormat: 'DD/MM' },
      { useCases: ['spying'] },
      { onboardingCompleted: false },
      { email: 'new@example.test' },
      { emailVerified: true },
      {},
    ]) {
      const res = await patch(body, tokens.accessToken);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    await patch({ displayName: 'X' }, 'not-a-real-token-but-long-enough').expect(401);
  });
});

describe('API hygiene', () => {
  it('denies by default with a stable error shape and request id', async () => {
    const res = await api().get('/users/me').expect(401);
    expect(res.body.error).toMatchObject({
      code: 'UNAUTHENTICATED',
      requestId: expect.any(String),
    });
    expect(res.headers['x-request-id']).toBe(res.body.error.requestId);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects unknown fields, malformed JSON and oversized bodies without leaking internals', async () => {
    const extra = await api()
      .post('/auth/register', {
        email: newEmail(),
        password: PASSWORD,
        displayName: 'A',
        isAdmin: true,
      })
      .expect(400);
    expect(extra.body.error.code).toBe('VALIDATION_FAILED');

    const malformed = await api()
      .post('/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":')
      .expect(400);
    expect(JSON.stringify(malformed.body)).not.toMatch(/stack|at .*\.js/);

    await api()
      .post('/auth/login', { email: 'a@b.co', password: 'x'.repeat(200_000) })
      .expect(413);
  });

  it('health endpoints and the public OpenAPI document', async () => {
    await api().get('/health/live').expect(200);
    expect((await api().get('/openapi.json').expect(200)).body.openapi).toBe('3.1.0');
    await api().get('/health/ready').expect(200);
  });
});
