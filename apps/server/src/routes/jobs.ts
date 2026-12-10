import {
  actionInput, addWorkingHours, cancelInput, canView, changesInput, clientReplyInput, createJobInput, decide, folderSafe,
  isStaff, jobQuery, reviewInput, submitInput, updateJobInput, DEFAULT_HOURS,
  type Action, type JobDTO, type Overrides, type Role, type Stage, type Tone,
} from '@cycle360/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { audit } from '../audit.ts';
import { me, requireUser, STAFF } from '../auth.ts';
import type { Db } from '../db.ts';
import { conflict, forbidden, HttpError, notFound, parse, STALE } from '../errors.ts';
import type { Prisma } from '../generated/prisma/client.ts';

const idParam = z.object({ id: z.string().uuid('That job id isn’t valid') });

const JOB_INCLUDE = {
  client: true,
  jobType: true,
  assignee: { select: { name: true } },
  assignedBy: { select: { name: true } },
  versions: { orderBy: { number: 'asc' }, include: { uploadedBy: { select: { name: true } } } },
  reviews: { orderBy: { createdAt: 'asc' }, include: { decidedBy: { select: { name: true } }, recordedBy: { select: { name: true } } } },
  events: { orderBy: { createdAt: 'desc' } },
  timeEntries: { select: { startedAt: true, endedAt: true } },
} satisfies Prisma.JobInclude;

type FullJob = Prisma.JobGetPayload<{ include: typeof JOB_INCLUDE }>;

export function toJobDTO(j: FullJob): JobDTO {
  const now = Date.now();
  const timeSpentMin = Math.round(j.timeEntries.reduce((s, t) => s + ((t.endedAt?.getTime() ?? now) - t.startedAt.getTime()), 0) / 60_000);
  return {
    id: j.id,
    client: { id: j.client.id, name: j.client.name, adminApprovalEnough: j.client.adminApprovalEnough },
    title: j.title,
    brief: j.brief,
    quantity: j.quantity,
    type: { name: j.jobType.name, code: j.jobType.code },
    assigneeId: j.assigneeId,
    assigneeName: j.assignee.name,
    assignedByName: j.assignedBy.name,
    stage: j.stage,
    priority: j.priority,
    dueAt: j.dueAt.toISOString(),
    round: j.round,
    progress: j.progress,
    createdAt: j.createdAt.toISOString(),
    startedAt: j.startedAt?.toISOString() ?? null,
    clientApprovedAt: j.clientApprovedAt?.toISOString() ?? null,
    cancelReason: j.cancelReason,
    rowVersion: j.rowVersion,
    timeSpentMin,
    versions: j.versions.map((v) => ({ n: v.number, round: v.round, note: v.note, uploadedAt: v.uploadedAt.toISOString(), uploadedBy: v.uploadedBy.name })),
    reviews: j.reviews.map((r) => ({
      step: r.step, decision: r.decision, note: r.note, reasons: r.reasons,
      by: r.step === 'client' ? j.client.name : (r.decidedBy?.name ?? 'Unknown'),
      recordedBy: r.recordedBy?.name ?? null, at: r.createdAt.toISOString(),
    })),
    events: j.events.map((e) => ({ at: e.createdAt.toISOString(), text: e.message, tone: e.tone as Tone })),
  };
}

async function studioCalendar(db: Db) {
  const [s, days] = await Promise.all([db.studioSettings.findUnique({ where: { id: 1 } }), db.calendarDay.findMany()]);
  const hours = s ? { workDays: s.workDays, dayStart: s.dayStart, dayEnd: s.dayEnd } : DEFAULT_HOURS;
  const overrides: Overrides = Object.fromEntries(days.map((d) => [d.date, { kind: d.kind, start: d.start ?? undefined, end: d.end ?? undefined }]));
  return { hours, overrides };
}

