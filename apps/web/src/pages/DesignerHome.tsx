// Designer / editor workspace (approved screen: Designer).
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Star } from '../components/Icon';
import { JobBadge, PageHead, Seg, Tile, useToast } from '../components/ui';
import { STATS } from '../data/mock';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { nasPath } from '@cycle360/shared';
import { isOpen, todayLabel } from '../lib/present';

const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');

export function DesignerHome() {
  const user = useUser();
  const { jobs, dispatch } = useJobs();
  const toast = useToast();
  const [tab, setTab] = useState<'today' | 'week' | 'done'>('today');
  // Phase 4 saves timer sessions to the time log; for now the timer runs in this window only.
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  const mine = jobs.filter((j) => j.assigneeId === user.id);
  const open = mine.filter(isOpen);
  const done = mine.filter((j) => j.stage === 'approved');
  // Today = everything on your desk now; This week adds what the client already approved.
  const week = [...open, ...done];
  const shown = tab === 'today' ? open : tab === 'week' ? week : done;
  const correction = open.find((j) => j.stage === 'changes');
  const working = correction ?? open.find((j) => j.stage === 'in_progress') ?? open.find((j) => j.stage === 'assigned');
  const nextDue = open.filter((j) => j.dueToday && j.stage !== 'changes').sort((a, b) => a.dto.dueAt.localeCompare(b.dto.dueAt))[0];
  const stats = STATS.team.find((t) => t.name === user.name) ?? { delivered: done.length, avg: '—', firstTime: 0, rating: 0, week: [0, 0, 0, 0, 0, 0] };
  const maxWeek = Math.max(1, ...stats.week);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  return (
    <>
      <PageHead
        live eyebrow={`${user.title} · ${todayLabel()}`} title="Hi" accent={user.name} after={`, ${open.length} job${open.length === 1 ? '' : 's'} today`}
        summary={<>{nextDue ? <>Next due: {nextDue.client} {nextDue.title.toLowerCase()} at {nextDue.due.replace('Today, ', '').replace(':00', '')}.</> : 'Nothing else is due today.'}{correction && <> One correction came back from {correction.changes?.by.split(' ')[0]}.</>}</>}
        actions={working && (
          <div className="timer-card bc-glass">
            <div><div className="lbl">Working on</div><div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{working.client} · {working.title}</div></div>
            <span className="timer" role="timer" aria-label={`Timer ${fmt(seconds)}`}>{fmt(seconds)}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="bc-btn bc-btn--secondary icon-btn" style={{ width: 44, height: 44 }} aria-label={running ? 'Pause timer' : 'Resume timer'} onClick={() => setRunning((r) => !r)}>
                <Icon name={running ? 'pause' : 'play'} size={16} fill />
              </button>
              <a href="#upload" className="bc-btn bc-btn--primary bc-btn--round">Send for review</a>
            </div>
          </div>
        )}
      />

      <section className="split">
        <div className="split__main">
          <div className="bc-glass panel--list">
            <div className="panel__head">
              <div><div className="lbl">Assigned by {mine[0]?.assignedBy ?? 'Admin'}</div><h2 className="h2" style={{ marginTop: 4 }}>{tab === 'done' ? 'Done' : tab === 'week' ? 'This week' : 'Today’s jobs'}</h2></div>
              <Seg label="Filter" value={tab} onChange={setTab} options={[
                { value: 'today', label: `Today · ${open.length}` }, { value: 'week', label: `This week · ${week.length}` }, { value: 'done', label: `Done · ${done.length}` },
              ]} />
            </div>
            {shown.map((j) => <MyJobRow key={j.id} job={j} onStart={async () => { if (await dispatch({ type: 'start', id: j.id })) { toast(`Started ${j.client} · ${j.title}`); setRunning(true); } }} />)}
            {shown.length === 0 && <div className="empty">No jobs here yet.</div>}
          </div>
          {working && <UploadPanel key={working.id} job={working} />}
        </div>

        <div className="split__side">
          {correction?.changes && (
            <div className="hero hero--changes">
              <div className="lbl">Changes requested · round {correction.round - 1}</div>
              <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.35 }}>“{correction.changes.note}”</div>
              <div className="small">{correction.changes.by} · {correction.changes.from === 'client' ? 'Client' : correction.changes.from === 'admin' ? 'Admin' : 'Super Admin'} · {correction.changes.at} · {correction.client} {correction.title}</div>
              <Link to={`/approvals/${correction.id}`} className="hero__link">Open v{correction.versions.length || 1} with notes</Link>
            </div>
          )}
          <div className="panel bc-glass">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16 }}>
              <div><div className="lbl">My week · sample</div><h2 className="h2 h2--sm" style={{ marginTop: 4 }}>{stats.rating >= 4.5 ? 'You’re on a roll' : 'Your week so far'}</h2></div>
              {stats.rating > 0 && <span className="star" style={{ font: '600 20px var(--font-display)' }}><Star size={18} />{stats.rating.toFixed(1)}</span>}
            </div>
            <div className="mini-stats">
              <div className="mini-stat"><div className="lbl">Delivered</div><div className="num">{stats.delivered}</div></div>
              <div className="mini-stat"><div className="lbl">Avg. time</div><div className="num">{stats.avg.replace(' ', '')}</div></div>
              <div className="mini-stat"><div className="lbl">First-time</div><div className="num">{stats.firstTime}%</div></div>
            </div>
            <div className="week-bars" role="img" aria-label={`Delivered Monday to Saturday: ${stats.week.join(', ')}`}>
              {stats.week.map((n, i) => <span key={i} className={n === maxWeek ? 'hot' : ''} style={{ height: `${Math.max(8, (n / maxWeek) * 100)}%` }} />)}
            </div>
            <div className="week-labels"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 12 }}>Shift · today</div>
            <div className="load-row__top"><span>10:00 AM – 8:00 PM</span><b>Mon – Sat</b></div>
            <div className="caption" style={{ marginTop: 8 }}>Rush days can extend the shift; Admin sets them. Logged hours arrive with the time log in Phase 4.</div>
          </div>
        </div>
      </section>
    </>
  );
}

