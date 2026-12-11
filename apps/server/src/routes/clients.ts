// Clients: name, approval rule, brand colours and logo (used by the report templates), contacts.
// Logos are PNG or JPG only (SVG can carry scripts); they're re-encoded to PNG, which also strips metadata.
import { createClientInput, folderSafe, periodRange, type ClientDTO } from '@cycle360/shared';
import type { FastifyInstance } from 'fastify';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { audit } from '../audit.ts';
import { me, requireUser, STAFF } from '../auth.ts';
import { conflict, HttpError, notFound, parse } from '../errors.ts';
import { detectType } from '../filetype.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import type { Services } from '../services.ts';

const idParam = z.object({ id: z.string().uuid('That id isn’t valid') });
const LOGO_MAX = 5 * 1024 * 1024;
const INCLUDE = { contacts: { orderBy: { createdAt: 'asc' } } } satisfies Prisma.ClientInclude;
type Row = Prisma.ClientGetPayload<{ include: typeof INCLUDE }>;

export const logoRel = (folderName: string) => `_Clients/${folderName}/logo.png`;

export function toClientDTO(c: Row, jobsThisMonth = 0): ClientDTO {
  return {
    id: c.id, name: c.name, adminApprovalEnough: c.adminApprovalEnough,
    brandPrimary: c.brandPrimary, brandSecondary: c.brandSecondary,
    logoUrl: c.logoFileId ? `/api/v1/clients/${c.id}/logo?v=${c.logoFileId.slice(0, 8)}` : null,
    contacts: c.contacts.map((x) => ({ id: x.id, name: x.name, phone: x.phone ?? '', email: x.email ?? '' })),
    jobsThisMonth,
  };
}

export function clientRoutes(app: FastifyInstance, s: Services) {
  const { db, nas } = s;

  async function counts() {
    const m = periodRange('month');
    const rows = await db.job.groupBy({ by: ['clientId'], where: { deletedAt: null, createdAt: { gte: m.from, lt: m.to } }, _count: true });
    return new Map(rows.map((r) => [r.clientId, r._count]));
  }

  app.get('/clients', { preHandler: requireUser(STAFF) }, async () => {
    const [clients, n] = await Promise.all([
      db.client.findMany({ where: { deletedAt: null, isActive: true }, orderBy: { name: 'asc' }, include: INCLUDE }),
      counts(),
    ]);
    return { clients: clients.map((c) => toClientDTO(c, n.get(c.id) ?? 0)) };
  });

  async function saveContacts(tx: Prisma.TransactionClient, clientId: string, contacts?: z.infer<typeof createClientInput>['contacts']) {
    if (!contacts) return;
    await tx.clientContact.deleteMany({ where: { clientId } });
    if (contacts.length) await tx.clientContact.createMany({ data: contacts.map((x) => ({ clientId, name: x.name, phone: x.phone || null, email: x.email || null })) });
  }

  app.post('/clients', { preHandler: requireUser(STAFF) }, async (req) => {
    const input = parse(createClientInput, req.body);
    const existing = await db.client.findFirst({ where: { name: { equals: input.name, mode: 'insensitive' } } });
    if (existing) throw conflict(`${existing.name} is already a client.`);
    const c = await db.$transaction(async (tx) => {
      const c = await tx.client.create({ data: { name: input.name, folderName: folderSafe(input.name), adminApprovalEnough: input.adminApprovalEnough, brandPrimary: input.brandPrimary ?? null, brandSecondary: input.brandSecondary ?? null } });
      await saveContacts(tx, c.id, input.contacts);
      return tx.client.findUniqueOrThrow({ where: { id: c.id }, include: INCLUDE });
    });
    await audit(db, req, 'client_created', { entity: 'client', entityId: c.id });
    return { client: toClientDTO(c) };
  });

  app.patch('/clients/:id', { preHandler: requireUser(STAFF) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const { contacts, ...input } = parse(createClientInput.partial().strict(), req.body);
    if (input.name) {
      const clash = await db.client.findFirst({ where: { id: { not: id }, name: { equals: input.name, mode: 'insensitive' } } });
      if (clash) throw conflict(`${clash.name} is already a client.`);
    }
    const c = await db.$transaction(async (tx) => {
      // The NAS folder name stays as first created, so existing job folders keep working after a rename.
      await tx.client.update({ where: { id }, data: input }).catch(() => { throw notFound('That client'); });
      await saveContacts(tx, id, contacts);
      return tx.client.findUniqueOrThrow({ where: { id }, include: INCLUDE });
    });
    await audit(db, req, 'client_updated', { entity: 'client', entityId: id, after: { ...input, contacts: contacts?.length } });
    return { client: toClientDTO(c, (await counts()).get(id) ?? 0) };
  });

  // Logo: raw PNG/JPG body (application/octet-stream), up to 5 MB.
  app.post('/clients/:id/logo', { preHandler: requireUser(STAFF), bodyLimit: LOGO_MAX + 1024 }, async (req) => {
    const { id } = parse(idParam, req.params);
    const client = await db.client.findFirst({ where: { id, deletedAt: null } });
    if (!client) throw notFound('That client');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req.raw) {
      size += chunk.length;
      if (size > LOGO_MAX) throw new HttpError(413, 'too_large', 'The logo is over 5 MB. Use a smaller PNG or JPG.');
      chunks.push(chunk as Buffer);
    }
    const body = Buffer.concat(chunks);
    const type = detectType(body.subarray(0, 64), 'logo');
    if (!type || (type.ext !== 'png' && type.ext !== 'jpg')) throw new HttpError(415, 'unsupported_type', 'Use a PNG or JPG logo.');
    const png = await sharp(body).resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true }).png().toBuffer()
      .catch(() => { throw new HttpError(415, 'unsupported_type', 'That image couldn’t be read. Try another PNG or JPG.'); });
    nas.ready();
    const rel = logoRel(client.folderName);
    await mkdir(dirname(nas.abs(rel)), { recursive: true });
    await writeFile(nas.abs(rel), png);
    const meta = await sharp(png).metadata();
    const file = await db.file.create({ data: {
      kind: 'preview', nasPath: rel, originalName: 'logo.png', mime: 'image/png', sizeBytes: png.length,
      sha256: createHash('sha256').update(png).digest('hex'), uploadedById: me(req).id, status: 'ready', width: meta.width, height: meta.height,
    } });
    const c = await db.client.update({ where: { id }, data: { logoFileId: file.id }, include: INCLUDE });
    await audit(db, req, 'client_logo', { entity: 'client', entityId: id });
    return { client: toClientDTO(c) };
  });

  app.delete('/clients/:id/logo', { preHandler: requireUser(STAFF) }, async (req) => {
    const { id } = parse(idParam, req.params);
    const c = await db.client.update({ where: { id }, data: { logoFileId: null }, include: INCLUDE }).catch(() => { throw notFound('That client'); });
    return { client: toClientDTO(c) };
  });

  // Any signed-in user may see a logo (designers see them on their report cards).
  app.get('/clients/:id/logo', { preHandler: requireUser() }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const c = await db.client.findFirst({ where: { id }, select: { logoFileId: true, folderName: true } });
    if (!c?.logoFileId) throw notFound('That logo');
    await nas.size(logoRel(c.folderName)).catch(() => { throw notFound('That logo'); });
    return reply.header('content-type', 'image/png').header('cache-control', 'private, max-age=86400').send(nas.read(logoRel(c.folderName)));
  });
}
