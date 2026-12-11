// One person's stats and rating: "My stats" for designers/editors, and the person page Admins open from Stats.
import { RATING_MIN_JOBS } from '@cycle360/shared';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { RatingRing, TrendChart } from '../components/charts';
import { Badge, PageHead } from '../components/ui';
import { useUser } from '../lib/session';
import { fmtHours, fmtMin, usePersonStats } from '../lib/stats';

function headline(r: number | null) {
  if (r == null) return 'Building your score';
  if (r >= 4.5) return 'Outstanding';
  if (r >= 4) return 'Strong and steady';
  if (r >= 3) return 'Solid, room to grow';
  return 'Let’s work on it';
}

export function PersonStats() {
  const { id } = useParams();
  const me = useUser();
  const mine = !id || id === me.id;
  const { data: p, error } = usePersonStats(id ?? 'me');

  if (error) return <div className="empty" role="alert">{error}</div>;
  if (!p) return <div className="empty">Loading stats…</div>;
  const r = p.rating;
  const change = r.rating != null && p.prevRating != null ? Math.round((r.rating - p.prevRating) * 10) / 10 : null;
  const top = p.reasons[0];
  const parts = [
    { label: 'First-time approval', w: '40%', v: r.firstTime, hint: 'Approved with no “Request changes”' },
    { label: 'On time', w: '35%', v: r.onTime, hint: 'First version sent before the due time' },
    { label: 'Few corrections', w: '25%', v: r.corrections, hint: '0 rounds full marks, 1 = 60%, 2 = 30%, 3+ = 0' },
  ];
  const weekTotal = p.week.reduce((a, d) => a + d.min, 0);
  const maxDay = Math.max(60, ...p.week.map((d) => d.min));

  return (
    <>
      <PageHead eyebrow={mine ? `${me.title} · my stats` : `Stats · ${p.user.title}`} title={mine ? 'My' : p.user.name} accent={mine ? 'stats' : 'stats'}
        summary={mine ? 'Only you, the Admin and the Super Admin see this page.' : `${p.user.name}’s figures. Only they, Admins and the Super Admin see these.`}
        actions={!mine && <Link to="/stats" className="back-chip bc-glass"><Icon name="arrowLeft" size={14} />Studio stats</Link>} />
      <section className="split">
        <div className="split__main">
          <div className="panel bc-glass p5-rating">
            <RatingRing value={r.rating} jobs={r.jobs} />
            <div style={{ flex: 1, minWidth: 220 }}>
              <div className="lbl">{mine ? 'Your rating' : 'Rating'} · last 90 days · {r.jobs} delivered job{r.jobs === 1 ? '' : 's'}</div>
              <h2 className="h2" style={{ margin: '4px 0 14px' }}>
                {headline(r.rating)}{' '}
                {change != null && change !== 0 && <Badge tone={change > 0 ? 'approved' : 'changes'} small>{change > 0 ? '+' : '−'}{Math.abs(change).toFixed(1)} vs previous 90 days</Badge>}
              </h2>
              {r.jobs === 0 ? <p className="caption">The rating starts once jobs are approved by the client. It needs {RATING_MIN_JOBS} delivered jobs.</p> : (
                <div className="p5-parts">
                  {parts.map((x) => (
                    <div key={x.label}>
                      <div className="load-row__top"><span>{x.label} <span className="small muted">· {x.w}</span></span><b>{x.v}%</b></div>
                      <div className="bar bar--thin"><span style={{ width: `${x.v}%` }} /></div>
                      <div className="caption">{x.hint}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl">Rating trend · 90 days to each month end</div>
            <TrendChart data={p.trend.map((t) => t.rating)} labels={p.trend.map((t) => t.label)} max={5.4} format={(n) => n.toFixed(1)} />
            {p.trend.some((t) => t.rating == null) && <p className="caption">Months with fewer than {RATING_MIN_JOBS} delivered jobs show at zero.</p>}
          </div>
          <div className="panel bc-glass">
            <div className="lbl">Why changes were asked · last {p.reasonRounds} round{p.reasonRounds === 1 ? '' : 's'}</div>
            {p.reasons.length === 0 ? <div className="empty small">No corrections yet.</div> : (
              <div className="p5-legend" style={{ marginTop: 10 }}>
                {p.reasons.map((x) => <div key={x.label}><i style={{ background: 'var(--gradient-liquid)' }} />{x.label}<b>{x.n}</b></div>)}
              </div>
            )}
            {top && top.n >= 2 && <p className="caption" style={{ marginTop: 10 }}>{mine ? `Tip: ${top.n} of your last ${p.reasonRounds} corrections were “${top.label}”.` : `Most corrections are “${top.label}” (${top.n} of ${p.reasonRounds}).`}</p>}
          </div>
        </div>
        <div className="split__side">
          <div className="mini-stats">
            <div className="mini-stat"><div className="lbl">Delivered · month</div><div className="num">{p.deliveredMonth}</div></div>
            <div className="mini-stat"><div className="lbl">Avg. turnaround</div><div className="num">{fmtMin(p.avgTurnMin).replace(' ', '')}</div></div>
            <div className="mini-stat"><div className="lbl">Open now</div><div className="num">{p.open}</div></div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 10 }}>Hours logged · this week</div>
            <div className="week-bars" role="img" aria-label={`Hours Monday to Saturday: ${p.week.map((d) => (d.min / 60).toFixed(1)).join(', ')}`}>
              {p.week.map((d) => <span key={d.label} className={d.min === maxDay && d.min > 0 ? 'hot' : ''} style={{ height: `${Math.max(4, (d.min / maxDay) * 100)}%` }} />)}
            </div>
            <div className="week-labels">{p.week.map((d) => <span key={d.label}>{d.label}</span>)}</div>
            <div className="caption" style={{ marginTop: 8 }}>{fmtHours(weekTotal)} this week · {fmtHours(p.weekManualMin)} added by hand · delivered {p.deliveredWeek}</div>
          </div>
          <div className="panel bc-glass">
            <div className="lbl" style={{ marginBottom: 8 }}>How the rating works</div>
            <p className="caption">Worked out from jobs the client approved in the last 90 days: first-time approval 40%, on time 35%, few corrections 25%. Needs {RATING_MIN_JOBS} delivered jobs. When the Admin marks client feedback as a new request, that round doesn’t count.</p>
          </div>
        </div>
      </section>
    </>
  );
}
