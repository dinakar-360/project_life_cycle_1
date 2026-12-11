import { istDayKey, type JobDTO, type NotificationDTO, type TimeEntryDTO } from '@cycle360/shared';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveHub } from '../src/live.ts';
import { Nas, NAS_MARKER } from '../src/nas.ts';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { autoStopTimers } from '../src/routes/time.ts';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
let admin: Awaited<ReturnType<typeof signIn>>;
let sa: Awaited<ReturnType<typeof signIn>>;
let hem: Awaited<ReturnType<typeof signIn>>;
let vicky: Awaited<ReturnType<typeof signIn>>;
let png: Buffer;
const id = async (email: string) => (await ctx.db.user.findUniqueOrThrow({ where: { email } })).id;

beforeAll(async () => {
  ctx = await setup();
  [admin, sa, hem, vicky] = await Promise.all(['dinakar', 'head', 'hem', 'vicky'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
  png = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#d9b45a' } }).png().toBuffer();
  // Make today and yesterday full studio days so timer tests don't depend on the clock.
  const setById = await id('head@360bc.local');
  for (const d of [new Date(), new Date(Date.now() - 86_400_000)]) {
    await ctx.db.calendarDay.upsert({ where: { date: istDayKey(d) }, create: { date: istDayKey(d), kind: 'extended', start: 0, end: 1440, setById }, update: { kind: 'extended', start: 0, end: 1440 } });
  }
});
afterAll(async () => teardown(ctx));

async function newJob(title = 'Poster', extra: object = {}) {
  const types = (await admin.get('/job-types')).json().jobTypes;
  const res = await admin.post('/jobs', { clientName: 'Gold Client', title, jobTypeId: types[0].id, assigneeId: await id('hem@360bc.local'), dueInHours: 6, ...extra });
  expect(res.statusCode).toBe(200);
  return res.json().job as JobDTO;
}
const get = async (c: typeof admin, jobId: string) => (await c.get(`/jobs/${jobId}`)).json().job as JobDTO;
const start = async (j: JobDTO) => (await hem.post(`/jobs/${j.id}/start`, { rowVersion: j.rowVersion })).json().job as JobDTO;

describe('NAS folders and uploads', () => {
  it('creates the job folder Year / Month / Client / Employee / DD-Job with its sub-folders', async () => {
    const j = await newJob('Folder check');
    expect(j.folder).toMatch(/^\d{4}\/\d{2}-[A-Z][a-z]{2}\/Gold-Client\/Hem\/\d{2}-Folder-check$/);
    for (const sub of ['01-Brief', '02-Working', '03-Versions', '04-Approved']) expect(existsSync(join(ctx.nasRoot, j.folder, sub))).toBe(true);
  });

  it('refuses uploads before the job is started and from anyone but the assignee', async () => {
    const j = await newJob('Not started');
    expect((await hem.upload(j.id, 'a.png', png)).statusCode).toBe(409);
    const s = await start(j);
    expect((await vicky.upload(s.id, 'a.png', png)).statusCode).toBe(403);
  });

  it('streams a PNG into 03-Versions/v1, makes a preview, and sends it with the version', async () => {
    const j = await start(await newJob('Upload flow'));
    const up = await hem.upload(j.id, 'Final art.png', png);
    expect(up.statusCode).toBe(201);
    const file = up.json().file;
    expect(file).toMatchObject({ name: 'Final-art.png', mime: 'image/png', size: png.length });
    await ctx.app.services.previews.idle();
    const pending = (await get(hem, j.id)).pendingFiles;
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({ status: 'ready', hasPreview: true, width: 400, height: 300 });
    expect(existsSync(join(ctx.nasRoot, j.folder, '03-Versions', 'v1', 'Final-art.png'))).toBe(true);

    const fresh = await get(hem, j.id);
    const sent = await hem.post(`/jobs/${j.id}/versions`, { rowVersion: fresh.rowVersion, note: 'First go', fileIds: [file.id] });
    expect(sent.statusCode).toBe(200);
    const after = sent.json().job as JobDTO;
    expect(after.versions[0].files.map((f) => f.id)).toEqual([file.id]);
    expect(after.pendingFiles).toHaveLength(0);

    // Admin can view and download; another designer can't.
    expect((await admin.get(`/files/${file.id}/preview`)).headers['content-type']).toBe('image/jpeg');
    const range = await admin.getWith(`/files/${file.id}`, { range: 'bytes=0-9' });
    expect(range.statusCode).toBe(206);
    expect(range.headers['content-range']).toBe(`bytes 0-9/${png.length}`);
    expect((await vicky.get(`/files/${file.id}`)).statusCode).toBe(403);

    // Admins were told.
    const notes = (await admin.get('/notifications')).json().notifications as NotificationDTO[];
    expect(notes.some((n) => n.jobId === j.id && n.type === 'review')).toBe(true);
  });

  it('checks the type from the bytes, the size limit, and cleans names', async () => {
    const j = await start(await newJob('Checks'));
    const fake = await hem.upload(j.id, 'photo.jpg', Buffer.from('this is plain text, not a picture at all'));
    expect(fake.statusCode).toBe(415);
    const big = await hem.upload(j.id, 'big.png', Buffer.concat([png, Buffer.alloc(1024 * 1024 + 10)]));
    expect(big.statusCode).toBe(413);
    const sneaky = await hem.upload(j.id, '../../../etc/passwd.png', png);
    expect(sneaky.statusCode).toBe(201);
    expect(sneaky.json().file.name).toBe('etc-passwd.png');
    expect(existsSync(join(ctx.nasRoot, j.folder, '03-Versions', 'v1', 'etc-passwd.png'))).toBe(true);
    // No half-written files left behind.
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(join(ctx.nasRoot, j.folder, '03-Versions', 'v1')).filter((n) => n.endsWith('.part'))).toEqual([]);
  });

  it('removes an unsent upload from the list but keeps the file on the NAS', async () => {
    const j = await start(await newJob('Discard'));
    const f = (await hem.upload(j.id, 'oops.png', png)).json().file;
    expect((await hem.del(`/files/${f.id}`)).statusCode).toBe(200);
    expect((await get(hem, j.id)).pendingFiles).toHaveLength(0);
    expect(existsSync(join(ctx.nasRoot, j.folder, '03-Versions', 'v1', 'oops.png'))).toBe(true);
  });

  it('files the final version into 04-Approved when the client approves', async () => {
    let j = await start(await newJob('Approve me'));
    const f = (await hem.upload(j.id, 'final.png', png)).json().file;
    j = (await hem.post(`/jobs/${j.id}/versions`, { rowVersion: (await get(hem, j.id)).rowVersion, fileIds: [f.id] })).json().job;
    j = (await admin.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
    j = (await sa.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
    expect(j.stage).toBe('with_client');
    j = (await admin.post(`/jobs/${j.id}/client-reply`, { rowVersion: j.rowVersion, decision: 'approved' })).json().job;
    expect(j.stage).toBe('approved');
    expect(existsSync(join(ctx.nasRoot, j.folder, '04-Approved', 'final.png'))).toBe(true);
    const hemNotes = (await hem.get('/notifications')).json().notifications as NotificationDTO[];
    expect(hemNotes.some((n) => n.jobId === j.id && n.type === 'client_approved')).toBe(true);
  });

  it('moves the folder to the new person when a job is reassigned', async () => {
    const j = await start(await newJob('Move me'));
    const f = (await hem.upload(j.id, 'art.png', png)).json().file;
    const res = await admin.patch(`/jobs/${j.id}`, { rowVersion: (await get(admin, j.id)).rowVersion, assigneeId: await id('vicky@360bc.local') });
    expect(res.statusCode).toBe(200);
    const moved = res.json().job as JobDTO;
    expect(moved.folder).toContain('/Gold-Client/Vicky/');
    expect(existsSync(join(ctx.nasRoot, moved.folder, '03-Versions', 'v1', 'art.png'))).toBe(true);
    expect(existsSync(join(ctx.nasRoot, j.folder))).toBe(false);
    expect((await admin.get(`/files/${f.id}`)).statusCode).toBe(200);
  });
});

describe('NAS safety', () => {
  it('refuses to write when the share isn’t mounted (no marker file in production)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'c360-nas-'));
    const nas = new Nas(root, true);
    await expect(nas.ensureJobFolders('2026/12-Dec/X/Y/01-Z')).rejects.toMatchObject({ status: 503, code: 'nas_unavailable' });
    expect(existsSync(join(root, '2026'))).toBe(false);
    writeFileSync(join(root, NAS_MARKER), '');
    await nas.ensureJobFolders('2026/12-Dec/X/Y/01-Z');
    expect(existsSync(join(root, '2026/12-Dec/X/Y/01-Z/04-Approved'))).toBe(true);
  });
});

describe('time log', () => {
  it('runs one timer per person, switches jobs, and stops when a version is sent', async () => {
    const a = await start(await newJob('Timer A'));
    const b = await start(await newJob('Timer B'));
    expect((await hem.post('/time/start', { jobId: a.id })).statusCode).toBe(200);
    const sw = await hem.post('/time/start', { jobId: b.id });
    expect(sw.json().running.jobId).toBe(b.id);
    const log = (await hem.get('/time')).json() as { entries: TimeEntryDTO[]; running: TimeEntryDTO | null };
    expect(log.entries.find((e) => e.jobId === a.id)?.stopReason).toBe('switched');
    expect((await vicky.post('/time/start', { jobId: a.id })).statusCode).toBe(403);
    await hem.post(`/jobs/${b.id}/versions`, { rowVersion: (await get(hem, b.id)).rowVersion, note: 'done' });
    const after = (await hem.get('/time')).json();
    expect(after.running).toBeNull();
    expect(after.entries.find((e: TimeEntryDTO) => e.jobId === b.id).stopReason).toBe('submitted');
  });

  it('stops forgotten timers at the end of the studio day', async () => {
    const j = await start(await newJob('Forgot'));
    await hem.post('/time/start', { jobId: j.id });
    const stopped = await autoStopTimers(ctx.app.services, new Date(Date.now() + 3 * 86_400_000));
    expect(stopped).toBeGreaterThan(0);
    expect((await hem.get('/time')).json().running).toBeNull();
  });

  it('accepts hand-added time with a note, within the rules', async () => {
    const j = await start(await newJob('Manual'));
    const now = Date.now();
    const iso = (ms: number) => new Date(ms).toISOString();
    const ok = await hem.post('/time/manual', { jobId: j.id, from: iso(now - 50 * 60_000), to: iso(now - 30 * 60_000), note: 'Client call' });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().entry).toMatchObject({ source: 'manual', minutes: 20 });
    expect((await hem.post('/time/manual', { jobId: j.id, from: iso(now - 40 * 60_000), to: iso(now - 35 * 60_000), note: 'Again' })).statusCode).toBe(409);
    expect((await hem.post('/time/manual', { jobId: j.id, from: iso(now - 20 * 60_000), to: iso(now - 10 * 60_000), note: '' })).statusCode).toBe(400);
    expect((await hem.post('/time/manual', { jobId: j.id, from: iso(now - 4 * 86_400_000), to: iso(now - 4 * 86_400_000 + 600_000), note: 'Old' })).statusCode).toBe(400);
    expect((await hem.post('/time/manual', { jobId: j.id, from: iso(now + 60_000), to: iso(now + 120_000), note: 'Future' })).statusCode).toBe(400);
  });
});

describe('live updates and notifications', () => {
  it('sends job events to staff and the assignee only', () => {
    const hub = new LiveHub();
    const fake = () => { const e = new EventEmitter() as EventEmitter & { out: string; write: (s: string) => boolean; end: () => void }; e.out = ''; e.write = (s) => { e.out += s; return true; }; e.end = () => { e.emit('close'); }; return e; };
    const staff = fake(); const owner = fake(); const other = fake();
    hub.add('admin-1', true, staff as never); hub.add('hem-1', false, owner as never); hub.add('vicky-1', false, other as never);
    hub.job('job-1', 'hem-1');
    expect(staff.out).toContain('event: job.changed');
    expect(owner.out).toContain('"jobId":"job-1"');
    expect(other.out).toBe('');
    hub.close();
    expect(hub.size).toBe(0);
  });

  it('tells the designer about a new job and marks notifications read', async () => {
    const j = await newJob('Notify me');
    const res = (await hem.get('/notifications')).json();
    expect(res.notifications.some((n: NotificationDTO) => n.jobId === j.id && n.type === 'assigned')).toBe(true);
    expect(res.unread).toBeGreaterThan(0);
    expect((await hem.post('/notifications/read', {})).json().unread).toBe(0);
  });

  it('warns once when a deadline is under an hour away', async () => {
    const j = await newJob('Due soon', { dueAt: new Date(Date.now() + 30 * 60_000).toISOString(), dueInHours: undefined });
    await ctx.app.scheduler.tick();
    await ctx.app.scheduler.tick();
    const due = await ctx.db.notification.findMany({ where: { jobId: j.id, type: 'due_soon' } });
    const hemId = await id('hem@360bc.local');
    expect(due.filter((n) => n.userId === hemId)).toHaveLength(1);
  });
});
