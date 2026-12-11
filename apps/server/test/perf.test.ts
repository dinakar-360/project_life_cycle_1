// Phase 7 speed check: a year of studio work in the test database, then the main screens' API calls
// are timed. Slow (about a minute), so it only runs when asked:  PERF=1 PERF_OUT=perf.md npx vitest run test/perf.test.ts
import { previousMonthKey } from '@cycle360/shared';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Prisma } from '../src/generated/prisma/client.ts';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

const DAY = 86_400_000;
const JOBS = 4000; // ~15 creatives a working day for a year
const LIMIT_MS = 1000;

let ctx: Ctx;

async function seedYear(db: Ctx['db']) {
  const admin = await db.user.findUniqueOrThrow({ where: { email: 'dinakar@360bc.local' } });
  const sa = await db.user.findUniqueOrThrow({ where: { email: 'head@360bc.local' } });
  const types = await db.jobType.findMany();
  const members = await db.user.findMany({ where: { role: 'member' } });
  const extra = Array.from({ length: 16 }, (_, i) => ({
    id: randomUUID(), email: `perf${i}@360bc.local`, name: `Perf Person ${i}`, role: 'member' as const, title: 'Designer', passwordHash: 'x',
  }));
  await db.user.createMany({ data: extra });
  const people = [...members.map((m) => m.id), ...extra.map((e) => e.id)];
  const clients = Array.from({ length: 12 }, (_, i) => ({ id: randomUUID(), name: `Perf Client ${i}`, folderName: `Perf-Client-${i}` }));
  await db.client.createMany({ data: clients });

  const now = Date.now();
  const jobs: Prisma.JobCreateManyInput[] = [], versions: Prisma.VersionCreateManyInput[] = [];
  const reviews: Prisma.ReviewCreateManyInput[] = [], times: Prisma.TimeEntryCreateManyInput[] = [];
  for (let i = 0; i < JOBS; i++) {
    const created = new Date(now - Math.floor((i / JOBS) * 365) * DAY - (i % 9) * 3_600_000);
    const open = i >= JOBS - 120; // the newest 120 are still in progress
    const stage = open ? (['assigned', 'in_progress', 'admin_review', 'superadmin_review', 'changes', 'with_client'] as const)[i % 6] : 'approved';
    const id = randomUUID();
    const who = people[i % people.length];
    jobs.push({
      id, clientId: clients[i % clients.length].id, jobTypeId: types[i % types.length].id, title: `Perf job ${i}`,
      assigneeId: who, assignedById: admin.id, stage, dueAt: new Date(created.getTime() + 2 * DAY), round: 1 + (i % 3 === 0 ? 1 : 0),
      createdAt: created, startedAt: created, firstSubmittedAt: open ? null : new Date(created.getTime() + 8 * 3_600_000),
      clientApprovedAt: open ? null : new Date(created.getTime() + DAY), folderPath: `perf/${i}`,
      updatedAt: open ? new Date(now) : new Date(created.getTime() + DAY),
    });
    const rounds = i % 3 === 0 ? 2 : 1;
    for (let r = 1; r <= rounds; r++) {
      const vid = randomUUID();
      const at = new Date(created.getTime() + r * 6 * 3_600_000);
      versions.push({ id: vid, jobId: id, number: r, round: r, uploadedById: who, uploadedAt: at, note: 'v' });
      if (!open || r < rounds) {
        reviews.push({ id: randomUUID(), jobId: id, versionId: vid, step: 'admin' as const, decision: r < rounds ? 'changes' as const : 'approved' as const, reasons: r < rounds ? ['Colours'] : [], decidedById: admin.id, createdAt: at });
        if (r === rounds) reviews.push({ id: randomUUID(), jobId: id, versionId: vid, step: 'super_admin' as const, decision: 'approved' as const, decidedById: sa.id, createdAt: at });
      }
    }
    times.push({ id: randomUUID(), jobId: id, userId: who, startedAt: created, endedAt: new Date(created.getTime() + 95 * 60_000), source: 'timer' });
    times.push({ id: randomUUID(), jobId: id, userId: who, startedAt: new Date(created.getTime() + 3 * 3_600_000), endedAt: new Date(created.getTime() + 4 * 3_600_000), source: 'timer' });
  }
  const chunks = <T,>(a: T[]) => Array.from({ length: Math.ceil(a.length / 1000) }, (_, k) => a.slice(k * 1000, k * 1000 + 1000));
  for (const c of chunks(jobs)) await db.job.createMany({ data: c });
  for (const c of chunks(versions)) await db.version.createMany({ data: c });
  for (const c of chunks(reviews)) await db.review.createMany({ data: c });
  for (const c of chunks(times)) await db.timeEntry.createMany({ data: c });
  return { jobs: jobs.length, versions: versions.length, reviews: reviews.length, times: times.length, people: people.length };
}

beforeAll(async () => { ctx = await setup(); }, 120_000);
afterAll(async () => teardown(ctx));

describe.skipIf(!process.env.PERF)('speed with a year of data (Phase 7)', () => {
  it('main screens answer within 1 second', async () => {
    const counts = await seedYear(ctx.db);
    await ctx.db.$executeRawUnsafe('ANALYZE');
    const [admin, sa, hem] = await Promise.all(['dinakar', 'head', 'hem'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
    const month = previousMonthKey();
    const calls: [string, typeof admin, string][] = [
      ['Job board (Admin)', admin, '/jobs'],
      ['Approvals queue', admin, '/jobs?stage=admin_review'],
      ['Job search', admin, '/jobs?q=perf%20job%2039'],
      ['My jobs (designer)', hem, '/jobs'],
      ['Studio stats', sa, '/stats/studio'],
      ['My stats (designer)', hem, '/stats/me'],
      ['Reports (staff)', admin, `/reports?month=${month}`],
      ['Reports (designer)', hem, `/reports?month=${month}`],
      ['Time log', hem, '/time'],
      ['Clients', admin, '/clients'],
      ['Team', admin, '/users'],
      ['Notifications', admin, '/notifications'],
      ['System', sa, '/system'],
    ];
    // Every open job is on the board, however much history there is.
    const board = (await admin.get('/jobs')).json().jobs as { title: string; stage: string }[];
    const openOnBoard = board.filter((j) => j.title.startsWith('Perf job') && !['approved', 'cancelled'].includes(j.stage)).length;
    expect(openOnBoard).toBe(120);
    const rows: string[] = [];
    let worst = 0;
    for (const [label, who, url] of calls) {
      const ms: number[] = [];
      for (let k = 0; k < 3; k++) {
        const t = performance.now();
        const r = await who.get(url);
        ms.push(performance.now() - t);
        expect(r.statusCode, `${label} ${url}`).toBe(200);
      }
      const median = ms.sort((a, b) => a - b)[1];
      worst = Math.max(worst, median);
      rows.push(`| ${label} | \`${url.split('?')[0]}\` | ${Math.round(median)} ms |`);
    }
    const table = (`\nData: ${JSON.stringify(counts)}\n| Screen | Call | Median of 3 |\n|---|---|---|\n${rows.join("\n")}\n`);
    if (process.env.PERF_OUT) writeFileSync(process.env.PERF_OUT, table);
    else console.log(table);
    expect(worst).toBeLessThan(LIMIT_MS);
  }, 300_000);
});
