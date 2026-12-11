// Creative approval (approved screen: Approval). Also the job detail page for everyone.
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Badge, PageHead, tileBg, useToast } from '../components/ui';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { chainStep, decisionFor, isStaff, nasPath, STAGE, type FileDTO, type Tone } from '@cycle360/shared';
import { fileUrl, previewUrl } from '../lib/api';

const DOT: Record<Tone, string> = {
  progress: '#2f5bff', review: '#f59e0b', changes: '#f24f35', approved: '#16a34a', client: '#0d9488', neutral: '#8a8a94',
};
const REASONS = ['Copy', 'Colours', 'Logo lock-up', 'Size / bleed'];

export function ApprovalDetail() {
  const { id = '' } = useParams();
  const user = useUser();
  const { byId, jobs, loading } = useJobs();
  const job = byId(id);

  if (!job && loading) return <p className="lead" role="status">Loading the job…</p>;
  if (!job) return <Missing text="This job doesn’t exist, was removed, or is assigned to someone else." />;
  if (!isStaff(user.role) && job.assigneeId !== user.id) return <Missing text="This job is assigned to someone else, so you can’t open it." />;

  const queue = jobs.filter((j) => j.stage === job.stage);
  const pos = queue.findIndex((j) => j.id === job.id) + 1;
  const words = job.title.split(' ');
  const head = words.length > 1 ? words[0] : '';
  const accent = words.length > 1 ? words.slice(1).join(' ') : job.title;

  return <Detail key={job.id} job={job} pos={pos} total={queue.length} head={head} accent={accent} />;
}

function Missing({ text }: { text: string }) {
  return (
    <div className="bc-glass soon">
      <div className="lbl">Job</div>
      <h1 className="h2">Can’t open this job</h1>
      <p className="muted">{text}</p>
      <Link to="/" className="bc-btn bc-btn--secondary">Back to home</Link>
    </div>
  );
}

