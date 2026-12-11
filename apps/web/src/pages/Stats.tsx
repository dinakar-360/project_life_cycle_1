// Studio stats (Admin, Super Admin): approved Phase 5 design, real figures from /stats/studio.
import type { PhaseKey } from '@cycle360/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star } from '../components/Icon';
import { TrendChart } from '../components/charts';
import { Avatar, Badge, PageHead, Seg } from '../components/ui';
import { delta, fmtHours, fmtMin, useStudioStats, type Period } from '../lib/stats';
import { useLookups, useTeam } from '../lib/store';

const PHASE: Record<PhaseKey, { label: string; c: string }> = {
  working: { label: 'Working', c: 'linear-gradient(90deg,#f6e2a4,#d9b45a)' },
  admin: { label: 'Waiting for Admin', c: 'linear-gradient(90deg,#7d9bc9,#4a6fa5)' },
  super_admin: { label: 'Waiting for Super Admin', c: 'linear-gradient(90deg,#b49be0,#7c5cc4)' },
  client: { label: 'With client', c: 'linear-gradient(90deg,#5fd4c8,#0b8f86)' },
  corrections: { label: 'Corrections', c: 'linear-gradient(90deg,#ff9a6b,#e2481f)' },
};
const PERIODS = [{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }] as const;
const PER: Record<Period, string> = { day: 'last 7 days', week: 'per day', month: 'per day', year: 'per month' };

