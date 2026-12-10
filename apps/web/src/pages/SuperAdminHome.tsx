// Studio overview (approved screen: SuperAdmin).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApprovalRow } from '../components/ApprovalRow';
import { Icon, Star } from '../components/Icon';
import { Avatar, Badge, PageHead, Seg, useToast } from '../components/ui';
import { ROLE_LABEL, STATS, TODAY_LABEL, USERS } from '../data/mock';
import { useJobs } from '../lib/store';
import { isOpen } from '../lib/workflow';

const RING = 'conic-gradient(#ff2d87,#ef4046,#ffb020,#ff2d87)';
const CLIENT_BARS = ['linear-gradient(90deg,#ff2d87,#ef4046)', 'linear-gradient(90deg,#ef4046,#ffb020)', 'linear-gradient(90deg,#5b84ff,#2f4bff)', 'linear-gradient(90deg,#2ee0d0,#0b8f86)', 'linear-gradient(90deg,#ffc24d,#e0761a)'];

export function SuperAdminHome() {
  const { jobs } = useJobs();
  const toast = useToast();
  const [period, setPeriod] = useState('week');
  const finals = jobs.filter((j) => j.stage === 'superadmin_review');
  const ongoing = jobs.filter(isOpen).length;
  const pending = jobs.filter((j) => j.stage === 'admin_review' || j.stage === 'superadmin_review').length;
  const cancelled = jobs.filter((j) => j.stage === 'cancelled').length;
  const maxDay = Math.max(...STATS.perDay.map(([, n]) => n));
  const maxClient = STATS.topClients[0][1];
  const ftaDash = Math.round((STATS.firstTimeApproval / 100) * 239);

  return (
    <>
      <PageHead
        live eyebrow={`Super Admin · ${TODAY_LABEL}`} title="Studio" accent="overview"
        summary={`${finals.length} creative${finals.length === 1 ? '' : 's'} wait${finals.length === 1 ? 's' : ''} for your final approval. The studio is at ${STATS.capacity}% capacity this week.`}
        actions={<>
          <button type="button" className="bc-btn bc-btn--secondary bc-btn--round" onClick={() => toast('Reports (PDF and PPT) arrive in Phase 6.')}><Icon name="reports" size={16} />Export report</button>
          <span aria-label="Super Admin"><Avatar name="Studio head" size="lg" /></span>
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
          <div><div className="lbl">First-time approval</div><span className="num">{STATS.firstTimeApproval}%</span><div className="small muted" style={{ marginTop: 6 }}>clients approved with no changes</div></div>
        </div>
        <div className="card bc-glass">
          <div className="lbl">Avg. turnaround</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}><span className="num">{STATS.avgTurnaround}</span><span style={{ marginBottom: 6 }}><Badge tone="approved">{STATS.turnaroundDelta}</Badge></span></div>
          <svg viewBox="0 0 200 40" width="100%" height="40" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="sp2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ff2d87" stopOpacity=".35" /><stop offset="1" stopColor="#ff2d87" stopOpacity="0" /></linearGradient></defs>
            <path d="M0 10 L33 14 L66 12 L100 20 L133 18 L166 26 L200 28 L200 40 L0 40Z" fill="url(#sp2)" />
            <path d="M0 10 L33 14 L66 12 L100 20 L133 18 L166 26 L200 28" fill="none" stroke="#ef4046" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <div className="small muted">assign to client-approved</div>
        </div>
        <div className="card bc-glass">
          <div className="lbl">Active clients</div><span className="num">{STATS.activeClients}</span>
          <div className="badges" style={{ marginTop: 6 }}>{['G Square', 'Challani', 'RLD', 'GT'].map((c) => <Badge key={c} tone="neutral">{c}</Badge>)}<Badge tone="neutral">+{STATS.activeClients - 4}</Badge></div>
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
              <div><div className="lbl">Performance</div><h2 className="h2" style={{ marginTop: 4 }}>Team this week</h2></div>
              <span className="caption">rating from approval rounds and deadlines met</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Name</th><th>Delivered</th><th>Avg. time</th><th>First-time OK</th><th>Rating</th></tr></thead>
                <tbody>
                  {STATS.team.map((p) => {
                    const u = USERS.find((x) => x.id === p.id)!;
                    return (
                      <tr key={p.id}>
                        <td><span className="person"><Avatar name={u.name} size="sm" ring={RING} /><span><b>{u.name}</b><br /><span className="caption">{ROLE_LABEL[u.role]}</span></span></span></td>
                        <td><b>{p.delivered}</b></td>
                        <td>{p.avg}</td>
                        <td><span className="ok-bar"><span><span style={{ width: `${p.firstTime}%` }} /></span>{p.firstTime}%</span></td>
                        <td><span className="star"><Star />{p.rating.toFixed(1)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="split__side">
          <div className="panel bc-glass">
            <div className="lbl">Delivered · per day</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 18px' }}><span className="num" style={{ fontSize: 40 }}>{STATS.deliveredWeek}</span><Badge tone="approved">{STATS.deliveredDelta}</Badge></div>
            <div className="day-bars" role="img" aria-label={`Creatives delivered Monday to Saturday: ${STATS.perDay.map(([, n]) => n).join(', ')}`}>
              {STATS.perDay.map(([d, n]) => (
                <div key={d}><b>{n}</b><i className={n === maxDay ? 'hot' : ''} style={{ height: `${Math.round((n / maxDay) * 78)}%` }} /><span className="muted">{d}</span></div>
              ))}
            </div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 12 }}>Top clients · jobs this month</div>
            {STATS.topClients.map(([name, n], i) => (
              <div key={name} style={{ padding: '7px 0' }}>
                <div className="load-row__top"><span>{name}</span><b>{n}</b></div>
                <div className="bar" style={{ height: 8, marginTop: 6 }}><span style={{ width: `${Math.round((n / maxClient) * 100)}%`, background: CLIENT_BARS[i] }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
