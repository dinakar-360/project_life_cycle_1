import { createClientInput, createUserInput, resetPasswordInput, updateUserInput } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../audit.ts';
import { hashPassword, me, requireUser, STAFF, SUPER, toUserDTO } from '../auth.ts';
import type { Db } from '../db.ts';
import { conflict, notFound, parse } from '../errors.ts';
import { folderSafe } from '@cycle360/shared';

const idParam = z.object({ id: z.string().uuid('That id isn’t valid') });

export function userRoutes(app: FastifyInstance, db: Db) {
  app.get('/users', { preHandler: requireUser(STAFF) }, async () => {
    const users = await db.user.findMany({ where: { deletedAt: null }, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] });
    return { users: users.map(toUserDTO) };
  });

  app.post('/users', { preHandler: requireUser(SUPER) }, async (req) => {
    const input = parse(createUserInput, req.body);
    if (await db.user.findUnique({ where: { email: input.email } })) throw conflict('Someone already uses that email.');
    const user = await db.user.create({
      data: { name: input.name, email: input.email, role: input.role, title: input.title, passwordHash: await hashPassword(input.tempPassword), mustChangePassword: true },
    });
    await audit(db, req, 'user_created', { entity: 'user', entityId: user.id, after: { name: user.name, email: user.email, role: user.role } });
    return { user: toUserDTO(user) };
  });

  app.patch('/users/:id', { preHandler: requireUser(SUPER) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const input = parse(updateUserInput, req.body);
    const before = await db.user.findFirst({ where: { id, deletedAt: null } });
    if (!before) throw notFound('That person');
    if (id === me(req).id && ((input.role && input.role !== 'super_admin') || input.isActive === false)) {
      throw conflict('You can’t remove your own Super Admin access. Ask another Super Admin.');
    }
    const user = await db.user.update({ where: { id }, data: input });
    if (input.isActive === false || (input.role && input.role !== before.role)) {
      await db.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await audit(db, req, 'user_updated', {
      entity: 'user', entityId: id,
      before: { name: before.name, role: before.role, title: before.title, isActive: before.isActive }, after: input,
    });
    return { user: toUserDTO(user) };
  });

  app.post('/users/:id/reset-password', { preHandler: requireUser(SUPER) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const { tempPassword } = parse(resetPasswordInput, req.body);
    const user = await db.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw notFound('That person');
    const updated = await db.user.update({
      where: { id }, data: { passwordHash: await hashPassword(tempPassword), mustChangePassword: true, failedLogins: 0, lockedUntil: null },
    });
    await db.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(db, req, 'password_reset', { entity: 'user', entityId: id });
    return { user: toUserDTO(updated) };
  });

  // ── Clients and job types ──
  app.get('/clients', { preHandler: requireUser(STAFF) }, async () => {
    const clients = await db.client.findMany({ where: { deletedAt: null, isActive: true }, orderBy: { name: 'asc' } });
    return { clients: clients.map((c) => ({ id: c.id, name: c.name, adminApprovalEnough: c.adminApprovalEnough })) };
  });

  app.post('/clients', { preHandler: requireUser(STAFF) }, async (req) => {
    const input = parse(createClientInput, req.body);
    const existing = await db.client.findFirst({ where: { name: { equals: input.name, mode: 'insensitive' } } });
    if (existing) throw conflict(`${existing.name} is already a client.`);
    const c = await db.client.create({ data: { name: input.name, folderName: folderSafe(input.name), adminApprovalEnough: input.adminApprovalEnough } });
    return { client: { id: c.id, name: c.name, adminApprovalEnough: c.adminApprovalEnough } };
  });

  app.patch('/clients/:id', { preHandler: requireUser(STAFF) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const input = parse(createClientInput.partial().strict(), req.body);
    const c = await db.client.update({ where: { id }, data: input }).catch(() => { throw notFound('That client'); });
    await audit(db, req, 'client_updated', { entity: 'client', entityId: id, after: input });
    return { client: { id: c.id, name: c.name, adminApprovalEnough: c.adminApprovalEnough } };
  });

  app.get('/job-types', { preHandler: requireUser() }, async () => {
    const types = await db.jobType.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } });
    return { jobTypes: types.map((t) => ({ id: t.id, name: t.name, code: t.code, defaultHours: t.defaultHours })) };
  });

  app.get('/audit', { preHandler: requireUser(SUPER) }, async () => {
    const rows = await db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200, include: { actor: { select: { name: true } } } });
    return { entries: rows.map((r) => ({ at: r.createdAt.toISOString(), actor: r.actor?.name ?? null, action: r.action, entity: r.entity, entityId: r.entityId, ip: r.ip, after: r.after })) };
  });
}