function Detail({ job, pos, total, head, accent }: { job: Job; pos: number; total: number; head: string; accent: string }) {
  const user = useUser();
  const { dispatch } = useJobs();
  const toast = useToast();
  const navigate = useNavigate();
  const versions = job.versions.length ? job.versions : [{ n: 1, date: 'not uploaded', note: '', files: [] as FileDTO[] }];
  const [ver, setVer] = useState(versions[versions.length - 1].n);
  const [zoom, setZoom] = useState(100);
  const [fileIdx, setFileIdx] = useState(0);
  const files = versions.find((v) => v.n === ver)?.files ?? [];
  const file = files[Math.min(fileIdx, files.length - 1)];
  const folder = job.dto.folder ? `NAS / ${job.dto.folder.split('/').join(' / ')}` : '';
  const [compare, setCompare] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [newRequest, setNewRequest] = useState(false);
  const decision = decisionFor(job, { id: user.id, role: user.role });
  const designer = job.assigneeName;
  const [busy, setBusy] = useState(false);
  const step = chainStep(job.stage);
  const staff = isStaff(user.role);

  async function approve() {
    setBusy(true);
    const ok = await dispatch({ type: 'approve', id: job.id });
    setBusy(false);
    if (!ok) return;
    toast(job.stage === 'with_client' ? 'Recorded: client approved. The job is done.' :
      decision.kind === 'review' && decision.approveLabel.includes('client') ? 'Approved. Ready to send to the client.' : 'Approved and sent to Super Admin.');
    navigate(staff ? '/approvals' : '/');
  }
  async function sendBack() {
    if (!note.trim()) { setError(job.stage === 'with_client' ? 'Paste the client’s feedback first.' : `Tell ${designer} what to change.`); return; }
    setBusy(true);
    const ok = await dispatch({ type: 'requestChanges', id: job.id, note: note.trim(), newRequest: job.stage === 'with_client' && newRequest });
    setBusy(false);
    if (!ok) return;
    toast(`Sent back to ${designer} · round ${job.round + 1}`);
    navigate(staff ? '/approvals' : '/');
  }

  const chain = [
    { label: 'Designer' },
    { label: user.role === 'admin' ? 'Admin · you' : 'Admin' },
    { label: user.role === 'super_admin' ? 'Super Admin · you' : 'Super Admin' },
    { label: 'Client' },
    { label: 'Done' },
  ];

  return (
    <>
      <PageHead
        eyebrow={`${job.client} · ${job.type}`} title={head} accent={accent}
        summary={<span className="badges">
          {job.priority === 'rush' && <Badge tone="urgent">Rush · due {job.due.replace('Today, ', '').replace(':00', '')}</Badge>}
          <Badge tone={STAGE[job.stage].tone}>{STAGE[job.stage].label}</Badge>
          <Badge tone="neutral">Round {job.round}</Badge>
        </span>}
        actions={<>
          {file
            ? <a className="bc-btn bc-btn--secondary bc-btn--round" href={fileUrl(file.id)} download><Icon name="download" size={16} />Download</a>
            : <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" disabled title="No files in this version"><Icon name="download" size={16} />Download</button>}
          <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" disabled={!folder} onClick={async () => {
            try { await navigator.clipboard.writeText(folder.replace(/^NAS \/ /, '').split(' / ').join('\\')); toast('Folder path copied. Paste it in File Explorer after the NAS share.'); }
            catch { toast(folder); }
          }}><Icon name="folder" size={16} />Open in NAS</button>
        </>}
      />
      {pos > 0 && staff && (job.stage === 'admin_review' || job.stage === 'superadmin_review') && (
        <Link to="/approvals" className="back-chip bc-glass" style={{ marginTop: -12 }}><Icon name="arrowLeft" size={14} />Approvals · {pos} of {total}</Link>
      )}

      <ol aria-label="Approval chain" className="chain bc-glass">
        {chain.map((c, i) => {
          const state = job.stage === 'approved' || i < step ? 'done' : i === step ? 'now' : 'todo';
          return (
            <ChainStep key={c.label} state={state} last={i === chain.length - 1} nextState={i + 1 < step || job.stage === 'approved' ? 'done' : i + 1 === step ? 'into' : 'todo'}>
              {i === 0 ? <span><b>Designer</b> <span className="muted">· {designer}</span></span> : state === 'todo' ? c.label : <b>{c.label}</b>}
            </ChainStep>
          );
        })}
      </ol>

      <section className="split">
        <div className="lightbox">
          <div className="toolbar">
            <div className="bc-seg" role="group" aria-label="Version">
              {versions.map((v) => (
                <button key={v.n} type="button" className="bc-tab" aria-pressed={v.n === ver} onClick={() => { setVer(v.n); setFileIdx(0); }}>v{v.n} · {v.date}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="bc-btn bc-btn--sm lb-btn" aria-label="Zoom out" style={{ width: 36, padding: '8px 0' }} onClick={() => setZoom((z) => Math.max(50, z - 25))}>−</button>
              <span style={{ fontSize: 13, color: '#d6d6dc', minWidth: 40, textAlign: 'center' }}>{zoom}%</span>
              <button type="button" className="bc-btn bc-btn--sm lb-btn" aria-label="Zoom in" style={{ width: 36, padding: '8px 0' }} onClick={() => setZoom((z) => Math.min(200, z + 25))}>+</button>
              {versions.length > 1 && (
                <button type="button" className="bc-btn bc-btn--sm lb-btn" aria-pressed={compare} onClick={() => setCompare((c) => !c)}>{compare ? 'Single view' : 'Compare v1'}</button>
              )}
            </div>
          </div>
          <div className="stage-frame" style={{ gap: '4%' }}>
            {compare && ver !== 1 && <Artwork job={job} v={1} zoom={zoom * 0.8} file={versions[0].files[0]} />}
            <Artwork job={job} v={ver} zoom={compare ? zoom * 0.8 : zoom} file={file} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {files.length > 0
              ? files.map((f, i) => (
                <span key={f.id} className={`file-chip${f === file ? ' on' : ''}`}>
                  <button type="button" onClick={() => setFileIdx(i)}>{f.name}{f.width ? ` · ${f.width}×${f.height}` : ''}{f.pages ? ` · ${f.pages} pages` : ''}{f.durationS ? ` · ${Math.round(f.durationS)} s` : ''}</button>
                  <a href={fileUrl(f.id)} download aria-label={`Download ${f.name}`}><Icon name="download" size={13} /></a>
                </span>))
              : (job.specs ?? [job.type, 'No files in this version']).map((s) => <span key={s} className="spec">{s}</span>)}
          </div>
        </div>

        <aside className="split__side" style={{ gap: 20 }}>
          <div className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {decision.kind === 'review' && <>
              <div><div className="lbl">Your decision</div><h2 className="h2" style={{ marginTop: 4 }}>Approve or send back</h2></div>
              <div className="badges" role="group" aria-label="Quick reasons">
                {REASONS.map((r) => (
                  <button key={r} type="button" className="bc-btn bc-btn--secondary bc-btn--sm bc-btn--round" onClick={() => { setNote((n) => (n ? `${n} ${r}: ` : `${r}: `)); setError(''); }}>{r}</button>
                ))}
              </div>
              <label htmlFor="note" className="field-label">Note to {designer}</label>
              <textarea id="note" className="textarea" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} placeholder="What should change? Name the layer, copy or colour." />
              {error && <p className="field-error" role="alert">{error}</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="bc-btn bc-btn--secondary" style={{ flex: '1 1 140px' }} onClick={sendBack} disabled={busy}>Request changes</button>
                <button type="button" className="bc-btn bc-btn--primary" style={{ flex: '2 1 200px' }} onClick={approve} disabled={busy}>{decision.approveLabel}</button>
              </div>
            </>}
            {decision.kind === 'client' && <>
              <div><div className="lbl">With client</div><h2 className="h2" style={{ marginTop: 4 }}>Record the client’s reply</h2></div>
              <p className="small muted">Clients don’t sign in to Cycle 360 yet. Paste what they said on mail or WhatsApp.</p>
              <label htmlFor="note" className="field-label">Client feedback</label>
              <textarea id="note" className="textarea" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} placeholder="Change the phone number, move the logo to the top right." />
              <label className="check-row">
                <input type="checkbox" checked={newRequest} onChange={(e) => setNewRequest(e.target.checked)} />
                <span><b>New request from the client</b><span className="caption">Something new, not a fix of {designer}’s work. This round won’t lower {designer}’s rating.</span></span>
              </label>
              {error && <p className="field-error" role="alert">{error}</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button type="button" className="bc-btn bc-btn--secondary" style={{ flex: '1 1 140px' }} onClick={sendBack} disabled={busy}>Client wants changes</button>
                <button type="button" className="bc-btn bc-btn--primary" style={{ flex: '2 1 200px' }} onClick={approve} disabled={busy}>Client approved · mark done</button>
              </div>
            </>}
            {decision.kind === 'none' && <>
              <div><div className="lbl">Status</div><h2 className="h2" style={{ marginTop: 4 }}>{STAGE[job.stage].label}</h2></div>
              <p className="notice">{decision.reason}</p>
              {job.changes && <p className="small"><b>{job.changes.by}:</b> “{job.changes.note}”</p>}
            </>}
          </div>

          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 14 }}>Job details</div>
            <dl className="dl">
              <dt>Client</dt><dd>{job.client}</dd>
              <dt>Type</dt><dd>{job.type}</dd>
              <dt>Designer</dt><dd>{designer}</dd>
              <dt>Assigned</dt><dd>{job.assignedAt} by {job.assignedBy}</dd>
              <dt>Deadline</dt><dd style={job.dueToday ? { fontWeight: 600, color: 'var(--accent-text)' } : undefined}>{job.due}</dd>
              <dt>Time spent</dt><dd>{job.timeSpent}</dd>
              <dt>Saves to</dt><dd><span className="path" style={{ fontSize: 12 }}>{nasPath(job.client, job.assigneeName, job.title, job.createdAt, ver)}</span></dd>
            </dl>
          </div>

          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 10 }}>Activity</div>
            {job.log.map((l, i) => (
              <div className="log-item" key={i}>
                <div className="log-item__rail" aria-hidden="true">
                  <span className="log-item__dot" style={{ background: DOT[l.tone], boxShadow: `0 0 10px ${DOT[l.tone]}` }} />
                  {i < job.log.length - 1 && <span className="log-item__line" />}
                </div>
                <div className="log-item__body"><div className="caption">{l.t}</div><div style={{ marginTop: 2 }}>{l.text}</div></div>
              </div>
            ))}
          </div>
        </aside>
      </section>
    </>
  );
}

