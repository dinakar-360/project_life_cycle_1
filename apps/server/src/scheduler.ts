// Runs once a minute: stops timers at the end of the studio day, warns about deadlines,
// sends Admins the 10 AM summary, clears notifications older than 60 days, and every 5 minutes
// runs the server health checks (system.ts).
import { istDayKey, workingMinutesBetween, workWindow, type Stage } from '@cycle360/shared';
import { studioCalendar } from './routes/jobs.ts';
import { autoStopTimers } from './routes/time.ts';
import type { Services } from './services.ts';
import type { SystemChecks } from './system.ts';

const WITH_TEAM: Stage[] = ['assigned', 'in_progress', 'changes', 'admin_review', 'superadmin_review'];
const IN_HANDS: Stage[] = ['assigned', 'in_progress', 'changes'];
const DAY = 86_400_000;

interface Logger { error: (o: object, m: string) => void }

export class Scheduler {
  private timer: NodeJS.Timeout | null = null;
  private lastCleanup = '';
  private lastCheck = 0;
  constructor(private s: Services, private log: Logger, private checks?: SystemChecks) {}

  start() {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), 60_000);
  }

  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  async tick(now = new Date()) {
    try {
      await autoStopTimers(this.s, now);
      await this.deadlines(now);
      await this.dailySummary(now);
      await this.cleanup(now);
      if (this.checks && now.getTime() - this.lastCheck >= 5 * 60_000) { this.lastCheck = now.getTime(); await this.checks.run(now); }
    } catch (err) {
      this.log.error({ err }, 'scheduler tick failed');
    }
  }

  private async deadlines(now: Date) {
    const { db, notifier } = this.s;
    const { hours, overrides } = await studioCalendar(db);
    const admins = await notifier.staff('admin');
    const soon = await db.job.findMany({
      where: { deletedAt: null, stage: { in: IN_HANDS }, dueAt: { gt: now, lte: new Date(now.getTime() + 2 * DAY) } },
      include: { client: true },
    });
    for (const j of soon) {
      if (workingMinutesBetween(now, j.dueAt, hours, overrides) > 60) continue;
      const sent = await db.notification.findFirst({ where: { jobId: j.id, type: 'due_soon', createdAt: { gt: new Date(j.dueAt.getTime() - DAY) } } });
      if (sent) continue;
      await notifier.send([j.assigneeId, ...admins], { type: 'due_soon', title: `Due within an hour · ${j.client.name} ${j.title}`, body: `Due ${fmt(j.dueAt)}`, jobId: j.id });
    }
    const late = await db.job.findMany({ where: { deletedAt: null, stage: { in: WITH_TEAM }, dueAt: { lte: now } }, include: { client: true, assignee: true } });
    for (const j of late) {
      const sent = await db.notification.findFirst({ where: { jobId: j.id, type: 'overdue', createdAt: { gte: j.dueAt } } });
      if (sent) continue;
      await notifier.send([j.assigneeId, ...admins], { type: 'overdue', title: `Overdue · ${j.client.name} ${j.title}`, body: `Was due ${fmt(j.dueAt)} · ${j.assignee.name}`, jobId: j.id });
    }
  }

  private async dailySummary(now: Date) {
    const { db, notifier } = this.s;
    const { hours, overrides } = await studioCalendar(db);
    const w = workWindow(now, hours, overrides);
    if (!w) return;
    const ten = new Date(w.start.getTime() - (hours.dayStart - 600) * 60_000); // 10:00 AM India time that day
    if (now < ten || now.getTime() > ten.getTime() + 30 * 60_000) return;
    const endOfDay = new Date(ten.getTime() + 14 * 3_600_000);
    const [dueToday, overdue, withClient] = await Promise.all([
      db.job.count({ where: { deletedAt: null, stage: { in: WITH_TEAM }, dueAt: { gte: now, lt: endOfDay } } }),
      db.job.count({ where: { deletedAt: null, stage: { in: WITH_TEAM }, dueAt: { lt: now } } }),
      db.job.count({ where: { deletedAt: null, stage: 'with_client' } }),
    ]);
    for (const adminId of await notifier.staff('admin')) {
      const sent = await db.notification.findFirst({ where: { userId: adminId, type: 'daily_summary', createdAt: { gte: ten } } });
      if (sent) continue;
      await notifier.send([adminId], { type: 'daily_summary', title: `Today: ${dueToday} due, ${overdue} overdue`, body: `${withClient} waiting on the client` });
    }
  }

  private async cleanup(now: Date) {
    const day = istDayKey(now);
    if (day === this.lastCleanup) return;
    this.lastCleanup = day;
    await this.s.db.notification.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 60 * DAY) } } });
  }
}

const fmt = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' });
