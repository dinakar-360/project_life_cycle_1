// First-run setup: creates the first Super Admin with a one-time password.
// Usage: npm run create-admin -w @cycle360/server -- "Full name" email@company
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../auth.ts';
import { createDb } from '../db.ts';

const [name, email] = process.argv.slice(2);
if (!name || !email || !email.includes('@')) {
  console.error('Usage: npm run create-admin -w @cycle360/server -- "Full name" email@company');
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

const db = createDb(url);
const lower = email.trim().toLowerCase();
if (await db.user.findUnique({ where: { email: lower } })) {
  console.error(`A user with ${lower} already exists.`);
  process.exit(1);
}
const temp = randomBytes(9).toString('base64url');
await db.user.create({ data: { name, email: lower, role: 'super_admin', title: 'Super Admin', passwordHash: await hashPassword(temp), mustChangePassword: true } });
console.log(`\nSuper Admin created for ${lower}.\nOne-time password: ${temp}\nSign in with it; Cycle 360 will ask for a new password straight away.\n`);
await db.$disconnect();
