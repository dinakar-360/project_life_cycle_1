// Domain types shared by every screen. Phase 2 turns these into the database schema.

export type Role = 'super_admin' | 'admin' | 'designer' | 'editor' | 'retoucher';

export interface User {
  id: string;
  name: string;
  role: Role;
  email: string;
}

/** Where a job sits in the creative life cycle. */
export type Stage =
  | 'assigned'
  | 'in_progress'
  | 'admin_review'
  | 'superadmin_review'
  | 'with_client'
  | 'changes'
  | 'approved'
  | 'cancelled';

export type Priority = 'normal' | 'high' | 'rush';

/** Who asked for the current changes. */
export type ChangesFrom = 'admin' | 'super_admin' | 'client';

export interface Version {
  n: number;
  date: string; // display label, e.g. "9 Dec" or "today"
  note: string;
}

export interface LogEntry {
  t: string; // display time
  text: string;
  tone: 'progress' | 'review' | 'changes' | 'approved' | 'neutral' | 'client';
}

export interface Job {
  id: string;
  client: string;
  title: string;
  /** Job type in the studio's own words: Hoarding, Newspaper AD, Brochure… */
  type: string;
  /** Short code shown on the coloured tile: HRD, AD, BRO… */
  kind: string;
  assigneeId: string;
  stage: Stage;
  priority: Priority;
  due: string;
  dueToday: boolean;
  round: number;
  /** One line of context under the title, e.g. "sent 2 h ago". */
  sub: string;
  progress?: number;
  changes?: { from: ChangesFrom; by: string; note: string; at: string };
  versions: Version[];
  log: LogEntry[];
  assignedAt: string;
  timeSpent: string;
  specs?: string[];
}
