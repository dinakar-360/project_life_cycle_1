// In-memory job store for the Phase 1 demo. Phase 3 swaps the reducer for API calls
// and live updates from the server; the screens keep using the same hooks.
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { JOBS, USERS } from '../data/mock';
import type { Job, Priority, User } from '../data/types';
import { changesFromRole, nextOnApprove } from './workflow';

type Action =
  | { type: 'approve'; id: string; by: User }
  | { type: 'requestChanges'; id: string; by: User; note: string }
  | { type: 'start'; id: string; by: User }
  | { type: 'submit'; id: string; by: User; note: string }
  | { type: 'create'; job: NewJob; by: User };

export interface NewJob {
  client: string;
  title: string;
  type: string;
  kind: string;
  assigneeId: string;
  priority: Priority;
  due: string;
}

const now = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
const nameOf = (id: string) => USERS.find((u) => u.id === id)?.name ?? id;

function reducer(jobs: Job[], a: Action): Job[] {
  if (a.type === 'create') {
    const id = `j-${Date.now().toString(36)}`;
    const j: Job = {
      id, ...a.job, stage: 'assigned', round: 1, versions: [], dueToday: a.job.due.startsWith('Today'),
      sub: `${a.job.priority === 'rush' ? 'Rush' : a.job.priority === 'high' ? 'High' : 'Normal'} priority · due ${a.job.due}`,
      log: [{ t: now(), text: `${a.by.name} assigned the job to ${nameOf(a.job.assigneeId)}`, tone: 'neutral' }],
      assignedAt: `Today, ${now()}`, timeSpent: '0 min',
    };
    return [j, ...jobs];
  }
  return jobs.map((j) => {
    if (j.id !== a.id) return j;
    const t = now();
    switch (a.type) {
      case 'approve': {
        const stage = nextOnApprove(j.stage);
        const text =
          j.stage === 'with_client' ? `${a.by.name} recorded: client approved` :
          stage === 'with_client' ? `${a.by.name} gave final approval; ready to send to the client` :
          `${a.by.name} approved v${j.versions.length || 1}; sent to Super Admin`;
        const sub =
          stage === 'approved' ? 'client approved just now' :
          stage === 'with_client' ? 'sent to client just now' :
          `Admin approved by ${a.by.name}, ${t}`;
        return { ...j, stage, sub, changes: undefined, log: [{ t, text, tone: stage === 'approved' ? 'approved' : stage === 'with_client' ? 'client' : 'review' }, ...j.log] };
      }
      case 'requestChanges': {
        const from = changesFromRole(a.by.role, j.stage);
        const by = from === 'client' ? `${j.client} (recorded by ${a.by.name})` : a.by.name;
        return {
          ...j, stage: 'changes', round: j.round + 1, sub: `${from === 'client' ? 'client' : a.by.name} · round ${j.round + 1}`,
          changes: { from, by, note: a.note, at: t },
          log: [{ t, text: `${by} requested changes on v${j.versions.length || 1}: ${a.note}`, tone: 'changes' }, ...j.log],
        };
      }
      case 'start':
        return { ...j, stage: 'in_progress', progress: 5, sub: `since ${t}`, log: [{ t, text: `${a.by.name} started the job`, tone: 'progress' }, ...j.log] };
      case 'submit': {
        const n = j.versions.length + 1;
        return {
          ...j, stage: 'admin_review', progress: undefined, sub: `v${n} · sent just now`, changes: undefined,
          versions: [...j.versions, { n, date: 'today', note: a.note }],
          log: [{ t, text: `${a.by.name} uploaded v${n} and sent it for Admin review${a.note ? `: ${a.note}` : ''}`, tone: 'review' }, ...j.log],
        };
      }
    }
  });
}

interface Store {
  jobs: Job[];
  dispatch: (a: Action) => void;
  byId: (id: string) => Job | undefined;
}

const Ctx = createContext<Store | null>(null);

// Keep demo changes across reloads within this browser tab.
const KEY = 'cycle360.demoJobs.v1';
function load(seed: Job[]): Job[] {
  try {
    const saved = sessionStorage.getItem(KEY);
    return saved ? (JSON.parse(saved) as Job[]) : seed;
  } catch {
    return seed;
  }
}

export function JobsProvider({ children }: { children: ReactNode }) {
  const [jobs, dispatch] = useReducer(reducer, JOBS, load);
  useEffect(() => sessionStorage.setItem(KEY, JSON.stringify(jobs)), [jobs]);
  const value = useMemo(() => ({ jobs, dispatch, byId: (id: string) => jobs.find((j) => j.id === id) }), [jobs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJobs() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useJobs must be used inside JobsProvider');
  return s;
}
