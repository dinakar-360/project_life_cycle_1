// The creative life cycle: stages, who may move a job, and where it goes next.
// Used by the server to enforce the rules and by the web app to show the right buttons.
import type { Role, Stage, ReviewStep } from './types';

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

export const OPEN_STAGES: Stage[] = ['assigned', 'in_progress', 'admin_review', 'superadmin_review', 'with_client', 'changes'];
export const isOpenStage = (s: Stage) => OPEN_STAGES.includes(s);
export const isStaff = (r: Role) => r === 'admin' || r === 'super_admin';

export const ROLE_LABEL: Record<Role, string> = { super_admin: 'Super Admin', admin: 'Admin', member: 'Member' };

export type Action =
  | 'start'
  | 'submit'
  | 'approve'
  | 'request_changes'
  | 'client_approved'
  | 'client_changes'
  | 'cancel'
  | 'reopen'
  | 'update';

export interface JobState {
  stage: Stage;
  round: number;
  assigneeId: string;
  /** Client setting: Admin approval is enough, skip Super Admin. */
  adminApprovalEnough?: boolean;
  /** Stage the job was in when cancelled (for reopen). */
  stageBeforeCancel?: Stage | null;
}

export interface Actor { id: string; role: Role }

export type Decision =
  | { ok: true; stage: Stage; round: number; step?: ReviewStep }
  | { ok: false; status: 403 | 409; message: string };

const deny = (message: string): Decision => ({ ok: false, status: 403, message });
const conflict = (message: string): Decision => ({ ok: false, status: 409, message });

/** Can this person see this job at all? Members see only their own jobs. */
export function canView(actor: Actor, job: Pick<JobState, 'assigneeId'>): boolean {
  return isStaff(actor.role) || job.assigneeId === actor.id;
}

/**
 * The single source of truth for job transitions (Phase 2 design, section 3.1).
 * Returns the next stage and round, or why the action isn't allowed.
 */
export function decide(job: JobState, actor: Actor, action: Action): Decision {
  const staff = isStaff(actor.role);
  const assignee = job.assigneeId === actor.id;
  const s = job.stage;

  switch (action) {
    case 'start':
      if (!assignee) return deny('Only the person assigned can start this job.');
      if (s !== 'assigned') return conflict('This job has already started.');
      return { ok: true, stage: 'in_progress', round: job.round };

    case 'submit':
      if (!assignee) return deny('Only the person assigned can send versions for this job.');
      if (!['assigned', 'in_progress', 'changes'].includes(s)) return conflict('This job is not waiting for a new version.');
      return { ok: true, stage: 'admin_review', round: job.round };

    case 'approve':
      if (s === 'admin_review') {
        if (!staff) return deny('Only an Admin can approve at this step.');
        // The Super Admin's approval is final, so it skips the second review.
        if (actor.role === 'super_admin') return { ok: true, stage: 'with_client', round: job.round, step: 'super_admin' };
        return { ok: true, stage: job.adminApprovalEnough ? 'with_client' : 'superadmin_review', round: job.round, step: 'admin' };
      }
      if (s === 'superadmin_review') {
        if (actor.role !== 'super_admin') return deny('Only the Super Admin gives final approval.');
        return { ok: true, stage: 'with_client', round: job.round, step: 'super_admin' };
      }
      return conflict('This job is not waiting for approval.');

    case 'request_changes':
      if (s === 'admin_review') {
        if (!staff) return deny('Only an Admin can send this back.');
        return { ok: true, stage: 'changes', round: job.round + 1, step: actor.role === 'super_admin' ? 'super_admin' : 'admin' };
      }
      if (s === 'superadmin_review') {
        if (actor.role !== 'super_admin') return deny('Only the Super Admin can send this back at this step.');
        return { ok: true, stage: 'changes', round: job.round + 1, step: 'super_admin' };
      }
      return conflict('This job is not waiting for approval.');

    case 'client_approved':
    case 'client_changes':
      if (!staff) return deny('Only an Admin can record the client’s reply.');
      if (s !== 'with_client') return conflict('This job is not with the client.');
      return action === 'client_approved'
        ? { ok: true, stage: 'approved', round: job.round, step: 'client' }
        : { ok: true, stage: 'changes', round: job.round + 1, step: 'client' };

    case 'cancel':
      if (!staff) return deny('Only an Admin can cancel a job.');
      if (!isOpenStage(s)) return conflict('Only open jobs can be cancelled.');
      return { ok: true, stage: 'cancelled', round: job.round };

    case 'reopen':
      if (actor.role !== 'super_admin') return deny('Only the Super Admin can reopen a cancelled job.');
      if (s !== 'cancelled') return conflict('Only cancelled jobs can be reopened.');
      return { ok: true, stage: job.stageBeforeCancel ?? 'assigned', round: job.round };

    case 'update':
      if (!staff) return deny('Only an Admin can change a job’s details.');
      if (!isOpenStage(s)) return conflict('Closed jobs can’t be changed.');
      return { ok: true, stage: s, round: job.round };
  }
}

