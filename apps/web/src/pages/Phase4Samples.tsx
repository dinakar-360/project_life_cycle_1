// Phase 4 design samples (for approval). Static sample data only; nothing here calls the server.
import { useState } from 'react';
import { Badge, PageHead, Seg, tileBg } from '../components/ui';
import { Icon } from '../components/Icon';

const NOTES = [
  { id: 1, icon: 'approvals', tone: 'review', title: 'Hem sent v2 · RLD Digital zone flyer', body: 'Waiting for your review', ago: '2 min', unread: true },
  { id: 2, icon: 'alert', tone: 'urgent', title: 'GT Shareathon post is overdue', body: 'Due 4:00 PM · Vicky', ago: '18 min', unread: true },
  { id: 3, icon: 'check', tone: 'approved', title: 'Client approved · G Square hoarding', body: 'Filed to 04-Approved', ago: '1 h', unread: false },
  { id: 4, icon: 'jobs', tone: 'neutral', title: 'New job: Kalyan Diwali reel', body: 'Assigned to David · due tomorrow 6 PM', ago: '3 h', unread: false },
] as const;

const UPLOADS = [
  { name: 'RLD-flyer-v2.pdf', size: '18.4 MB', kind: 'pdf', state: 'done', pct: 100, info: 'Preview ready · 3 pages' },
  { name: 'RLD-flyer-v2-insta.jpg', size: '2.1 MB', kind: 'image', state: 'done', pct: 100, info: 'Preview ready' },
  { name: 'RLD-flyer-teaser.mp4', size: '412 MB', kind: 'video', state: 'up', pct: 64, info: '64% · 6.2 MB/s · about 25 s left' },
  { name: 'notes.docx', size: '40 KB', kind: 'file', state: 'bad', pct: 0, info: 'Not sent: use PSD, AI, PDF, JPG, PNG, TIFF, MP4 or MOV' },
] as const;

const LOG = [
  { job: 'RLD · Digital zone flyer', from: '10:05', to: '12:40', mins: 155, src: 'timer' },
  { job: 'GT · Shareathon post', from: '12:40', to: '13:30', mins: 50, src: 'timer' },
  { job: 'RLD · Digital zone flyer', from: '14:15', to: '15:00', mins: 45, src: 'manual', note: 'Client call, colour fixes' },
  { job: 'RLD · Digital zone flyer', from: '15:00', to: 'now', mins: 72, src: 'running' },
] as const;

