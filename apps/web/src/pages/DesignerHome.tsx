// Designer / editor workspace (approved screen: Designer).
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { FileDTO } from '@cycle360/shared';
import { Link } from 'react-router-dom';
import { Icon, Star } from '../components/Icon';
import { JobBadge, PageHead, Seg, Tile, useToast } from '../components/ui';
import { fmtHours, fmtMin, usePersonStats } from '../lib/stats';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { useLive } from '../lib/live';
import { ApiFailure, api, previewUrl, uploadFile } from '../lib/api';
import { nasPath } from '@cycle360/shared';
import { isOpen, todayLabel } from '../lib/present';

const fmt = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');

export function DesignerHome() {
  const user = useUser();
  const { jobs, dispatch } = useJobs();
  const toast = useToast();
  const [tab, setTab] = useState<'today' | 'week' | 'done'>('today');
  const { running, startTimer, stopTimer } = useLive();
  const [now, setNow] = useState(() => Date.now());

  const mine = jobs.filter((j) => j.assigneeId === user.id);
  const open = mine.filter(isOpen);
  const done = mine.filter((j) => j.stage === 'approved');
  // Today = everything on your desk now; This week adds what the client already approved.
  const week = [...open, ...done];
  const shown = tab === 'today' ? open : tab === 'week' ? week : done;
  const correction = open.find((j) => j.stage === 'changes');
  const working = correction ?? open.find((j) => j.stage === 'in_progress') ?? open.find((j) => j.stage === 'assigned');
  const nextDue = open.filter((j) => j.dueToday && j.stage !== 'changes').sort((a, b) => a.dto.dueAt.localeCompare(b.dto.dueAt))[0];
  const { data: stats } = usePersonStats('me');
  const hoursWeek = stats?.week ?? [];
  const maxWeek = Math.max(60, ...hoursWeek.map((d) => d.min));
  const rating = stats?.rating.rating ?? null;

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  const timerJob = running ? mine.find((j) => j.id === running.jobId) : working;
  const seconds = running ? Math.max(0, Math.floor((now - new Date(running.startedAt).getTime()) / 1000)) : 0;
  const canTime = timerJob && (timerJob.stage === 'in_progress' || timerJob.stage === 'changes');

  return (
    <>
      <PageHead
        live eyebrow={`${user.title} · ${todayLabel()}`} title="Hi" accent={user.name} after={`, ${open.length} job${open.length === 1 ? '' : 's'} today`}
        summary={<>{nextDue ? <>Next due: {nextDue.client} {nextDue.title.toLowerCase()} at {nextDue.due.replace('Today, ', '').replace(':00', '')}.</> : 'Nothing else is due today.'}{correction && <> One correction came back from {correction.changes?.by.split(' ')[0]}.</>}</>}
        actions={timerJob && (
          <div className="timer-card bc-glass">
            <div>
              <div className="lbl">{running ? 'Timer running' : 'Working on'}</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{timerJob.client} · {timerJob.title}</div>
              <div className="small muted" style={{ marginTop: 2 }}>{running ? 'Stops by itself at the end of the studio day' : canTime ? 'Press play when you start working' : 'Start the job to use the timer'}</div>
            </div>
            <span className="timer" role="timer" aria-label={`Timer ${fmt(seconds)}`}>{fmt(seconds)}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="bc-btn bc-btn--secondary icon-btn" style={{ width: 44, height: 44 }} disabled={!running && !canTime}
                aria-label={running ? 'Stop timer' : 'Start timer'} onClick={() => (running ? stopTimer() : startTimer(timerJob.id))}>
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
            {shown.map((j) => <MyJobRow key={j.id} job={j} onStart={async () => { if (await dispatch({ type: 'start', id: j.id })) { toast(`Started ${j.client} · ${j.title}; timer running`); await startTimer(j.id); } }} />)}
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
              <div><div className="lbl">My stats · <Link to="/my-stats">details</Link></div><h2 className="h2 h2--sm" style={{ marginTop: 4 }}>{rating != null && rating >= 4.5 ? 'You’re on a roll' : 'Your week so far'}</h2></div>
              {rating != null && <span className="star" style={{ font: '600 20px var(--font-display)' }} title="Your rating, last 90 days"><Star size={18} />{rating.toFixed(1)}</span>}
            </div>
            <div className="mini-stats">
              <div className="mini-stat"><div className="lbl">Delivered · month</div><div className="num">{stats?.deliveredMonth ?? '—'}</div></div>
              <div className="mini-stat"><div className="lbl">Avg. time</div><div className="num">{fmtMin(stats?.avgTurnMin).replace(' ', '')}</div></div>
              <div className="mini-stat"><div className="lbl">First-time</div><div className="num">{stats?.rating.jobs ? `${stats.rating.firstTime}%` : '—'}</div></div>
            </div>
            <div className="week-bars" role="img" aria-label={`Hours logged Monday to Saturday: ${hoursWeek.map((d) => (d.min / 60).toFixed(1)).join(', ')}`}>
              {hoursWeek.map((d) => <span key={d.label} className={d.min === maxWeek && d.min > 0 ? 'hot' : ''} style={{ height: `${Math.max(6, (d.min / maxWeek) * 100)}%` }} />)}
            </div>
            <div className="week-labels"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
            <div className="caption" style={{ marginTop: 8 }}>Hours logged this week: {fmtHours(hoursWeek.reduce((a, d) => a + d.min, 0))}</div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 12 }}>Shift · today</div>
            <div className="load-row__top"><span>10:00 AM – 8:00 PM</span><b>Mon – Sat</b></div>
            <div className="caption" style={{ marginTop: 8 }}>Rush days can extend the shift; Admin sets them. See your hours, and add time you missed, in the <Link to="/time">time log</Link>.</div>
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

type Local = { key: string; file: File; pct: number; speed: number; error?: string; abort: AbortController };
const OK_EXT = /\.(psd|ai|pdf|jpe?g|png|tiff?|mp4|mov)$/i;
const size = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : b >= 1024 ** 2 ? `${(b / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function UploadPanel({ job }: { job: Job }) {
  const { dispatch, refreshJob } = useJobs();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [local, setLocal] = useState<Local[]>([]);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const n = job.versions.length + 1;
  const MAX = 2 * 1024 ** 3;
  const server = job.dto.pendingFiles;
  const uploading = local.some((l) => !l.error);
  const patch = (key: string, p: Partial<Local>) => setLocal((list) => list.map((l) => (l.key === key ? { ...l, ...p } : l)));

  function add(list: FileList | null) {
    if (!list) return;
    setError('');
    for (const file of Array.from(list)) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      const abort = new AbortController();
      const bad = !OK_EXT.test(file.name) ? 'Not sent: use PSD, AI, PDF, JPG, PNG, TIFF, MP4 or MOV' : file.size > MAX ? 'Not sent: over 2 GB' : '';
      setLocal((l) => [...l, { key, file, pct: 0, speed: 0, error: bad || undefined, abort }]);
      if (bad) continue;
      uploadFile(job.id, file, (pct, speed) => patch(key, { pct, speed }), abort.signal)
        .then(async () => { await refreshJob(job.id); setLocal((l) => l.filter((x) => x.key !== key)); })
        .catch((e) => patch(key, { error: e instanceof ApiFailure ? e.message : 'The upload didn’t finish.' }));
    }
  }
  function drop(e: DragEvent) { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }
  async function remove(f: FileDTO) {
    try { await api.del(`/files/${f.id}`); await refreshJob(job.id); } catch (e) { toast(e instanceof ApiFailure ? e.message : 'Couldn’t remove it.', 'error'); }
  }
  async function send() {
    if (!server.length) { setError('Upload at least one file for this version.'); return; }
    setBusy(true);
    const ok = await dispatch({ type: 'submit', id: job.id, note: note.trim(), fileIds: server.map((f) => f.id) });
    setBusy(false);
    if (!ok) return;
    toast(`v${n} of ${job.client} · ${job.title} sent for Admin review`);
    setLocal([]); setNote(''); setError('');
  }

  return (
    <div id="upload" className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 14, scrollMarginTop: 90 }}>
      <div><div className="lbl">Upload · {job.client} · {job.title}</div><h2 className="h2" style={{ marginTop: 4 }}>Send version {n}</h2></div>
      <div className={`dropzone${over ? ' over' : ''}${server.length || local.length ? ' dropzone--compact' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <span className="dropzone__icon" aria-hidden="true"><Icon name="upload" size={22} /></span>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Drop PSD, AI, PDF, JPG, PNG or MP4 here</div>
          <div className="small muted">or <button type="button" className="link-btn" onClick={() => input.current?.click()}>browse files</button> · up to 2 GB each</div>
        </div>
        <input ref={input} type="file" multiple hidden accept=".psd,.ai,.pdf,.jpg,.jpeg,.png,.tif,.tiff,.mp4,.mov" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      </div>
      {(server.length > 0 || local.length > 0) && (
        <ul className="up-list" aria-label="Files for this version">
          {server.map((f) => (
            <li key={f.id} className="up up--done">
              <span className="up__thumb">{f.hasPreview ? <img src={previewUrl(f.id)} alt="" /> : <Icon name={f.mime.startsWith('video/') ? 'play' : 'file'} size={16} />}</span>
              <span className="up__body">
                <span className="up__name"><b>{f.name}</b><span className="small muted">{size(f.size)}</span></span>
                <span className="small muted">{f.status === 'processing' ? 'Uploaded · making preview…' : <><Icon name="check" size={12} /> Ready{f.pages ? ` · ${f.pages} pages` : ''}{f.durationS ? ` · ${Math.round(f.durationS)} s` : ''}</>}</span>
              </span>
              <button type="button" className="icon-x" aria-label={`Remove ${f.name}`} onClick={() => remove(f)}>×</button>
            </li>
          ))}
          {local.map((l) => (
            <li key={l.key} className={`up ${l.error ? 'up--bad' : 'up--up'}`}>
              <span className="up__thumb"><Icon name="file" size={16} /></span>
              <span className="up__body">
                <span className="up__name"><b>{l.file.name}</b><span className="small muted">{size(l.file.size)}</span></span>
                {!l.error && <span className="up__bar"><i style={{ width: `${l.pct}%` }} /></span>}
                <span className={`small ${l.error ? 'field-error' : 'muted'}`}>{l.error ?? `${l.pct}%${l.speed ? ` · ${size(l.speed)}/s` : ''}`}</span>
              </span>
              <button type="button" className="icon-x" aria-label={`Remove ${l.file.name}`} onClick={() => { l.abort.abort(); setLocal((x) => x.filter((y) => y.key !== l.key)); }}>×</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, fontSize: 13 }}><span className="muted">Saves to</span><code className="path">{nasPath(job.client, job.assigneeName, job.title, job.createdAt, n)}</code></div>
      <label htmlFor="vnote" className="field-label">What changed in this version?</label>
      <input id="vnote" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={job.changes ? 'QR code enlarged to 30 mm, address line fixed' : 'First version, 2 options'} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span className="small muted">{uploading ? 'Send unlocks when uploads finish' : server.length ? `${server.length} file${server.length === 1 ? '' : 's'} ready` : 'Big PSD/AI working files stay in 02-Working'}</span>
        <button type="button" className="bc-btn bc-btn--primary bc-btn--round bc-btn--lg" onClick={send} disabled={busy || uploading || !server.length}>{busy ? 'Sending…' : 'Send for Admin review'}</button>
      </div>
    </div>
  );
}
