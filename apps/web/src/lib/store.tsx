// Jobs from the server. Screens read `jobs` and call `dispatch`; every change goes through the API,
// which enforces the life-cycle rules. Live updates (lib/live.tsx) reload single jobs as they change;
// the whole list also reloads when the window regains focus and every 5 minutes as a safety net.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ClientDTO, CreateJobInput, JobDTO, JobTypeDTO, UserDTO } from '@cycle360/shared';
import { useToast } from '../components/ui';
import type { Job } from '../data/types';
import { api, ApiFailure } from './api';
import { present } from './present';
import { useSession } from './session';

type Action =
  | { type: 'approve'; id: string }
  | { type: 'requestChanges'; id: string; note: string; reasons?: string[]; newRequest?: boolean }
  | { type: 'start'; id: string }
  | { type: 'submit'; id: string; note: string; fileIds?: string[] }
  | { type: 'create'; job: CreateJobInput };

interface Store {
  jobs: Job[];
  loading: boolean;
  error: string | null;
  dispatch: (a: Action & { by?: UserDTO }) => Promise<boolean>;
  byId: (id: string) => Job | undefined;
  refresh: () => Promise<void>;
  /** Reload one job (after a live event); drops it if it's no longer visible to you. */
  refreshJob: (id: string) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

export function JobsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const toast = useToast();
  const [dtos, setDtos] = useState<JobDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0); // re-present labels ("2 h ago") every refresh

  const refresh = useCallback(async () => {
    if (!user || user.mustChangePassword) return;
    try {
      const r = await api.get<{ jobs: JobDTO[] }>('/jobs');
      setDtos(r.jobs);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : 'Couldn’t load jobs.');
    } finally {
      setLoading(false);
      setTick((t) => t + 1);
    }
  }, [user]);

  useEffect(() => {
    if (!user) { setDtos([]); setLoading(true); return; }
    refresh();
    const timer = window.setInterval(refresh, 300_000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [user, refresh]);

  const dispatch = useCallback(async (a: Action): Promise<boolean> => {
    const replace = (job: JobDTO) => setDtos((list) => (list.some((j) => j.id === job.id) ? list.map((j) => (j.id === job.id ? job : j)) : [job, ...list]));
    try {
      if (a.type === 'create') {
        replace((await api.post<{ job: JobDTO }>('/jobs', a.job)).job);
        return true;
      }
      const current = dtos.find((j) => j.id === a.id);
      if (!current) throw new ApiFailure(404, 'not_found', 'That job isn’t loaded. Refresh and try again.');
      const rowVersion = current.rowVersion;
      const path = `/jobs/${a.id}`;
      let res: { job: JobDTO };
      switch (a.type) {
        case 'start': res = await api.post(`${path}/start`, { rowVersion }); break;
        case 'submit': res = await api.post(`${path}/versions`, { rowVersion, note: a.note, fileIds: a.fileIds ?? [] }); break;
        case 'approve':
          res = current.stage === 'with_client'
            ? await api.post(`${path}/client-reply`, { rowVersion, decision: 'approved' })
            : await api.post(`${path}/approve`, { rowVersion });
          break;
        case 'requestChanges':
          res = current.stage === 'with_client'
            ? await api.post(`${path}/client-reply`, { rowVersion, decision: 'changes', note: a.note, newRequest: !!a.newRequest })
            : await api.post(`${path}/request-changes`, { rowVersion, note: a.note, reasons: a.reasons ?? [] });
          break;
      }
      replace(res.job);
      return true;
    } catch (e) {
      toast(e instanceof ApiFailure ? e.message : 'That didn’t work. Try again.', 'error');
      if (e instanceof ApiFailure && e.status === 409) refresh();
      return false;
    }
  }, [dtos, refresh, toast]);

  const refreshJob = useCallback(async (id: string) => {
    try {
      const { job } = await api.get<{ job: JobDTO }>(`/jobs/${id}`);
      setDtos((list) => (list.some((j) => j.id === id) ? list.map((j) => (j.id === id ? job : j)) : [job, ...list]));
    } catch (e) {
      if (e instanceof ApiFailure && (e.status === 403 || e.status === 404)) setDtos((list) => list.filter((j) => j.id !== id));
    }
  }, []);

  const jobs = useMemo(() => {
    const now = new Date();
    return dtos.map((d) => present(d, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dtos, tick]);

  const value = useMemo(() => ({ jobs, loading, error, dispatch, refresh, refreshJob, byId: (id: string) => jobs.find((j) => j.id === id) }), [jobs, loading, error, dispatch, refresh, refreshJob]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJobs() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useJobs must be used inside JobsProvider');
  return s;
}

/** Team members (staff only), for assigning and the team load panel. */
export function useTeam() {
  const { user } = useSession();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const reload = useCallback(async () => {
    if (!user || user.role === 'member') return;
    try { setUsers((await api.get<{ users: UserDTO[] }>('/users')).users); } catch { /* shown elsewhere */ }
  }, [user]);
  useEffect(() => { reload(); }, [reload]);
  return { users, reload };
}

/** Job types and clients for the Assign form. */
export function useLookups() {
  const { user } = useSession();
  const [jobTypes, setTypes] = useState<JobTypeDTO[]>([]);
  const [clients, setClients] = useState<ClientDTO[]>([]);
  useEffect(() => {
    if (!user || user.role === 'member') return;
    api.get<{ jobTypes: JobTypeDTO[] }>('/job-types').then((r) => setTypes(r.jobTypes)).catch(() => {});
    api.get<{ clients: ClientDTO[] }>('/clients').then((r) => setClients(r.clients)).catch(() => {});
  }, [user]);
  return { jobTypes, clients };
}
