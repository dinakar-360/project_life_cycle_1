// Base data for every install (job types, studio settings), plus demo data for development only.
import { IST_OFFSET_MS } from '@cycle360/shared';
import { hashPassword } from './auth.ts';
import type { Db } from './db.ts';

/** Development-only password for the demo accounts below. Never used in production. */
export const DEMO_PASSWORD = 'Cycle360-demo-2026';

const JOB_TYPES: [string, string, number][] = [
  ['Hoarding', 'HRD', 6], ['Adapt', 'ADP', 2], ['Brochure', 'BRO', 16], ['KV', 'KV', 8], ['Carousel', 'CAR', 4],
  ['Web banner', 'WEB', 3], ['Newspaper AD', 'AD', 4], ['Lamp post', 'LMP', 3], ['Flyer', 'FLY', 4], ['Logo', 'LOGO', 12],
  ['Retouch', 'RET', 2], ['Social post', 'SM', 2], ['Packaging', 'PKG', 16], ['Video', 'VID', 12],
];

export async function seedBase(db: Db) {
  await db.studioSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  for (const [name, code, defaultHours] of JOB_TYPES) {
    await db.jobType.upsert({ where: { name }, update: {}, create: { name, code, defaultHours } });
  }
}

/** India-time wall clock, `days` from today. */
function ist(days: number, h: number, m = 0) {
  const now = new Date(Date.now() + IST_OFFSET_MS);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, h, m) - IST_OFFSET_MS);
}
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

