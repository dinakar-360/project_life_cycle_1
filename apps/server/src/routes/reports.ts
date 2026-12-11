// Monthly client reports (Phase 6). One per employee × client × month, of that employee's client-approved creatives.
// Flow: draft → admin_review → superadmin_review → approved (PDF + PPT made and saved on the NAS) → sent.
// "Request changes" sends it back to draft with round + 1.
import {
  createReportInput, monthKeyOf, monthRange, previousMonthKey, reportActionInput, reportChangesInput, reportListQuery, reportPath, updateReportInput,
  type ReportCardDTO, type ReportDTO, type ReportItemDTO,
} from '@cycle360/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { audit } from '../audit.ts';
import { me, requireUser, STAFF } from '../auth.ts';
import { conflict, forbidden, HttpError, notFound, parse } from '../errors.ts';

const STALE = 'Someone else changed this report just now. Refresh to see the latest.';
import type { Prisma } from '../generated/prisma/client.ts';
import { renderPdf, renderPptx, type RenderInput } from '../reports/render.ts';
import type { Services } from '../services.ts';
import { logoRel } from './clients.ts';

const idParam = z.object({ id: z.string().uuid('That id isn’t valid') });
const fileParam = z.object({ id: z.string().uuid(), kind: z.enum(['pdf', 'pptx']) });
/** Videos up to this size go inside the PPT; bigger ones are named with their NAS path. */
const VIDEO_EMBED_MAX = 100 * 1024 * 1024;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = (d: Date) => { const l = new Date(d.getTime() + 330 * 60_000); return `${l.getUTCDate()} ${MON[l.getUTCMonth()]}`; };

const REPORT_INCLUDE = {
  client: true,
  author: { select: { id: true, name: true, title: true } },
  reviews: { orderBy: { createdAt: 'asc' }, include: { decidedBy: { select: { name: true } } } },
} satisfies Prisma.ReportInclude;
type ReportRow = Prisma.ReportGetPayload<{ include: typeof REPORT_INCLUDE }>;

const JOB_SELECT = {
  id: true, title: true, assigneeId: true, clientId: true, clientApprovedAt: true,
  jobType: { select: { name: true } },
  versions: {
    orderBy: { number: 'desc' }, take: 1,
    select: { uploadedById: true, note: true, files: { where: { discardedAt: null }, orderBy: { createdAt: 'asc' }, select: { id: true, mime: true, previewPath: true, nasPath: true, sizeBytes: true } } },
  },
} satisfies Prisma.JobSelect;
type JobRow = Prisma.JobGetPayload<{ select: typeof JOB_SELECT }>;
/** Who a delivered job counts for: the uploader of its final version (as in Stats). */
const owner = (j: JobRow) => j.versions[0]?.uploadedById ?? j.assigneeId;

interface StoredItem { jobId: string; note: string; include: boolean }
const stored = (v: Prisma.JsonValue): StoredItem[] => (Array.isArray(v) ? (v as unknown as StoredItem[]) : []);

const clientInfo = (c: ReportRow['client']) => ({
  id: c.id, name: c.name, brandPrimary: c.brandPrimary, brandSecondary: c.brandSecondary,
  logoUrl: c.logoFileId ? `/api/v1/clients/${c.id}/logo?v=${c.logoFileId.slice(0, 8)}` : null,
});

