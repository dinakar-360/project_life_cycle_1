// Phase 7: the Super Admin's System page, and the desktop installers at /downloads.
import type { InstallerDTO, SystemDTO } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { readFile, statfs } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { SUPER, requireUser } from '../auth.ts';
import type { Config } from '../config.ts';
import type { Services } from '../services.ts';
import { APP_VERSION, STARTED_AT, certFingerprint, latestBackup, listChecks, type SystemChecks } from '../system.ts';

/** electron-builder writes latest.yml (Windows) and latest-mac.yml next to the installers. */
async function installers(dir: string | undefined): Promise<InstallerDTO[]> {
  if (!dir) return [];
  const out: InstallerDTO[] = [];
  for (const [platform, yml, ext] of [['windows', 'latest.yml', '.exe'], ['mac', 'latest-mac.yml', '.dmg']] as const) {
    const f = join(dir, yml);
    if (!existsSync(f)) continue;
    const text = await readFile(f, 'utf8');
    const version = /^version:\s*(\S+)/m.exec(text)?.[1] ?? '';
    const file = [...text.matchAll(/url:\s*(\S+)/g)].map((m) => m[1]).find((u) => u.endsWith(ext))
      ?? /^path:\s*(\S+)/m.exec(text)?.[1] ?? '';
    if (file && existsSync(join(dir, file))) out.push({ platform, file, version, url: `/downloads/${encodeURIComponent(file)}` });
  }
  return out;
}

export function systemRoutes(app: FastifyInstance, s: Services, checks: SystemChecks, config: Config) {
  app.get('/system', { preHandler: requireUser(SUPER) }, async (): Promise<SystemDTO> => {
    const nasRoot = resolve(config.NAS_ROOT);
    let nasFreeBytes: number | null = null, nasTotalBytes: number | null = null;
    try {
      const d = await statfs(nasRoot);
      nasFreeBytes = d.bavail * d.bsize; nasTotalBytes = d.blocks * d.bsize;
    } catch { /* NAS not reachable: the NAS check says so */ }
    const backup = config.BACKUP_DIR ? await latestBackup(config.BACKUP_DIR) : null;
    return {
      version: APP_VERSION, startedAt: STARTED_AT.toISOString(),
      checks: await listChecks(s),
      lastBackupAt: backup?.at.toISOString() ?? null, nasFreeBytes, nasTotalBytes,
      certFingerprint: await certFingerprint(config.CERT_ROOT_FILE),
      installers: await installers(config.DOWNLOADS_DIR),
      offsiteBackup: false,
    };
  });

  // The desktop app downloads this on first connect and shows its fingerprint for the person to compare
  // with the System page before trusting it. Public: it is a public certificate, not a secret.
  app.get('/system/root-cert', async (_req, reply) => {
    const f = config.CERT_ROOT_FILE;
    if (!f || !existsSync(f)) return reply.status(404).send({ error: 'not_found', message: 'No root certificate set.' });
    return reply.type('application/x-pem-file').send(await readFile(f, 'utf8'));
  });

  app.post('/system/check', { preHandler: requireUser(SUPER), config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async () => {
    await checks.run();
    return { checks: await listChecks(s) };
  });
}
