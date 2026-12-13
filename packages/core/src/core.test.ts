import { describe, expect, it } from 'vitest';
import {
  applyTransition,
  deadlineCondition,
  isActive,
  isValidCurrency,
  isValidTimeZone,
  registerSchema,
  sumByCurrency,
} from './index.js';

describe('lifecycle', () => {
  const draft = { agreement: 'draft', fulfillment: 'not_started' } as const;

  it('changes only the dimension the action belongs to', () => {
    const r = applyTransition({ agreement: 'confirmed', fulfillment: 'in_progress' }, 'dispute');
    expect(r).toEqual({ ok: true, state: { agreement: 'disputed', fulfillment: 'in_progress' } });
  });

  it('rejects transitions from the wrong state', () => {
    expect(applyTransition(draft, 'dispute')).toEqual({ ok: false, reason: 'INVALID_FROM_STATE' });
    expect(applyTransition(draft, 'resume')).toEqual({ ok: false, reason: 'INVALID_FROM_STATE' });
    expect(applyTransition({ ...draft, fulfillment: 'completed' }, 'complete')).toMatchObject({
      ok: false,
    });
  });

  it('freezes cancelled commitments', () => {
    const cancelled = { agreement: 'cancelled', fulfillment: 'in_progress' } as const;
    for (const a of ['complete', 'confirm', 'cancel', 'start'] as const)
      expect(applyTransition(cancelled, a)).toEqual({ ok: false, reason: 'CANCELLED' });
  });

  it('allows completing and reopening', () => {
    const done = applyTransition(draft, 'complete');
    expect(done).toEqual({ ok: true, state: { agreement: 'draft', fulfillment: 'completed' } });
    if (done.ok) expect(applyTransition(done.state, 'reopen')).toMatchObject({ ok: true });
  });

  it('isActive excludes cancelled and completed', () => {
    expect(isActive(draft)).toBe(true);
    expect(isActive({ ...draft, fulfillment: 'completed' })).toBe(false);
    expect(isActive({ ...draft, agreement: 'cancelled' })).toBe(false);
  });
});

describe('deadlineCondition', () => {
  // 2026-03-29 21:30 UTC = 2026-03-30 00:30 in Jerusalem (after DST start) and 23:30 in Stockholm.
  const now = new Date('2026-03-29T21:30:00Z');

  it('handles no deadline', () => {
    expect(deadlineCondition({ kind: 'none' }, now, 'UTC')).toBe('none');
  });

  it('date-only deadlines use the commitment zone, including just past midnight', () => {
    expect(
      deadlineCondition({ kind: 'date', date: '2026-03-29', tz: 'Asia/Jerusalem' }, now, 'UTC'),
    ).toBe('overdue');
    expect(
      deadlineCondition({ kind: 'date', date: '2026-03-30', tz: 'Asia/Jerusalem' }, now, 'UTC'),
    ).toBe('due_today');
    expect(
      deadlineCondition({ kind: 'date', date: '2026-03-29', tz: 'Europe/Stockholm' }, now, 'UTC'),
    ).toBe('due_today');
    expect(
      deadlineCondition({ kind: 'date', date: '2026-03-31', tz: 'Europe/Stockholm' }, now, 'UTC'),
    ).toBe('upcoming');
  });

  it('datetime deadlines: overdue at the instant, today in the viewer zone', () => {
    const at = (iso: string) => ({ kind: 'datetime', at: new Date(iso), tz: 'UTC' }) as const;
    expect(deadlineCondition(at('2026-03-29T21:30:00Z'), now, 'UTC')).toBe('overdue'); // exactly now
    expect(deadlineCondition(at('2026-03-29T21:30:01Z'), now, 'UTC')).toBe('due_today');
    // 22:30 UTC is still 29th in UTC but already the 30th in Jerusalem, same day as "now" there.
    expect(deadlineCondition(at('2026-03-29T22:30:00Z'), now, 'Asia/Jerusalem')).toBe('due_today');
    // 00:30 UTC on the 30th: UTC viewer sees tomorrow.
    expect(deadlineCondition(at('2026-03-30T00:30:00Z'), now, 'UTC')).toBe('upcoming');
  });

  it('validates time zones', () => {
    expect(isValidTimeZone('Asia/Jerusalem')).toBe(true);
    expect(isValidTimeZone('Mars/Base')).toBe(false);
  });
});

describe('money', () => {
  it('never mixes currencies', () => {
    const totals = sumByCurrency([
      { minor: 50000n, currency: 'ILS' },
      { minor: 1999n, currency: 'USD' },
      { minor: 1n, currency: 'ILS' },
    ]);
    expect(Object.fromEntries(totals)).toEqual({ ILS: 50001n, USD: 1999n });
  });
  it('validates ISO currencies', () => {
    expect(isValidCurrency('ILS')).toBe(true);
    expect(isValidCurrency('XYZ')).toBe(false);
    expect(isValidCurrency('usd')).toBe(false);
  });
});

describe('auth validation', () => {
  it('lowercases email and rejects unknown fields (mass assignment)', () => {
    expect(
      registerSchema.parse({ email: 'A@B.co', password: 'x'.repeat(10), displayName: ' Sam ' }),
    ).toEqual({
      email: 'a@b.co',
      password: 'x'.repeat(10),
      displayName: 'Sam',
    });
    expect(
      registerSchema.safeParse({
        email: 'a@b.co',
        password: 'x'.repeat(10),
        displayName: 'S',
        role: 'admin',
      }).success,
    ).toBe(false);
  });
  it('enforces password length bounds', () => {
    const base = { email: 'a@b.co', displayName: 'S' };
    expect(registerSchema.safeParse({ ...base, password: 'x'.repeat(9) }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('display helpers', () => {
  it('localHour follows the zone, including across midnight', async () => {
    const { localHour } = await import('./index.js');
    const t = new Date('2026-03-29T21:30:00Z');
    expect(localHour(t, 'UTC')).toBe(21);
    expect(localHour(t, 'Asia/Jerusalem')).toBe(0);
  });
  it('formatDateOnly orders parts', async () => {
    const { formatDateOnly } = await import('./index.js');
    expect(formatDateOnly('2026-12-31', 'DMY')).toBe('31/12/2026');
    expect(formatDateOnly('2026-12-31', 'MDY')).toBe('12/31/2026');
    expect(formatDateOnly('2026-12-31', 'YMD')).toBe('2026-12-31');
  });
});
