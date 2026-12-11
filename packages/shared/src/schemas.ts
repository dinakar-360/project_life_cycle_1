// Input checks. The server validates every request with these; the web app reuses them for forms.
import { z } from 'zod';

const name = z.string().trim().min(1, 'Required').max(120);
const note = z.string().trim().max(2000);
const id = z.string().uuid();

export const PASSWORD_MIN = 10;
export const password = z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(200);

export const loginInput = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password').max(200),
});

export const changePasswordInput = z.object({
  current: z.string().min(1).max(200),
  next: password,
});

export const roleSchema = z.enum(['super_admin', 'admin', 'member']);

export const createUserInput = z.object({
  name,
  email: z.string().trim().toLowerCase().email(),
  role: roleSchema,
  title: z.string().trim().min(1).max(60),
  tempPassword: password,
});

export const updateUserInput = z.object({
  name: name.optional(),
  role: roleSchema.optional(),
  title: z.string().trim().min(1).max(60).optional(),
  isActive: z.boolean().optional(),
}).strict();

export const resetPasswordInput = z.object({ tempPassword: password });

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like #E2481F');
export const clientContactInput = z.object({
  name: z.string().trim().min(1, 'Give the contact a name').max(80),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.union([z.literal(''), z.string().trim().email('That email doesn’t look right')]).optional().default(''),
});
export const createClientInput = z.object({
  name,
  adminApprovalEnough: z.boolean().default(false),
  brandPrimary: hex.nullable().optional(),
  brandSecondary: hex.nullable().optional(),
  /** Replaces all contacts when given. */
  contacts: z.array(clientContactInput).max(10).optional(),
});

export const priority = z.enum(['normal', 'high', 'rush']);

export const createJobInput = z.object({
  clientName: name,
  title: name,
  jobTypeId: id,
  assigneeId: id,
  priority: priority.default('normal'),
  brief: note.default(''),
  quantity: z.number().int().min(1).max(999).default(1),
  /** Either an exact deadline, or a number of studio working hours from now. */
  dueAt: z.string().datetime().optional(),
  dueInHours: z.number().positive().max(500).optional(),
}).refine((v) => v.dueAt || v.dueInHours, { message: 'Set a deadline', path: ['dueAt'] });

const versioned = { rowVersion: z.number().int().min(0) };

export const updateJobInput = z.object({
  ...versioned,
  assigneeId: id.optional(),
  priority: priority.optional(),
  dueAt: z.string().datetime().optional(),
  title: name.optional(),
  brief: note.optional(),
}).strict();

export const actionInput = z.object({ ...versioned });
export const submitInput = z.object({ ...versioned, note: note.default(''), fileIds: z.array(z.string().uuid()).max(30).default([]) });
const isoTime = z.string().datetime({ offset: true, message: 'Pick a valid time' });
export const timeStartInput = z.object({ jobId: z.string().uuid('Pick a job') });
export const manualTimeInput = z.object({
  jobId: z.string().uuid('Pick a job'), from: isoTime, to: isoTime,
  note: z.string().trim().min(3, 'Say why the time was missed').max(300),
});
export const timeQuery = z.object({ user: z.string().uuid().optional(), from: isoTime.optional(), to: isoTime.optional() });
export const readNotificationsInput = z.object({ ids: z.array(z.string().uuid()).max(200).optional() });
export const reviewInput = z.object({
  ...versioned,
  note: note.default(''),
  reasons: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});
export const changesInput = reviewInput.refine((v) => v.note.length > 0, { message: 'Say what should change', path: ['note'] });
export const clientReplyInput = z.object({
  ...versioned,
  decision: z.enum(['approved', 'changes']),
  note: note.default(''),
  /** The client asked for something new, not a fix: this round doesn't lower the designer's rating. */
  newRequest: z.boolean().default(false),
}).refine((v) => v.decision === 'approved' || v.note.length > 0, { message: 'Paste the client’s feedback', path: ['note'] });
export const cancelInput = z.object({ ...versioned, reason: z.string().trim().min(1, 'Give a reason').max(500) });

export const jobQuery = z.object({
  stage: z.string().optional(),
  assignee: id.optional(),
  client: id.optional(),
  q: z.string().trim().max(100).optional(),
});

export type LoginInput = z.infer<typeof loginInput>;
export type CreateJobInput = z.input<typeof createJobInput>;
export type CreateUserInput = z.infer<typeof createUserInput>;

// Phase 5: stats
export const statsQuery = z.object({
  period: z.enum(['day', 'week', 'month', 'year']).default('month'),
  client: z.string().uuid().optional(),
  user: z.string().uuid().optional(),
});

// Phase 6: reports
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12');
export const reportListQuery = z.object({ month: monthKey.optional() });
export const createReportInput = z.object({ clientId: z.string().uuid(), month: monthKey });
export const updateReportInput = z.object({
  ...versioned,
  summary: z.string().trim().max(500).optional(),
  items: z.array(z.object({ jobId: z.string().uuid(), note: z.string().trim().max(300), include: z.boolean() })).max(300).optional(),
});
export const reportActionInput = z.object({ ...versioned });
export const reportChangesInput = z.object({ ...versioned, note: z.string().trim().min(1, 'Say what to change').max(1000) });
