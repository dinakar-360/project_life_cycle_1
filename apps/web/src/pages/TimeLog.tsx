// Time log (designers and editors): today's and yesterday's timer sessions, plus time added by hand.
import { istDayKey, type TimeEntryDTO } from '@cycle360/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { Badge, PageHead, useToast } from '../components/ui';
import { api, ApiFailure } from '../lib/api';
import { useLive } from '../lib/live';
import { todayLabel } from '../lib/present';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';

const hm = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const REASON: Record<string, string> = { switched: 'switched job', submitted: 'version sent', day_end: 'stopped at day end', reassigned: 'job reassigned', cancelled: 'job cancelled' };

export function TimeLog() {
  const user = useUser();
  const { jobs } = useJobs();
  const { timerVersion, running } = useLive();
  const toast = useToast();
  const [entries, setEntries] = useState<TimeEntryDTO[]>([]);
  const [form, setForm] = useState({ jobId: '', day: 'today', from: '', to: '', note: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try { setEntries((await api.get<{ entries: TimeEntryDTO[] }>('/time')).entries); } catch { /* keep the list */ }
  }, []);
  useEffect(() => { void load(); }, [load, timerVersion]);
  useEffect(() => { if (!running) return; const t = window.setInterval(() => setTick((x) => x + 1), 30_000); return () => window.clearInterval(t); }, [running]);

  const mine = jobs.filter((j) => j.assigneeId === user.id && j.stage !== 'cancelled');
  const todayKey = istDayKey(new Date());
  const yesterdayKey = istDayKey(new Date(Date.now() - 86_400_000));
  const minutes = (e: TimeEntryDTO) => e.endedAt ? e.minutes : Math.round((Date.now() - new Date(e.startedAt).getTime()) / 60_000);
  const days = [
    { key: todayKey, label: `Today · ${todayLabel()}` },
    { key: yesterdayKey, label: 'Yesterday' },
  ].map((d) => {
    const list = entries.filter((e) => istDayKey(new Date(e.startedAt)) === d.key);
    return { ...d, list, total: list.reduce((a, e) => a + minutes(e), 0) };
  });

  async function add(e: FormEvent) {
    e.preventDefault();
    setError('');
    const key = form.day === 'today' ? todayKey : yesterdayKey;
    if (!form.jobId || !form.from || !form.to) { setError('Pick the job and both times.'); return; }
    setBusy(true);
    try {
      await api.post('/time/manual', { jobId: form.jobId, from: `${key}T${form.from}:00+05:30`, to: `${key}T${form.to}:00+05:30`, note: form.note });
      toast('Time added');
      setForm((f) => ({ ...f, from: '', to: '', note: '' }));
      await load();
    } catch (err) {
      setError(err instanceof ApiFailure ? err.message : 'Couldn’t add that time.');
    } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead eyebrow={`${user.title} · time`} title="Time" accent="log" summary="Your timer sessions per job. The timer stops by itself at the end of the studio day; add anything you missed with a note." />
      <section className="split">
        <div className="split__main">
          {days.map((d) => (
            <div key={d.key} className="panel bc-glass">
              <div className="timelog__head"><b>{d.label}</b><span className="small muted">{hm(d.total)} logged</span></div>
              <div className="timelog">
                {d.list.length === 0 && <div className="empty small">No time logged.</div>}
                {d.list.map((e) => (
                  <div key={e.id} className="timelog__row">
                    <span className="timelog__when">{clock(e.startedAt)}–{e.endedAt ? clock(e.endedAt) : 'now'}</span>
                    <span className="timelog__job">{e.client} · {e.job}{e.note && <span className="small muted"> · {e.note}</span>}{e.stopReason && REASON[e.stopReason] && <span className="small muted"> · {REASON[e.stopReason]}</span>}</span>
                    {e.source === 'manual' ? <Badge tone="changes" small>Added by hand</Badge> : !e.endedAt ? <Badge tone="progress" small>Running</Badge> : <span />}
                    <b className="timelog__dur">{hm(minutes(e))}</b>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="split__side">
          <form className="panel bc-glass" onSubmit={add} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><div className="lbl">Missed the timer?</div><h2 className="h2 h2--sm" style={{ marginTop: 4 }}>Add time by hand</h2></div>
            <label className="field-label" htmlFor="t-job">Job</label>
            <select id="t-job" className="input" value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value })}>
              <option value="">Pick a job</option>
              {mine.map((j) => <option key={j.id} value={j.id}>{j.client} · {j.title}</option>)}
            </select>
            <div className="bc-seg" role="group" aria-label="Day">
              {(['today', 'yesterday'] as const).map((d) => <button key={d} type="button" className="bc-tab" aria-pressed={form.day === d} onClick={() => setForm({ ...form, day: d })}>{d === 'today' ? 'Today' : 'Yesterday'}</button>)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field-label">From<input className="input" type="time" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
              <label className="field-label">To<input className="input" type="time" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
            </div>
            <label className="field-label" htmlFor="t-note">Why was it missed?</label>
            <input id="t-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Client call, colour fixes" />
            {error && <p className="field-error" role="alert">{error}</p>}
            <button type="submit" className="bc-btn bc-btn--primary bc-btn--round" disabled={busy}><Icon name="plus" size={14} /> {busy ? 'Adding…' : 'Add time'}</button>
            <p className="caption">Only today and yesterday, within studio hours. Admins see hand-added time marked as such.</p>
          </form>
        </div>
      </section>
    </>
  );
}
