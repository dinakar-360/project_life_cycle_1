// Turns server data (UTC timestamps) into the labels the screens show, in India time.
import { IST_OFFSET_MS, isOpenStage, STAGE, type BadgeTone, type JobDTO } from '@cycle360/shared';
import type { Job } from '../data/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** India-time parts of an instant. */
function ist(d: Date) {
  const s = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), d: s.getUTCDate(), wd: s.getUTCDay(), h: s.getUTCHours(), min: s.getUTCMinutes(), day: Math.floor(s.getTime() / 86_400_000) };
}

/** "10:00 AM" (brand book: Indian conventions). */
export function time(d: Date) {
  const p = ist(d);
  const h = p.h % 12 || 12;
  return `${h}:${String(p.min).padStart(2, '0')} ${p.h < 12 ? 'AM' : 'PM'}`;
}
/** "9 Dec" */
export const shortDate = (d: Date) => { const p = ist(d); return `${p.d} ${MONTHS[p.m]}`; };
/** "Thursday, 10 Dec" */
export const todayLabel = (now = new Date()) => { const p = ist(now); return `${LONG_DAYS[p.wd]}, ${p.d} ${MONTHS[p.m]}`; };
const dayDiff = (a: Date, b: Date) => ist(a).day - ist(b).day;

/** "Today, 2:00 PM" · "Tomorrow, 6:00 PM" · "Mon 14 Dec, 6:00 PM" */
export function dueLabel(d: Date, now = new Date()) {
  const diff = dayDiff(d, now);
  if (diff === 0) return `Today, ${time(d)}`;
  if (diff === 1) return `Tomorrow, ${time(d)}`;
  if (diff === -1) return `Yesterday, ${time(d)}`;
  const p = ist(d);
  return `${DAYS[p.wd]} ${p.d} ${MONTHS[p.m]}, ${time(d)}`;
}
/** "2 PM" or "2:30 PM", for tight spots. */
export const shortTime = (d: Date) => time(d).replace(':00', '');

/** "11:52 AM" today, otherwise "9 Dec". */
const when = (d: Date, now: Date) => (dayDiff(d, now) === 0 ? time(d) : shortDate(d));

function ago(d: Date, now: Date) {
  const mins = Math.round((now.getTime() - d.getTime()) / 60_000);
  if (mins < 2) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return dayDiff(now, d) === 1 ? 'yesterday' : shortDate(d);
}

const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
const PRIORITY = { normal: 'Normal', high: 'High', rush: 'Rush' } as const;

export function present(j: JobDTO, now = new Date()): Job {
  const due = new Date(j.dueAt);
  const created = new Date(j.createdAt);
  const lastVersion = j.versions[j.versions.length - 1];
  const lastReview = j.reviews[j.reviews.length - 1];
  const lastChanges = [...j.reviews].reverse().find((r) => r.decision === 'changes');
  const sinceSubmit = lastVersion ? ago(new Date(lastVersion.uploadedAt), now) : '';

  let sub: string;
  switch (j.stage) {
    case 'assigned': sub = `${PRIORITY[j.priority]} priority · due ${dueLabel(due, now).replace('Today, ', 'today ').replace('Tomorrow, ', 'tomorrow ')}`; break;
    case 'in_progress': sub = j.startedAt ? `since ${when(new Date(j.startedAt), now)}` : 'started'; break;
    case 'admin_review': sub = j.dueAt && dayDiff(due, now) === 0 && j.priority === 'rush' ? `due ${shortTime(due)}` : `v${lastVersion?.n ?? 1} · sent ${sinceSubmit}`; break;
    case 'superadmin_review': sub = lastReview ? `Admin approved by ${lastReview.by}, ${when(new Date(lastReview.at), now)}` : 'Admin approved'; break;
    case 'with_client': sub = lastReview ? `sent ${ago(new Date(lastReview.at), now)}` : 'with client'; break;
    case 'changes': sub = lastChanges ? `${lastChanges.step === 'client' ? 'client' : lastChanges.by} · round ${j.round}` : `round ${j.round}`; break;
    case 'approved': sub = j.clientApprovedAt ? `client approved ${when(new Date(j.clientApprovedAt), now)}` : 'client approved'; break;
    default: sub = j.cancelReason ? `cancelled · ${j.cancelReason}` : 'cancelled';
  }

  return {
    id: j.id,
    dto: j,
    rowVersion: j.rowVersion,
    client: j.client.name,
    adminApprovalEnough: j.client.adminApprovalEnough,
    title: j.title,
    type: j.type.name,
    kind: j.type.code,
    assigneeId: j.assigneeId,
    assigneeName: j.assigneeName,
    assignedBy: j.assignedByName,
    stage: j.stage,
    priority: j.priority,
    due: dueLabel(due, now),
    dueToday: dayDiff(due, now) === 0,
    round: j.round,
    sub,
    progress: j.progress ?? undefined,
    changes: j.stage === 'changes' && lastChanges
      ? { from: lastChanges.step, by: lastChanges.step === 'client' ? `${j.client.name} (recorded by ${lastChanges.recordedBy ?? 'Admin'})` : lastChanges.by, note: lastChanges.note, at: when(new Date(lastChanges.at), now) }
      : undefined,
    versions: j.versions.map((v) => ({ n: v.n, date: dayDiff(new Date(v.uploadedAt), now) === 0 ? 'today' : shortDate(new Date(v.uploadedAt)), note: v.note, files: v.files })),
    log: j.events.map((e) => ({ t: when(new Date(e.at), now), text: e.text, tone: e.tone })),
    assignedAt: `${shortDate(created)}, ${time(created)}`,
    timeSpent: duration(j.timeSpentMin),
    createdAt: created,
  };
}

export const isOpen = (j: Job) => isOpenStage(j.stage);

/** The badge for a job: rush jobs that are still open show the urgent tone with the stage. */
export function jobBadge(j: Job): { label: string; tone: BadgeTone } {
  const s = STAGE[j.stage];
  if (j.priority === 'rush' && isOpen(j)) return { label: `Rush · ${s.label}`, tone: 'urgent' };
  return s;
}

/** "Good morning" / "Good afternoon" / "Good evening", by India time. */
export function greeting(now = new Date()) {
  const h = ist(now).h;
  return h < 12 ? 'Good morning,' : h < 17 ? 'Good afternoon,' : 'Good evening,';
}

/** An India-time wall-clock moment, `days` from today (for deadline choices). */
export function istAt(days: number, hour: number, now = new Date()) {
  const p = ist(now);
  return new Date(Date.UTC(p.y, p.m, p.d + days, hour) - IST_OFFSET_MS);
}

/** Studio open/closed by India time (Mon–Sat, 10 AM – 8 PM). */
export function studioStatus(now = new Date()): { open: boolean; text: string } {
  const p = ist(now);
  const mins = p.h * 60 + p.min;
  const workDay = p.wd >= 1 && p.wd <= 6;
  if (workDay && mins >= 600 && mins < 1200) {
    const left = 1200 - mins;
    return { open: true, text: left <= 60 ? `Studio open · closes in ${left} min` : 'Studio open · till 8 PM' };
  }
  const opensToday = workDay && mins < 600;
  const next = opensToday ? 'today' : p.wd === 6 || p.wd === 0 ? 'Monday' : 'tomorrow';
  return { open: false, text: `Studio closed · opens 10 AM ${next}` };
}
