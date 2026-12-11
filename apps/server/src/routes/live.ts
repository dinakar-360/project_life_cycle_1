// GET /events (Server-Sent Events) and the bell: GET /notifications, POST /notifications/read.
import { isStaff, readNotificationsInput, type Role } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { me, requireUser } from '../auth.ts';
import { parse } from '../errors.ts';
import { toNotificationDTO } from '../notify.ts';
import type { Services } from '../services.ts';

export function liveRoutes(app: FastifyInstance, s: Services) {
  const { db, hub } = s;

  app.get('/events', { preHandler: requireUser(), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const user = me(req);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n: connected\n\n');
    hub.add(user.id, isStaff(user.role as Role), res);
    req.raw.socket.setTimeout(0); // long-lived; the heartbeat keeps proxies from closing it
  });

  app.get('/notifications', { preHandler: requireUser() }, async (req) => {
    const user = me(req);
    const [items, unread] = await Promise.all([
      db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      db.notification.count({ where: { userId: user.id, readAt: null } }),
    ]);
    return { notifications: items.map(toNotificationDTO), unread };
  });

  app.post('/notifications/read', { preHandler: requireUser() }, async (req) => {
    const { ids } = parse(readNotificationsInput, req.body);
    const user = me(req);
    await db.notification.updateMany({ where: { userId: user.id, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    return { unread: await db.notification.count({ where: { userId: user.id, readAt: null } }) };
  });
}
