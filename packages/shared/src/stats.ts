// Phase 5 maths: automatic rating, turnaround split, and period ranges. Pure functions, used by the server.
import { DEFAULT_HOURS, workingMinutesBetween, type Overrides, type StudioHours } from './hours';
import type { ReviewStep } from './types';

export const RATING_WINDOW_DAYS = 90;
export const RATING_MIN_JOBS = 5;
export const RATING_WEIGHTS = { firstTime: 0.4, onTime: 0.35, corrections: 0.25 } as const;
/** Score for a job by its counted correction rounds: 0 → 1, 1 → 0.6, 2 → 0.3, 3+ → 0. */
export const correctionScore = (rounds: number) => [1, 0.6, 0.3][rounds] ?? 0;

/** One delivered job, as the rating needs it. */
export interface RatedJob {
  /** "Request changes" rounds, not counting ones the Admin marked as a new client request. */
  rounds: number;
  firstSubmittedAt: Date | null;
  dueAt: Date;
}

export interface RatingResult {
  /** 0.0–5.0, or null with fewer than RATING_MIN_JOBS jobs. */
  rating: number | null;
  jobs: number;
  /** Percentages 0–100 (whole numbers). */
  firstTime: number;
  onTime: number;
  corrections: number;
}

const pct = (n: number) => Math.round(n * 100);

export function rate(jobs: RatedJob[]): RatingResult {
  const n = jobs.length;
  if (n === 0) return { rating: null, jobs: 0, firstTime: 0, onTime: 0, corrections: 0 };
  const firstTime = jobs.filter((j) => j.rounds === 0).length / n;
  const onTime = jobs.filter((j) => j.firstSubmittedAt && j.firstSubmittedAt <= j.dueAt).length / n;
  const corrections = jobs.reduce((a, j) => a + correctionScore(j.rounds), 0) / n;
  const w = RATING_WEIGHTS;
  const score = 5 * (w.firstTime * firstTime + w.onTime * onTime + w.corrections * corrections);
  return {
    rating: n >= RATING_MIN_JOBS ? Math.round(score * 10) / 10 : null,
    jobs: n, firstTime: pct(firstTime), onTime: pct(onTime), corrections: pct(corrections),
  };
}

// ---------- Turnaround ----------

export type Phase = 'working' | 'admin' | 'super_admin' | 'client' | 'corrections';
export const PHASES: Phase[] = ['working', 'admin', 'super_admin', 'client', 'corrections'];
export type PhaseMinutes = Record<Phase, number>;

export interface TimelineInput {
  createdAt: Date;
  /** End of the timeline: client approval, or "now" for open jobs. */
  end: Date;
  versions: { at: Date }[];
  reviews: { at: Date; step: ReviewStep; decision: 'approved' | 'changes' }[];
  /** True when the Admin's approval sends the job straight to the client. */
  adminApprovalEnough: boolean;
}

