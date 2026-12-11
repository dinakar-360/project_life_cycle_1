// Studio overview (approved screen: SuperAdmin).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApprovalRow } from '../components/ApprovalRow';
import { Icon, Star } from '../components/Icon';
import { Avatar, Badge, PageHead, Seg, useToast } from '../components/ui';
import { delta, fmtMin, useStudioStats } from '../lib/stats';
import { useJobs } from '../lib/store';
import { isOpen, todayLabel } from '../lib/present';

const RING = 'conic-gradient(#f6e2a4,#d9b45a,#9a7424,#f6e2a4)';
const CLIENT_BARS = ['linear-gradient(90deg,#f6e2a4,#9a7424)', 'linear-gradient(90deg,#7d9bc9,#4a6fa5)', 'linear-gradient(90deg,#5b84ff,#2f4bff)', 'linear-gradient(90deg,#2ee0d0,#0b8f86)', 'linear-gradient(90deg,#ffc24d,#e0761a)'];

export function SuperAdminHome() {
  const { jobs } = useJobs();
  const toast = useToast();
  const navigate = useNavigate();
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'year'>('week');
  const { data: st } = useStudioStats(period === 'today' ? 'day' : period);
  const finals = jobs.filter((j) => j.stage === 'superadmin_review');
  const ongoing = jobs.filter(isOpen).length;
  const pending = jobs.filter((j) => j.stage === 'admin_review' || j.stage === 'superadmin_review').length;
  const cancelled = jobs.filter((j) => j.stage === 'cancelled').length;
  const fta = st?.quality.jobs ? st.quality.firstTime : null;
  const ftaDash = Math.round(((fta ?? 0) / 100) * 239);
  const perDay = st?.trend ?? [];
  const maxDay = Math.max(1, ...perDay.map((d) => d.n));
  const topClients = [...(st?.clients ?? [])].sort((a, b) => b.created + b.delivered - (a.created + a.delivered)).slice(0, 5);
  const maxClient = Math.max(1, ...topClients.map((c) => c.created + c.delivered));
  const where = st ? st.label : '…';

  return (
    <>
      <PageHead
        live eyebrow={`Super Admin · ${todayLabel()}`} title="Studio" accent="overview"
        summary={`${finals.length} creative${finals.length === 1 ? '' : 's'} wait${finals.length === 1 ? 's' : ''} for your final approval. Figures below are for ${where}.`}
        actions={<>
          <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" onClick={() => toast('Reports (PDF and PPT) arrive in Phase 6.')}><Icon name="reports" size={16} />Export report</button>
        </>}
      />
      <div className="toolbar">
        <Seg label="Period" value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'Year' }]} />
        <div className="bc-seg" role="group" aria-label="Projects">
          <Link className="bc-tab" to="/jobs?view=list&scope=ongoing" style={{ textDecoration: 'none' }}>Ongoing · {ongoing}</Link>
          <Link className="bc-tab" to="/approvals" style={{ textDecoration: 'none' }}>Pending · {pending}</Link>
          <Link className="bc-tab" to="/jobs?view=list&scope=cancelled" style={{ textDecoration: 'none' }}>Cancelled · {cancelled}</Link>
        </div>
      </div>

      <section aria-label="This week" className="grid-stats">
        <div className="hero">
          <span className="hero__ring" aria-hidden="true" />
          <div className="lbl">Final approvals</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}><span className="num" style={{ fontSize: 64 }}>{finals.length}</span><span className="hero__pill">Admin-approved</span></div>
          <a href="#final" className="hero__link">Review now<Icon name="arrowRight" size={14} /></a>
        </div>
        <div className="card bc-glass" style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
          <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" style={{ flex: 'none' }}>
            <defs><linearGradient id="rg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#22c55e" /><stop offset="1" stopColor="#00c2b8" /></linearGradient></defs>
            <circle cx="48" cy="48" r="38" fill="none" stroke="var(--track)" strokeWidth="12" />
            <circle cx="48" cy="48" r="38" fill="none" stroke="url(#rg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${ftaDash} 239`} transform="rotate(-90 48 48)" />
          </svg>
          <div><div className="lbl">First-time approval</div><span className="num">{fta == null ? '—' : `${fta}%`}</span><div className="small muted" style={{ marginTop: 6 }}>{st?.quality.jobs ? `of ${st.quality.jobs} delivered with no changes` : 'no jobs delivered yet'}</div></div>
        </div>
        <div className="card bc-glass">
          <div className="lbl">Avg. turnaround</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}><span className="num">{fmtMin(st?.turnaround?.totalMin)}</span></div>
          <div className="small muted">{st?.turnaround ? `average of ${st.turnaround.jobs} delivered` : 'no jobs delivered yet'}</div>
          <div className="small muted">assigned → client approved, studio hours</div>
        </div>
        <div className="card bc-glass">
          <div className="lbl">Active clients</div><span className="num">{st?.clients.length ?? '—'}</span>
          <div className="badges" style={{ marginTop: 6 }}>{topClients.slice(0, 4).map((c) => <Badge key={c.id} tone="neutral">{c.name}</Badge>)}{(st?.clients.length ?? 0) > 4 && <Badge tone="neutral">+{st!.clients.length - 4}</Badge>}</div>
        </div>
      </section>

      <section className="split">
        <div className="split__main">
          <div id="final" className="bc-glass panel--list">
            <div className="panel__head"><div><div className="lbl">Your queue</div><h2 className="h2" style={{ marginTop: 4 }}>Final approvals</h2></div></div>
            {finals.map((j) => <ApprovalRow key={j.id} job={j} large />)}
            {finals.length === 0 && <div className="empty">All caught up. Nothing waits for your final approval.</div>}
          </div>
          <div className="panel bc-glass">
            <div className="panel__head">
              <div><div className="lbl">Performance · {where}</div><h2 className="h2" style={{ marginTop: 4 }}>Team</h2></div>
              <Link to="/stats" className="caption">Rating: last 90 days · all stats</Link>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Name</th><th>Delivered</th><th>Avg. turnaround</th><th>First-time OK</th><th>Rating</th></tr></thead>
                <tbody>
                  {(st?.people ?? []).map((p) => (
                    <tr key={p.id} onClick={() => navigate(`/stats/people/${p.id}`)} style={{ cursor: 'pointer' }}>
                      <td><span className="person"><Avatar name={p.name} size="sm" ring={RING} /><span><b>{p.name}</b><br /><span className="caption">{p.title}</span></span></span></td>
                      <td><b>{p.delivered}</b></td>
                      <td>{fmtMin(p.avgTurnMin)}</td>
                      <td>{p.rating.jobs ? <span className="ok-bar"><span><span style={{ width: `${p.rating.firstTime}%` }} /></span>{p.rating.firstTime}%</span> : '—'}</td>
                      <td>{p.rating.rating == null ? <span className="caption">{p.rating.jobs} of 5 jobs</span> : <span className="star"><Star />{p.rating.rating.toFixed(1)}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="split__side">
          <div className="panel bc-glass">
            <div className="lbl">Delivered · {period === 'year' ? 'per month' : period === 'today' ? 'last 7 days' : 'per day'}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 18px' }}><span className="num" style={{ fontSize: 40 }}>{st?.status.delivered ?? '—'}</span>{st && <Badge tone={st.status.delivered >= st.status.deliveredPrev ? 'approved' : 'changes'}>{delta(st.status.delivered, st.status.deliveredPrev)} vs {st.prevLabel}</Badge>}</div>
            <div className={`day-bars${perDay.length > 12 ? ' day-bars--dense' : ''}`} role="img" aria-label={`Creatives delivered: ${perDay.map((d) => `${d.label} ${d.n}`).join(', ')}`}>
              {perDay.map((d, i) => (
                <div key={i}><b>{d.n || ''}</b><i className={d.n === maxDay && d.n > 0 ? 'hot' : ''} style={{ height: `${Math.max(2, Math.round((d.n / maxDay) * 78))}%` }} /><span className="muted">{d.label}</span></div>
              ))}
            </div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 12 }}>Top clients · new + delivered jobs</div>
            {topClients.length === 0 && <div className="empty small">No client jobs in this period.</div>}
            {topClients.map((c, i) => (
              <div key={c.id} style={{ padding: '7px 0' }}>
                <div className="load-row__top"><span>{c.name}</span><b>{c.created + c.delivered}</b></div>
                <div className="bar" style={{ height: 8, marginTop: 6 }}><span style={{ width: `${Math.round(((c.created + c.delivered) / maxClient) * 100)}%`, background: CLIENT_BARS[i] }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
