// Phase 5: stats and automatic ratings, calculated from jobs, reviews and the time log (no stored scores).
// Staff see everyone; designers and editors see only their own figures (the server refuses the rest).
import {
  isStaff, PHASES, periodRange, rate, RATING_WINDOW_DAYS, statsQuery, trendBuckets, turnaround, workingMinutesBetween,
  type PersonRowDTO, type PersonStatsDTO, type Role, type PhaseKey, type RatedJob, type StudioStatsDTO,
} from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { me, requireUser } from '../auth.ts';
import { forbidden, notFound, parse } from '../errors.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import type { Services } from '../services.ts';
import { studioCalendar } from './jobs.ts';

const STAFF: Role[] = ['super_admin', 'admin'];
const DAY = 86_400_000;
const OPEN = ['assigned', 'in_progress', 'admin_review', 'superadmin_review', 'with_client', 'changes'] as const;

const JOB_SELECT = {
  id: true, clientId: true, assigneeId: true, stage: true, dueAt: true, createdAt: true, firstSubmittedAt: true,
  clientApprovedAt: true, cancelledAt: true,
  client: { select: { name: true, adminApprovalEnough: true } },
  versions: { select: { uploadedAt: true, uploadedById: true, number: true }, orderBy: { number: 'asc' } },
  reviews: { select: { createdAt: true, step: true, decision: true, clientNewRequest: true, reasons: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.JobSelect;
type JobRow = Prisma.JobGetPayload<{ select: typeof JOB_SELECT }>;
type Cal = Awaited<ReturnType<typeof studioCalendar>>;

/** Who a delivered job counts for: whoever sent the final version (reassigned jobs), else the assignee. */
const owner = (j: JobRow) => j.versions.at(-1)?.uploadedById ?? j.assigneeId;
const countedRounds = (j: JobRow) => j.reviews.filter((r) => r.decision === 'changes' && !r.clientNewRequest).length;
const rated = (j: JobRow): RatedJob => ({ rounds: countedRounds(j), firstSubmittedAt: j.firstSubmittedAt, dueAt: j.dueAt });
const inRange = (d: Date | null, from: Date, to: Date) => !!d && d >= from && d < to;
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

function phasesOf(j: JobRow, cal: Cal, now: Date) {
  return turnaround({
    createdAt: j.createdAt, end: j.clientApprovedAt ?? now, adminApprovalEnough: j.client.adminApprovalEnough,
    versions: j.versions.map((v) => ({ at: v.uploadedAt })),
    reviews: j.reviews.map((r) => ({ at: r.createdAt, step: r.step, decision: r.decision })),
  }, cal.hours, cal.overrides);
}
const total = (p: Record<PhaseKey, number>) => PHASES.reduce((a, k) => a + p[k], 0);

/** Logged minutes inside [from, to), per user. */
async function loggedMinutes(s: Services, from: Date, to: Date, userId?: string) {
  const now = Date.now();
  const rows = await s.db.timeEntry.findMany({
    where: { startedAt: { lt: to }, OR: [{ endedAt: null }, { endedAt: { gt: from } }], ...(userId ? { userId } : {}) },
    select: { userId: true, startedAt: true, endedAt: true, source: true },
  });
  return rows.map((t) => {
    const a = Math.max(t.startedAt.getTime(), from.getTime());
    const b = Math.min(t.endedAt?.getTime() ?? now, to.getTime());
    return { userId: t.userId, start: new Date(a), min: Math.max(0, Math.round((b - a) / 60_000)), manual: t.source === 'manual' };
  });
}

export function statsRoutes(app: FastifyInstance, s: Services) {
  const { db } = s;

  /** Jobs that matter for stats since `since`: delivered or cancelled since then, created since then, or still open. */
  const loadJobs = (since: Date, where: Prisma.JobWhereInput = {}) => db.job.findMany({
    where: {
      deletedAt: null, ...where,
      OR: [{ clientApprovedAt: { gte: since } }, { cancelledAt: { gte: since } }, { createdAt: { gte: since } }, { stage: { in: [...OPEN] } }],
    },
    select: JOB_SELECT,
  });

  app.get('/stats/studio', { preHandler: requireUser(STAFF) }, async (req): Promise<StudioStatsDTO> => {
    const q = parse(statsQuery, req.query);
    const now = new Date();
    const r = periodRange(q.period, now);
    const ratingFrom = new Date(now.getTime() - RATING_WINDOW_DAYS * DAY);
    const since = new Date(Math.min(r.prevFrom.getTime(), ratingFrom.getTime(), trendBuckets(q.period, r)[0].from.getTime()));
    const cal = await studioCalendar(db);
    const [all, members] = await Promise.all([
      loadJobs(since, q.client ? { clientId: q.client } : {}),
      db.user.findMany({ where: { role: 'member', isActive: true, ...(q.user ? { id: q.user } : {}) }, select: { id: true, name: true, title: true }, orderBy: { name: 'asc' } }),
    ]);
    // Employee filter: delivered jobs by who sent them; open jobs by who has them now.
    const jobs = q.user ? all.filter((j) => (j.clientApprovedAt ? owner(j) : j.assigneeId) === q.user) : all;
    const delivered = (from: Date, to: Date) => jobs.filter((j) => j.stage === 'approved' && inRange(j.clientApprovedAt, from, to));
    const inPeriod = delivered(r.from, r.to);
    const open = jobs.filter((j) => (OPEN as readonly string[]).includes(j.stage));

    const phaseRows = inPeriod.map((j) => phasesOf(j, cal, now));
    const phases = Object.fromEntries(PHASES.map((k) => [k, avg(phaseRows.map((p) => p[k])) ?? 0])) as Record<PhaseKey, number>;

    const end = new Date(Math.min(r.to.getTime(), now.getTime()));
    const logged = await loggedMinutes(s, r.from, end, q.user);
    const studioMin = workingMinutesBetween(r.from, end, cal.hours, cal.overrides) * Math.max(1, members.length);

    const people: PersonRowDTO[] = members.map((u) => {
      const mine = inPeriod.filter((j) => owner(j) === u.id);
      const window = all.filter((j) => j.stage === 'approved' && owner(j) === u.id && inRange(j.clientApprovedAt, ratingFrom, now));
      return {
        id: u.id, name: u.name, title: u.title,
        open: all.filter((j) => (OPEN as readonly string[]).includes(j.stage) && j.assigneeId === u.id).length,
        delivered: mine.length,
        avgTurnMin: avg(mine.map((j) => total(phasesOf(j, cal, now)))),
        hoursMin: logged.filter((t) => t.userId === u.id).reduce((a, t) => a + t.min, 0),
        rating: rate(window.map(rated)),
      };
    });

    const byClient = new Map<string, { name: string; jobs: JobRow[] }>();
    for (const j of jobs) {
      const c = byClient.get(j.clientId) ?? { name: j.client.name, jobs: [] };
      c.jobs.push(j);
      byClient.set(j.clientId, c);
    }
    const clients = [...byClient.entries()].map(([id, c]) => {
      const d = c.jobs.filter((j) => j.stage === 'approved' && inRange(j.clientApprovedAt, r.from, r.to));
      return {
        id, name: c.name,
        created: c.jobs.filter((j) => inRange(j.createdAt, r.from, r.to)).length,
        delivered: d.length,
        avgRounds: d.length ? Math.round((d.reduce((a, j) => a + countedRounds(j), 0) / d.length) * 10) / 10 : null,
        avgTurnMin: avg(d.map((j) => total(phasesOf(j, cal, now)))),
      };
    }).filter((c) => c.created || c.delivered).sort((a, b) => (b.avgRounds ?? -1) - (a.avgRounds ?? -1) || b.delivered - a.delivered);

    return {
      period: q.period, label: r.label, prevLabel: r.prevLabel,
      status: {
        delivered: inPeriod.length, deliveredPrev: delivered(r.prevFrom, r.prevTo).length,
        ongoing: open.filter((j) => ['assigned', 'in_progress', 'changes'].includes(j.stage)).length,
        waitingReview: open.filter((j) => j.stage === 'admin_review' || j.stage === 'superadmin_review').length,
        withClient: open.filter((j) => j.stage === 'with_client').length,
        cancelled: jobs.filter((j) => j.stage === 'cancelled' && inRange(j.cancelledAt, r.from, r.to)).length,
        cancelledPrev: jobs.filter((j) => j.stage === 'cancelled' && inRange(j.cancelledAt, r.prevFrom, r.prevTo)).length,
      },
      quality: rate(inPeriod.map(rated)),
      trend: trendBuckets(q.period, r).filter((b) => b.from <= now).map((b) => ({ label: b.label, n: delivered(b.from, b.to).length })),
      turnaround: inPeriod.length ? { jobs: inPeriod.length, phases, totalMin: total(phases) } : null,
      hours: { loggedMin: logged.reduce((a, t) => a + t.min, 0), manualMin: logged.filter((t) => t.manual).reduce((a, t) => a + t.min, 0), studioMin },
      people, clients,
    };
  });

  async function person(userId: string): Promise<PersonStatsDTO> {
    const user = await db.user.findFirst({ where: { id: userId }, select: { id: true, name: true, title: true } });
    if (!user) throw notFound('That person');
    const now = new Date();
    const cal = await studioCalendar(db);
    const since = new Date(now.getTime() - (RATING_WINDOW_DAYS + 190) * DAY);
    const all = await loadJobs(since, { OR: [{ assigneeId: userId }, { versions: { some: { uploadedById: userId } } }] });
    const mine = all.filter((j) => j.stage === 'approved' && j.clientApprovedAt && owner(j) === userId);
    const window = (end: Date) => mine.filter((j) => inRange(j.clientApprovedAt, new Date(end.getTime() - RATING_WINDOW_DAYS * DAY), end));

    const current = window(now);
    const trend = Array.from({ length: 6 }, (_, i) => {
      const monthEnd = periodRange('month', new Date(now.getTime() - (5 - i) * 31 * DAY));
      const end = i === 5 ? now : monthEnd.to;
      return { label: monthEnd.label.slice(0, 3), rating: rate(window(end).map(rated)).rating };
    });

    const week = periodRange('week', now);
    const logged = await loggedMinutes(s, week.from, now, userId);
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, i) => {
      const from = new Date(week.from.getTime() + i * DAY), to = new Date(from.getTime() + DAY);
      return { label, min: logged.filter((t) => t.start >= from && t.start < to).reduce((a, t) => a + t.min, 0) };
    });

    const rounds = mine.concat(all.filter((j) => j.stage !== 'approved' && j.assigneeId === userId))
      .flatMap((j) => j.reviews.filter((r) => r.decision === 'changes' && !r.clientNewRequest))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 10);
    const reasons = new Map<string, number>();
    for (const r of rounds) for (const label of r.reasons.length ? r.reasons : [r.step === 'client' ? 'Client feedback' : 'Other']) reasons.set(label, (reasons.get(label) ?? 0) + 1);

    return {
      user,
      rating: rate(current.map(rated)),
      prevRating: rate(window(new Date(now.getTime() - RATING_WINDOW_DAYS * DAY)).map(rated)).rating,
      trend,
      deliveredWeek: mine.filter((j) => inRange(j.clientApprovedAt, week.from, week.to)).length,
      deliveredMonth: mine.filter((j) => { const m = periodRange('month', now); return inRange(j.clientApprovedAt, m.from, m.to); }).length,
      open: all.filter((j) => (OPEN as readonly string[]).includes(j.stage) && j.assigneeId === userId).length,
      avgTurnMin: avg(current.map((j) => total(phasesOf(j, cal, now)))),
      week: days,
      weekManualMin: logged.filter((t) => t.manual).reduce((a, t) => a + t.min, 0),
      reasons: [...reasons.entries()].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
      reasonRounds: rounds.length,
    };
  }

  app.get('/stats/me', { preHandler: requireUser() }, async (req) => person(me(req).id));
  app.get<{ Params: { id: string } }>('/stats/people/:id', { preHandler: requireUser() }, async (req) => {
    const user = me(req);
    if (!isStaff(user.role) && user.id !== req.params.id) throw forbidden('You can see only your own stats.');
    return person(req.params.id);
  });
}
