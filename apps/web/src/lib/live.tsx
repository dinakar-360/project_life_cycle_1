// Live connection (Server-Sent Events), the bell, desktop pop-ups and the work timer.
// One EventSource per tab; the browser reconnects by itself and we reload what changed.
import type { NotificationDTO, TimeEntryDTO } from '@cycle360/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../components/ui';
import { api, ApiFailure } from './api';
import { useSession } from './session';
import { useJobs } from './store';
import { desktop, notificationLink } from './desktop';

type LiveStatus = 'connecting' | 'live' | 'reconnecting';
type Popups = 'unsupported' | 'default' | 'granted' | 'denied';

interface Live {
  status: LiveStatus;
  notifications: NotificationDTO[];
  unread: number;
  markRead: (ids?: string[]) => Promise<void>;
  popups: Popups;
  enablePopups: () => Promise<void>;
  running: TimeEntryDTO | null;
  timerVersion: number;
  startTimer: (jobId: string) => Promise<boolean>;
  stopTimer: () => Promise<boolean>;
}

const Ctx = createContext<Live | null>(null);
const popupState = (): Popups => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const { refresh, refreshJob } = useJobs();
  const toast = useToast();
  const navigate = useNavigate();
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [unread, setUnread] = useState(0);
  const [popups, setPopups] = useState<Popups>(popupState);
  const [running, setRunning] = useState<TimeEntryDTO | null>(null);
  const [timerVersion, setTimerVersion] = useState(0);
  const handlers = useRef({ refresh, refreshJob, navigate });
  handlers.current = { refresh, refreshJob, navigate };
  const ready = !!user && !user.mustChangePassword;

  const loadBell = useCallback(async () => {
    try {
      const r = await api.get<{ notifications: NotificationDTO[]; unread: number }>('/notifications');
      setNotifications(r.notifications); setUnread(r.unread);
    } catch { /* the bell just stays as it was */ }
  }, []);
  const loadTimer = useCallback(async () => {
    try { setRunning((await api.get<{ running: TimeEntryDTO | null }>('/time')).running); } catch { /* keep */ }
    setTimerVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void loadBell(); void loadTimer();
    const es = new EventSource('/api/v1/events');
    let wasDown = false;
    const pending = new Set<string>();
    let flush: number | undefined;
    const queueJob = (id: string) => {
      pending.add(id);
      window.clearTimeout(flush);
      flush = window.setTimeout(() => { for (const j of pending) void handlers.current.refreshJob(j); pending.clear(); }, 150);
    };
    es.onopen = () => {
      setStatus('live');
      if (wasDown) { void handlers.current.refresh(); void loadBell(); void loadTimer(); }
      wasDown = false;
    };
    es.onerror = () => { setStatus('reconnecting'); wasDown = true; };
    es.addEventListener('job.changed', (e) => queueJob(JSON.parse((e as MessageEvent).data).jobId));
    es.addEventListener('file.ready', (e) => queueJob(JSON.parse((e as MessageEvent).data).jobId));
    es.addEventListener('timer.changed', () => void loadTimer());
    es.addEventListener('notification.new', (e) => {
      const n = JSON.parse((e as MessageEvent).data).notification as NotificationDTO;
      setNotifications((list) => [n, ...list.filter((x) => x.id !== n.id)].slice(0, 50));
      setUnread((u) => u + 1);
      if (document.hidden && popupState() === 'granted') {
        const pop = new Notification(n.title, { body: n.body, tag: n.id, icon: '/favicon.svg' });
        pop.onclick = () => { const d = desktop(); if (d) d.focus(); else window.focus(); const to = notificationLink(n); if (to) handlers.current.navigate(to); pop.close(); };
      }
    });
    return () => { es.close(); window.clearTimeout(flush); setStatus('connecting'); };
  }, [ready, loadBell, loadTimer]);

  const markRead = useCallback(async (ids?: string[]) => {
    try {
      const r = await api.post<{ unread: number }>('/notifications/read', ids ? { ids } : {});
      const now = new Date().toISOString();
      setNotifications((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, readAt: n.readAt ?? now } : n)));
      setUnread(r.unread);
    } catch { /* ignore */ }
  }, []);

  const enablePopups = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    setPopups(await Notification.requestPermission());
  }, []);

  const startTimer = useCallback(async (jobId: string) => {
    try { setRunning((await api.post<{ running: TimeEntryDTO }>('/time/start', { jobId })).running); setTimerVersion((v) => v + 1); return true; }
    catch (e) { toast(e instanceof ApiFailure ? e.message : 'The timer didn’t start. Try again.', 'error'); return false; }
  }, [toast]);
  const stopTimer = useCallback(async () => {
    try { await api.post('/time/stop'); setRunning(null); setTimerVersion((v) => v + 1); return true; }
    catch (e) { toast(e instanceof ApiFailure ? e.message : 'The timer didn’t stop. Try again.', 'error'); return false; }
  }, [toast]);

  useEffect(() => { desktop()?.setUnread(unread); }, [unread]);

  const value = useMemo(() => ({ status, notifications, unread, markRead, popups, enablePopups, running, timerVersion, startTimer, stopTimer }),
    [status, notifications, unread, markRead, popups, enablePopups, running, timerVersion, startTimer, stopTimer]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLive() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLive must be used inside LiveProvider');
  return v;
}
