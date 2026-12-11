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