export function jobRoutes(app: FastifyInstance, db: Db) {
  const load = async (id: string) => {
    const job = await db.job.findFirst({ where: { id, deletedAt: null }, include: JOB_INCLUDE });
    if (!job) throw notFound('That job');
    return job;
  };
  const fresh = async (id: string) => ({ job: toJobDTO(await load(id)) });

  app.get('/jobs', { preHandler: requireUser() }, async (req) => {
    const q = parse(jobQuery, req.query);
    const user = me(req);
    const where: Prisma.JobWhereInput = { deletedAt: null };
    if (!isStaff(user.role as Role)) where.assigneeId = user.id;
    else if (q.assignee) where.assigneeId = q.assignee;
    if (q.stage) where.stage = { in: q.stage.split(',') as Stage[] };
    if (q.client) where.clientId = q.client;
    if (q.q) where.OR = [{ title: { contains: q.q, mode: 'insensitive' } }, { client: { name: { contains: q.q, mode: 'insensitive' } } }];
    const jobs = await db.job.findMany({ where, include: JOB_INCLUDE, orderBy: { dueAt: 'asc' }, take: 500 });
    return { jobs: jobs.map(toJobDTO) };
  });

  app.get('/jobs/:id', { preHandler: requireUser() }, async (req) => {
    const job = await load(parse(idParam, req.params).id);
    if (!canView({ id: me(req).id, role: me(req).role as Role }, job)) throw forbidden('This job is assigned to someone else.');
    return { job: toJobDTO(job) };
  });

  app.post('/jobs', { preHandler: requireUser(STAFF) }, async (req) => {
    const input = parse(createJobInput, req.body);
    const user = me(req);
    const [type, assignee] = await Promise.all([
      db.jobType.findFirst({ where: { id: input.jobTypeId, isActive: true } }),
      db.user.findFirst({ where: { id: input.assigneeId, isActive: true, deletedAt: null } }),
    ]);
    if (!type) throw new HttpError(400, 'invalid_input', 'Pick a job type from the list.');
    if (!assignee) throw new HttpError(400, 'invalid_input', 'Pick someone active on the team.');

    let dueAt = input.dueAt ? new Date(input.dueAt) : null;
    if (!dueAt) {
      const { hours, overrides } = await studioCalendar(db);
      dueAt = addWorkingHours(new Date(), input.dueInHours!, hours, overrides);
    }

    const job = await db.$transaction(async (tx) => {
      const client =
        (await tx.client.findFirst({ where: { name: { equals: input.clientName, mode: 'insensitive' }, deletedAt: null } })) ??
        (await tx.client.create({ data: { name: input.clientName, folderName: folderSafe(input.clientName) } }));
      const created = await tx.job.create({
        data: {
          clientId: client.id, jobTypeId: type.id, title: input.title, brief: input.brief, quantity: input.quantity,
          assigneeId: assignee.id, assignedById: user.id, priority: input.priority, dueAt,
        },
      });
      await tx.jobEvent.create({
        data: { jobId: created.id, actorId: user.id, type: 'assigned', tone: 'neutral', message: `${user.name} assigned the job to ${assignee.name}${input.priority === 'rush' ? ', marked Rush' : ''}` },
      });
      return created;
    });
    return fresh(job.id);
  });

  app.patch('/jobs/:id', { preHandler: requireUser(STAFF) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const { rowVersion, ...changes } = parse(updateJobInput, req.body);
    const user = me(req);
    const job = await load(id);
    const d = decide(job, { id: user.id, role: user.role as Role }, 'update');
    if (!d.ok) throw new HttpError(d.status, d.status === 403 ? 'forbidden' : 'conflict', d.message);
    if (job.rowVersion !== rowVersion) throw conflict(STALE);

    const messages: string[] = [];
    if (changes.assigneeId && changes.assigneeId !== job.assigneeId) {
      const to = await db.user.findFirst({ where: { id: changes.assigneeId, isActive: true, deletedAt: null } });
      if (!to) throw new HttpError(400, 'invalid_input', 'Pick someone active on the team.');
      messages.push(`${user.name} reassigned the job from ${job.assignee.name} to ${to.name}`);
    }
    if (changes.priority && changes.priority !== job.priority) messages.push(`${user.name} changed priority to ${changes.priority}`);
    if (changes.dueAt && new Date(changes.dueAt).getTime() !== job.dueAt.getTime()) messages.push(`${user.name} changed the deadline`);
    if (changes.title && changes.title !== job.title) messages.push(`${user.name} renamed the job to “${changes.title}”`);

    await db.$transaction(async (tx) => {
      const r = await tx.job.updateMany({
        where: { id, rowVersion },
        data: { ...changes, dueAt: changes.dueAt ? new Date(changes.dueAt) : undefined, rowVersion: { increment: 1 } },
      });
      if (r.count === 0) throw conflict(STALE);
      for (const message of messages) await tx.jobEvent.create({ data: { jobId: id, actorId: user.id, type: 'updated', tone: 'neutral', message } });
    });
    return fresh(id);
  });

  /**
   * Runs one life-cycle action: checks the shared rules, checks nobody changed the job meanwhile,
   * then updates the job and writes the review/version/event rows in one transaction.
   */
  async function act(
    req: FastifyRequest, action: Action, rowVersion: number,
    effects: (tx: Prisma.TransactionClient, job: FullJob, next: { stage: Stage; round: number; step?: 'admin' | 'super_admin' | 'client' }) => Promise<{ data?: Prisma.JobUpdateManyMutationInput; event: { type: string; tone: Tone; message: string } }>,
  ) {
    const { id } = parse(idParam, req.params);
    const user = me(req);
    const actor = { id: user.id, role: user.role as Role };
    const job = await load(id);
    if (!canView(actor, job)) throw forbidden('This job is assigned to someone else.');
    const d = decide({ ...job, adminApprovalEnough: job.client.adminApprovalEnough }, actor, action);
    if (!d.ok) throw new HttpError(d.status, d.status === 403 ? 'forbidden' : 'conflict', d.message);
    if (job.rowVersion !== rowVersion) throw conflict(STALE);

    await db.$transaction(async (tx) => {
      const { data, event } = await effects(tx, job, d);
      const r = await tx.job.updateMany({
        where: { id, rowVersion },
        data: { ...data, stage: d.stage, round: d.round, rowVersion: { increment: 1 } },
      });
      if (r.count === 0) throw conflict(STALE);
      await tx.jobEvent.create({ data: { jobId: id, actorId: user.id, ...event } });
    });
    return fresh(id);
  }

  const latest = (j: FullJob) => j.versions[j.versions.length - 1];
  const vLabel = (j: FullJob) => `v${latest(j)?.number ?? 1}`;

  app.post('/jobs/:id/start', { preHandler: requireUser() }, async (req) => {
    const { rowVersion } = parse(actionInput, req.body);
    const user = me(req);
    return act(req, 'start', rowVersion, async () => ({
      data: { startedAt: new Date(), progress: 5 },
      event: { type: 'started', tone: 'progress', message: `${user.name} started the job` },
    }));
  });

  // Phase 3 records the version and its note; Phase 4 adds the file upload to the NAS.
  app.post('/jobs/:id/versions', { preHandler: requireUser() }, async (req) => {
    const { rowVersion, note } = parse(submitInput, req.body);
    const user = me(req);
    return act(req, 'submit', rowVersion, async (tx, job) => {
      const n = (latest(job)?.number ?? 0) + 1;
      await tx.version.create({ data: { jobId: job.id, number: n, round: job.round, note, uploadedById: user.id } });
      return {
        data: { progress: null, firstSubmittedAt: job.firstSubmittedAt ?? new Date(), startedAt: job.startedAt ?? new Date() },
        event: { type: 'submitted', tone: 'review', message: `${user.name} sent v${n} for Admin review${note ? `: ${note}` : ''}` },
      };
    });
  });

  app.post('/jobs/:id/approve', { preHandler: requireUser(STAFF) }, async (req) => {
    const { rowVersion, note, reasons } = parse(reviewInput, req.body);
    const user = me(req);
    return act(req, 'approve', rowVersion, async (tx, job, next) => {
      await tx.review.create({ data: { jobId: job.id, versionId: latest(job)?.id, step: next.step!, decision: 'approved', note, reasons, decidedById: user.id } });
      const final = next.stage === 'with_client';
      return {
        event: {
          type: 'approved', tone: final ? 'client' : 'review',
          message: final ? `${user.name} approved ${vLabel(job)}; ready to send to the client` : `${user.name} approved ${vLabel(job)}; sent to Super Admin`,
        },
      };
    });
  });

  app.post('/jobs/:id/request-changes', { preHandler: requireUser(STAFF) }, async (req) => {
    const { rowVersion, note, reasons } = parse(changesInput, req.body);
    const user = me(req);
    return act(req, 'request_changes', rowVersion, async (tx, job, next) => {
      await tx.review.create({ data: { jobId: job.id, versionId: latest(job)?.id, step: next.step!, decision: 'changes', note, reasons, decidedById: user.id } });
      return { event: { type: 'changes', tone: 'changes', message: `${user.name} requested changes on ${vLabel(job)}: ${note}` } };
    });
  });

  app.post('/jobs/:id/client-reply', { preHandler: requireUser(STAFF) }, async (req) => {
    const { rowVersion, decision, note } = parse(clientReplyInput, req.body);
    const user = me(req);
    const approved = decision === 'approved';
    return act(req, approved ? 'client_approved' : 'client_changes', rowVersion, async (tx, job) => {
      await tx.review.create({ data: { jobId: job.id, versionId: latest(job)?.id, step: 'client', decision, note, recordedById: user.id } });
      return approved
        ? { data: { clientApprovedAt: new Date() }, event: { type: 'client_approved', tone: 'approved', message: `${user.name} recorded: ${job.client.name} approved ${vLabel(job)}` } }
        : { event: { type: 'client_changes', tone: 'changes', message: `${user.name} recorded ${job.client.name}’s changes: ${note}` } };
    });
  });

  app.post('/jobs/:id/cancel', { preHandler: requireUser(STAFF) }, async (req) => {
    const { rowVersion, reason } = parse(cancelInput, req.body);
    const user = me(req);
    const res = await act(req, 'cancel', rowVersion, async (_tx, job) => ({
      data: { cancelledAt: new Date(), cancelReason: reason, stageBeforeCancel: job.stage },
      event: { type: 'cancelled', tone: 'neutral', message: `${user.name} cancelled the job: ${reason}` },
    }));
    await audit(db, req, 'job_cancelled', { entity: 'job', entityId: res.job.id, after: { reason } });
    return res;
  });

  app.post('/jobs/:id/reopen', { preHandler: requireUser(['super_admin']) }, async (req) => {
    const { rowVersion } = parse(actionInput, req.body);
    const user = me(req);
    const res = await act(req, 'reopen', rowVersion, async () => ({
      data: { cancelledAt: null, cancelReason: null, stageBeforeCancel: null },
      event: { type: 'reopened', tone: 'neutral', message: `${user.name} reopened the job` },
    }));
    await audit(db, req, 'job_reopened', { entity: 'job', entityId: res.job.id });
    return res;
  });
}
