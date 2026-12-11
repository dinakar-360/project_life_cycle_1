import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().default(3000),
  HOST: z.string().default('0.0.0.0'),
  /** true behind HTTPS (Caddy). Only false for local development over http. */
  COOKIE_SECURE: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  /** Built web app to serve (production). */
  WEB_DIST: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
  /** Sign-in attempts allowed per minute from one address. */
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  /** Root of the studio share on the NAS (SMB mount on the server PC). Development: ./nas-dev */
  NAS_ROOT: z.string().default('./nas-dev'),
  /** Largest single upload, in MB. */
  UPLOAD_MAX_MB: z.coerce.number().int().positive().default(2048),
  /** Run the minute-by-minute jobs (timer auto-stop, deadline alerts, 10 AM summary). Off in tests. */
  SCHEDULER: z.enum(['on', 'off']).default('on'),
  /** Folder with the nightly database dumps and restore-test.json (Phase 7). Unset: backup checks are skipped. */
  BACKUP_DIR: z.string().optional(),
  /** Folder with the desktop installers and their update files, served at /downloads. */
  DOWNLOADS_DIR: z.string().optional(),
  /** Caddy's root certificate (root.crt); its fingerprint is shown on the System page for the desktop app. */
  CERT_ROOT_FILE: z.string().optional(),
  /** Warn when a disk is fuller than this percentage. */
  DISK_WARN_PCT: z.coerce.number().int().min(50).max(99).default(85),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid settings: ${fields}. See apps/server/.env.example.`);
  }
  return parsed.data;
}
