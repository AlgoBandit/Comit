export type Deadline =
  | { kind: 'none' }
  | { kind: 'date'; date: string; tz: string } // YYYY-MM-DD, interpreted in tz
  | { kind: 'datetime'; at: Date; tz: string };

export type DeadlineCondition = 'none' | 'upcoming' | 'due_today' | 'overdue';

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Calendar date (YYYY-MM-DD) of an instant in a given IANA time zone. */
export function localDate(instant: Date, tz: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/**
 * Computed, never stored. Date-only deadlines use the commitment's own zone and become overdue
 * after that local day ends. Datetime deadlines are overdue at the instant; "today" is the viewer's day.
 * Callers decide whether the commitment is still active (completed/cancelled ones are not "overdue").
 */
export function deadlineCondition(
  deadline: Deadline,
  now: Date,
  viewerTz: string,
): DeadlineCondition {
  if (deadline.kind === 'none') return 'none';
  if (deadline.kind === 'date') {
    const today = localDate(now, deadline.tz);
    if (deadline.date < today) return 'overdue';
    return deadline.date === today ? 'due_today' : 'upcoming';
  }
  if (deadline.at.getTime() <= now.getTime()) return 'overdue';
  return localDate(deadline.at, viewerTz) === localDate(now, viewerTz) ? 'due_today' : 'upcoming';
}

/** Hour of day (0–23) of an instant in a time zone. */
export function localHour(instant: Date, tz: string): number {
  const h = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(instant);
  return Number(h);
}

/** Formats a YYYY-MM-DD date in the user's chosen order (DMY → 31/12/2026). */
export function formatDateOnly(ymd: string, format: 'DMY' | 'MDY' | 'YMD'): string {
  const [y, m, d] = ymd.split('-');
  if (format === 'YMD') return `${y}-${m}-${d}`;
  return format === 'DMY' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
}

/** Offset of a zone from UTC at an instant, in ms (Berlin in winter → +3_600_000). */
function zoneOffset(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return (
    Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) -
    (instant - (instant % 1000))
  );
}

/** First instant of a local calendar day in a zone (handles DST, including days starting at 01:00). */
export function startOfLocalDay(ymd: string, tz: string): Date {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const wall = Date.UTC(y, m - 1, d);
  // The two offsets around any clock change give the two candidates; the earliest one on that day wins
  // (where midnight is skipped, that is the moment the clocks jump, e.g. 01:00).
  const first = wall - zoneOffset(wall, tz);
  const second = wall - zoneOffset(first, tz);
  const onDay = [first, second].filter((t) => localDate(new Date(t), tz) === ymd);
  return new Date(onDay.length ? Math.min(...onDay) : second);
}

/** The instant a deadline passes: the datetime itself, or the end of the local day for date-only. */
export function dueInstant(deadline: Deadline): Date | null {
  if (deadline.kind === 'none') return null;
  if (deadline.kind === 'datetime') return deadline.at;
  const [y, m, d] = deadline.date.split('-').map(Number) as [number, number, number];
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return startOfLocalDay(next, deadline.tz);
}

/**
 * The instant a wall-clock time happens on a local day (DST-safe). A time repeated when clocks go
 * back gives the first occurrence; a time skipped when they go forward gives the shifted time after
 * the jump (02:30 on Berlin's spring-forward day → 03:30 local).
 */
const DAY = 86_400_000;
export function localWallTime(ymd: string, hhmm: string, tz: string): Date {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const [h, min] = hhmm.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, h, min);
  // The offsets a day either side are the two possible ones around any clock change.
  const candidates = [wall - zoneOffset(wall - DAY, tz), wall - zoneOffset(wall + DAY, tz)];
  const exact = candidates.filter((t) => t + zoneOffset(t, tz) === wall);
  return new Date(exact.length ? Math.min(...exact) : Math.max(...candidates));
}

export type ReminderKind = 'heads_up' | 'overdue';
export const REMINDER_HOUR = '09:00';

/**
 * When to remind about a deadline. Date-only: 09:00 local on the day, and 09:00 the next morning
 * if still open. Timed: one hour before, and at the deadline. Past times are left out.
 */
export function reminderTimes(deadline: Deadline, now: Date): { kind: ReminderKind; at: Date }[] {
  if (deadline.kind === 'none') return [];
  const times =
    deadline.kind === 'date'
      ? [
          {
            kind: 'heads_up' as const,
            at: localWallTime(deadline.date, REMINDER_HOUR, deadline.tz),
          },
          {
            kind: 'overdue' as const,
            at: localWallTime(
              localDate(dueInstant(deadline)!, deadline.tz),
              REMINDER_HOUR,
              deadline.tz,
            ),
          },
        ]
      : [
          { kind: 'heads_up' as const, at: new Date(deadline.at.getTime() - 3_600_000) },
          { kind: 'overdue' as const, at: deadline.at },
        ];
  return times.filter((t) => t.at.getTime() > now.getTime());
}