export function Stats() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>('month');
  const [client, setClient] = useState('');
  const [person, setPerson] = useState('');
  const { clients } = useLookups();
  const { users } = useTeam();
  const { data: s, error } = useStudioStats(period, client, person);
  const members = users.filter((u) => u.role === 'member' && u.isActive);

  const status = s && [
    { label: 'Delivered', n: s.status.delivered, d: `${delta(s.status.delivered, s.status.deliveredPrev)} vs ${s.prevLabel}`, tone: 'approved' as const },
    { label: 'Ongoing', n: s.status.ongoing, d: 'right now', tone: 'progress' as const },
    { label: 'Waiting review', n: s.status.waitingReview, d: 'right now', tone: 'review' as const },
    { label: 'With client', n: s.status.withClient, d: 'right now', tone: 'client' as const },
    { label: 'Cancelled', n: s.status.cancelled, d: `${delta(s.status.cancelled, s.status.cancelledPrev, false)} vs ${s.prevLabel}`, tone: 'neutral' as const },
  ];
  const phases = s?.turnaround ? (Object.keys(PHASE) as PhaseKey[]).map((k) => ({ k, ...PHASE[k], min: s.turnaround!.phases[k] })) : [];
  const longest = [...phases].sort((a, b) => b.min - a.min)[0];
  const worstClient = s?.clients.find((c) => (c.avgRounds ?? 0) >= 1.5);

  return (
    <>
      <PageHead eyebrow={`Insights · ${s?.label ?? ''}`} title="Studio" accent="stats"
        summary="Calculated from real jobs, reviews and the time log. Each person’s figures are visible only to them, the Admin and the Super Admin." />
      <div className="toolbar">
        <Seg label="Period" value={period} onChange={setPeriod} options={[...PERIODS]} />
        <div className="p5-filters">
          <select className="select select--pill" aria-label="Client" value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">All clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="select select--pill" aria-label="Employee" value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Everyone</option>
            {members.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {!s ? <div className="empty">Loading stats…</div> : (
        <>
          <section className="p5-status" aria-label="Jobs by status">
            {status!.map((x, i) => (
              <div key={x.label} className={i === 0 ? 'hero' : 'card bc-glass'}>
                {i === 0 && <span className="hero__ring" aria-hidden="true" />}
                <div className="lbl">{x.label}</div>
                <span className="num" style={i === 0 ? { fontSize: 56 } : undefined}>{x.n}</span>
                {i === 0 ? <span className="hero__pill">{x.d}</span> : <Badge tone={x.tone} small>{x.d}</Badge>}
              </div>
            ))}
          </section>

          <section className="split">
            <div className="split__main">
              <div className="panel bc-glass">
                <div className="panel__head" style={{ padding: 0, marginBottom: 12 }}>
                  <div><div className="lbl">Delivered</div><h2 className="h2" style={{ marginTop: 4 }}>{s.label}</h2></div>
                  <span className="small muted">{PER[period]}</span>
                </div>
                <TrendChart data={s.trend.map((t) => t.n)} labels={s.trend.map((t) => t.label)} />
              </div>

              <div className="panel bc-glass">
                <div className="lbl">Turnaround · average</div>
                {!s.turnaround ? <div className="empty small">No jobs delivered in this period yet.</div> : <>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 14px', flexWrap: 'wrap' }}>
                    <span className="num" style={{ fontSize: 40 }}>{fmtMin(s.turnaround.totalMin)}</span>
                    <span className="small muted">assigned → client approved, in studio hours · {s.turnaround.jobs} job{s.turnaround.jobs === 1 ? '' : 's'}</span>
                  </div>
                  <div className="stack" aria-hidden="true" style={{ height: 14 }}>{phases.map((p) => <span key={p.k} style={{ flex: Math.max(p.min, 0.0001), background: p.c }} />)}</div>
                  <div className="p5-legend">{phases.map((p) => <div key={p.k}><i style={{ background: p.c }} />{p.label}<b>{fmtMin(p.min)}</b></div>)}</div>
                  {longest && longest.min > 0 && <p className="caption" style={{ marginTop: 10 }}>Jobs wait longest <b>{longest.label.toLowerCase()}</b> ({fmtMin(longest.min)} on average).</p>}
                </>}
              </div>
            </div>

            <div className="split__side">
              <div className="panel bc-glass">
                <div className="lbl">Per client</div>
                <h2 className="h2 h2--sm" style={{ margin: '4px 0 12px' }}>Correction rounds</h2>
                {s.clients.length === 0 && <div className="empty small">No client jobs in this period.</div>}
                {s.clients.slice(0, 8).map((c) => {
                  const hot = (c.avgRounds ?? 0) >= 1.5;
                  return (
                    <div className="load-row" key={c.id}>
                      <div className="load-row__body">
                        <div className="load-row__top"><span>{c.name} <span className="small muted">· {c.delivered} delivered · {c.created} new · {fmtMin(c.avgTurnMin)}</span></span><b className={hot ? 'p5-warn' : ''}>{c.avgRounds?.toFixed(1) ?? '—'}</b></div>
                        <div className="bar bar--thin"><span style={{ width: `${Math.min(100, ((c.avgRounds ?? 0) / 2.5) * 100)}%`, background: hot ? 'linear-gradient(90deg,#ff9a6b,#e2481f)' : undefined }} /></div>
                      </div>
                    </div>
                  );
                })}
                <p className="caption" style={{ marginTop: 10 }}>{worstClient ? `${worstClient.name} averages ${worstClient.avgRounds!.toFixed(1)} rounds per job. Worth a briefing call?` : 'Average “Request changes” rounds per delivered job. Client new requests don’t count.'}</p>
              </div>
              <div className="panel bc-glass">
                <div className="lbl">Hours logged · {s.label}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 6px', flexWrap: 'wrap' }}><span className="num" style={{ fontSize: 40 }}>{fmtHours(s.hours.loggedMin)}</span><span className="small muted">of {fmtHours(s.hours.studioMin)} studio hours</span></div>
                <div className="bar bar--glow"><span style={{ width: `${s.hours.studioMin ? Math.min(100, Math.round((s.hours.loggedMin / s.hours.studioMin) * 100)) : 0}%` }} /></div>
                <div className="caption" style={{ marginTop: 8 }}>{fmtHours(s.hours.manualMin)} added by hand{s.hours.loggedMin ? ` (${Math.round((s.hours.manualMin / s.hours.loggedMin) * 100)}%)` : ''}.</div>
              </div>
            </div>
          </section>

          <div className="bc-glass panel--list" style={{ gap: 0 }}>
            <div className="panel__head"><div><div className="lbl">Per employee · {s.label}</div><h2 className="h2 h2--sm" style={{ marginTop: 4 }}>Team</h2></div><span className="caption">Rating: last 90 days · click a name for details</span></div>
            <div className="p5-table" role="table" aria-label="Per employee">
              <div className="p5-tr p5-th" role="row"><span>Name</span><span>Open</span><span>Delivered</span><span>Turnaround</span><span>Hours</span><span>On time</span><span>First-time</span><span>Rating</span></div>
              {s.people.map((p) => (
                <button type="button" key={p.id} className="p5-tr" role="row" onClick={() => navigate(`/stats/people/${p.id}`)}>
                  <span className="p5-name"><Avatar name={p.name} size="sm" /><span><b>{p.name}</b><span className="small muted">{p.title}</span></span></span>
                  <span>{p.open}</span><span>{p.delivered}</span><span>{fmtMin(p.avgTurnMin)}</span><span>{fmtHours(p.hoursMin)}</span>
                  <span className={p.rating.jobs && p.rating.onTime < 80 ? 'p5-warn' : ''}>{p.rating.jobs ? `${p.rating.onTime}%` : '—'}</span>
                  <span>{p.rating.jobs ? `${p.rating.firstTime}%` : '—'}</span>
                  <span>{p.rating.rating == null ? <span className="small muted" title={`${p.rating.jobs} of 5 jobs needed`}>—</span> : <span className="star"><Star size={13} />{p.rating.rating.toFixed(1)}</span>}</span>
                </button>
              ))}
              {s.people.length === 0 && <div className="empty">No designers or editors yet.</div>}
            </div>
          </div>
        </>
      )}
    </>
  );
}
