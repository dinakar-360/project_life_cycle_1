// Every row of the Phase 2 transition table (section 3.1).
import { describe, expect, it } from 'vitest';
import type { Stage } from './types';
import { canView, decide, nasPath, reportPath, type Action, type Actor } from './workflow';

const SA: Actor = { id: 'sa', role: 'super_admin' };
const ADMIN: Actor = { id: 'admin', role: 'admin' };
const HEM: Actor = { id: 'hem', role: 'member' };
const OTHER: Actor = { id: 'vicky', role: 'member' };
const job = (stage: Stage, extra: object = {}) => ({ stage, round: 1, assigneeId: 'hem', ...extra });

type Row = [Stage, Action, Actor, Stage | 403 | 409, number?];
const rows: Row[] = [
  ['assigned', 'start', HEM, 'in_progress'],
  ['assigned', 'start', OTHER, 403],
  ['assigned', 'start', ADMIN, 403],
  ['in_progress', 'start', HEM, 409],
  ['in_progress', 'submit', HEM, 'admin_review'],
  ['changes', 'submit', HEM, 'admin_review'],
  ['assigned', 'submit', HEM, 'admin_review'],
  ['admin_review', 'submit', HEM, 409],
  ['in_progress', 'submit', OTHER, 403],
  ['admin_review', 'approve', ADMIN, 'superadmin_review'],
  ['admin_review', 'approve', SA, 'with_client'],
  ['admin_review', 'approve', HEM, 403],
  ['superadmin_review', 'approve', SA, 'with_client'],
  ['superadmin_review', 'approve', ADMIN, 403],
  ['in_progress', 'approve', ADMIN, 409],
  ['admin_review', 'request_changes', ADMIN, 'changes', 2],
  ['superadmin_review', 'request_changes', SA, 'changes', 2],
  ['superadmin_review', 'request_changes', ADMIN, 403],
  ['with_client', 'client_approved', ADMIN, 'approved'],
  ['with_client', 'client_changes', ADMIN, 'changes', 2],
  ['with_client', 'client_approved', HEM, 403],
  ['admin_review', 'client_approved', ADMIN, 409],
  ['in_progress', 'cancel', ADMIN, 'cancelled'],
  ['approved', 'cancel', ADMIN, 409],
  ['in_progress', 'cancel', HEM, 403],
  ['cancelled', 'reopen', ADMIN, 403],
  ['in_progress', 'update', ADMIN, 'in_progress'],
  ['approved', 'update', ADMIN, 409],
  ['in_progress', 'update', HEM, 403],
];

describe('decide', () => {
  it.each(rows)('%s + %s by %o → %s', (stage, action, actor, expected, round) => {
    const d = decide(job(stage), actor, action);
    if (typeof expected === 'number') {
      expect(d).toMatchObject({ ok: false, status: expected });
    } else {
      expect(d).toMatchObject({ ok: true, stage: expected });
      if (round) expect(d.ok && d.round).toBe(round);
    }
  });

  it('skips Super Admin when the client allows Admin approval alone', () => {
    expect(decide(job('admin_review', { adminApprovalEnough: true }), ADMIN, 'approve')).toMatchObject({ ok: true, stage: 'with_client', step: 'admin' });
  });

  it('reopens a cancelled job to the stage it was in', () => {
    expect(decide(job('cancelled', { stageBeforeCancel: 'with_client' }), SA, 'reopen')).toMatchObject({ ok: true, stage: 'with_client' });
  });

  it('records which step a decision belongs to', () => {
    expect(decide(job('admin_review'), ADMIN, 'request_changes')).toMatchObject({ step: 'admin' });
    expect(decide(job('with_client'), ADMIN, 'client_changes')).toMatchObject({ step: 'client' });
  });
});

describe('canView', () => {
  it('lets staff see every job and members only their own', () => {
    expect(canView(ADMIN, job('assigned'))).toBe(true);
    expect(canView(SA, job('assigned'))).toBe(true);
    expect(canView(HEM, job('assigned'))).toBe(true);
    expect(canView(OTHER, job('assigned'))).toBe(false);
  });
});

describe('NAS folders (Year / Month / Client / Employee)', () => {
  // 9 Dec 2026, 4:03 PM India time
  const created = new Date('2026-12-09T10:33:00Z');
  it('files a job version under year, month, client, then employee', () => {
    expect(nasPath('RLD', 'Hem', 'Digital zone flyer', created, 2)).toBe('NAS / 2026 / 12-Dec / RLD / Hem / 09-Digital-zone-flyer / 03-Versions / v2');
  });
  it('uses the India date, not UTC, near midnight', () => {
    expect(nasPath('GT', 'David', 'Post', new Date('2026-12-31T19:00:00Z'), 1)).toMatch(/^NAS \/ 2027 \/ 01-Jan \/ GT \/ David \/ 01-Post/);
  });
  it('names one report per employee, client and month', () => {
    expect(reportPath('G Square', 'Hem', created, 'pdf')).toBe('NAS / 2026 / 12-Dec / G-Square / Hem / Report / Hem-G-Square-Dec-2026.pdf');
  });
  it('keeps unsafe client names inside the folder', () => {
    expect(nasPath('../../etc', '../root', 'x', created, 1)).not.toContain('..');
  });
});
