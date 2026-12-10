// Domain types shared by the web app and the server.

export type Role = 'super_admin' | 'admin' | 'member';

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
export type ReviewStep = 'admin' | 'super_admin' | 'client';
export type ChangesFrom = ReviewStep;
export type Tone = 'progress' | 'review' | 'changes' | 'approved' | 'neutral' | 'client';

/** The signed-in user, as the API returns it. */
export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface ClientDTO { id: string; name: string; adminApprovalEnough: boolean }
export interface JobTypeDTO { id: string; name: string; code: string; defaultHours: number }

export interface VersionDTO { n: number; round: number; note: string; uploadedAt: string; uploadedBy: string }
export interface ReviewDTO {
  step: ReviewStep;
  decision: 'approved' | 'changes';
  note: string;
  reasons: string[];
  by: string; // who decided (for client steps: the client's name)
  recordedBy: string | null; // Admin who typed in a client reply
  at: string;
}
export interface EventDTO { at: string; text: string; tone: Tone }

/** A job as the API returns it: timestamps are ISO strings (UTC). */
export interface JobDTO {
  id: string;
  client: { id: string; name: string; adminApprovalEnough: boolean };
  title: string;
  brief: string;
  quantity: number;
  type: { name: string; code: string };
  assigneeId: string;
  assigneeName: string;
  assignedByName: string;
  stage: Stage;
  priority: Priority;
  dueAt: string;
  round: number;
  progress: number | null;
  createdAt: string;
  startedAt: string | null;
  clientApprovedAt: string | null;
  cancelReason: string | null;
  rowVersion: number;
  timeSpentMin: number;
  versions: VersionDTO[];
  reviews: ReviewDTO[];
  events: EventDTO[];
}

/** Standard error body returned by the API. */
export interface ApiError { error: string; message: string; details?: unknown }