export function reportRoutes(app: FastifyInstance, s: Services) {
  const { db, nas, notifier } = s;

  /** The month's client-approved jobs, optionally for one client; each with its owner. */
  async function delivered(month: string, clientId?: string) {
    const r = monthRange(month);
    const jobs = await db.job.findMany({
      where: { deletedAt: null, stage: 'approved', clientApprovedAt: { gte: r.from, lt: r.to }, ...(clientId ? { clientId } : {}) },
      select: JOB_SELECT, orderBy: { clientApprovedAt: 'asc' },
    });
    return jobs;
  }

  /** Stored choices merged with what's delivered now: kept order first, then any newly approved creatives. */
  function resolveItems(items: StoredItem[], jobs: JobRow[]) {
    const byId = new Map(jobs.map((j) => [j.id, j]));
    const seen = new Set<string>();
    const out: { job: JobRow; note: string; include: boolean }[] = [];
    for (const it of items) {
      const job = byId.get(it.jobId);
      if (job && !seen.has(job.id)) { seen.add(job.id); out.push({ job, note: it.note, include: it.include }); }
    }
    for (const job of jobs) if (!seen.has(job.id)) out.push({ job, note: job.versions[0]?.note ?? '', include: true });
    return out;
  }

  const itemDTO = (x: { job: JobRow; note: string; include: boolean }): ReportItemDTO => {
    const f = x.job.versions[0]?.files.find((f) => f.previewPath) ?? x.job.versions[0]?.files[0];
    return {
      jobId: x.job.id, title: x.job.title, type: x.job.jobType.name, deliveredAt: x.job.clientApprovedAt!.toISOString(),
      note: x.note, include: x.include, previewFileId: f?.previewPath ? f.id : null, isVideo: !!f?.mime.startsWith('video/'),
    };
  };

  async function load(id: string) {
    const r = await db.report.findFirst({ where: { id, deletedAt: null }, include: REPORT_INCLUDE });
    if (!r) throw notFound('That report');
    return r;
  }
  function canSee(req: FastifyRequest, r: { authorId: string }) {
    const u = me(req);
    if (u.role === 'member' && r.authorId !== u.id) throw forbidden('That report belongs to someone else.');
  }
  async function full(r: ReportRow) {
    const key = monthKeyOf(new Date(r.month.getTime() + 12 * 3600_000));
    const jobs = (await delivered(key, r.clientId)).filter((j) => owner(j) === r.authorId);
    return { key, items: resolveItems(stored(r.items), jobs) };
  }
  async function toDTO(r: ReportRow): Promise<ReportDTO> {
    const { key, items } = await full(r);
    return {
      id: r.id, client: clientInfo(r.client), authorId: r.authorId, authorName: r.author.name, authorTitle: r.author.title,
      month: key, monthLabel: monthRange(key).label, stage: r.stage, round: r.round, summary: r.summary, rowVersion: r.rowVersion,
      items: items.map(itemDTO),
      reviews: r.reviews.filter((v) => v.step !== 'client').map((v) => ({ step: v.step as 'admin' | 'super_admin', decision: v.decision, note: v.note, by: v.decidedBy?.name ?? '', at: v.createdAt.toISOString() })),
      sentAt: r.sentAt?.toISOString() ?? null, hasFiles: !!(r.pdfFileId && r.pptxFileId), updatedAt: r.updatedAt.toISOString(),
    };
  }

  // ── List: a member sees their own clients for the month; staff see every employee × client ──
  app.get('/reports', { preHandler: requireUser() }, async (req) => {
    const u = me(req);
    const month = parse(reportListQuery, req.query).month ?? previousMonthKey();
    const r = monthRange(month);
    const [jobs, reports] = await Promise.all([
      delivered(month),
      db.report.findMany({ where: { deletedAt: null, month: r.date, ...(u.role === 'member' ? { authorId: u.id } : {}) }, include: { client: true, author: { select: { id: true, name: true } } } }),
    ]);
    const cards = new Map<string, ReportCardDTO>();
    const keyOf = (c: string, a: string) => `${c}|${a}`;
    const people = new Map((await db.user.findMany({ where: { id: { in: [...new Set(jobs.map(owner))] } }, select: { id: true, name: true } })).map((p) => [p.id, p]));
    const clients = new Map((await db.client.findMany({ where: { id: { in: [...new Set(jobs.map((j) => j.clientId))] } } })).map((c) => [c.id, c]));
    for (const j of jobs) {
      const a = owner(j);
      if (u.role === 'member' && a !== u.id) continue;
      const k = keyOf(j.clientId, a);
      const card = cards.get(k);
      if (card) card.creatives++;
      else cards.set(k, { client: clientInfo(clients.get(j.clientId)!), author: people.get(a) ?? { id: a, name: '' }, month, monthLabel: r.label, creatives: 1, report: null });
    }
    for (const rep of reports) {
      const k = keyOf(rep.clientId, rep.authorId);
      const info = { id: rep.id, stage: rep.stage, round: rep.round, updatedAt: rep.updatedAt.toISOString(), sentAt: rep.sentAt?.toISOString() ?? null };
      const card = cards.get(k);
      if (card) card.report = info;
      else cards.set(k, { client: clientInfo(rep.client), author: rep.author, month, monthLabel: r.label, creatives: 0, report: info });
    }
    const list = [...cards.values()].sort((a, b) => a.client.name.localeCompare(b.client.name) || a.author.name.localeCompare(b.author.name));
    return { month, monthLabel: r.label, reports: list };
  });

  // ── Start (designers and editors only) ──
  app.post('/reports', { preHandler: requireUser(['member']) }, async (req) => {
    const u = me(req);
    const input = parse(createReportInput, req.body);
    if (input.month > monthKeyOf(new Date())) throw new HttpError(400, 'future_month', 'That month hasn’t started yet.');
    const client = await db.client.findFirst({ where: { id: input.clientId, deletedAt: null } });
    if (!client) throw notFound('That client');
    const date = monthRange(input.month).date;
    const existing = await db.report.findFirst({ where: { clientId: client.id, authorId: u.id, month: date } });
    if (existing) {
      if (existing.deletedAt) await db.report.update({ where: { id: existing.id }, data: { deletedAt: null } });
      return { report: await toDTO(await load(existing.id)) };
    }
    const jobs = (await delivered(input.month, client.id)).filter((j) => owner(j) === u.id);
    if (!jobs.length) throw new HttpError(400, 'no_creatives', `You have no client-approved creatives for ${client.name} in ${monthRange(input.month).label}.`);
    const rep = await db.report.create({ data: { clientId: client.id, authorId: u.id, month: date, items: [] } });
    await audit(db, req, 'report_created', { entity: 'report', entityId: rep.id });
    return { report: await toDTO(await load(rep.id)) };
  });

  app.get('/reports/:id', { preHandler: requireUser() }, async (req) => {
    const r = await load(parse(idParam, req.params).id);
    canSee(req, r);
    return { report: await toDTO(r) };
  });

  /** Optimistic lock: bump the version only if nobody changed the report meanwhile. */
  type ReviewIn = Omit<Prisma.ReviewUncheckedCreateInput, 'reportId'>;
  async function save(id: string, rowVersion: number, data: Prisma.ReportUpdateManyMutationInput, review?: ReviewIn) {
    await db.$transaction(async (tx) => {
      const n = await tx.report.updateMany({ where: { id, rowVersion }, data: { ...data, rowVersion: { increment: 1 } } });
      if (!n.count) throw conflict(STALE);
      if (review) await tx.review.create({ data: { ...review, reportId: id } });
    });
  }

  // ── Edit (author, while a draft) ──
  app.patch('/reports/:id', { preHandler: requireUser(['member']) }, async (req) => {
    const r = await load(parse(idParam, req.params).id);
    if (r.authorId !== me(req).id) throw forbidden('Only the author can edit this report.');
    if (r.stage !== 'draft') throw conflict('This report is with the approvers. Ask for changes to edit it again.');
    const { rowVersion, summary, items } = parse(updateReportInput, req.body);
    await save(r.id, rowVersion, { ...(summary !== undefined ? { summary } : {}), ...(items ? { items: items as unknown as Prisma.InputJsonValue } : {}) });
    return { report: await toDTO(await load(r.id)) };
  });

  // ── Send for approval ──
  app.post('/reports/:id/submit', { preHandler: requireUser(['member']) }, async (req) => {
    const r = await load(parse(idParam, req.params).id);
    if (r.authorId !== me(req).id) throw forbidden('Only the author can send this report.');
    if (r.stage !== 'draft') throw conflict('This report has already been sent for approval.');
    const { rowVersion } = parse(reportActionInput, req.body);
    const { items, key } = await full(r);
    if (!items.some((i) => i.include)) throw new HttpError(400, 'empty_report', 'Tick at least one creative before sending.');
    await save(r.id, rowVersion, { stage: 'admin_review' });
    await audit(db, req, 'report_submitted', { entity: 'report', entityId: r.id });
    await notifier.send(await notifier.staff('admin'), { type: 'report.review', title: `${r.author.name} sent the ${r.client.name} report for ${monthRange(key).label}`, body: 'Waiting for your check.' });
    return { report: await toDTO(await load(r.id)) };
  });

  // ── Approve: Admin passes it to Super Admin; Super Admin's approval makes the files ──
  app.post('/reports/:id/approve', { preHandler: requireUser(STAFF) }, async (req) => {
    const u = me(req);
    const r = await load(parse(idParam, req.params).id);
    const { rowVersion } = parse(reportActionInput, req.body);
    if (r.rowVersion !== rowVersion) throw conflict(STALE);
    const label = `${r.client.name} · ${monthRange(monthKeyOf(new Date(r.month.getTime() + 12 * 3600_000))).label}`;
    if (r.stage === 'admin_review' && u.role === 'admin') {
      await save(r.id, rowVersion, { stage: 'superadmin_review' }, { step: 'admin', decision: 'approved', decidedById: u.id, recordedById: u.id });
      await notifier.send(await notifier.staff('super_admin'), { type: 'report.review', title: `Report ready for final approval: ${r.author.name}, ${label}` });
      await notifier.send([r.authorId], { type: 'report.progress', title: `Admin approved your ${label} report`, body: 'It’s now with Super Admin.' });
    } else if ((r.stage === 'superadmin_review' || r.stage === 'admin_review') && u.role === 'super_admin') {
      const files = await generate(r, u.id);
      await save(r.id, rowVersion, { stage: 'approved', pdfFileId: files.pdf, pptxFileId: files.pptx }, { step: 'super_admin', decision: 'approved', decidedById: u.id, recordedById: u.id });
      await notifier.send(await notifier.staff('admin'), { type: 'report.ready', title: `Report approved: ${r.author.name}, ${label}`, body: 'Download the PDF or PPT and send it to the client.' });
      await notifier.send([r.authorId], { type: 'report.progress', title: `Your ${label} report is approved`, body: 'Admin will send it to the client.' });
    } else {
      throw conflict(r.stage === 'superadmin_review' ? 'This report is waiting for Super Admin.' : 'This report isn’t waiting for approval.');
    }
    await audit(db, req, 'report_approved', { entity: 'report', entityId: r.id, after: { by: u.role } });
    return { report: await toDTO(await load(r.id)) };
  });

  app.post('/reports/:id/request-changes', { preHandler: requireUser(STAFF) }, async (req) => {
    const u = me(req);
    const r = await load(parse(idParam, req.params).id);
    const { rowVersion, note } = parse(reportChangesInput, req.body);
    const mine = (r.stage === 'admin_review') || (r.stage === 'superadmin_review' && u.role === 'super_admin');
    if (!mine) throw conflict(r.stage === 'superadmin_review' ? 'This report is waiting for Super Admin.' : 'This report isn’t waiting for approval.');
    await save(r.id, rowVersion, { stage: 'draft', round: { increment: 1 } }, { step: u.role === 'super_admin' ? 'super_admin' : 'admin', decision: 'changes', note, decidedById: u.id, recordedById: u.id });
    await audit(db, req, 'report_changes', { entity: 'report', entityId: r.id });
    await notifier.send([r.authorId], { type: 'report.changes', title: `Changes asked on your ${r.client.name} report`, body: note.slice(0, 140) });
    return { report: await toDTO(await load(r.id)) };
  });

  app.post('/reports/:id/sent', { preHandler: requireUser(STAFF) }, async (req) => {
    const r = await load(parse(idParam, req.params).id);
    if (r.stage !== 'approved') throw conflict(r.stage === 'sent' ? 'This report is already marked as sent.' : 'Only an approved report can be sent.');
    const { rowVersion } = parse(reportActionInput, req.body);
    await save(r.id, rowVersion, { stage: 'sent', sentAt: new Date() });
    await audit(db, req, 'report_sent', { entity: 'report', entityId: r.id });
    await notifier.send([r.authorId], { type: 'report.progress', title: `Your ${r.client.name} report was sent to the client` });
    return { report: await toDTO(await load(r.id)) };
  });

  // ── Files ──
  /** Data for the templates: included creatives with their preview images, client logo. */
  async function renderInput(r: ReportRow, withVideos: boolean): Promise<RenderInput> {
    const { key, items } = await full(r);
    const readOr = (rel: string | null | undefined) => (rel ? readFile(nas.abs(rel)).catch(() => null) : Promise.resolve(null));
    const list = [];
    for (const x of items.filter((i) => i.include)) {
      const files = x.job.versions[0]?.files ?? [];
      const main = files.find((f) => f.previewPath) ?? files[0];
      const isVideo = !!main?.mime.startsWith('video/');
      list.push({
        title: x.job.title, type: x.job.jobType.name, deliveredLabel: dayLabel(x.job.clientApprovedAt!), note: x.note,
        image: await readOr(main?.previewPath), isVideo, nasName: main?.nasPath ?? '',
        video: withVideos && isVideo && main && Number(main.sizeBytes) <= VIDEO_EMBED_MAX
          ? await readOr(main.nasPath).then((data) => (data ? { data, mime: main.mime } : undefined)) : undefined,
      });
    }
    return {
      client: { name: r.client.name, primary: r.client.brandPrimary, secondary: r.client.brandSecondary, logo: r.client.logoFileId ? await readOr(logoRel(r.client.folderName)) : null },
      author: { name: r.author.name, title: r.author.title }, monthLabel: monthRange(key).label, summary: r.summary, items: list,
    };
  }

  /** Makes both files, saves them on the NAS (Year/Month/Client/Employee/Report/…) and records them. */
  async function generate(r: ReportRow, byId: string) {
    nas.ready();
    const key = monthKeyOf(new Date(r.month.getTime() + 12 * 3600_000));
    const [pdf, pptx] = await Promise.all([renderInput(r, false).then(renderPdf), renderInput(r, true).then(renderPptx)]);
    const ids: Record<'pdf' | 'pptx', string> = { pdf: '', pptx: '' };
    for (const [ext, data] of [['pdf', pdf], ['pptx', pptx]] as const) {
      const rel = reportPath(r.client.name, r.author.name, monthRange(key).mid, ext).replace(/^NAS \/ /, '').split(' / ').join('/');
      await mkdir(dirname(nas.abs(rel)), { recursive: true });
      await writeFile(nas.abs(rel + '.part'), data);
      await rename(nas.abs(rel + '.part'), nas.abs(rel));
      const f = await db.file.create({ data: {
        kind: 'report', nasPath: rel, originalName: rel.split('/').at(-1)!, sizeBytes: data.length, uploadedById: byId, status: 'ready',
        mime: ext === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        sha256: createHash('sha256').update(data).digest('hex'),
      } });
      ids[ext] = f.id;
    }
    return ids;
  }

  // A live preview while drafting or checking (not saved anywhere).
  app.get('/reports/:id/preview.pdf', { preHandler: requireUser() }, async (req, reply) => {
    const r = await load(parse(idParam, req.params).id);
    canSee(req, r);
    const pdf = await renderPdf(await renderInput(r, false));
    return reply.header('content-type', 'application/pdf').header('content-disposition', 'inline; filename="preview.pdf"').header('cache-control', 'no-store').send(pdf);
  });

  app.get('/reports/:id/files/:kind', { preHandler: requireUser() }, async (req, reply) => {
    const { id, kind } = parse(fileParam, req.params);
    const r = await load(id);
    canSee(req, r);
    const fileId = kind === 'pdf' ? r.pdfFileId : r.pptxFileId;
    const f = fileId ? await db.file.findUnique({ where: { id: fileId } }) : null;
    if (!f) throw notFound('That file');
    const size = await nas.size(f.nasPath).catch(() => { throw notFound('That file'); });
    const ascii = f.originalName.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
    return reply.header('content-type', f.mime).header('content-length', size)
      .header('content-disposition', `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.originalName)}`)
      .send(nas.read(f.nasPath));
  });
}
