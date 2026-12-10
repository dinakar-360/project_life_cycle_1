import { describe, expect, it } from 'vitest';
import { addWorkingHours, workingMinutesBetween } from './hours';

/** India-time wall clock → Date. */
const ist = (s: string) => new Date(`${s}+05:30`);
const fmt = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ');

describe('addWorkingHours', () => {
  // 10 Dec 2026 is a Thursday.
  it('carries over to the next day (Thu 6 PM + 6 h → Fri 2 PM)', () => {
    expect(fmt(addWorkingHours(ist('2026-12-10T18:00:00'), 6))).toBe('2026-12-11 14:00');
  });
  it('skips Sunday (Sat 7 PM + 3 h → Mon 12 PM)', () => {
    expect(fmt(addWorkingHours(ist('2026-12-12T19:00:00'), 3))).toBe('2026-12-14 12:00');
  });
  it('starts the clock at 10 AM when assigned before opening', () => {
    expect(fmt(addWorkingHours(ist('2026-12-10T07:30:00'), 2))).toBe('2026-12-10 12:00');
  });
  it('starts the next working day when assigned after closing', () => {
    expect(fmt(addWorkingHours(ist('2026-12-10T21:00:00'), 1))).toBe('2026-12-11 11:00');
  });
  it('skips holidays', () => {
    expect(fmt(addWorkingHours(ist('2026-12-10T19:00:00'), 2, undefined, { '2026-12-11': { kind: 'holiday' } }))).toBe('2026-12-12 11:00');
  });
  it('uses extended rush days, including a Sunday', () => {
    const o = { '2026-12-13': { kind: 'extended' as const, start: 360, end: 1440 } };
    expect(fmt(addWorkingHours(ist('2026-12-12T19:00:00'), 5, undefined, o))).toBe('2026-12-13 10:00');
  });
  it('handles half hours', () => {
    expect(fmt(addWorkingHours(ist('2026-12-10T10:00:00'), 1.5))).toBe('2026-12-10 11:30');
  });
});

describe('workingMinutesBetween', () => {
  it('counts only studio hours', () => {
    expect(workingMinutesBetween(ist('2026-12-10T18:00:00'), ist('2026-12-11T14:00:00'))).toBe(360);
    expect(workingMinutesBetween(ist('2026-12-12T19:00:00'), ist('2026-12-14T12:00:00'))).toBe(180);
  });
  it('is zero across a Sunday', () => {
    expect(workingMinutesBetween(ist('2026-12-13T09:00:00'), ist('2026-12-13T21:00:00'))).toBe(0);
  });
});