export async function seedDemo(db: Db) {
  if (await db.user.count()) return; // only into an empty database
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const people: [string, string, 'super_admin' | 'admin' | 'member', string][] = [
    ['sa', 'Studio head', 'super_admin', 'Super Admin'], ['dinakar', 'Dinakar', 'admin', 'Admin'],
    ['hem', 'Hem', 'member', 'Designer'], ['jayaprakash', 'Jayaprakash', 'member', 'Designer'], ['vicky', 'Vicky', 'member', 'Designer'],
    ['david', 'David', 'member', 'Designer'], ['jayan', 'Jayan', 'member', 'Designer'], ['prem', 'Prem', 'member', 'Designer'],
    ['nitheesh', 'Nitheesh', 'member', 'Designer'], ['dhivakar', 'Dhivakar', 'member', 'Designer'],
    ['lokesh', 'Lokesh', 'member', 'Retoucher'], ['ram', 'Ram', 'member', 'Video editor'],
  ];
  const U: Record<string, string> = {};
  for (const [key, name, role, title] of people) {
    const email = key === 'sa' ? 'head@360bc.local' : `${key}@360bc.local`;
    U[key] = (await db.user.create({ data: { name, email, role, title, passwordHash } })).id;
  }
  const types = Object.fromEntries((await db.jobType.findMany()).map((t) => [t.code, t.id]));
  const clients: Record<string, string> = {};
  const clientId = async (name: string) =>
    (clients[name] ??= (await db.client.create({ data: { name, folderName: name.replace(/[^\p{L}\p{N}]+/gu, '-') } })).id);

  type Seed = {
    client: string; title: string; code: string; who: string; stage: 'assigned' | 'in_progress' | 'admin_review' | 'superadmin_review' | 'with_client' | 'changes' | 'approved' | 'cancelled';
    due: Date; priority?: 'normal' | 'high' | 'rush'; versions?: number; round?: number; progress?: number; sent?: number; change?: { step: 'admin' | 'super_admin' | 'client'; note: string };
  };
  const jobs: Seed[] = [
    { client: 'Challani', title: 'Avadi expo AD', code: 'AD', who: 'jayaprakash', stage: 'admin_review', priority: 'rush', due: ist(0, 14), versions: 2, round: 2, sent: 0.5, change: { step: 'admin', note: 'Dates hard to read at print size' } },
    { client: 'RLD', title: 'Aura hoardings, new set (5)', code: 'HRD', who: 'hem', stage: 'admin_review', due: ist(0, 18), versions: 1, sent: 2 },
    { client: 'G Square', title: 'Vriksha brochure', code: 'BRO', who: 'jayan', stage: 'superadmin_review', due: ist(1, 18), versions: 1, sent: 3 },
    { client: 'Solitaire', title: 'Hoarding adapts, round 2', code: 'ADP', who: 'prem', stage: 'admin_review', due: ist(0, 19), versions: 2, round: 2, sent: 1, change: { step: 'client', note: 'Use the new phone number' } },
    { client: 'Sikkie', title: 'Web banners', code: 'WEB', who: 'hem', stage: 'admin_review', due: ist(0, 17), versions: 1, sent: 0.7 },
    { client: 'Gsquare', title: 'Seven hills AD', code: 'AD', who: 'vicky', stage: 'superadmin_review', due: ist(1, 12), versions: 1, sent: 4 },
    { client: 'RLD', title: 'Digital zone flyer', code: 'FLY', who: 'hem', stage: 'changes', due: ist(0, 15), versions: 1, round: 2, sent: 3, change: { step: 'admin', note: 'Make the QR bigger, at least 30 mm. Fix the address line on the back.' } },
    { client: 'GT', title: 'Shareathon post', code: 'SM', who: 'hem', stage: 'assigned', due: ist(1, 18) },
    { client: 'Smartflow', title: 'Package design', code: 'PKG', who: 'jayaprakash', stage: 'assigned', due: ist(7, 18) },
    { client: 'Gsquare', title: '1 new project logo', code: 'LOGO', who: 'vicky', stage: 'assigned', due: ist(2, 18) },
    { client: 'Mishri', title: 'Checker board for selfie', code: 'KV', who: 'lokesh', stage: 'assigned', due: ist(1, 18) },
    { client: 'Challani', title: 'Arch', code: 'HRD', who: 'jayaprakash', stage: 'assigned', due: ist(2, 18) },
    { client: 'Challani', title: 'Centre median', code: 'LMP', who: 'jayaprakash', stage: 'assigned', due: ist(2, 18) },
    { client: '360 QR', title: 'One creative, generic', code: 'SM', who: 'david', stage: 'assigned', due: ist(1, 18) },
    { client: 'Rajparis', title: 'Launch reel', code: 'VID', who: 'ram', stage: 'assigned', due: ist(3, 18) },
    { client: 'GT', title: 'Sharathon KV, 2 options', code: 'KV', who: 'david', stage: 'in_progress', progress: 60, due: ist(1, 14) },
    { client: 'Challani', title: 'Calendar', code: 'BRO', who: 'jayaprakash', stage: 'in_progress', progress: 30, due: ist(3, 18) },
    { client: 'Sikke and MMM', title: 'Product photo retouch', code: 'RET', who: 'lokesh', stage: 'in_progress', progress: 38, due: ist(1, 18) },
    { client: 'RLD', title: 'New set of hoardings', code: 'HRD', who: 'david', stage: 'in_progress', progress: 20, due: ist(2, 18) },
    { client: 'Challani', title: 'SM posters', code: 'SM', who: 'jayan', stage: 'in_progress', progress: 50, due: ist(0, 19) },
    { client: 'Pressana infra', title: 'Walkthrough video', code: 'VID', who: 'ram', stage: 'in_progress', progress: 45, due: ist(2, 18) },
    { client: '360BC', title: 'Company profile', code: 'BRO', who: 'lokesh', stage: 'in_progress', progress: 70, due: ist(2, 18) },
    { client: 'Gsquare', title: 'Mumbai creative adapts', code: 'ADP', who: 'prem', stage: 'with_client', due: ist(0, 18), versions: 1, sent: 20 },
    { client: 'Sidharth', title: 'Solitaire office branding', code: 'KV', who: 'vicky', stage: 'with_client', due: ist(1, 18), versions: 1, sent: 26 },
    { client: 'GT', title: 'Carousel', code: 'CAR', who: 'vicky', stage: 'with_client', due: ist(1, 18), versions: 1, sent: 27 },
    { client: 'Skydrem', title: 'Promo video', code: 'VID', who: 'ram', stage: 'with_client', due: ist(1, 18), versions: 1, sent: 48 },
    { client: 'Solitaire', title: 'Hoarding adapts', code: 'ADP', who: 'nitheesh', stage: 'changes', priority: 'rush', due: ist(0, 18), versions: 1, round: 2, sent: 3, change: { step: 'client', note: 'Use the new phone number and move the logo to the top right.' } },
    { client: 'Challani', title: 'Festive post', code: 'SM', who: 'dhivakar', stage: 'approved', due: ist(-1, 18), versions: 1, sent: 30 },
    { client: 'RLD', title: 'Brochure reprint', code: 'BRO', who: 'nitheesh', stage: 'cancelled', due: ist(-1, 18) },
  ];

  for (const s of jobs) {
    const created = hoursAgo(24 + Math.random() * 6);
    const job = await db.job.create({
      data: {
        clientId: await clientId(s.client), jobTypeId: types[s.code], title: s.title, assigneeId: U[s.who], assignedById: U.dinakar,
        stage: s.stage, priority: s.priority ?? 'normal', dueAt: s.due, round: s.round ?? 1, progress: s.progress ?? null,
        createdAt: created, startedAt: s.stage === 'assigned' ? null : hoursAgo(20),
        clientApprovedAt: s.stage === 'approved' ? hoursAgo(20) : null,
        cancelledAt: s.stage === 'cancelled' ? hoursAgo(10) : null, cancelReason: s.stage === 'cancelled' ? 'Cancelled by client' : null,
        stageBeforeCancel: s.stage === 'cancelled' ? 'assigned' : null,
      },
    });
    const ev = (message: string, tone: string, at: Date, actor = U.dinakar) =>
      db.jobEvent.create({ data: { jobId: job.id, actorId: actor, type: 'seed', message, tone, createdAt: at } });
    await ev(`Dinakar assigned the job to ${s.who[0].toUpperCase()}${s.who.slice(1)}${s.priority === 'rush' ? ', marked Rush' : ''}`, 'neutral', created);

    const n = s.versions ?? 0;
    let vId: string | undefined;
    for (let i = 1; i <= n; i++) {
      const at = hoursAgo((s.sent ?? 1) + (n - i) * 3);
      vId = (await db.version.create({ data: { jobId: job.id, number: i, round: i, note: i === 1 ? 'First version' : 'Changes applied', uploadedById: U[s.who], uploadedAt: at } })).id;
      await ev(`${s.who[0].toUpperCase()}${s.who.slice(1)} sent v${i} for Admin review`, 'review', at, U[s.who]);
      if (i < n && s.change) {
        await db.review.create({ data: { jobId: job.id, versionId: vId, step: s.change.step, decision: 'changes', note: s.change.note, decidedById: s.change.step === 'client' ? null : U.dinakar, recordedById: s.change.step === 'client' ? U.dinakar : null, createdAt: hoursAgo((s.sent ?? 1) + 1) } });
        await ev(`Dinakar requested changes on v${i}: ${s.change.note}`, 'changes', hoursAgo((s.sent ?? 1) + 1));
      }
    }
    const approve = (step: 'admin' | 'super_admin' | 'client', by: string | null, h: number) =>
      db.review.create({ data: { jobId: job.id, versionId: vId, step, decision: 'approved', decidedById: step === 'client' ? null : by, recordedById: step === 'client' ? U.dinakar : null, createdAt: hoursAgo(h) } });
    if (['superadmin_review', 'with_client', 'approved'].includes(s.stage)) {
      await approve('admin', U.dinakar, (s.sent ?? 1) - 0.2);
      await ev('Dinakar approved v1; sent to Super Admin', 'review', hoursAgo((s.sent ?? 1) - 0.2));
    }
    if (['with_client', 'approved'].includes(s.stage)) {
      await approve('super_admin', U.sa, (s.sent ?? 1) - 0.5);
      await ev('Studio head approved v1; ready to send to the client', 'client', hoursAgo((s.sent ?? 1) - 0.5), U.sa);
    }
    if (s.stage === 'approved') {
      await approve('client', null, 20);
      await ev(`Dinakar recorded: ${s.client} approved v1`, 'approved', hoursAgo(20));
    }
    if (s.stage === 'changes' && s.change) {
      await db.review.create({ data: { jobId: job.id, versionId: vId, step: s.change.step, decision: 'changes', note: s.change.note, decidedById: s.change.step === 'client' ? null : U.dinakar, recordedById: s.change.step === 'client' ? U.dinakar : null, createdAt: hoursAgo(1.5) } });
      await ev(s.change.step === 'client' ? `Dinakar recorded ${s.client}’s changes: ${s.change.note}` : `Dinakar requested changes on v1: ${s.change.note}`, 'changes', hoursAgo(1.5));
    }
  }
}

