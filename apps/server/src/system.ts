// Phase 7 health checks: database, NAS, server disk, nightly backup and the weekly restore test.
// Runs every 5 minutes from the scheduler. When a check starts failing, Super Admins get a bell
// notification (and a desktop pop-up); when it recovers they get an "OK again" note.
import type { SystemCheckDTO, SystemCheckKind } from '@cycle360/shared';
import { X509Certificate, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readdir, readFile, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import pkg from '../package.json' with { type: 'json' };
import type { Config } from './config.ts';
import type { Services } from './services.ts';

export const APP_VERSION: string = pkg.version;
export const STARTED_AT = new Date();

const LABEL: Record<SystemCheckKind, string> = {
  database: 'Database', nas: 'NAS', server_disk: 'Server disk', backup: 'Nightly backup', restore_test: 'Restore test',
};
const HOUR = 3_600_000;

interface Result { kind: SystemCheckKind; ok: boolean; detail: string }

export const gb = (b: number) => (b >= 1e12 ? `${(b / 1e12).toFixed(1)} TB` : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`);
const when = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

async function disk(path: string) {
  const s = await statfs(path);
  const total = s.blocks * s.bsize, free = s.bavail * s.bsize;
  return { total, free, pct: total ? Math.round(((total - free) / total) * 100) : 0 };
}

/** Newest *.dump in the backup folder. */
export async function latestBackup(dir: string) {
  if (!existsSync(dir)) return null;
  let best: { name: string; at: Date; size: number } | null = null;
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.dump')) continue;
    const s = await stat(join(dir, name));
    if (!best || s.mtime > best.at) best = { name, at: s.mtime, size: s.size };
  }
  return best;
}

/** "4F:A2:19:…" from a PEM certificate file (SHA-256 of the DER bytes). */
export async function certFingerprint(file: string | undefined) {
  if (!file || !existsSync(file)) return null;
  try {
    const der = new X509Certificate(await readFile(file)).raw;
    return createHash('sha256').update(der).digest('hex').toUpperCase().match(/../g)!.join(':');
  } catch { return null; }
}

export class SystemChecks {
  constructor(private s: Services, private config: Pick<Config, 'NAS_ROOT' | 'BACKUP_DIR' | 'DISK_WARN_PCT'>) {}

  async run(now = new Date()): Promise<Result[]> {
    const results = await Promise.all([this.database(), this.nas(), this.serverDisk(), this.backup(now), this.restoreTest(now)]);
    const list = results.filter((r): r is Result => r !== null);
    for (const r of list) await this.save(r, now);
    return list;
  }

  private async database(): Promise<Result> {
    try {
      const [row] = await this.s.db.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database()) AS size`;
      return { kind: 'database', ok: true, detail: `OK · ${gb(Number(row.size))}` };
    } catch { return { kind: 'database', ok: false, detail: 'The database is not answering' }; }
  }

  private async nas(): Promise<Result> {
    const root = resolve(this.config.NAS_ROOT);
    try {
      const probe = join(root, '.cycle360-check');
      await writeFile(probe, String(Date.now()));
      await rm(probe, { force: true });
      const d = await disk(root);
      const ok = d.pct < this.config.DISK_WARN_PCT;
      return { kind: 'nas', ok, detail: `${ok ? 'Connected' : 'Almost full'} · ${gb(d.free)} free of ${gb(d.total)} (${d.pct} % used)` };
    } catch { return { kind: 'nas', ok: false, detail: 'Cannot write to the NAS share. Check the SMB mount on the server PC' }; }
  }

  private async serverDisk(): Promise<Result> {
    try {
      const d = await disk(process.cwd());
      const ok = d.pct < this.config.DISK_WARN_PCT;
      return { kind: 'server_disk', ok, detail: `${d.pct} % used · ${gb(d.free)} free${ok ? '' : ' · clear space before 95 %'}` };
    } catch { return { kind: 'server_disk', ok: false, detail: 'Could not read the disk size' }; }
  }

  private async backup(now: Date): Promise<Result | null> {
    const dir = this.config.BACKUP_DIR;
    if (!dir) return null;
    const b = await latestBackup(dir);
    if (!b) return { kind: 'backup', ok: false, detail: 'No backup found yet' };
    const fresh = now.getTime() - b.at.getTime() < 26 * HOUR && b.size > 0;
    const kept = (await readdir(dir)).filter((n) => n.endsWith('.dump')).length;
    return { kind: 'backup', ok: fresh, detail: `${fresh ? 'Last' : 'Late: last'} ${when(b.at)} · ${gb(b.size)} · ${kept} kept` };
  }

  private async restoreTest(now: Date): Promise<Result | null> {
    const dir = this.config.BACKUP_DIR;
    if (!dir) return null;
    const file = join(dir, 'restore-test.json');
    if (!existsSync(file)) return { kind: 'restore_test', ok: false, detail: 'Not run yet (runs every Sunday at 2 AM)' };
    try {
      const r = JSON.parse(await readFile(file, 'utf8')) as { ok: boolean; at: string; seconds?: number; rows?: number; error?: string };
      const at = new Date(r.at);
      const recent = now.getTime() - at.getTime() < 8 * 24 * HOUR;
      if (!r.ok) return { kind: 'restore_test', ok: false, detail: `Failed ${when(at)}: ${String(r.error ?? 'see the backup log').slice(0, 160)}` };
      return { kind: 'restore_test', ok: recent, detail: `${recent ? '' : 'Late: '}${when(at)} · restored in ${r.seconds ?? '?'} s · ${(r.rows ?? 0).toLocaleString('en-IN')} rows checked` };
    } catch { return { kind: 'restore_test', ok: false, detail: 'The result file could not be read' }; }
  }

  private async save(r: Result, now: Date) {
    const { db, notifier } = this.s;
    const prev = await db.systemCheck.findUnique({ where: { kind: r.kind } });
    const failingSince = r.ok ? null : (prev && !prev.ok ? prev.failingSince ?? now : now);
    await db.systemCheck.upsert({
      where: { kind: r.kind },
      create: { kind: r.kind, ok: r.ok, detail: r.detail, checkedAt: now, failingSince },
      update: { ok: r.ok, detail: r.detail, checkedAt: now, failingSince },
    });
    const wasOk = prev ? prev.ok : true;
    if (wasOk === r.ok) return;
    const supers = await notifier.staff('super_admin');
    await notifier.send(supers, r.ok
      ? { type: 'system.ok', title: `${LABEL[r.kind]} is OK again`, body: r.detail }
      : { type: 'system.alert', title: `${LABEL[r.kind]} needs attention`, body: r.detail });
  }
}

export async function listChecks(s: Services): Promise<SystemCheckDTO[]> {
  const rows = await s.db.systemCheck.findMany();
  const order = Object.keys(LABEL);
  return rows
    .filter((r) => r.kind in LABEL)
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map((r) => ({
      kind: r.kind as SystemCheckKind, label: LABEL[r.kind as SystemCheckKind], ok: r.ok, detail: r.detail,
      checkedAt: r.checkedAt.toISOString(), failingSince: r.failingSince?.toISOString() ?? null,
    }));
}
