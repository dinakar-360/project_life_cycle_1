import { describe, expect, it } from 'vitest';
import { correctionScore, periodRange, rate, trendBuckets, turnaround, type RatedJob } from './stats';

const ist = (s: string) => new Date(`${s}+05:30`);
const fmt = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ');
const job = (rounds: number, onTime: boolean): RatedJob => ({
  rounds, dueAt: ist('2026-12-10T18:00:00'), firstSubmittedAt: ist(onTime ? '2026-12-10T17:00:00' : '2026-12-10T19:00:00'),
});

describe('rate', () => {
  it('needs 5 delivered jobs before showing a rating', () => {
    const r = rate([job(0, true), job(0, true), job(0, true), job(0, true)]);
    expect(r.rating).toBeNull();
    expect(r.jobs).toBe(4);
    expect(r.firstTime).toBe(100);
  });
  it('gives 5.0 for all first-time, all on time', () => {
    expect(rate(Array.from({ length: 5 }, () => job(0, true))).rating).toBe(5);
  });
  it('weights first-time 40%, on time 35%, corrections 25%', () => {
    // 5 jobs: rounds 0,0,1,2,3 ; on time 4 of 5
    const r = rate([job(0, true), job(0, true), job(1, true), job(2, true), job(3, false)]);
    expect(r.firstTime).toBe(40);
    expect(r.onTime).toBe(80);
    expect(r.corrections).toBe(58); // (1+1+.6+.3+0)/5
    // 5 × (.4×.4 + .35×.8 + .25×.58) = 5 × .585 = 2.925 → 2.9
    expect(r.rating).toBe(2.9);
  });
  it('treats a job never sent as late', () => {
    expect(rate([{ rounds: 0, dueAt: new Date(), firstSubmittedAt: null }]).onTime).toBe(0);
  });
  it('scores correction rounds 1 / .6 / .3 / 0', () => {
    expect([0, 1, 2, 3, 7].map(correctionScore)).toEqual([1, 0.6, 0.3, 0, 0]);
  });
});

describe('turnaround', () => {
  // Thu 10 Dec 2026: assigned 10:00, v1 12:00, admin changes 13:00, v2 15:00, admin ok 15:30, SA ok 16:30, client ok Fri 11:00.
  const base = {
    createdAt: ist('2026-12-10T10:00:00'), end: ist('2026-12-11T11:00:00'), adminApprovalEnough: false,
    versions: [{ at: ist('2026-12-10T12:00:00') }, { at: ist('2026-12-10T15:00:00') }],
    reviews: [
      { at: ist('2026-12-10T13:00:00'), step: 'admin' as const, decision: 'changes' as const },
      { at: ist('2026-12-10T15:30:00'), step: 'admin' as const, decision: 'approved' as const },
      { at: ist('2026-12-10T16:30:00'), step: 'super_admin' as const, decision: 'approved' as const },
      { at: ist('2026-12-11T11:00:00'), step: 'client' as const, decision: 'approved' as const },
    ],
  };
  it('splits a job into phases in studio minutes', () => {
    expect(turnaround(base)).toEqual({ working: 120, admin: 90, corrections: 120, super_admin: 60, client: 210 + 60 });
  });
  it('goes straight to the client when the Admin’s approval is enough', () => {
    const t = turnaround({ ...base, adminApprovalEnough: true, reviews: base.reviews.filter((r) => r.step !== 'super_admin') });
    expect(t.super_admin).toBe(0);
    expect(t.client).toBe(270 + 60);
  });
  it('counts an open job up to now', () => {
    const t = turnaround({ ...base, end: ist('2026-12-10T14:00:00'), reviews: base.reviews.slice(0, 1) });
    expect(t).toMatchObject({ working: 120, admin: 60, corrections: 60 });
  });
});

describe('periods', () => {
  const at = ist('2026-12-11T09:00:00'); // Friday
  it('uses India-time weeks starting Monday', () => {
    const r = periodRange('week', at);
    expect(fmt(r.from)).toBe('2026-12-07 00:00');
    expect(fmt(r.to)).toBe('2026-12-14 00:00');
    expect(fmt(r.prevFrom)).toBe('2026-11-30 00:00');
  });
  it('months and years, with labels', () => {
    expect(periodRange('month', at)).toMatchObject({ label: 'Dec 2026', prevLabel: 'Nov 2026' });
    expect(fmt(periodRange('year', at).prevFrom)).toBe('2025-01-01 00:00');
  });
  it('day view trends over the last 7 days; year over 12 months', () => {
    expect(trendBuckets('day', periodRange('day', at)).map((b) => b.label)).toEqual(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    expect(trendBuckets('year', periodRange('year', at))).toHaveLength(12);
    expect(trendBuckets('month', periodRange('month', at))).toHaveLength(31);
  });
});
