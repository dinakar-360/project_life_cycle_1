import type { FastifyRequest } from 'fastify';
import type { Db } from './db.ts';
import type { Prisma } from './generated/prisma/client.ts';

type Tx = Pick<Db, 'auditLog'>;

/** Write one row to the security audit log (Super Admin only; never edited). */
export function audit(db: Tx, req: FastifyRequest, action: string, entry: {
  actorId?: string | null; entity?: string; entityId?: string; before?: Prisma.InputJsonValue; after?: Prisma.InputJsonValue;
} = {}) {
  return db.auditLog.create({
    data: { action, actorId: entry.actorId ?? req.user?.id ?? null, entity: entry.entity, entityId: entry.entityId, before: entry.before, after: entry.after, ip: req.ip },
  });
}