/** What the signed-in user may decide on this job right now (drives the Approval screen). */
export type UiDecision =
  | { kind: 'review'; approveLabel: string }
  | { kind: 'client' }
  | { kind: 'none'; reason: string };

export function decisionFor(job: JobState, actor: Actor): UiDecision {
  const approve = decide(job, actor, 'approve');
  if (approve.ok) {
    const label = approve.stage === 'with_client' ? 'Approve · send to client' : 'Approve · send to Super Admin';
    return { kind: 'review', approveLabel: label };
  }
  if (decide(job, actor, 'client_approved').ok) return { kind: 'client' };
  switch (job.stage) {
    case 'admin_review': return { kind: 'none', reason: 'Waiting for the Admin’s approval.' };
    case 'superadmin_review': return { kind: 'none', reason: 'Waiting for the Super Admin’s final approval.' };
    case 'with_client': return { kind: 'none', reason: 'With the client. The Admin records their reply.' };
    case 'approved': return { kind: 'none', reason: 'The client approved this job. It is done.' };
    case 'cancelled': return { kind: 'none', reason: 'This job was cancelled.' };
    default: return { kind: 'none', reason: 'Nothing to approve yet: the designer is still working on it.' };
  }
}

/** Position on the approval chain (0 Designer … 4 Done). */
export function chainStep(stage: Stage): number {
  switch (stage) {
    case 'admin_review': return 1;
    case 'superadmin_review': return 2;
    case 'with_client': return 3;
    case 'approved': return 4;
    default: return 0;
  }
}

/** Board columns, in life-cycle order. */
export const BOARD_COLUMNS: { stage: Stage; name: string; glow: string }[] = [
  { stage: 'assigned', name: 'Assigned', glow: 'linear-gradient(90deg,#8a8a94,#5a5a63)' },
  { stage: 'in_progress', name: 'In progress', glow: 'linear-gradient(90deg,#5b84ff,#1d3fd1)' },
  { stage: 'admin_review', name: 'Admin review', glow: 'linear-gradient(90deg,#ffc24d,#e0761a)' },
  { stage: 'superadmin_review', name: 'Super Admin', glow: 'linear-gradient(90deg,#ff2d87,#ef4046)' },
  { stage: 'with_client', name: 'With client', glow: 'linear-gradient(90deg,#2ee0d0,#0b8f86)' },
  { stage: 'changes', name: 'Changes', glow: 'linear-gradient(90deg,#ff9a6b,#e2481f)' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Safe folder name: letters, numbers and dashes only (no "..", no slashes). */
export const folderSafe = (s: string) => s.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'untitled';

/** "2026 / 12-Dec" for a moment, in India time. */
function yearMonth(d: Date) {
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return { year: ist.getUTCFullYear(), month: `${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${MONTHS[ist.getUTCMonth()]}`, day: String(ist.getUTCDate()).padStart(2, '0'), label: `${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}` };
}

/**
 * NAS folder for a job version: Year / Month / Client / Employee / DD-Job / 03-Versions / vN (decided 10 Dec 2026).
 * `created` is when the job was assigned; `employee` is the current assignee (a reassigned job moves with the person).
 */
export function nasPath(client: string, employee: string, title: string, created: Date, version: number): string {
  return ['NAS', ...jobFolderParts(client, employee, title, created), '03-Versions', `v${version}`].join(' / ');
}

/** The job folder as path segments under the NAS root: [Year, MM-Mon, Client, Employee, DD-Job]. */
export function jobFolderParts(client: string, employee: string, title: string, created: Date): string[] {
  const p = yearMonth(created);
  return [String(p.year), p.month, folderSafe(client), folderSafe(employee), `${p.day}-${folderSafe(title)}`];
}

/** Sub-folders created inside every job folder. */
export const JOB_SUBFOLDERS = ['01-Brief', '02-Working', '03-Versions', '04-Approved'] as const;

/** NAS file for one employee's monthly client report: Year / Month / Client / Employee / Report / Employee-Client-Mon-Year. */
export function reportPath(client: string, employee: string, month: Date, ext: 'pdf' | 'pptx'): string {
  const p = yearMonth(month);
  return `NAS / ${p.year} / ${p.month} / ${folderSafe(client)} / ${folderSafe(employee)} / Report / ${folderSafe(employee)}-${folderSafe(client)}-${folderSafe(p.label)}.${ext}`;
}

/** India has no daylight saving: IST is always UTC+5:30. */
export const IST_OFFSET_MS = 330 * 60 * 1000;