function ChainStep({ state, last, nextState, children }: { state: 'done' | 'now' | 'todo'; last: boolean; nextState: 'done' | 'into' | 'todo'; children: ReactNode }) {
  return (
    <>
      <li className={`chain__step${state === 'todo' ? ' todo' : ''}`} aria-current={state === 'now' ? 'step' : undefined}>
        <span className={`chain__mark ${state}`} aria-hidden="true">{state === 'done' && <Icon name="check" size={14} />}</span>
        {children}
      </li>
      {!last && <li aria-hidden="true" className={`chain__line${nextState === 'todo' ? '' : ` ${nextState}`}`} />}
    </>
  );
}

/** The real file when there is one (image / PDF page / video), else a stand-in card. */
function Artwork({ job, v, zoom, file }: { job: Job; v: number; zoom: number; file?: FileDTO }) {
  const version = job.versions.find((x) => x.n === v);
  const label = `${job.client} ${job.title}, version ${v}`;
  if (file?.mime.startsWith('video/')) {
    return <video className="art-video" controls preload="metadata" src={fileUrl(file.id, true)} poster={file.hasPreview ? previewUrl(file.id) : undefined} aria-label={label} />;
  }
  if (file?.hasPreview) {
    return <img className="art-img" src={previewUrl(file.id)} alt={`${label} preview`} style={{ transform: `scale(${zoom / 100})` }} />;
  }
  if (file) {
    return (
      <div className="art-file" role="img" aria-label={label}>
        <Icon name="file" size={36} />
        <b>{file.name}</b>
        <span className="small">{file.status === 'processing' ? 'Making the preview…' : 'No preview for this file type. Download it to open.'}</span>
      </div>
    );
  }
  return (
    <div className="artwork" style={{ background: tileBg(job.kind), transform: `scale(${zoom / 100})`, filter: v === 1 && job.versions.length > 1 ? 'saturate(.75)' : undefined }}
      role="img" aria-label={`${label}: no files uploaded`}>
      <div className="artwork__client">{job.client}</div>
      <div className="artwork__title">{job.title}</div>
      <div className="artwork__foot"><span>v{v}{version ? ` · ${version.date}` : ''}</span><span>No files</span></div>
    </div>
  );
}