const hm = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} m`;

export function Phase4Samples() {
  const [tab, setTab] = useState<'image' | 'pdf' | 'video'>('pdf');
  return (
    <>
      <PageHead eyebrow="Phase 4 · design samples" title="Files, time and" accent="live updates" summary="Sample screens for approval. The data is made up; nothing is saved." />

      <section className="p4-grid">
        {/* A. Notifications */}
        <div className="bc-glass panel p4-card">
          <div className="lbl">A · Bell</div>
          <div className="notif">
            <div className="notif__head"><b>Notifications</b><span className="bc-badge bc-badge--urgent bc-badge--sm"><i />2 new</span><button type="button" className="link-btn">Mark all read</button></div>
            <div className="notif__ask"><Icon name="bell" size={16} /><span>Get a pop-up on this computer when something needs you?</span><button type="button" className="bc-btn bc-btn--primary bc-btn--sm">Turn on</button></div>
            {NOTES.map((n) => (
              <button type="button" key={n.id} className={`notif__row${n.unread ? ' unread' : ''}`}>
                <span className={`notif__icon tone-${n.tone}`}><Icon name={n.icon} size={16} /></span>
                <span className="notif__text"><b>{n.title}</b><span className="small muted">{n.body}</span></span>
                <span className="small muted notif__ago">{n.ago}</span>
              </button>
            ))}
            <button type="button" className="link-btn notif__all">See all</button>
          </div>
          <div className="lbl" style={{ marginTop: 20 }}>Desktop pop-up</div>
          <div className="toast-os"><span className="toast-os__logo">C</span><div><b>Cycle 360</b><div className="small">Hem sent v2 · RLD Digital zone flyer</div></div></div>
          <div className="lbl" style={{ marginTop: 20 }}>Live status (top bar)</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span className="live-chip"><i className="ok" />Live</span>
            <span className="live-chip"><i className="wait" />Reconnecting…</span>
          </div>
        </div>

        {/* B. Upload */}
        <div className="bc-glass panel p4-card">
          <div className="lbl">B · Upload · RLD · Digital zone flyer</div>
          <h2 className="h2" style={{ margin: '4px 0 14px' }}>Send version 2</h2>
          <div className="dropzone dropzone--compact"><span className="dropzone__icon" aria-hidden="true"><Icon name="upload" size={22} /></span><div style={{ fontWeight: 600 }}>Drop more files or <span className="link-btn">browse</span></div></div>
          <ul className="up-list">
            {UPLOADS.map((u) => (
              <li key={u.name} className={`up up--${u.state}`}>
                <span className="up__thumb" style={u.kind === 'image' ? { background: tileBg('ADP') } : undefined}>
                  {u.kind === 'image' ? null : <Icon name={u.kind === 'video' ? 'play' : 'file'} size={16} fill={u.kind === 'video'} />}
                  {u.kind === 'pdf' && <em>PDF</em>}
                </span>
                <span className="up__body">
                  <span className="up__name"><b>{u.name}</b><span className="small muted">{u.size}</span></span>
                  {u.state === 'up' && <span className="up__bar"><i style={{ width: `${u.pct}%` }} /></span>}
                  <span className={`small ${u.state === 'bad' ? 'field-error' : 'muted'}`}>{u.state === 'done' && <Icon name="check" size={12} />} {u.info}</span>
                </span>
                <button type="button" className="icon-x" aria-label={`Remove ${u.name}`}>×</button>
              </li>
            ))}
          </ul>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 13, margin: '12px 0' }}><span className="muted">Saves to</span><code className="path">NAS / 2026 / 12-Dec / RLD / Hem / 09-Digital-zone-flyer / 03-Versions / v2</code></div>
          <input className="input" defaultValue="QR code enlarged to 30 mm, address fixed" aria-label="What changed" />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 10, flexWrap: 'wrap' }}>
            <span className="small muted">Send unlocks when uploads finish</span>
            <button type="button" className="bc-btn bc-btn--primary bc-btn--round" disabled>Send for Admin review</button>
          </div>
        </div>

        {/* C. Review previews */}
        <div className="bc-glass panel p4-card p4-wide">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <div><div className="lbl">C · Review · v2 · 3 files</div><h2 className="h2" style={{ marginTop: 4 }}>Preview on the approval page</h2></div>
            <Seg label="File" value={tab} onChange={setTab} options={[{ value: 'pdf', label: 'PDF' }, { value: 'image', label: 'Image' }, { value: 'video', label: 'Video' }]} />
          </div>
          <div className="viewer">
            {tab === 'pdf' && <div className="viewer__page"><div className="artwork" style={{ background: tileBg('HRD') }}><div className="artwork__foot"><span>Page 1 of 3</span><span>RLD-flyer-v2.pdf</span></div></div></div>}
            {tab === 'image' && <div className="viewer__page"><div className="artwork" style={{ background: tileBg('ADP') }}><div className="artwork__foot"><span>1080 × 1350</span><span>RLD-flyer-v2-insta.jpg</span></div></div></div>}
            {tab === 'video' && <div className="viewer__video"><div className="viewer__frame" style={{ background: tileBg('BRO') }}><span className="viewer__play"><Icon name="play" size={28} fill /></span></div><div className="viewer__bar"><Icon name="play" size={14} fill /><span className="up__bar"><i style={{ width: '22%' }} /></span><span className="small">0:04 / 0:18</span></div></div>}
            <div className="viewer__side">
              <div className="small muted">Files in v2</div>
              {UPLOADS.slice(0, 3).map((u) => <div key={u.name} className="viewer__file"><Icon name="file" size={14} /><span>{u.name}</span><Icon name="download" size={14} /></div>)}
              <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm"><Icon name="folder" size={14} /> Open in NAS</button>
              <p className="caption">Large PSD/AI working files stay in 02-Working; the app links to them.</p>
            </div>
          </div>
        </div>

        {/* D. Timer and time log */}
        <div className="bc-glass panel p4-card p4-wide">
          <div className="lbl">D · Time</div>
          <div className="p4-time">
            <div className="timer-card bc-glass">
              <div><div className="lbl">Working on</div><div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>RLD · Digital zone flyer</div><div className="small muted" style={{ marginTop: 2 }}>Stops by itself at 8:00 PM</div></div>
              <span className="timer">01:12:08</span>
              <button type="button" className="bc-btn bc-btn--secondary icon-btn" style={{ width: 44, height: 44 }} aria-label="Pause"><Icon name="pause" size={16} fill /></button>
            </div>
            <div className="timelog">
              <div className="timelog__head"><b>Today · {hm(LOG.reduce((a, l) => a + l.mins, 0))}</b><button type="button" className="bc-btn bc-btn--secondary bc-btn--sm"><Icon name="plus" size={14} /> Add missed time</button></div>
              {LOG.map((l, i) => (
                <div key={i} className="timelog__row">
                  <span className="timelog__when">{l.from}–{l.to}</span>
                  <span className="timelog__job">{l.job}{'note' in l && <span className="small muted"> · {l.note}</span>}</span>
                  {l.src === 'manual' ? <Badge tone="changes" small>Added by hand</Badge> : l.src === 'running' ? <Badge tone="progress" small>Running</Badge> : <span />}
                  <b className="timelog__dur">{hm(l.mins)}</b>
                </div>
              ))}
              <form className="addtime" onSubmit={(e) => e.preventDefault()}>
                <select className="input" aria-label="Job"><option>RLD · Digital zone flyer</option></select>
                <input className="input" aria-label="From" defaultValue="14:15" />
                <input className="input" aria-label="To" defaultValue="15:00" />
                <input className="input addtime__note" aria-label="Note" placeholder="Why was it missed? (required)" />
                <button type="button" className="bc-btn bc-btn--primary bc-btn--sm">Add</button>
              </form>
              <p className="caption">Admins see hand-added time marked as such. Only today and yesterday can be added.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
