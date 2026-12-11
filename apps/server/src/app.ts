// Builds the Fastify server. Used by index.ts (real server) and by the tests.
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerSessions } from './auth.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { errorHandler } from './errors.ts';
import { LiveHub } from './live.ts';
import { Nas } from './nas.ts';
import { Notifier } from './notify.ts';
import { Previews } from './previews.ts';
import { fileRoutes } from './routes/files.ts';
import { liveRoutes } from './routes/live.ts';
import { timeRoutes } from './routes/time.ts';
import { statsRoutes } from './routes/stats.ts';
import { clientRoutes } from './routes/clients.ts';
import { reportRoutes } from './routes/reports.ts';
import { systemRoutes } from './routes/system.ts';
import { APP_VERSION, SystemChecks } from './system.ts';
import { Scheduler } from './scheduler.ts';
import type { Services } from './services.ts';
import { authRoutes } from './routes/auth.ts';
import { jobRoutes } from './routes/jobs.ts';
import { userRoutes } from './routes/users.ts';

export async function buildApp(config: Config, db: Db) {
  const app = Fastify({
    logger: config.NODE_ENV === 'test' ? false : {
      level: config.LOG_LEVEL,
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    },
    trustProxy: true, // behind Caddy
    bodyLimit: 1024 * 1024,
    connectionTimeout: 30_000,
    requestTimeout: 0, // big uploads over the VPN can take minutes; idle sockets still time out
  });

  const hub = new LiveHub();
  const nas = new Nas(config.NAS_ROOT, config.NODE_ENV === 'production');
  const services: Services = {
    db, hub,
    nas,
    notifier: new Notifier(db, hub),
    previews: new Previews(db, nas, hub, app.log),
    maxUploadBytes: config.UPLOAD_MAX_MB * 1024 * 1024,
  };
  const checks = new SystemChecks(services, config);
  const scheduler = new Scheduler(services, app.log, checks);
  app.decorate('services', services);
  app.decorate('scheduler', scheduler);
  app.addHook('onClose', async () => { scheduler.stop(); hub.close(); await services.previews.idle(); });

  app.setErrorHandler(errorHandler);
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // React inline style attributes
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        mediaSrc: ["'self'", 'blob:'],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
  });
  await app.register(rateLimit, { global: true, max: 600, timeWindow: '1 minute' });
  await app.register(cookie);
  registerSessions(app, db);

  await app.register(async (api) => {
    api.get('/health', async (_req, reply) => {
      try {
        await db.$queryRaw`SELECT 1`;
        return { ok: true, db: 'up', version: APP_VERSION };
      } catch {
        return reply.status(503).send({ ok: false, db: 'down' });
      }
    });
    authRoutes(api, db, config.COOKIE_SECURE, config.LOGIN_RATE_LIMIT);
    userRoutes(api, db);
    jobRoutes(api, services);
    fileRoutes(api, services);
    timeRoutes(api, services);
    liveRoutes(api, services);
    statsRoutes(api, services);
    clientRoutes(api, services);
    reportRoutes(api, services);
    systemRoutes(api, services, checks, config);
  }, { prefix: '/api/v1' });

  // Desktop installers and their update files (latest.yml). No sign-in: the updater fetches them
  // before anyone signs in, and the server is only reachable inside the office or over the VPN.
  const downloads = config.DOWNLOADS_DIR ? resolve(config.DOWNLOADS_DIR) : null;
  if (downloads && existsSync(downloads)) {
    await app.register(fastifyStatic, { root: downloads, prefix: '/downloads/', decorateReply: false, index: false, list: false, dotfiles: 'deny' });
  }

  // Production: serve the built web app, with every non-API path falling back to index.html.
  const dist = config.WEB_DIST ? resolve(config.WEB_DIST) : null;
  if (dist && existsSync(dist)) {
    await app.register(fastifyStatic, { root: dist, wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/downloads/')) return reply.sendFile('index.html');
      return reply.status(404).send({ error: 'not_found', message: 'Not found.' });
    });
  } else {
    app.setNotFoundHandler((_req, reply) => reply.status(404).send({ error: 'not_found', message: 'Not found.' }));
  }

  return app;
}

declare module 'fastify' {
  interface FastifyInstance { services: Services; scheduler: Scheduler }
}
