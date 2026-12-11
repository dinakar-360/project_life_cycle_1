// The job as the screens use it: server data plus ready-to-show labels (see lib/present.ts).
import type { ChangesFrom, FileDTO, JobDTO, Priority, Stage, Tone } from '@cycle360/shared';

export interface Job {
  id: string;
  dto: JobDTO;
  rowVersion: number;
  client: string;
  adminApprovalEnough: boolean;
  title: string;
  type: string;
  kind: string;
  assigneeId: string;
  assigneeName: string;
  assignedBy: string;
  stage: Stage;
  priority: Priority;
  due: string;
  dueToday: boolean;
  round: number;
  sub: string;
  progress?: number;
  changes?: { from: ChangesFrom; by: string; note: string; at: string };
  versions: { n: number; date: string; note: string; files: FileDTO[] }[];
  log: { t: string; text: string; tone: Tone }[];
  assignedAt: string;
  timeSpent: string;
  createdAt: Date;
  specs?: string[];
}
