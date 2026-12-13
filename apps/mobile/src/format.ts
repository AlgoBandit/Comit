import { type Commitment, currencyDigits, formatDateOnly, localDate, type Me } from '@commit/core';

/** 4500 EUR → "€45.00". Amounts stay integers in minor units everywhere else. */
export function formatMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).format(
    minor / 10 ** currencyDigits(currency),
  );
}

/** "45,5" or "45.50" → 4550 for EUR; null if not a plain non-negative amount. No float maths. */
export function parseMoney(text: string, currency: string): number | null {
  const digits = currencyDigits(currency);
  const m = /^(\d{1,13})(?:[.,](\d*))?$/.exec(text.trim());
  if (!m || (m[2] ?? '').length > digits) return null;
  return Number(m[1]! + (m[2] ?? '').padEnd(digits, '0'));
}

/** Minor units back to an editable string: 4550 EUR → "45.50". */
export function minorToInput(minor: number, currency: string): string {
  const digits = currencyDigits(currency);
  if (!digits) return String(minor);
  const s = String(minor).padStart(digits + 1, '0');
  return `${s.slice(0, -digits)}.${s.slice(-digits)}`;
}

export function formatTime(at: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
}

export function formatDeadline(
  d: Commitment['deadline'],
  me: Pick<Me, 'dateFormat' | 'timezone'>,
): string | null {
  if (d.kind === 'none') return null;
  if (d.kind === 'date') return formatDateOnly(d.date, me.dateFormat);
  const at = new Date(d.at);
  return `${formatDateOnly(localDate(at, me.timezone), me.dateFormat)} ${formatTime(at, me.timezone)}`;
}
