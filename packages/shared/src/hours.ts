// Studio working hours: Mon–Sat, 10:00 AM–8:00 PM India time, plus holidays and extended days.
import { IST_OFFSET_MS } from './workflow';

export interface StudioHours {
  /** 0 = Sunday … 6 = Saturday */
  workDays: number[];
  /** Minutes after midnight, India time. */
  dayStart: number;
  dayEnd: number;
}

export interface DayOverride {
  kind: 'holiday' | 'extended';
  /** Minutes after midnight (extended days only). Up to 1440 for a full day. */
  start?: number;
  end?: number;
}

/** Overrides keyed by India-time date, "YYYY-MM-DD". */
export type Overrides = Record<string, DayOverride>;

export const DEFAULT_HOURS: StudioHours = { workDays: [1, 2, 3, 4, 5, 6], dayStart: 600, dayEnd: 1200 };

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;

/** India-time calendar date key and minutes-after-midnight for an instant. */
function local(t: number) {
  const shifted = t + IST_OFFSET_MS;
  const dayStartUtc = Math.floor(shifted / DAY_MS) * DAY_MS; // midnight IST, in "shifted" time
  const d = new Date(dayStartUtc);
  const key = d.toISOString().slice(0, 10);
  return { key, weekday: d.getUTCDay(), minutes: (shifted - dayStartUtc) / MIN_MS, midnight: dayStartUtc - IST_OFFSET_MS };
}

/** The working window for the India-time day containing `t`, as [start, end] instants, or null. */
function windowFor(t: number, hours: StudioHours, overrides: Overrides): [number, number] | null {
  const { key, weekday, midnight } = local(t);
  const o = overrides[key];
  if (o?.kind === 'holiday') return null;
  if (o?.kind === 'extended') {
    const s = o.start ?? hours.dayStart;
    const e = o.end ?? hours.dayEnd;
    return [midnight + s * MIN_MS, midnight + e * MIN_MS];
  }
  if (!hours.workDays.includes(weekday)) return null;
  return [midnight + hours.dayStart * MIN_MS, midnight + hours.dayEnd * MIN_MS];
}

/**
 * The instant that is `workHours` studio hours after `from`.
 * Example: Thursday 6:00 PM + 6 h → Friday 2:00 PM.
 */
export function addWorkingHours(from: Date, workHours: number, hours = DEFAULT_HOURS, overrides: Overrides = {}): Date {
  if (workHours <= 0) return new Date(from);
  let remaining = Math.round(workHours * 60) * MIN_MS;
  let cursor = from.getTime();
  for (let guard = 0; guard < 400; guard++) {
    const w = windowFor(cursor, hours, overrides);
    if (w) {
      const [s, e] = w;
      if (cursor < s) cursor = s;
      if (cursor < e) {
        const available = e - cursor;
        if (remaining <= available) return new Date(cursor + remaining);
        remaining -= available;
      }
    }
    cursor = local(cursor).midnight + DAY_MS; // next India-time midnight
  }
  throw new Error('No working hours found in the next 400 days');
}

/** The studio's working window for the India-time day containing `at`, or null on a holiday / day off. */
export function workWindow(at: Date, hours = DEFAULT_HOURS, overrides: Overrides = {}): { start: Date; end: Date } | null {
  const w = windowFor(at.getTime(), hours, overrides);
  return w ? { start: new Date(w[0]), end: new Date(w[1]) } : null;
}

/** India-time date key "YYYY-MM-DD" for an instant. */
export const istDayKey = (at: Date) => local(at.getTime()).key;

/** Studio minutes between two instants (for turnaround statistics). */
export function workingMinutesBetween(a: Date, b: Date, hours = DEFAULT_HOURS, overrides: Overrides = {}): number {
  let total = 0;
  let cursor = a.getTime();
  const end = b.getTime();
  while (cursor < end) {
    const w = windowFor(cursor, hours, overrides);
    const next = local(cursor).midnight + DAY_MS;
    if (w) {
      const s = Math.max(w[0], cursor);
      const e = Math.min(w[1], end);
      if (e > s) total += e - s;
    }
    cursor = next;
  }
  return Math.round(total / MIN_MS);
}
