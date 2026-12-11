import { monthKeyOf, type ClientDTO, type JobDTO, type ReportCardDTO, type ReportDTO } from '@cycle360/shared';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
let admin: Awaited<ReturnType<typeof signIn>>;
let sa: Awaited<ReturnType<typeof signIn>>;
let hem: Awaited<ReturnType<typeof signIn>>;
let vicky: Awaited<ReturnType<typeof signIn>>;
const month = monthKeyOf(new Date());
const CLIENT = 'Report Client';

beforeAll(async () => {
  ctx = await setup();
  [admin, sa, hem, vicky] = await Promise.all(['dinakar', 'head', 'hem', 'vicky'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
});
afterAll(async () => teardown(ctx));

async function deliver(title: string) {
  const types = (await admin.get('/job-types')).json().jobTypes;
  const hemId = (await ctx.db.user.findUniqueOrThrow({ where: { email: 'hem@360bc.local' } })).id;
  let j = (await admin.post('/jobs', { clientName: CLIENT, title, jobTypeId: types[0].id, assigneeId: hemId, dueInHours: 40 })).json().job as JobDTO;
  j = (await hem.post(`/jobs/${j.id}/start`, { rowVersion: j.rowVersion })).json().job;
  j = (await hem.post(`/jobs/${j.id}/versions`, { rowVersion: j.rowVersion, note: `Note for ${title}` })).json().job;
  j = (await admin.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
  if (j.stage === 'superadmin_review') j = (await sa.post(`/jobs/${j.id}/approve`, { rowVersion: j.rowVersion })).json().job;
  j = (await admin.post(`/jobs/${j.id}/client-reply`, { rowVersion: j.rowVersion, decision: 'approved' })).json().job;
  expect(j.stage).toBe('approved');
  return j;
}

describe('clients', () => {
  it('saves brand colours, contacts and a PNG/JPG logo; refuses other files', async () => {
    await deliver('Brand check');
    const c = ((await admin.get('/clients')).json().clients as ClientDTO[]).find((x) => x.name === CLIENT)!;
    expect(c.jobsThisMonth).toBeGreaterThan(0);
    expect((await admin.patch(`/clients/${c.id}`, { brandPrimary: 'red' })).statusCode).toBe(400);
    const res = await admin.patch(`/clients/${c.id}`, { brandPrimary: '#E2481F', brandSecondary: '#FFB347', contacts: [{ name: 'Priya', phone: '+91 98400 00000', email: 'priya@example.com' }] });
    expect(res.statusCode).toBe(200);
    expect(res.json().client.contacts).toHaveLength(1);

    expect((await admin.raw(`/clients/${c.id}/logo`, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).statusCode).toBe(415);
    expect((await hem.raw(`/clients/${c.id}/logo`, Buffer.from('x'))).statusCode).toBe(403);
    const png = await sharp({ create: { width: 2400, height: 800, channels: 4, background: '#e2481f' } }).png().toBuffer();
    const up = await admin.raw(`/clients/${c.id}/logo`, png);
    expect(up.statusCode).toBe(200);
    expect(up.json().client.logoUrl).toContain('/logo?v=');
    const logo = await hem.get(`/clients/${c.id}/logo`);
    expect(logo.headers['content-type']).toBe('image/png');
    expect((await sharp(logo.rawPayload).metadata()).width).toBe(1000);
  });
});

describe('reports', () => {
  it('runs draft → Admin → Super Admin → approved (files on the NAS) → sent', async () => {
    await deliver('Second creative');
    const list = (await hem.get(`/reports?month=${month}`)).json().reports as ReportCardDTO[];
    const card = list.find((c) => c.client.name === CLIENT)!;
    expect(card.creatives).toBe(2);
    expect(card.report).toBeNull();
    expect((await admin.post('/reports', { clientId: card.client.id, month })).statusCode).toBe(403);
    expect((await vicky.post('/reports', { clientId: card.client.id, month })).statusCode).toBe(400); // no creatives of her own

    let r = (await hem.post('/reports', { clientId: card.client.id, month })).json().report as ReportDTO;
    expect(r.stage).toBe('draft');
    expect(r.items).toHaveLength(2);
    expect(r.items[0].note).toBe('Note for Brand check');
    expect((await vicky.get(`/reports/${r.id}`)).statusCode).toBe(403);

    // Edit: drop one creative, reword the other, add a covering line.
    const items = [{ jobId: r.items[1].jobId, note: 'Reworded', include: true }, { jobId: r.items[0].jobId, note: '', include: false }];
    r = (await hem.patch(`/reports/${r.id}`, { rowVersion: r.rowVersion, summary: 'A good month.', items })).json().report;
    expect(r.items.map((i) => [i.note, i.include])).toEqual([['Reworded', true], ['', false]]);
    expect((await hem.patch(`/reports/${r.id}`, { rowVersion: 0, summary: 'stale' })).statusCode).toBe(409);

    const preview = await hem.get(`/reports/${r.id}/preview.pdf`);
    expect(preview.headers['content-type']).toBe('application/pdf');
    expect(preview.rawPayload.subarray(0, 4).toString()).toBe('%PDF');

    r = (await hem.post(`/reports/${r.id}/submit`, { rowVersion: r.rowVersion })).json().report;
    expect(r.stage).toBe('admin_review');
    expect((await hem.patch(`/reports/${r.id}`, { rowVersion: r.rowVersion, summary: 'x' })).statusCode).toBe(409);

    // Admin asks for changes → back to draft, round 2.
    r = (await admin.post(`/reports/${r.id}/request-changes`, { rowVersion: r.rowVersion, note: 'Add the poster back' })).json().report;
    expect([r.stage, r.round]).toEqual(['draft', 2]);
    const note = await ctx.db.notification.findFirst({ where: { type: 'report.changes' }, orderBy: { createdAt: 'desc' } });
    expect(note?.body).toBe('Add the poster back');

    r = (await hem.post(`/reports/${r.id}/submit`, { rowVersion: r.rowVersion })).json().report;
    r = (await admin.post(`/reports/${r.id}/approve`, { rowVersion: r.rowVersion })).json().report;
    expect(r.stage).toBe('superadmin_review');
    expect((await admin.post(`/reports/${r.id}/approve`, { rowVersion: r.rowVersion })).statusCode).toBe(409);
    expect((await admin.post(`/reports/${r.id}/sent`, { rowVersion: r.rowVersion })).statusCode).toBe(409);

    r = (await sa.post(`/reports/${r.id}/approve`, { rowVersion: r.rowVersion })).json().report;
    expect(r.stage).toBe('approved');
    expect(r.hasFiles).toBe(true);
    const row = await ctx.db.report.findUniqueOrThrow({ where: { id: r.id } });
    for (const fid of [row.pdfFileId!, row.pptxFileId!]) {
      const f = await ctx.db.file.findUniqueOrThrow({ where: { id: fid } });
      expect(f.nasPath).toMatch(/\/Report-Client\/Hem\/Report\/Hem-Report-Client-[A-Za-z]+-\d{4}\.(pdf|pptx)$/);
      expect(existsSync(join(ctx.nasRoot, f.nasPath))).toBe(true);
    }
    const pptx = await admin.get(`/reports/${r.id}/files/pptx`);
    expect(pptx.headers['content-disposition']).toContain('attachment');
    expect(pptx.rawPayload.subarray(0, 2).toString()).toBe('PK');

    r = (await admin.post(`/reports/${r.id}/sent`, { rowVersion: r.rowVersion })).json().report;
    expect(r.stage).toBe('sent');
    expect(r.reviews.map((v) => `${v.step}:${v.decision}`)).toEqual(['admin:changes', 'admin:approved', 'super_admin:approved']);

    const staff = (await admin.get(`/reports?month=${month}`)).json().reports as ReportCardDTO[];
    expect(staff.find((c) => c.report?.id === r.id)?.report?.stage).toBe('sent');
  });
});
