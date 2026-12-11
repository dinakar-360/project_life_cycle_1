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

export type FileStatus = 'processing' | 'ready' | 'failed';
export interface FileDTO {
  id: string; name: string; mime: string; size: number; status: FileStatus; kind: 'brief' | 'export' | 'preview' | 'approved' | 'report';
  hasPreview: boolean; width: number | null; height: number | null; pages: number | null; durationS: number | null; createdAt: string;
}
export interface VersionDTO { n: number; round: number; note: string; uploadedAt: string; uploadedBy: string; files: FileDTO[] }
export interface TimeEntryDTO {
  id: string; jobId: string; job: string; client: string; userId: string; userName: string;
  startedAt: string; endedAt: string | null; source: 'timer' | 'manual'; note: string | null; stopReason: string | null; minutes: number;
}
export interface NotificationDTO { id: string; type: string; title: string; body: string; jobId: string | null; readAt: string | null; createdAt: string }
/** Live events pushed over Server-Sent Events. */
export type LiveEvent =
  | { type: 'job.changed'; jobId: string }
  | { type: 'file.ready'; jobId: string; fileId: string }
  | { type: 'notification.new'; notification: NotificationDTO }
  | { type: 'timer.changed'; userId: string };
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
  /** Files uploaded for the next version and not sent yet (assignee's view). */
  pendingFiles: FileDTO[];
  /** Job folder under the NAS root, e.g. 2026/12-Dec/RLD/Hem/09-Digital-zone-flyer */
  folder: string;
  reviews: ReviewDTO[];
  events: EventDTO[];
}

/** Standard error body returned by the API. */
export interface ApiError { error: string; message: string; details?: unknown }
