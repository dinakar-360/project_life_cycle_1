// Loads stats from the server and reloads them when jobs change (live updates).
import type { PersonStatsDTO, StudioStatsDTO } from '@cycle360/shared';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useJobs } from './store';

export type Period = StudioStatsDTO['period'];

/** Changes whenever a job moves stage, so stats reload after live updates (not on every label tick). */
function useJobsKey() {
  const { jobs } = useJobs();
  return useMemo(() => jobs.map((j) => `${j.id}:${j.stage}:${j.rowVersion}`).join('|'), [jobs]);
}

function useLoad<T>(path: string | null) {
  const key = useJobsKey();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    const t = window.setTimeout(() => {
      api.get<T>(path).then((d) => { if (live) { setData(d); setError(null); } })
        .catch((e) => { if (live) setError(e instanceof Error ? e.message : 'Couldn’t load the stats.'); });
    }, 200);
    return () => { live = false; window.clearTimeout(t); };
  }, [path, key]);
  return { data, error };
}

export function useStudioStats(period: Period, client = '', user = '', enabled = true) {
  const q = new URLSearchParams({ period, ...(client ? { client } : {}), ...(user ? { user } : {}) });
  return useLoad<StudioStatsDTO>(enabled ? `/stats/studio?${q}` : null);
}

export function usePersonStats(id: string | 'me') {
  return useLoad<PersonStatsDTO>(id === 'me' ? '/stats/me' : `/stats/people/${id}`);
}

/** Studio minutes → "45 min", "6.4 h" or "1.6 d" (a studio day is 10 hours). */
export function fmtMin(min: number | null | undefined) {
  if (min == null) return '—';
  if (min < 60) return `${Math.round(min)} min`;
  if (min < 600) return `${(min / 60).toFixed(1)} h`;
  return `${(min / 600).toFixed(1)} d`;
}
/** Logged time: "25 min", "7.5 h", "148 h". */
export const fmtHours = (min: number) => (min < 60 ? `${Math.round(min)} min` : min < 600 ? `${(min / 60).toFixed(1)} h` : `${Math.round(min / 60)} h`);

/** "+12%" / "−3" style change vs the previous period. */
export function delta(now: number, prev: number, asPct = true) {
  if (!asPct || prev === 0) { const d = now - prev; return d === 0 ? '0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`; }
  const p = Math.round(((now - prev) / prev) * 100);
  return p === 0 ? '0%' : `${p > 0 ? '+' : '−'}${Math.abs(p)}%`;
}
