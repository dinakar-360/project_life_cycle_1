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

export interface ClientContactDTO { id: string; name: string; phone: string; email: string }
export interface ClientDTO {
  id: string; name: string; adminApprovalEnough: boolean;
  brandPrimary: string | null; brandSecondary: string | null;
  /** Logo URL (changes when the logo changes), or null. */
  logoUrl: string | null;
  contacts: ClientContactDTO[];
  jobsThisMonth: number;
}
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
  /** Client changes marked as a new request (don't count against the rating). */
  newRequest: boolean;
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

// ---------- Phase 5: stats ----------
export type PhaseKey = 'working' | 'admin' | 'super_admin' | 'client' | 'corrections';
export interface RatingDTO { rating: number | null; jobs: number; firstTime: number; onTime: number; corrections: number }
export interface PersonRowDTO {
  id: string; name: string; title: string;
  open: number; delivered: number; avgTurnMin: number | null; hoursMin: number;
  rating: RatingDTO;
}
export interface ClientRowDTO { id: string; name: string; created: number; delivered: number; avgRounds: number | null; avgTurnMin: number | null }
export interface StudioStatsDTO {
  period: 'day' | 'week' | 'month' | 'year'; label: string; prevLabel: string;
  status: { delivered: number; deliveredPrev: number; ongoing: number; waitingReview: number; withClient: number; cancelled: number; cancelledPrev: number };
  trend: { label: string; n: number }[];
  /** First-time / on-time / corrections for jobs delivered in the period (rating needs 5). */
  quality: RatingDTO;
  turnaround: { jobs: number; phases: Record<PhaseKey, number>; totalMin: number } | null;
  hours: { loggedMin: number; manualMin: number; studioMin: number };
  people: PersonRowDTO[];
  clients: ClientRowDTO[];
}
export interface PersonStatsDTO {
  user: { id: string; name: string; title: string };
  rating: RatingDTO;
  /** The 90 days before the current window. */
  prevRating: number | null;
  /** Rolling 90-day rating at the end of each of the last 6 months (null: not enough jobs). */
  trend: { label: string; rating: number | null }[];
  deliveredWeek: number; deliveredMonth: number; open: number; avgTurnMin: number | null;
  /** Minutes per day, Mon–Sat of this week. */
  week: { label: string; min: number }[];
  weekManualMin: number;
  /** Why changes were asked in the last 10 rounds. */
  reasons: { label: string; n: number }[];
  reasonRounds: number;
}

// ---------- Phase 6: reports ----------
export type ReportStage = 'draft' | 'admin_review' | 'superadmin_review' | 'approved' | 'sent';
export interface ReportClientDTO { id: string; name: string; brandPrimary: string | null; brandSecondary: string | null; logoUrl: string | null }
export interface ReportItemDTO {
  jobId: string; title: string; type: string; deliveredAt: string; note: string; include: boolean;
  /** File whose preview image shows the creative (null: no preview). */
  previewFileId: string | null; isVideo: boolean;
}
export interface ReportReviewDTO { step: 'admin' | 'super_admin'; decision: 'approved' | 'changes'; note: string; by: string; at: string }
export interface ReportDTO {
  id: string; client: ReportClientDTO; authorId: string; authorName: string; authorTitle: string;
  /** "2026-12" */ month: string; monthLabel: string;
  stage: ReportStage; round: number; summary: string; rowVersion: number;
  items: ReportItemDTO[]; reviews: ReportReviewDTO[];
  sentAt: string | null; hasFiles: boolean; updatedAt: string;
}
/** One employee × client × month: the report if started, and how many creatives it can show. */
export interface ReportCardDTO {
  client: ReportClientDTO; author: { id: string; name: string }; month: string; monthLabel: string; creatives: number;
  report: { id: string; stage: ReportStage; round: number; updatedAt: string; sentAt: string | null } | null;
}

// ---------- Phase 7: system health ----------
export type SystemCheckKind = 'database' | 'nas' | 'server_disk' | 'backup' | 'restore_test';
export interface SystemCheckDTO { kind: SystemCheckKind; label: string; ok: boolean; detail: string; checkedAt: string; failingSince: string | null }
export interface InstallerDTO { platform: 'windows' | 'mac'; file: string; version: string; url: string }
export interface SystemDTO {
  version: string; startedAt: string;
  checks: SystemCheckDTO[];
  lastBackupAt: string | null; nasFreeBytes: number | null; nasTotalBytes: number | null;
  /** Grouped SHA-256 of the HTTPS root certificate the desktop app trusts, e.g. "4F:A2:…" (null when not set). */
  certFingerprint: string | null;
  installers: InstallerDTO[];
  offsiteBackup: boolean;
}
