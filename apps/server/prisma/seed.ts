// Run: npm run db:seed -w @cycle360/server
// Base data always; demo people and jobs only outside production (and only into an empty database).
import { createDb } from '../src/db.ts';
import { seedBase, seedDemo } from '../src/seed-data.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const db = createDb(url);
await seedBase(db);
if (process.env.NODE_ENV !== 'production' && process.env.SEED_DEMO !== 'false') {
  await seedDemo(db);
  console.log('Seeded base and demo data. Demo accounts use DEMO_PASSWORD from src/seed-data.ts.');
} else {
  console.log('Seeded base data.');
}
await db.$disconnect();
