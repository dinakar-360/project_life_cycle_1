// Job folders on the NAS. Every path is built from cleaned parts and checked to stay inside the NAS root.
// The app never deletes anything here.
import { jobFolderParts, JOB_SUBFOLDERS } from '@cycle360/shared';
import { createReadStream, existsSync } from 'node:fs';
import { copyFile, mkdir, rename, stat } from 'node:fs/promises';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { HttpError } from './errors.ts';

export const NAS_MARKER = '.cycle360-nas';

export class Nas {
  readonly root: string;
  /** With requireMarker, the root must hold a .cycle360-nas file: proof the share is really mounted,
   *  so files never land on the server PC's own disk when the NAS is offline. */
  constructor(root: string, private requireMarker = false) { this.root = resolve(root); }

  /** Throws 503 if the NAS isn't there. Called before every write. */
  ready() {
    if (!existsSync(this.root) || (this.requireMarker && !existsSync(join(this.root, NAS_MARKER)))) {
      throw new HttpError(503, 'nas_unavailable', 'Can’t reach the NAS right now, so nothing was saved. Tell the Admin; try again once it’s back.');
    }
  }

  /** Absolute path for a path relative to the root; refuses anything that would leave the root. */
  abs(rel: string): string {
    const p = resolve(this.root, rel);
    if (p !== this.root && !p.startsWith(this.root + sep)) throw new HttpError(400, 'invalid_path', 'That file path isn’t allowed.');
    return p;
  }

  /** Relative folder for a job, with forward slashes (stored in the database). */
  jobFolder(client: string, employee: string, title: string, created: Date): string {
    return jobFolderParts(client, employee, title, created).join('/');
  }

  async ensureJobFolders(rel: string) {
    this.ready();
    for (const sub of JOB_SUBFOLDERS) await mkdir(this.abs(`${rel}/${sub}`), { recursive: true });
  }

  /** Moves a job folder (reassignment). Returns false if the old one didn't exist yet. */
  async moveFolder(fromRel: string, toRel: string): Promise<boolean> {
    this.ready();
    const from = this.abs(fromRel);
    if (!existsSync(from)) return false;
    const to = this.abs(toRel);
    if (existsSync(to)) throw new Error(`Target folder already exists: ${toRel}`);
    await mkdir(resolve(to, '..'), { recursive: true });
    await rename(from, to);
    return true;
  }

  /** A free file name in a folder: "name.ext", then "name (2).ext", … */
  async freeName(folderRel: string, name: string): Promise<string> {
    const ext = extname(name);
    const stem = basename(name, ext);
    for (let i = 1; i < 500; i++) {
      const candidate = i === 1 ? name : `${stem} (${i})${ext}`;
      if (!existsSync(this.abs(`${folderRel}/${candidate}`))) return candidate;
    }
    throw new HttpError(409, 'conflict', 'Too many files with that name in this version.');
  }

  async copyInto(fileRel: string, folderRel: string): Promise<string> {
    this.ready();
    await mkdir(this.abs(folderRel), { recursive: true });
    const name = await this.freeName(folderRel, basename(fileRel));
    const target = `${folderRel}/${name}`;
    await copyFile(this.abs(fileRel), this.abs(target));
    return target;
  }

  async size(rel: string) { return (await stat(this.abs(rel))).size; }
  read(rel: string, range?: { start: number; end: number }) { return createReadStream(this.abs(rel), range); }
  rel(abs: string) { return relative(this.root, abs).split(sep).join('/'); }
  join(...parts: string[]) { return join(...parts).split(sep).join('/'); }
}
