// Shared server pieces handed to the routes.
import type { Db } from './db.ts';
import type { LiveHub } from './live.ts';
import type { Nas } from './nas.ts';
import type { Notifier } from './notify.ts';
import type { Previews } from './previews.ts';

export interface Services {
  db: Db;
  nas: Nas;
  hub: LiveHub;
  notifier: Notifier;
  previews: Previews;
  maxUploadBytes: number;
}

/** Stops running timers matching `where` and tells the owners' screens. */
export async function stopTimers(s: Pick<Services, 'db' | 'hub'>, where: { jobId?: string; userId?: string }, reason: string, at = new Date()) {
  const running = await s.db.timeEntry.findMany({ where: { ...where, endedAt: null }, select: { id: true, userId: true, startedAt: true } });
  for (const t of running) {
    await s.db.timeEntry.update({ where: { id: t.id }, data: { endedAt: at > t.startedAt ? at : t.startedAt, stopReason: reason } });
  }
  if (running.length) for (const u of new Set(running.map((t) => t.userId))) s.hub.to([u], { type: 'timer.changed', userId: u });
  return running.length;
}