/** Splits a job's life into phases, in studio working minutes. */
export function turnaround(t: TimelineInput, hours: StudioHours = DEFAULT_HOURS, overrides: Overrides = {}): PhaseMinutes {
  const out: PhaseMinutes = { working: 0, admin: 0, super_admin: 0, client: 0, corrections: 0 };
  type Ev = { at: Date; next: Phase | null };
  const evs: Ev[] = [
    ...t.versions.map((v) => ({ at: v.at, next: 'admin' as Phase })),
    ...t.reviews.map((r) => ({
      at: r.at,
      next: r.decision === 'changes' ? 'corrections' as Phase
        : r.step === 'admin' ? (t.adminApprovalEnough ? 'client' : 'super_admin') as Phase
        : r.step === 'super_admin' ? 'client' as Phase
        : null,
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  let phase: Phase | null = 'working';
  let from = t.createdAt;
  for (const e of evs) {
    if (e.at > t.end) break;
    if (phase) out[phase] += workingMinutesBetween(from, e.at, hours, overrides);
    phase = e.next;
    from = e.at;
  }
  if (phase && t.end > from) out[phase] += workingMinutesBetween(from, t.end, hours, overrides);
  return out;
}

// ---------- Periods ----------

export type StatsPeriod = 'day' | 'week' | 'month' | 'year';
const IST = 330 * 60_000;
/** Start of an IST calendar day / week (Monday) / month / year containing `at`, as a UTC instant. */
function istStart(at: Date, period: StatsPeriod): Date {
  const l = new Date(at.getTime() + IST);
  let y = l.getUTCFullYear(), m = l.getUTCMonth(), d = l.getUTCDate();
  if (period === 'week') d -= (l.getUTCDay() + 6) % 7;
  if (period === 'month') d = 1;
  if (period === 'year') { m = 0; d = 1; }
  return new Date(Date.UTC(y, m, d) - IST);
}
function shift(start: Date, period: StatsPeriod, by: number): Date {
  const l = new Date(start.getTime() + IST);
  const y = l.getUTCFullYear(), m = l.getUTCMonth(), d = l.getUTCDate();
  const n = period === 'day' ? Date.UTC(y, m, d + by) : period === 'week' ? Date.UTC(y, m, d + 7 * by)
    : period === 'month' ? Date.UTC(y, m + by, 1) : Date.UTC(y + by, 0, 1);
  return new Date(n - IST);
}

export interface PeriodRange { from: Date; to: Date; prevFrom: Date; prevTo: Date; label: string; prevLabel: string }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function labelOf(start: Date, period: StatsPeriod) {
  const l = new Date(start.getTime() + IST);
  const d = l.getUTCDate(), m = MONTHS[l.getUTCMonth()], y = l.getUTCFullYear();
  return period === 'day' ? `${d} ${m}` : period === 'week' ? `Week of ${d} ${m}` : period === 'month' ? `${m} ${y}` : `${y}`;
}

/** The period containing `at` (to = its end) and the one before it. */
export function periodRange(period: StatsPeriod, at = new Date()): PeriodRange {
  const from = istStart(at, period);
  const to = shift(from, period, 1);
  const prevFrom = shift(from, period, -1);
  return { from, to, prevFrom, prevTo: from, label: labelOf(from, period), prevLabel: labelOf(prevFrom, period) };
}

/** Buckets for the trend chart: days of a week/month, months of a year, hours of a day are too fine, so a day uses the last 7 days. */
export function trendBuckets(period: StatsPeriod, r: PeriodRange): { from: Date; to: Date; label: string }[] {
  const out: { from: Date; to: Date; label: string }[] = [];
  if (period === 'year') {
    for (let i = 0; i < 12; i++) { const f = shift(r.from, 'month', i); out.push({ from: f, to: shift(f, 'month', 1), label: MONTHS[i] }); }
    return out;
  }
  const start = period === 'day' ? shift(r.from, 'day', -6) : r.from;
  for (let f = start; f < r.to; f = shift(f, 'day', 1)) {
    const l = new Date(f.getTime() + IST);
    out.push({ from: f, to: shift(f, 'day', 1), label: period === 'week' || period === 'day' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][l.getUTCDay()] : String(l.getUTCDate()) });
  }
  return out;
}

// ---------- Months (reports) ----------
/** "2026-12" for an instant, in India time. */
export function monthKeyOf(at: Date): string {
  const l = new Date(at.getTime() + IST);
  return `${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, '0')}`;
}
/** The India-time month "2026-12": its start and end instants, the DATE stored for it, and labels. */
export function monthRange(key: string) {
  const [y, m] = key.split('-').map(Number);
  return {
    from: new Date(Date.UTC(y, m - 1, 1) - IST), to: new Date(Date.UTC(y, m, 1) - IST),
    date: new Date(Date.UTC(y, m - 1, 1)),
    label: `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]} ${y}`,
    /** A moment inside the month (for NAS folder names). */
    mid: new Date(Date.UTC(y, m - 1, 15)),
  };
}
/** Last month's key (reports are usually for the month just finished). */
export const previousMonthKey = (at = new Date()) => monthKeyOf(new Date(monthRange(monthKeyOf(at)).from.getTime() - 1));
