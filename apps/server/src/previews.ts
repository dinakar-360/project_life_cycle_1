// Makes small JPG previews after upload, one file at a time in the background.
// Images: sharp. PDF / AI: pdftoppm + pdfinfo (poppler). Video: ffmpeg + ffprobe.
// If a tool is missing (e.g. on a development PC) the file is still marked ready, just without a preview.
import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import sharp from 'sharp';
import type { Db } from './db.ts';
import type { LiveHub } from './live.ts';
import type { Nas } from './nas.ts';

const run = promisify(execFile);
const MAX = 1600;
const TIMEOUT = 120_000;

const toolCache = new Map<string, Promise<boolean>>();
function has(tool: string) {
  if (!toolCache.has(tool)) toolCache.set(tool, run(tool, ['-v']).then(() => true, (e: NodeJS.ErrnoException) => e.code !== 'ENOENT'));
  return toolCache.get(tool)!;
}

interface Logger { warn: (o: object, m: string) => void }

export class Previews {
  private queue: string[] = [];
  private busy = false;
  constructor(private db: Db, private nas: Nas, private hub: LiveHub, private log: Logger) {}

  add(fileId: string) { this.queue.push(fileId); void this.next(); }

  /** After a restart: finish anything that was waiting. */
  async resume() {
    const waiting = await this.db.file.findMany({ where: { status: 'processing' }, select: { id: true } });
    for (const f of waiting) this.add(f.id);
  }

  /** Resolves when the queue is empty (tests). */
  async idle() { while (this.busy || this.queue.length) await new Promise((r) => setTimeout(r, 20)); }

  private async next() {
    if (this.busy) return;
    const id = this.queue.shift();
    if (!id) return;
    this.busy = true;
    try { await this.make(id); } finally { this.busy = false; void this.next(); }
  }

  private async make(id: string) {
    const file = await this.db.file.findUnique({ where: { id }, include: { job: { select: { id: true, assigneeId: true, folderPath: true } } } });
    if (!file || file.status !== 'processing') return;
    const folder = file.job?.folderPath ?? file.nasPath.split('/').slice(0, 5).join('/');
    const previewRel = `${folder}/.previews/${file.id}.jpg`;
    const src = this.nas.abs(file.nasPath);
    const out = this.nas.abs(previewRel);
    const meta: { width?: number; height?: number; pages?: number; durationS?: number; previewPath?: string | null } = {};
    try {
      await mkdir(this.nas.abs(`${folder}/.previews`), { recursive: true });
      if (file.mime.startsWith('image/') && file.mime !== 'image/vnd.adobe.photoshop') {
        const info = await sharp(src, { limitInputPixels: 400e6 }).metadata();
        meta.width = info.width; meta.height = info.height;
        await sharp(src, { limitInputPixels: 400e6 }).rotate().resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toFile(out);
        meta.previewPath = previewRel;
      } else if (file.mime === 'application/pdf' || file.mime === 'application/postscript') {
        if (await has('pdftoppm')) {
          const base = out.slice(0, -4);
          await run('pdftoppm', ['-jpeg', '-r', '110', '-f', '1', '-l', '1', '-singlefile', '-scale-to', String(MAX), src, base], { timeout: TIMEOUT });
          meta.previewPath = previewRel;
          const info = await run('pdfinfo', [src], { timeout: TIMEOUT }).catch(() => null);
          const pages = info?.stdout.match(/^Pages:\s+(\d+)/m);
          if (pages) meta.pages = Number(pages[1]);
        }
      } else if (file.mime.startsWith('video/')) {
        if (await has('ffprobe')) {
          const probe = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', src], { timeout: TIMEOUT });
          const j = JSON.parse(probe.stdout) as { streams?: { width?: number; height?: number }[]; format?: { duration?: string } };
          meta.width = j.streams?.[0]?.width; meta.height = j.streams?.[0]?.height;
          if (j.format?.duration) meta.durationS = Math.round(Number(j.format.duration) * 10) / 10;
        }
        if (await has('ffmpeg')) {
          const at = meta.durationS && meta.durationS > 2 ? '1' : '0';
          await run('ffmpeg', ['-y', '-v', 'error', '-ss', at, '-i', src, '-frames:v', '1', '-vf', `scale='min(${MAX},iw)':-2`, out], { timeout: TIMEOUT });
          meta.previewPath = previewRel;
        }
      }
      // PSD: no reliable preview without Photoshop; the file shows with its icon and a download button.
      await this.db.file.update({ where: { id }, data: { status: 'ready', ...meta } });
    } catch (err) {
      this.log.warn({ err, fileId: id }, 'preview failed');
      await rm(out, { force: true }).catch(() => undefined);
      await this.db.file.update({ where: { id }, data: { status: 'ready', previewPath: null } });
    }
    if (file.job) this.hub.job(file.job.id, file.job.assigneeId, { type: 'file.ready', jobId: file.job.id, fileId: id });
  }
}
