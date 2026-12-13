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
