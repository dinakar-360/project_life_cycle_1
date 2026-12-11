// Live updates over Server-Sent Events. One server process, so open connections are kept in memory.
import type { LiveEvent } from '@cycle360/shared';
import type { ServerResponse } from 'node:http';

interface Conn { userId: string; staff: boolean; res: ServerResponse }

export class LiveHub {
  private conns = new Set<Conn>();
  private beat: NodeJS.Timeout | null = null;

  add(userId: string, staff: boolean, res: ServerResponse) {
    const c: Conn = { userId, staff, res };
    this.conns.add(c);
    if (!this.beat) this.beat = setInterval(() => this.comment('beat'), 25_000);
    res.on('close', () => {
      this.conns.delete(c);
      if (!this.conns.size && this.beat) { clearInterval(this.beat); this.beat = null; }
    });
    return c;
  }

  get size() { return this.conns.size; }

  /** A job changed: staff see every job, members only their own. */
  job(jobId: string, assigneeId: string, event: LiveEvent = { type: 'job.changed', jobId }) {
    for (const c of this.conns) if (c.staff || c.userId === assigneeId) this.write(c, event);
  }

  /** An event for particular people only. */
  to(userIds: string[], event: LiveEvent) {
    const set = new Set(userIds);
    for (const c of this.conns) if (set.has(c.userId)) this.write(c, event);
  }

  /** Close every stream of one person (signed out, access turned off). */
  drop(userId: string) {
    for (const c of this.conns) if (c.userId === userId) c.res.end();
  }

  close() {
    for (const c of this.conns) c.res.end();
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
  }

  private write(c: Conn, event: LiveEvent) {
    c.res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  }

  private comment(text: string) {
    for (const c of this.conns) c.res.write(`: ${text}\n\n`);
  }
}