function MyJobRow({ job, onStart }: { job: Job; onStart: () => void }) {
  let action = <Link className="bc-btn bc-btn--secondary bc-btn--sm" to={`/approvals/${job.id}`}>View</Link>;
  if (job.stage === 'assigned') action = <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm" onClick={onStart}>Start</button>;
  if (job.stage === 'changes' || job.stage === 'in_progress') action = <a className="bc-btn bc-btn--primary bc-btn--sm" href="#upload">Upload v{job.versions.length + 1}</a>;
  return (
    <div className="row">
      <Tile kind={job.kind} />
      <div className="row__body">
        <div className="row__title"><Link to={`/approvals/${job.id}`}>{job.client} · {job.title}</Link></div>
        <div className="row__sub">{job.stage === 'changes' ? `Correction round ${job.round - 1} · due ${job.due.replace('Today, ', '').replace(':00', '')}` : job.sub}</div>
      </div>
      <JobBadge job={job} />
      {action}
    </div>
  );
}

function UploadPanel({ job }: { job: Job }) {
  const { dispatch } = useJobs();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const n = job.versions.length + 1;
  const MAX = 2 * 1024 ** 3;
  const OK = /\.(psd|ai|pdf|jpe?g|png|mp4|mov)$/i;

  function add(list: FileList | null) {
    if (!list) return;
    const picked = Array.from(list);
    const bad = picked.find((f) => !OK.test(f.name) || f.size > MAX);
    if (bad) { setError(`${bad.name} can’t be sent: use PSD, AI, PDF, JPG, PNG, MP4 or MOV up to 2 GB.`); return; }
    setError('');
    setFiles((f) => [...f, ...picked]);
  }
  function drop(e: DragEvent) { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!files.length && !note.trim()) { setError('Add a file or describe what changed in this version.'); return; }
    setBusy(true);
    const ok = await dispatch({ type: 'submit', id: job.id, note: note.trim() });
    setBusy(false);
    if (!ok) return;
    toast(`v${n} of ${job.client} · ${job.title} sent for Admin review`);
    setFiles([]); setNote(''); setError('');
  }

  return (
    <div id="upload" className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 16, scrollMarginTop: 24 }}>
      <div><div className="lbl">Upload · {job.client} · {job.title}</div><h2 className="h2" style={{ marginTop: 4 }}>Send version {n}</h2></div>
      <div className={`dropzone${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <span className="dropzone__icon" aria-hidden="true"><Icon name="upload" size={24} /></span>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Drop PSD, AI, PDF, JPG or MP4 here</div>
        <div className="small muted">or <button type="button" className="link-btn" onClick={() => input.current?.click()}>browse files</button> · up to 2 GB</div>
        <input ref={input} type="file" multiple hidden onChange={(e) => add(e.target.files)} />
        {files.length > 0 && <div className="files">{files.map((f, i) => <span key={i} className="bc-badge bc-badge--progress"><Icon name="file" size={12} />{f.name}</span>)}</div>}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 13 }}><span className="muted">Saves to</span><code className="path">{nasPath(job.client, job.assigneeName, job.title, job.createdAt, n)}</code></div>
      <p className="caption">Files are saved to the NAS from Phase 4. For now Cycle 360 records the version and your note; keep sharing the files the usual way.</p>
      <label htmlFor="vnote" className="field-label">What changed in this version?</label>
      <input id="vnote" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={job.changes ? 'QR code enlarged to 30 mm, address line fixed' : 'First version, 2 options'} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button type="button" className="bc-btn bc-btn--primary bc-btn--round bc-btn--lg" onClick={send} disabled={busy}>{busy ? 'Sending…' : 'Send for Admin review'}</button></div>
    </div>
  );
}
