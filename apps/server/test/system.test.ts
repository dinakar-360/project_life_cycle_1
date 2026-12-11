import type { SystemDTO } from '@cycle360/shared';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { SystemChecks } from '../src/system.ts';
import { setup, signIn, teardown, type Ctx } from './helpers.ts';

let ctx: Ctx;
beforeAll(async () => { ctx = await setup(); });
afterAll(async () => teardown(ctx));

describe('system health (Phase 7)', () => {
  it('only Super Admin sees the System page; checks run and alert on change', async () => {
    const [admin, sa] = await Promise.all(['dinakar', 'head'].map((u) => signIn(ctx.app, `${u}@360bc.local`)));
    expect((await admin.get('/system')).statusCode).toBe(403);

    const backups = mkdtempSync(join(tmpdir(), 'cycle360-bk-'));
    const checks = new SystemChecks(ctx.app.services, { NAS_ROOT: ctx.nasRoot, BACKUP_DIR: backups, DISK_WARN_PCT: 99 });
    const now = new Date();

    // No backup yet: backup and restore test fail, Super Admin is told once.
    let r = await checks.run(now);
    expect(r.find((c) => c.kind === 'database')?.ok).toBe(true);
    expect(r.find((c) => c.kind === 'nas')?.ok).toBe(true);
    expect(r.find((c) => c.kind === 'backup')?.ok).toBe(false);
    const saId = (await ctx.db.user.findUniqueOrThrow({ where: { email: 'head@360bc.local' } })).id;
    const alerts = () => ctx.db.notification.findMany({ where: { userId: saId, type: { startsWith: 'system.' } } });
    expect((await alerts()).filter((n) => n.type === 'system.alert')).toHaveLength(2);
    await checks.run(now);
    expect((await alerts()).filter((n) => n.type === 'system.alert')).toHaveLength(2); // no repeat while still failing

    // A fresh dump and a passed restore test: both OK again.
    writeFileSync(join(backups, 'cycle360-2026-12-11.dump'), Buffer.alloc(2048));
    writeFileSync(join(backups, 'restore-test.json'), JSON.stringify({ ok: true, at: now.toISOString(), seconds: 12, rows: 345 }));
    r = await checks.run(now);
    expect(r.every((c) => c.ok)).toBe(true);
    expect((await alerts()).filter((n) => n.type === 'system.ok')).toHaveLength(2);

    // A two-day-old dump is late.
    const old = new Date(now.getTime() - 50 * 3_600_000);
    utimesSync(join(backups, 'cycle360-2026-12-11.dump'), old, old);
    r = await checks.run(now);
    expect(r.find((c) => c.kind === 'backup')).toMatchObject({ ok: false });

    const sys = (await sa.get('/system')).json() as SystemDTO;
    expect(sys.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(sys.checks.map((c) => c.kind)).toEqual(['database', 'nas', 'server_disk', 'backup', 'restore_test']);
    expect(sys.offsiteBackup).toBe(false);
    expect(sys.installers).toEqual([]);
  });

  it('serves desktop installers from /downloads, lists them for Super Admin, and nothing outside the folder', async () => {
    const base = mkdtempSync(join(tmpdir(), 'cycle360-dl-'));
    const dl = join(base, 'downloads');
    mkdirSync(dl);
    writeFileSync(join(base, 'secret.txt'), 'not for download');
    writeFileSync(join(dl, '.hidden'), 'no');
    writeFileSync(join(dl, 'Cycle360-Setup-1.2.0.exe'), 'exe');
    writeFileSync(join(dl, 'latest.yml'), 'version: 1.2.0\nfiles:\n  - url: Cycle360-Setup-1.2.0.exe\npath: Cycle360-Setup-1.2.0.exe\n');
    const app = await buildApp(loadConfig({
      ...process.env, NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, COOKIE_SECURE: 'false', LOGIN_RATE_LIMIT: '1000',
      NAS_ROOT: ctx.nasRoot, SCHEDULER: 'off', DOWNLOADS_DIR: dl,
    }), ctx.db);
    try {
      expect((await app.inject('/downloads/latest.yml')).body).toContain('version: 1.2.0');
      expect((await app.inject('/downloads/Cycle360-Setup-1.2.0.exe')).statusCode).toBe(200);
      for (const bad of ['/downloads/../secret.txt', '/downloads/..%2fsecret.txt', '/downloads/%2e%2e/secret.txt', '/downloads/.hidden', '/downloads/']) {
        const r = await app.inject(bad);
        expect(r.statusCode, bad).not.toBe(200);
        expect(r.body).not.toContain('not for download');
      }
      const sa = await signIn(app, 'head@360bc.local');
      const sys = (await sa.get('/system')).json() as SystemDTO;
      expect(sys.installers).toEqual([{ platform: 'windows', file: 'Cycle360-Setup-1.2.0.exe', version: '1.2.0', url: '/downloads/Cycle360-Setup-1.2.0.exe' }]);
    } finally {
      await app.close();
    }
  });
});
