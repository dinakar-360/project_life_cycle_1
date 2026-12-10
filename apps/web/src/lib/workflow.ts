// The creative life cycle: stages, who may move a job, and where it goes next.
// Pure functions, so Phase 3 can reuse them on the server unchanged.
import type { ChangesFrom, Job, Role, Stage } from '../data/types';

export type BadgeTone = 'neutral' | 'progress' | 'review' | 'client' | 'changes' | 'approved' | 'urgent' | 'cancelled';

export const STAGE: Record<Stage, { label: string; tone: BadgeTone }> = {
  assigned: { label: 'Assigned', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'progress' },
  admin_review: { label: 'Admin review', tone: 'review' },
  superadmin_review: { label: 'Super Admin review', tone: 'review' },
  with_client: { label: 'With client', tone: 'client' },
  changes: { label: 'Changes requested', tone: 'changes' },
  approved: { label: 'Approved', tone: 'approved' },
  cancelled: { label: 'Cancelled', tone: 'cancelled' },
};

/** Board columns, in life-cycle order. */
export const BOARD_COLUMNS: { stage: Stage; name: string; glow: string }[] = [
  { stage: 'assigned', name: 'Assigned', glow: 'linear-gradient(90deg,#8a8a94,#5a5a63)' },
  { stage: 'in_progress', name: 'In progress', glow: 'linear-gradient(90deg,#5b84ff,#1d3fd1)' },
  { stage: 'admin_review', name: 'Admin review', glow: 'linear-gradient(90deg,#ffc24d,#e0761a)' },
  { stage: 'superadmin_review', name: 'Super Admin', glow: 'linear-gradient(90deg,#ff2d87,#ef4046)' },
  { stage: 'with_client', name: 'With client', glow: 'linear-gradient(90deg,#2ee0d0,#0b8f86)' },
  { stage: 'changes', name: 'Changes', glow: 'linear-gradient(90deg,#ff9a6b,#e2481f)' },
];

export const OPEN_STAGES: Stage[] = ['assigned', 'in_progress', 'admin_review', 'superadmin_review', 'with_client', 'changes'];
export const isOpen = (j: Job) => OPEN_STAGES.includes(j.stage);

/** The badge for a job: rush jobs in review show the urgent tone with the stage. */
export function jobBadge(j: Job): { label: string; tone: BadgeTone } {
  const s = STAGE[j.stage];
  if (j.priority === 'rush' && isOpen(j)) return { label: `Rush · ${s.label}`, tone: 'urgent' };
  return s;
}

export const isStaff = (r: Role) => r === 'admin' || r === 'super_admin';

/** Which review step this role acts on. */
export function reviewStageFor(role: Role): Stage | null {
  if (role === 'admin') return 'admin_review';
  if (role === 'super_admin') return 'superadmin_review';
  return null;
}

export type Decision =
  | { kind: 'review'; approveLabel: string }
  | { kind: 'client' }
  | { kind: 'none'; reason: string };

/** What the signed-in user may decide on this job right now. */
export function decisionFor(j: Job, role: Role): Decision {
  if (j.stage === 'admin_review' && isStaff(role)) return { kind: 'review', approveLabel: 'Approve · send to Super Admin' };
  if (j.stage === 'superadmin_review' && role === 'super_admin') return { kind: 'review', approveLabel: 'Approve · send to client' };
  if (j.stage === 'with_client' && isStaff(role)) return { kind: 'client' };
  if (j.stage === 'superadmin_review') return { kind: 'none', reason: 'Waiting for the Super Admin’s final approval.' };
  if (j.stage === 'approved') return { kind: 'none', reason: 'The client approved this job. It is done.' };
  if (j.stage === 'cancelled') return { kind: 'none', reason: 'This job was cancelled.' };
  return { kind: 'none', reason: 'Nothing to approve yet: the designer is still working on it.' };
}

/** Next stage after an approval at the current stage. */
export function nextOnApprove(stage: Stage): Stage {
  switch (stage) {
    case 'admin_review': return 'superadmin_review';
    case 'superadmin_review': return 'with_client';
    case 'with_client': return 'approved';
    default: return stage;
  }
}

export function changesFromRole(role: Role, stage: Stage): ChangesFrom {
  if (stage === 'with_client') return 'client';
  return role === 'super_admin' ? 'super_admin' : 'admin';
}

/** Position on the approval chain shown on the Approval screen (0 Designer … 4 Done). */
export function chainStep(stage: Stage): number {
  switch (stage) {
    case 'admin_review': return 1;
    case 'superadmin_review': return 2;
    case 'with_client': return 3;
    case 'approved': return 4;
    default: return 0;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** NAS path for a job version, as agreed in the blueprint. */
export function nasPath(j: Job, version: number, date = new Date(2026, 11, 10)): string {
  const m = `${String(date.getMonth() + 1).padStart(2, '0')}-${MONTHS[date.getMonth()]}`;
  const slug = j.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `NAS / Clients / ${j.client} / ${date.getFullYear()} / ${m} / ${slug} / v${version}`;
}
