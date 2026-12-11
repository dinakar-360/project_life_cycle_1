import type { BadgeTone, ReportStage } from '@cycle360/shared';

export const STAGE_LABEL: Record<ReportStage, [string, BadgeTone]> = {
  draft: ['Draft', 'neutral'],
  admin_review: ['With Admin', 'review'],
  superadmin_review: ['With Super Admin', 'review'],
  approved: ['Approved', 'approved'],
  sent: ['Sent', 'client'],
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-12" → "December 2026"; shift moves by whole months. */
export const monthLabel = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
export function shiftMonth(key: string, by: number) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
