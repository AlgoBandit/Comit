import { describe, expect, it } from 'vitest';
import {
  applyTransition,
  checkSuggestion,
  localWallTime,
  reminderTimes,
  type RawSuggestion,
  createCommitmentSchema,
  currencyDigits,
  dueInstant,
  localDate,
  startOfLocalDay,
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

describe('due instant (when a deadline passes)', () => {
  it('ends a date-only deadline at the next local midnight, across DST changes', () => {
    // Berlin: winter +01:00, summer +02:00; clocks jump on 2026-03-29 at 02:00.
    expect(
      dueInstant({ kind: 'date', date: '2026-03-28', tz: 'Europe/Berlin' })?.toISOString(),
    ).toBe('2026-03-28T23:00:00.000Z');
    expect(
      dueInstant({ kind: 'date', date: '2026-03-29', tz: 'Europe/Berlin' })?.toISOString(),
    ).toBe('2026-03-29T22:00:00.000Z');
    expect(
      dueInstant({ kind: 'date', date: '2026-12-31', tz: 'America/New_York' })?.toISOString(),
    ).toBe('2027-01-01T05:00:00.000Z');
    expect(dueInstant({ kind: 'date', date: '2026-06-15', tz: 'UTC' })?.toISOString()).toBe(
      '2026-06-16T00:00:00.000Z',
    );
  });

  it('starts a day at 01:00 where local midnight does not exist', () => {
    // Santiago springs forward at 00:00 → 01:00 on 2026-09-06 (UTC-4 → UTC-3).
    const start = startOfLocalDay('2026-09-06', 'America/Santiago');
    expect(start.toISOString()).toBe('2026-09-06T04:00:00.000Z');
    expect(localDate(start, 'America/Santiago')).toBe('2026-09-06');
    expect(localDate(new Date(start.getTime() - 1), 'America/Santiago')).toBe('2026-09-05');
  });

  it('returns a true day boundary for every day of 2026 in zones with clock changes', () => {
    const zones = [
      'Europe/Berlin',
      'America/Santiago',
      'Australia/Lord_Howe',
      'America/Havana',
      'Asia/Tehran',
    ];
    for (const zone of zones) {
      for (let day = 0; day < 365; day++) {
        const ymd = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
        const start = startOfLocalDay(ymd, zone);
        expect(localDate(start, zone), `${zone} ${ymd}`).toBe(ymd);
        expect(localDate(new Date(start.getTime() - 1), zone), `${zone} ${ymd}`).not.toBe(ymd);
      }
    }
  });

  it('agrees with deadlineCondition: overdue exactly when now passes the due instant', () => {
    const d = { kind: 'date' as const, date: '2026-03-28', tz: 'Europe/Berlin' };
    const due = dueInstant(d)!.getTime();
    expect(deadlineCondition(d, new Date(due - 1), 'UTC')).not.toBe('overdue');
    expect(deadlineCondition(d, new Date(due), 'UTC')).toBe('overdue');
    expect(dueInstant({ kind: 'none' })).toBeNull();
  });
});

describe('commitment input rules', () => {
  const base = {
    title: 'Return the drill',
    categoryId: '0190a000-0000-7000-8000-000000000001',
    responsible: [{ self: true }],
  };
  it('applies defaults and accepts a valid deadline and amount', () => {
    const v = createCommitmentSchema.parse({
      ...base,
      deadline: { kind: 'date', date: '2026-12-31', tz: 'Europe/Berlin' },
      amount: { minor: 5000, currency: 'EUR' },
    });
    expect(v).toMatchObject({ priority: 'normal', beneficiaries: [], agreed: true, dependsOn: [] });
  });
  it('rejects impossible dates, unknown zones and currencies, and duplicate parties', () => {
    const bad = [
      { deadline: { kind: 'date', date: '2026-02-30', tz: 'UTC' } },
      { deadline: { kind: 'date', date: '2026-02-01', tz: 'Mars/Base' } },
      { amount: { minor: 1, currency: 'XYZ' } },
      { amount: { minor: 1.5, currency: 'EUR' } },
      { beneficiaries: [{ self: true }] },
      { responsible: [] },
      { title: '   ' },
      { reminders: [] },
    ];
    for (const extra of bad)
      expect(createCommitmentSchema.safeParse({ ...base, ...extra }).success).toBe(false);
  });
  it('knows each currency’s minor units', () => {
    expect([currencyDigits('EUR'), currencyDigits('JPY'), currencyDigits('KWD')]).toEqual([
      2, 0, 3,
    ]);
  });
});

describe('checkSuggestion (AI output gate)', () => {
  const text = 'Anna said she will pay me back 45,50 € for the concert by Friday 2026-12-18.';
  const base: RawSuggestion = {
    title: 'Anna pays back the concert ticket',
    details: null,
    direction: 'they_owe',
    personName: 'Anna',
    deadlineDate: '2026-12-18',
    deadlineTime: null,
    amountMinor: 4550,
    currency: 'eur',
    categoryKey: 'financial',
    quote: 'she will pay me back 45,50 €',
  };
  it('keeps a grounded suggestion and normalises it', () => {
    expect(checkSuggestion(base, text)).toMatchObject({
      amount: { minor: 4550, currency: 'EUR' },
      deadlineDate: '2026-12-18',
    });
  });
  it('rejects suggestions whose quote is not in the text', () => {
    expect(checkSuggestion({ ...base, quote: 'Anna will buy me dinner' }, text)).toBeNull();
    expect(checkSuggestion({ ...base, title: '  ' }, text)).toBeNull();
  });
  it('drops invalid optional fields instead of trusting them', () => {
    const s = checkSuggestion(
      {
        ...base,
        deadlineDate: '2026-02-30',
        deadlineTime: '25:00',
        currency: 'XYZ1',
        amountMinor: -5,
      },
      text,
    );
    expect(s).toMatchObject({ deadlineDate: null, deadlineTime: null, amount: null });
    expect(checkSuggestion({ ...base, personName: null }, text)?.direction).toBe('personal');
  });
});

describe('localWallTime and reminders across DST', () => {
  const iso = (d: Date) => d.toISOString();
  it('places 09:00 correctly on both sides of a clock change', () => {
    // Berlin springs forward 2026-03-29 02:00 → 03:00 and falls back 2026-10-25 03:00 → 02:00.
    expect(iso(localWallTime('2026-03-28', '09:00', 'Europe/Berlin'))).toBe(
      '2026-03-28T08:00:00.000Z',
    );
    expect(iso(localWallTime('2026-03-29', '09:00', 'Europe/Berlin'))).toBe(
      '2026-03-29T07:00:00.000Z',
    );
    expect(iso(localWallTime('2026-10-25', '09:00', 'Europe/Berlin'))).toBe(
      '2026-10-25T08:00:00.000Z',
    );
    expect(iso(localWallTime('2026-03-08', '09:00', 'America/New_York'))).toBe(
      '2026-03-08T13:00:00.000Z',
    );
  });
  it('handles skipped and repeated wall times', () => {
    expect(iso(localWallTime('2026-03-29', '02:30', 'Europe/Berlin'))).toBe(
      '2026-03-29T01:30:00.000Z',
    ); // shifted to 03:30 CEST
    expect(iso(localWallTime('2026-10-25', '02:30', 'Europe/Berlin'))).toBe(
      '2026-10-25T00:30:00.000Z',
    ); // first 02:30 (CEST)
  });
  it('schedules heads-up and overdue for date and timed deadlines, skipping the past', () => {
    const now = new Date('2026-03-01T00:00:00Z');
    expect(
      reminderTimes({ kind: 'date', date: '2026-03-28', tz: 'Europe/Berlin' }, now).map((r) => [
        r.kind,
        iso(r.at),
      ]),
    ).toEqual([
      ['heads_up', '2026-03-28T08:00:00.000Z'],
      ['overdue', '2026-03-29T07:00:00.000Z'], // next morning is already summer time
    ]);
    const at = new Date('2026-03-10T12:00:00Z');
    expect(
      reminderTimes({ kind: 'datetime', at, tz: 'UTC' }, new Date('2026-03-10T11:30:00Z')),
    ).toEqual([{ kind: 'overdue', at }]);
    expect(reminderTimes({ kind: 'none' }, now)).toEqual([]);
  });
});
