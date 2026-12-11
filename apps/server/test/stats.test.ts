import type { JobDTO, PersonStatsDTO, StudioStatsDTO } from '@cycle360/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
let admin: Awaited<ReturnType<typeof signIn>>;
let sa: Awaited<ReturnType<typeof signIn>>;
let hem: Awaited<ReturnType<typeof signIn>>;
const id = async (email: string) => (await ctx.db.user.findUniqueOrThrow({ where: { email } })).id;

beforeAll(async () => {
  ctx = await setup();
  [admin, sa, hem] = await Promise.all(['dinakar', 'head', 'hem'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
});
afterAll(async () => teardown(ctx));

const studio = async (q = 'period=month') => (await admin.get(`/stats/studio?${q}`)).json() as StudioStatsDTO;

/** Takes a new job for Hem all the way to client approval. `changes` adds one round before the client approves. */
async function deliver(title: string, changes?: 'admin' | 'client_new_request' | 'client') {
  const types = (await admin.get('/job-types')).json().jobTypes;
  let j = (await admin.post('/jobs', { clientName: 'Stats Client', title, jobTypeId: types[0].id, assigneeId: await id('hem@360bc.local'), dueInHours: 40 })).json().job as JobDTO;
  const send = async () => { j = (await hem.post(`/jobs/${j.id}/versions`, { rowVersion: j.rowVersion, note: 'v' })).json().job; };
  j = (await hem.post(`/jobs/${j.id}/start`, { rowVersion: j.rowVersion })).json().job;
  await send();
  if (changes === 'admin') {
    j = (await admin.post(`/jobs/${j.id}/request-changes`, { rowVersion: j.rowVersion, note: 'Fix the logo', reasons: ['Logo lock-up'] })).json().job;
    await send();
  }
  j = (await admin.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
  if (j.stage === 'superadmin_review') j = (await sa.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
  if (changes === 'client' || changes === 'client_new_request') {
    j = (await admin.post(`/jobs/${j.id}/client-reply`, { rowVersion: j.rowVersion, decision: 'changes', note: 'Add a second size', newRequest: changes === 'client_new_request' })).json().job;
    await send();
    j = (await admin.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
    if (j.stage === 'superadmin_review') j = (await sa.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
  }
  j = (await admin.post(`/jobs/${j.id}/client-reply`, { rowVersion: j.rowVersion, decision: 'approved' })).json().job;
  expect(j.stage).toBe('approved');
  return j;
}

describe('stats', () => {
  it('keeps studio stats to staff, and each person to their own figures', async () => {
    expect((await hem.get('/stats/studio')).statusCode).toBe(403);
    expect((await hem.get(`/stats/people/${await id('vicky@360bc.local')}`)).statusCode).toBe(403);
    expect((await hem.get(`/stats/people/${await id('hem@360bc.local')}`)).statusCode).toBe(200);
    expect((await hem.get('/stats/me')).statusCode).toBe(200);
    expect((await admin.get(`/stats/people/${await id('vicky@360bc.local')}`)).statusCode).toBe(200);
    expect((await admin.get('/stats/studio?period=fortnight')).statusCode).toBe(400);
  });

  it('counts deliveries, turnaround and per-client correction rounds', async () => {
    const before = await studio();
    const meBefore = (await hem.get('/stats/me')).json() as PersonStatsDTO;
    const j = await deliver('New request only', 'client_new_request');
    expect(j.reviews.find((r) => r.decision === 'changes')?.newRequest).toBe(true);
    await deliver('Admin fix', 'admin');

    const after = await studio();
    expect(after.status.delivered).toBe(before.status.delivered + 2);
    expect(after.trend.reduce((a, b) => a + b.n, 0)).toBeGreaterThanOrEqual(2);
    expect(after.turnaround?.jobs).toBe(after.status.delivered);
    // The client's new request doesn't count; the Admin's fix does: 1 round over 2 jobs.
    expect(after.clients.find((c) => c.name === 'Stats Client')).toMatchObject({ delivered: 2, created: 2, avgRounds: 0.5 });
    const hemRow = after.people.find((p) => p.name === 'Hem')!;
    expect(hemRow.delivered).toBe(before.people.find((p) => p.name === 'Hem')!.delivered + 2);

    const meAfter = (await hem.get('/stats/me')).json() as PersonStatsDTO;
    expect(meAfter.rating.jobs).toBe(meBefore.rating.jobs + 2);
    expect(meAfter.deliveredMonth).toBe(meBefore.deliveredMonth + 2);
    expect(meAfter.reasons.find((r) => r.label === 'Logo lock-up')?.n).toBeGreaterThanOrEqual(1);
    expect(meAfter.trend).toHaveLength(6);
    expect(meAfter.week.map((d) => d.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  });

  it('filters by client and by employee', async () => {
    const client = (await studio()).clients.find((c) => c.name === 'Stats Client')!;
    const byClient = await studio(`period=month&client=${client.id}`);
    expect(byClient.status.delivered).toBe(2);
    expect(byClient.clients).toHaveLength(1);
    const vicky = await studio(`period=year&user=${await id('vicky@360bc.local')}`);
    expect(vicky.people.map((p) => p.name)).toEqual(['Vicky']);
  });
});
