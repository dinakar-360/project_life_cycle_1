import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createDb } from './db.ts';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const app = await buildApp(config, db);
await app.services.previews.resume();
if (config.SCHEDULER === 'on') app.scheduler.start();

// Graceful shutdown: finish in-flight requests, then close the database pool.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    app.log.info({ signal }, 'shutting down');
    await app.close();
    await db.$disconnect();
    process.exit(0);
  });
}

await app.listen({ port: config.PORT, host: config.HOST });
