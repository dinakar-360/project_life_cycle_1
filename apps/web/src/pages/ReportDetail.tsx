// One monthly report. The author picks, orders and captions creatives while it's a draft;
// Admin / Super Admin approve or ask for changes; once approved, Admin downloads the PDF/PPT and marks it sent.
import type { ReportDTO, ReportItemDTO } from '@cycle360/shared';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Badge, useToast } from '../components/ui';
import { api, ApiFailure, previewUrl } from '../lib/api';
import { brand, ClientLogo } from '../lib/brand';
import { dayLabel, STAGE_LABEL } from '../lib/reports';
import { useSession } from '../lib/session';

export function ReportDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const toast = useToast();
  const [report, setReport] = useState<ReportDTO | null>(null);
  const [missing, setMissing] = useState(false);
  const [items, setItems] = useState<ReportItemDTO[]>([]);
  const [summary, setSummary] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const take = (r: ReportDTO) => { setReport(r); setItems(r.items); setSummary(r.summary); setDirty(false); };
  useEffect(() => { api.get<{ report: ReportDTO }>(`/reports/${id}`).then((r) => take(r.report)).catch(() => setMissing(true)); }, [id]);

  if (missing) return <div className="bc-glass panel--list"><div className="empty">That report isn’t available. <Link to="/reports">Back to reports</Link></div></div>;
  if (!report) return <div className="bc-glass panel--list"><div className="empty">Loading…</div></div>;

  const mine = report.authorId === user?.id;
  const editing = mine && report.stage === 'draft';
  const role = user?.role;
  const canDecide = (report.stage === 'admin_review' && (role === 'admin' || role === 'super_admin')) || (report.stage === 'superadmin_review' && role === 'super_admin');
  const [label, tone] = STAGE_LABEL[report.stage];
  const shown = editing ? items : items.filter((i) => i.include);
  const lastChange = [...report.reviews].reverse().find((v) => v.decision === 'changes');
  const { b1, b2 } = brand(report.client);

  async function act(fn: () => Promise<{ report: ReportDTO }>, done: string) {
    setBusy(true); setError('');
    try { take((await fn()).report); toast(done); return true; }
    catch (err) {
      const msg = err instanceof ApiFailure ? err.message : 'That didn’t work. Try again.';
      setError(msg); toast(msg, 'error'); return false;
    } finally { setBusy(false); }
  }
  const body = () => ({ rowVersion: report.rowVersion, summary, items: items.map(({ jobId, note, include }) => ({ jobId, note, include })) });
  const save = () => act(() => api.patch(`/reports/${report.id}`, body()), 'Saved.');
  async function submit() {
    if (!items.some((i) => i.include)) return setError('Tick at least one creative before sending.');
    setBusy(true);
    try {
      let rv = report!.rowVersion;
      if (dirty) rv = (await api.patch<{ report: ReportDTO }>(`/reports/${report!.id}`, body())).report.rowVersion;
      setBusy(false);
      await act(() => api.post(`/reports/${report!.id}/submit`, { rowVersion: rv }), 'Sent to Admin for review.');
    } catch (err) { setBusy(false); setError(err instanceof ApiFailure ? err.message : 'That didn’t save.'); }
  }
  async function changes() {
    if (!note.trim()) return setError('Say what to change.');
    if (await act(() => api.post(`/reports/${report!.id}/request-changes`, { rowVersion: report!.rowVersion, note: note.trim() }), 'Sent back with your note.')) { setAsking(false); setNote(''); }
  }

  const update = (i: number, patch: Partial<ReportItemDTO>) => { setItems((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x))); setDirty(true); };
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    setItems((l) => { const n = [...l]; [n[i], n[j]] = [n[j], n[i]]; return n; });
    setDirty(true);
  };
  const thumb = (it: ReportItemDTO) => (
    <span className="p6-thumb" style={{ background: `linear-gradient(135deg,${b1},${b2})` }}>
      {it.previewFileId && <img src={previewUrl(it.previewFileId)} alt="" loading="lazy" />}
      {it.isVideo && <span className="p6-play"><Icon name="play" size={18} fill /></span>}
    </span>
  );
  const included = items.filter((i) => i.include).length;

  return (
    <>
      <div className="p6-rhead">
        <Link to={`/reports?month=${report.month}`} className="caption">‹ Reports</Link>
        <div className="p6-rhead__main">
          <ClientLogo c={report.client} size={52} />
          <div>
            <div className="lbl">{report.authorName} · {report.monthLabel}</div>
            <h1 className="h2" style={{ margin: '2px 0 0' }}>{report.client.name} report</h1>
          </div>
          <Badge tone={tone}>{label}</Badge>
          {report.round > 1 && <span className="caption">Round {report.round}</span>}
        </div>
      </div>

      <section className="split">
        <div className="split__main">
          {editing && lastChange && (
            <div className="panel bc-glass p6-changes" role="note"><b>Changes asked by {lastChange.by}</b><span>{lastChange.note}</span></div>
          )}
          <div className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div className="lbl">{editing ? 'Pick, order and caption' : 'Creatives in this report'}</div>
              <p className="caption" style={{ marginTop: 4 }}>
                {editing ? `${included} of ${items.length} creatives included. Untick to leave one out; use the arrows to change the order.` : `${shown.length} creative${shown.length === 1 ? '' : 's'}.`}
              </p>
            </div>
            {editing && (
              <label className="field">
                <span className="field-label">Covering line (optional)</span>
                <textarea className="textarea" rows={2} maxLength={500} value={summary} onChange={(e) => { setSummary(e.target.value); setDirty(true); }} placeholder="A busy festive month: offers, hoardings and the Christmas reel." />
              </label>
            )}
            {!editing && report.summary && <p className="p6-summary">“{report.summary}”</p>}
            {shown.length === 0 && <div className="empty">No creatives.</div>}
            {shown.map((it, i) => (
              <div key={it.jobId} className={`p6-build${editing && !it.include ? ' off' : ''}${editing ? '' : ' p6-build--view'}`}>
                {editing && (
                  <span className="p6-order">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${it.title} up`}>▲</button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.title} down`}>▼</button>
                  </span>
                )}
                {editing && <input type="checkbox" checked={it.include} onChange={(e) => update(i, { include: e.target.checked })} aria-label={`Include ${it.title}`} />}
                {thumb(it)}
                <div className="p6-build__body">
                  <b>{i + 1}. {it.title}</b>
                  <span className="small muted">{it.type} · delivered {dayLabel(it.deliveredAt)}</span>
                  {editing
                    ? <input className="input" value={it.note} maxLength={300} onChange={(e) => update(i, { note: e.target.value })} placeholder="One line about this creative" aria-label={`Note for ${it.title}`} />
                    : it.note && <span className="small">{it.note}</span>}
                </div>
              </div>
            ))}
            {editing && (
              <>
                {error && <p className="field-error" role="alert">{error}</p>}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" disabled={busy || !dirty} onClick={save}>{dirty ? 'Save draft' : 'Saved'}</button>
                    <a className="bc-btn bc-btn--secondary bc-btn--round" href={`/api/v1/reports/${report.id}/preview.pdf`} target="_blank" rel="noreferrer"
                      onClick={(e) => { if (dirty) { e.preventDefault(); toast('Save the draft first, then preview.', 'error'); } }}><Icon name="file" size={14} />Preview PDF</a>
                  </div>
                  <button type="button" className="bc-btn bc-btn--primary bc-btn--round" disabled={busy} onClick={submit}>Send for Admin review</button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="split__side">
          <div className="panel bc-glass" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {report.stage === 'approved' || report.stage === 'sent' ? (
              <>
                <div className="lbl">{report.stage === 'sent' ? `Sent ${dayLabel(report.sentAt!)}` : 'Approved · ready to send'}</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a className="bc-btn bc-btn--secondary bc-btn--sm" href={`/api/v1/reports/${report.id}/files/pdf`} download><Icon name="download" size={13} />PDF</a>
                  <a className="bc-btn bc-btn--secondary bc-btn--sm" href={`/api/v1/reports/${report.id}/files/pptx`} download><Icon name="download" size={13} />PPT</a>
                  {report.stage === 'approved' && (role === 'admin' || role === 'super_admin') && (
                    <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" disabled={busy} onClick={() => act(() => api.post(`/reports/${report.id}/sent`, { rowVersion: report.rowVersion }), 'Marked as sent.')}><Icon name="check" size={13} />Mark as sent</button>
                  )}
                </div>
                {report.stage === 'approved' && role !== 'member' && <p className="caption">Send the files to the client by mail or WhatsApp, then mark the report as sent.</p>}
                <p className="caption">Saved on the NAS under {report.client.name} / {report.authorName} / Report.</p>
              </>
            ) : (
              <>
                <div className="lbl">Approval</div>
                <p className="caption">
                  {report.stage === 'draft' && (mine ? 'When it looks right, send it to Admin. Super Admin approves it after that.' : `${report.authorName} is still working on it.`)}
                  {report.stage === 'admin_review' && 'Waiting for Admin.'}
                  {report.stage === 'superadmin_review' && 'Admin approved. Waiting for Super Admin; the PDF and PPT are made on approval.'}
                </p>
                {report.stage !== 'draft' && <a className="bc-btn bc-btn--secondary bc-btn--sm" style={{ alignSelf: 'flex-start' }} href={`/api/v1/reports/${report.id}/preview.pdf`} target="_blank" rel="noreferrer"><Icon name="file" size={13} />Preview PDF</a>}
                {canDecide && !asking && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="bc-btn bc-btn--primary bc-btn--round" disabled={busy}
                      onClick={() => act(() => api.post(`/reports/${report.id}/approve`, { rowVersion: report.rowVersion }), role === 'super_admin' ? 'Approved. PDF and PPT are ready.' : 'Approved. Sent to Super Admin.')}>
                      <Icon name="check" size={14} />{busy && role === 'super_admin' ? 'Making files…' : 'Approve'}</button>
                    <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" onClick={() => { setAsking(true); setError(''); }}>Ask for changes</button>
                  </div>
                )}
                {canDecide && asking && (
                  <>
                    <label className="field"><span className="field-label">What should change?</span>
                      <textarea className="textarea" rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} maxLength={1000} placeholder="Add the Diwali poster; shorten the note on the reel." autoFocus /></label>
                    {error && <p className="field-error" role="alert">{error}</p>}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="bc-btn bc-btn--primary bc-btn--sm" disabled={busy} onClick={changes}>Send back</button>
                      <button type="button" className="bc-btn bc-btn--ghost bc-btn--sm" onClick={() => setAsking(false)}>Cancel</button>
                    </div>
                  </>
                )}
              </>
            )}
            {report.reviews.length > 0 && (
              <>
                <div className="lbl" style={{ marginTop: 6 }}>History</div>
                {report.reviews.map((v, i) => (
                  <div key={i} className="p6-hist">
                    <Badge tone={v.decision === 'approved' ? 'approved' : 'changes'} small>{v.decision === 'approved' ? 'Approved' : 'Changes'}</Badge>
                    <span className="small"><b>{v.by}</b> · {v.step === 'admin' ? 'Admin' : 'Super Admin'} · {dayLabel(v.at)}{v.note && <><br /><span className="muted">{v.note}</span></>}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
