// Uploads to the NAS, downloads and previews.
// Upload: POST /jobs/:id/uploads?name=<file name>, body = the raw file (application/octet-stream).
// It streams straight to 03-Versions/vN/<name>.part, checks the type from the first bytes and the size as it goes,
// and is renamed to its final name only when complete.
import { canView, folderSafe, type Role } from '@cycle360/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { z } from 'zod';
import { me, requireUser } from '../auth.ts';
import { forbidden, HttpError, notFound, parse } from '../errors.ts';
import { ALLOWED_TEXT, detectType, type FileType } from '../filetype.ts';
import type { Services } from '../services.ts';
import { toFileDTO } from './jobs.ts';

const idParam = z.object({ id: z.string().uuid('That id isn’t valid') });
const uploadQuery = z.object({ name: z.string().trim().min(1, 'The file needs a name').max(200) });

export function fileRoutes(app: FastifyInstance, s: Services) {
  const { db, nas, hub, previews } = s;

  // The upload body is read by the route itself as a stream, never buffered.
  app.addContentTypeParser('application/octet-stream', (_req, _payload, done) => done(null));

  app.post('/jobs/:id/uploads', { preHandler: requireUser(), config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { id } = parse(idParam, req.params);
    const { name } = parse(uploadQuery, req.query);
    const user = me(req);
    const job = await db.job.findFirst({ where: { id, deletedAt: null }, include: { client: true, assignee: true, versions: { select: { number: true } } } });
    if (!job) throw notFound('That job');
    if (job.assigneeId !== user.id) throw forbidden('Only the person working on this job can upload versions.');
    if (job.stage !== 'in_progress' && job.stage !== 'changes') throw new HttpError(409, 'conflict', 'Start the job before uploading. Uploads are open while it’s in progress or has changes.');
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > s.maxUploadBytes) throw tooBig(s.maxUploadBytes);

    const folder = job.folderPath ?? nas.jobFolder(job.client.name, job.assignee.name, job.title, job.createdAt);
    if (!job.folderPath) await db.job.update({ where: { id }, data: { folderPath: folder } });
    await nas.ensureJobFolders(folder);
    const n = Math.max(0, ...job.versions.map((v) => v.number)) + 1;
    const versionRel = `${folder}/03-Versions/v${n}`;
    await mkdir(nas.abs(versionRel), { recursive: true });

    const tmpRel = `${versionRel}/.upload-${crypto.randomUUID()}.part`;
    const { type, size, sha256 } = await receive(req, nas.abs(tmpRel), name, s.maxUploadBytes).catch(async (err) => {
      await rm(nas.abs(tmpRel), { force: true });
      throw err;
    });
    const stem = folderSafe(name.replace(/\.[^.]*$/, '')).slice(0, 80);
    const finalName = await nas.freeName(versionRel, `${stem}.${type.ext}`);
    const finalRel = `${versionRel}/${finalName}`;
    await rename(nas.abs(tmpRel), nas.abs(finalRel));

    const file = await db.file.create({
      data: { jobId: id, kind: 'export', nasPath: finalRel, originalName: name.slice(0, 200), mime: type.mime, sizeBytes: BigInt(size), sha256, uploadedById: user.id, status: 'processing' },
    });
    previews.add(file.id);
    hub.job(id, job.assigneeId);
    return reply.status(201).send({ file: toFileDTO(file) });
  });

  /** Remove an upload from the list before sending. The file stays on the NAS (the app never deletes there). */
  app.delete('/files/:id', { preHandler: requireUser() }, async (req) => {
    const { id } = parse(idParam, req.params);
    const user = me(req);
    const file = await db.file.findUnique({ where: { id }, include: { job: { select: { assigneeId: true } } } });
    if (!file || file.discardedAt) throw notFound('That file');
    if (file.uploadedById !== user.id) throw forbidden('Only the person who uploaded it can remove it.');
    if (file.versionId) throw new HttpError(409, 'conflict', 'This file was already sent for review, so it stays with that version.');
    await db.file.update({ where: { id }, data: { discardedAt: new Date() } });
    if (file.jobId && file.job) hub.job(file.jobId, file.job.assigneeId);
    return { ok: true };
  });

  const visible = async (req: FastifyRequest) => {
    const { id } = parse(idParam, req.params);
    const file = await db.file.findUnique({ where: { id }, include: { job: { select: { assigneeId: true, deletedAt: true } } } });
    if (!file || !file.job || file.job.deletedAt) throw notFound('That file');
    const user = me(req);
    if (!canView({ id: user.id, role: user.role as Role }, file.job)) throw forbidden('This file belongs to someone else’s job.');
    return file;
  };

  app.get('/files/:id', { preHandler: requireUser() }, async (req, reply) => {
    const file = await visible(req);
    const name = file.nasPath.split('/').pop() ?? 'file';
    const inline = (req.query as { inline?: string }).inline === '1' && /^(image|video)\/|^application\/pdf$/.test(file.mime);
    reply.header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`);
    return send(req, reply, file.nasPath, file.mime);
  });

  app.get('/files/:id/preview', { preHandler: requireUser() }, async (req, reply) => {
    const file = await visible(req);
    if (!file.previewPath) throw notFound('A preview for that file');
    reply.header('Cache-Control', 'private, max-age=86400');
    return send(req, reply, file.previewPath, 'image/jpeg');
  });

  /** Streams a NAS file, honouring a single byte range (so videos can seek). */
  async function send(req: FastifyRequest, reply: FastifyReply, rel: string, mime: string) {
    let size: number;
    try { size = await nas.size(rel); } catch { throw new HttpError(404, 'not_found', 'The file isn’t on the NAS any more. Check the share is connected.'); }
    reply.header('Accept-Ranges', 'bytes').header('Content-Type', mime).header('X-Content-Type-Options', 'nosniff');
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : size - 1;
      start = Math.max(0, start); end = Math.min(end, size - 1);
      if (start > end) return reply.status(416).header('Content-Range', `bytes */${size}`).send();
      reply.status(206).header('Content-Range', `bytes ${start}-${end}/${size}`).header('Content-Length', end - start + 1);
      return reply.send(nas.read(rel, { start, end }));
    }
    reply.header('Content-Length', size);
    return reply.send(nas.read(rel));
  }
}

const tooBig = (max: number) => new HttpError(413, 'too_large', `That file is over ${Math.round(max / 1024 ** 2)} MB. Send a smaller export.`);

/** Reads the request body into `path`, checking type (first bytes) and size, and hashing as it goes. */
function receive(req: FastifyRequest, path: string, name: string, max: number): Promise<{ type: FileType; size: number; sha256: string }> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const out = createWriteStream(path, { flags: 'wx' });
    const src = req.raw;
    let size = 0;
    let head = Buffer.alloc(0);
    let type: FileType | null = null;
    let failed = false;
    const fail = (err: Error) => {
      if (failed) return;
      failed = true;
      src.unpipe?.();
      src.resume(); // drain the rest so the client gets the answer
      out.destroy();
      reject(err);
    };
    src.on('data', (chunk: Buffer) => {
      if (failed) return;
      size += chunk.length;
      if (size > max) return fail(tooBig(max));
      if (!type) {
        head = Buffer.concat([head, chunk]).subarray(0, 64);
        if (head.length >= 16) {
          type = detectType(head, name);
          if (!type) return fail(new HttpError(415, 'unsupported_type', `${name} isn’t a ${ALLOWED_TEXT} file. The type is checked from the file itself, not its name.`));
        }
      }
      hash.update(chunk);
      if (!out.write(chunk)) { src.pause(); out.once('drain', () => src.resume()); }
    });
    src.on('end', () => {
      if (failed) return;
      if (!type) return fail(new HttpError(415, 'unsupported_type', size ? `${name} is too small to be a ${ALLOWED_TEXT} file.` : 'The file was empty.'));
      out.end(() => resolve({ type: type!, size, sha256: hash.digest('hex') }));
    });
    src.on('aborted', () => fail(new HttpError(400, 'aborted', 'The upload was interrupted. Try again.')));
    src.on('error', (e) => fail(e));
    out.on('error', (e) => fail(e));
  });
}
