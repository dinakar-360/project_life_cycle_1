// The designer's timer and time log. One running timer per person; it stops by itself at the end of the
// studio day, when a version is sent, or when the job leaves their hands. Missed time can be added by hand.
import { isStaff, istDayKey, manualTimeInput, timeQuery, timeStartInput, workWindow, type Role, type TimeEntryDTO } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { me, requireUser } from '../auth.ts';
import { forbidden, HttpError, notFound, parse } from '../errors.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import { stopTimers, type Services } from '../services.ts';
import { studioCalendar } from './jobs.ts';

const INCLUDE = { job: { select: { title: true, client: { select: { name: true } } } }, user: { select: { name: true } } } satisfies Prisma.TimeEntryInclude;
type Row = Prisma.TimeEntryGetPayload<{ include: typeof INCLUDE }>;

export const toTimeDTO = (t: Row, now = Date.now()): TimeEntryDTO => ({
  id: t.id, jobId: t.jobId, job: t.job.title, client: t.job.client.name, userId: t.userId, userName: t.user.name,
  startedAt: t.startedAt.toISOString(), endedAt: t.endedAt?.toISOString() ?? null, source: t.source === 'manual' ? 'manual' : 'timer',
  note: t.note, stopReason: t.stopReason, minutes: Math.round(((t.endedAt?.getTime() ?? now) - t.startedAt.getTime()) / 60_000),
});

/** Stops timers that ran past the end of their studio day (at that day's end). Returns how many stopped. */
export async function autoStopTimers(s: Pick<Services, 'db' | 'hub'>, now = new Date()) {
  const { hours, overrides } = await studioCalendar(s.db);
  const running = await s.db.timeEntry.findMany({ where: { endedAt: null } });
  let stopped = 0;
  for (const t of running) {
    const end = workWindow(t.startedAt, hours, overrides)?.end ?? t.startedAt;
    if (now >= end) {
      await s.db.timeEntry.update({ where: { id: t.id }, data: { endedAt: end > t.startedAt ? end : t.startedAt, stopReason: 'day_end' } });
      s.hub.to([t.userId], { type: 'timer.changed', userId: t.userId });
      stopped++;
    }
  }
  return stopped;
}

export function timeRoutes(app: FastifyInstance, s: Services) {
  const { db } = s;

  const ownJob = async (jobId: string, userId: string) => {
    const job = await db.job.findFirst({ where: { id: jobId, deletedAt: null } });
    if (!job) throw notFound('That job');
    if (job.assigneeId !== userId) throw forbidden('You can only log time on your own jobs.');
    return job;
  };

  app.get('/time', { preHandler: requireUser() }, async (req) => {
    const q = parse(timeQuery, req.query);
    const user = me(req);
    const who = isStaff(user.role as Role) ? q.user : user.id;
    const from = q.from ? new Date(q.from) : new Date(Date.now() - 2 * 86_400_000);
    const to = q.to ? new Date(q.to) : new Date(Date.now() + 60_000);
    const [entries, running] = await Promise.all([
      db.timeEntry.findMany({ where: { ...(who ? { userId: who } : {}), startedAt: { gte: from, lt: to } }, include: INCLUDE, orderBy: { startedAt: 'asc' }, take: 2000 }),
      db.timeEntry.findFirst({ where: { userId: user.id, endedAt: null }, include: INCLUDE }),
    ]);
    const now = Date.now();
    return { entries: entries.map((t) => toTimeDTO(t, now)), running: running ? toTimeDTO(running, now) : null };
  });

  app.post('/time/start', { preHandler: requireUser() }, async (req) => {
    const { jobId } = parse(timeStartInput, req.body);
    const user = me(req);
    const job = await ownJob(jobId, user.id);
    if (job.stage !== 'in_progress' && job.stage !== 'changes') throw new HttpError(409, 'conflict', 'Start the job first; the timer runs while a job is in progress or has changes.');
    const now = new Date();
    const { hours, overrides } = await studioCalendar(db);
    const w = workWindow(now, hours, overrides);
    if (!w || now < w.start || now >= w.end) throw new HttpError(409, 'studio_closed', 'The studio is closed now, so the timer can’t run. Add the time by hand with a note instead.');
    await stopTimers(s, { userId: user.id }, 'switched', now);
    const t = await db.timeEntry.create({ data: { jobId, userId: user.id, startedAt: now, source: 'timer' }, include: INCLUDE });
    s.hub.to([user.id], { type: 'timer.changed', userId: user.id });
    return { running: toTimeDTO(t) };
  });

  app.post('/time/stop', { preHandler: requireUser() }, async (req) => {
    const user = me(req);
    await stopTimers(s, { userId: user.id }, 'user');
    return { running: null };
  });

  app.post('/time/manual', { preHandler: requireUser() }, async (req) => {
    const input = parse(manualTimeInput, req.body);
    const user = me(req);
    const job = await ownJob(input.jobId, user.id);
    if (job.stage === 'cancelled') throw new HttpError(409, 'conflict', 'That job was cancelled.');
    const from = new Date(input.from);
    const to = new Date(input.to);
    if (to <= from) throw new HttpError(400, 'invalid_input', 'The end time must be after the start time.');
    const now = new Date();
    if (to > now) throw new HttpError(400, 'invalid_input', 'You can’t add time in the future.');
    const day = istDayKey(from);
    const yesterday = istDayKey(new Date(now.getTime() - 86_400_000));
    if (day !== istDayKey(now) && day !== yesterday) throw new HttpError(400, 'invalid_input', 'Only today’s or yesterday’s time can be added. Ask an Admin for older days.');
    if (istDayKey(new Date(to.getTime() - 1)) !== day) throw new HttpError(400, 'invalid_input', 'Keep each entry within one day.');
    const { hours, overrides } = await studioCalendar(db);
    const w = workWindow(from, hours, overrides);
    if (!w) throw new HttpError(400, 'invalid_input', 'That day wasn’t a working day in the studio calendar.');
    if (from < w.start || to > w.end) throw new HttpError(400, 'invalid_input', 'Time can only be added within studio hours for that day.');
    const overlap = await db.timeEntry.findFirst({ where: { userId: user.id, startedAt: { lt: to }, OR: [{ endedAt: null }, { endedAt: { gt: from } }] } });
    if (overlap) throw new HttpError(409, 'conflict', 'That overlaps time you already logged. Pick a gap.');
    const t = await db.timeEntry.create({ data: { jobId: job.id, userId: user.id, startedAt: from, endedAt: to, source: 'manual', note: input.note }, include: INCLUDE });
    s.hub.to([user.id], { type: 'timer.changed', userId: user.id });
    return { entry: toTimeDTO(t) };
  });
}
