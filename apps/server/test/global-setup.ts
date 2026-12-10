// Points the tests at the separate cycle360_test database and brings it up to the latest schema.
import { execSync } from 'node:child_process';

export default function setup() {
  process.loadEnvFile?.('.env');
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !url.includes('_test')) throw new Error('Set TEST_DATABASE_URL (a database whose name ends in _test) in apps/server/.env');
  process.env.DATABASE_URL = url;
  execSync('npx prisma migrate deploy', { stdio: 'pipe', env: { ...process.env, DATABASE_URL: url } });
}
