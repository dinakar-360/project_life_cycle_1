import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { createDb, type Db } from '../src/db.ts';
import { DEMO_PASSWORD, seedBase, seedDemo } from '../src/seed-data.ts';

process.loadEnvFile?.('.env');

export interface Ctx { app: FastifyInstance; db: Db }

/** Fresh test database with base + demo data, and an app instance on it. */
export async function setup(): Promise<Ctx> {
  const url = process.env.TEST_DATABASE_URL!;
  const db = createDb(url);
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  await seedBase(db);
  await seedDemo(db);
  const app = await buildApp(loadConfig({ ...process.env, NODE_ENV: 'test', DATABASE_URL: url, COOKIE_SECURE: 'false', LOGIN_RATE_LIMIT: '1000' }), db);
  return { app, db };
}

export async function teardown({ app, db }: Ctx) {
  await app.close();
  await db.$disconnect();
}

const H = { 'x-requested-with': 'cycle360' };

/** A signed-in client for one demo user. */
export async function signIn(app: FastifyInstance, email: string, password = DEMO_PASSWORD) {
  const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: H, payload: { email, password } });
  if (res.statusCode !== 200) throw new Error(`login failed for ${email}: ${res.body}`);
  const cookie = res.cookies.find((c) => c.name === 'c360_sid')!;
  const send = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object): Promise<LightMyRequestResponse> =>
    app.inject({ method, url: `/api/v1${url}`, headers: H, cookies: { c360_sid: cookie.value }, payload });
  return {
    get: (url: string) => send('GET', url),
    post: (url: string, payload: object = {}) => send('POST', url, payload),
    patch: (url: string, payload: object) => send('PATCH', url, payload),
    cookie,
  };
}

export const HEADERS = H;
export { DEMO_PASSWORD };
