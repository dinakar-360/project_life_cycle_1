import type { JobDTO } from '@cycle360/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
let admin: Awaited<ReturnType<typeof signIn>>;
let sa: Awaited<ReturnType<typeof signIn>>;
let hem: Awaited<ReturnType<typeof signIn>>;
let vicky: Awaited<ReturnType<typeof signIn>>;

beforeAll(async () => {
  ctx = await setup();
  [admin, sa, hem, vicky] = await Promise.all(['dinakar', 'head', 'hem', 'vicky'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
});
afterAll(async () => teardown(ctx));

const jobs = async (c: typeof admin) => (await c.get('/jobs')).json().jobs as JobDTO[];

async function newJobForHem(extra: object = {}) {
  const types = (await admin.get('/job-types')).json().jobTypes;
  const hemId = (await ctx.db.user.findUniqueOrThrow({ where: { email: 'hem@360bc.local' } })).id;
  const res = await admin.post('/jobs', { clientName: 'Test client', title: 'Launch poster', jobTypeId: types[0].id, assigneeId: hemId, dueInHours: 6, ...extra });
  expect(res.statusCode).toBe(200);
  return res.json().job as JobDTO;
}

describe('who sees which jobs', () => {
  it('shows staff every job and members only their own', async () => {
    const all = await jobs(admin);
    const mine = await jobs(hem);
    expect(all.length).toBeGreaterThan(mine.length);
    expect(mine.every((j) => j.assigneeName === 'Hem')).toBe(true);
  });

  it('refuses a member opening someone else’s job', async () => {
    const other = (await jobs(admin)).find((j) => j.assigneeName !== 'Hem')!;
    expect((await hem.get(`/jobs/${other.id}`)).statusCode).toBe(403);
  });

  it('stops members assigning jobs', async () => {
    const res = await hem.post('/jobs', { clientName: 'X', title: 'Y', jobTypeId: crypto.randomUUID(), assigneeId: crypto.randomUUID(), dueInHours: 2 });
    expect(res.statusCode).toBe(403);
  });
});

describe('the full life cycle', () => {
  it('assigns, works, reviews, sends back, re-submits, approves and closes a job', async () => {
    let job = await newJobForHem();
    expect(job).toMatchObject({ stage: 'assigned', round: 1, client: { name: 'Test client' } });
    expect(new Date(job.dueAt).getTime()).toBeGreaterThan(Date.now());

    const step = async (who: typeof admin, path: string, body: object = {}) => {
      const res = await who.post(`/jobs/${job.id}/${path}`, { rowVersion: job.rowVersion, ...body });
      expect(res.statusCode, res.body).toBe(200);
      job = res.json().job;
      return job;
    };

    expect((await vicky.post(`/jobs/${job.id}/start`, { rowVersion: job.rowVersion })).statusCode).toBe(403);
    await step(hem, 'start');
    expect(job.stage).toBe('in_progress');
    await step(hem, 'versions', { note: 'First layout' });
    expect(job).toMatchObject({ stage: 'admin_review', versions: [{ n: 1, note: 'First layout' }] });

    // A note is required to send back.
    expect((await admin.post(`/jobs/${job.id}/request-changes`, { rowVersion: job.rowVersion })).statusCode).toBe(400);
    await step(admin, 'request-changes', { note: 'Bigger logo', reasons: ['Logo lock-up'] });
    expect(job).toMatchObject({ stage: 'changes', round: 2 });

    await step(hem, 'versions', { note: 'Logo enlarged' });
    await step(admin, 'approve');
    expect(job.stage).toBe('superadmin_review');
    expect((await admin.post(`/jobs/${job.id}/approve`, { rowVersion: job.rowVersion })).statusCode).toBe(403);
    await step(sa, 'approve');
    expect(job.stage).toBe('with_client');
    await step(admin, 'client-reply', { decision: 'approved' });
    expect(job.stage).toBe('approved');
    expect(job.clientApprovedAt).not.toBeNull();

    expect(job.reviews.map((r) => `${r.step}:${r.decision}`)).toEqual(['admin:changes', 'admin:approved', 'super_admin:approved', 'client:approved']);
    expect(job.reviews[3]).toMatchObject({ by: 'Test client', recordedBy: 'Dinakar' });
    expect(job.events[0].text).toMatch(/Test client approved v2/);
  });

  it('counts only one of two simultaneous approvals', async () => {
    const job = (await jobs(admin)).find((j) => j.stage === 'admin_review')!;
    const [a, b] = await Promise.all([
      admin.post(`/jobs/${job.id}/approve`, { rowVersion: job.rowVersion }),
      sa.post(`/jobs/${job.id}/approve`, { rowVersion: job.rowVersion }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(await ctx.db.review.count({ where: { jobId: job.id, decision: 'approved', createdAt: { gt: new Date(Date.now() - 60_000) } } })).toBe(1);
  });

  it('records client changes as a new round and needs the feedback text', async () => {
    const job = (await jobs(admin)).find((j) => j.stage === 'with_client')!;
    expect((await admin.post(`/jobs/${job.id}/client-reply`, { rowVersion: job.rowVersion, decision: 'changes' })).statusCode).toBe(400);
    const res = await admin.post(`/jobs/${job.id}/client-reply`, { rowVersion: job.rowVersion, decision: 'changes', note: 'New phone number' });
    expect(res.json().job).toMatchObject({ stage: 'changes', round: job.round + 1 });
  });

  it('skips Super Admin for clients where Admin approval is enough', async () => {
    let job = await newJobForHem({ clientName: 'Quick adapts client' });
    const client = (await admin.get('/clients')).json().clients.find((c: { name: string }) => c.name === 'Quick adapts client');
    expect((await admin.patch(`/clients/${client.id}`, { adminApprovalEnough: true })).statusCode).toBe(200);
    job = (await hem.post(`/jobs/${job.id}/versions`, { rowVersion: job.rowVersion, note: 'v1' })).json().job;
    job = (await admin.post(`/jobs/${job.id}/approve`, { rowVersion: job.rowVersion })).json().job;
    expect(job.stage).toBe('with_client');
  });

  it('cancels with a reason and only the Super Admin can reopen', async () => {
    let job = await newJobForHem();
    expect((await admin.post(`/jobs/${job.id}/cancel`, { rowVersion: job.rowVersion })).statusCode).toBe(400);
    job = (await admin.post(`/jobs/${job.id}/cancel`, { rowVersion: job.rowVersion, reason: 'Client dropped it' })).json().job;
    expect(job).toMatchObject({ stage: 'cancelled', cancelReason: 'Client dropped it' });
    expect((await admin.post(`/jobs/${job.id}/reopen`, { rowVersion: job.rowVersion })).statusCode).toBe(403);
    job = (await sa.post(`/jobs/${job.id}/reopen`, { rowVersion: job.rowVersion })).json().job;
    expect(job.stage).toBe('assigned');
  });

  it('reassigns a job and logs it', async () => {
    const job = await newJobForHem();
    const vickyId = (await ctx.db.user.findUniqueOrThrow({ where: { email: 'vicky@360bc.local' } })).id;
    const res = await admin.patch(`/jobs/${job.id}`, { rowVersion: job.rowVersion, assigneeId: vickyId });
    expect(res.json().job).toMatchObject({ assigneeName: 'Vicky' });
    const texts = res.json().job.events.map((e: { text: string }) => e.text);
    expect(texts.some((t: string) => /reassigned the job from Hem to Vicky/.test(t))).toBe(true);
    expect(texts[0]).toMatch(/^Folder moved to .*\/Vicky\//);
    expect((await hem.get(`/jobs/${job.id}`)).statusCode).toBe(403);
  });

  it('rejects bad ids and unknown fields', async () => {
    expect((await admin.get('/jobs/not-a-uuid')).statusCode).toBe(400);
    expect((await admin.get(`/jobs/${crypto.randomUUID()}`)).statusCode).toBe(404);
    const job = await newJobForHem();
    expect((await admin.patch(`/jobs/${job.id}`, { rowVersion: job.rowVersion, stage: 'approved' })).statusCode).toBe(400);
  });
});
