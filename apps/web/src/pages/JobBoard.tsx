// Job board (approved screen: JobBoard). Staff see every job; designers/editors see their own.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AssignJobDialog } from '../components/AssignJobDialog';
import { Icon } from '../components/Icon';
import { Avatar, Badge, JobBadge, PageHead, Seg, Tile } from '../components/ui';
import type { Job } from '../data/types';
import { useUser } from '../lib/session';
import { useJobs, useTeam } from '../lib/store';
import { BOARD_COLUMNS, isStaff } from '@cycle360/shared';
import { isOpen, shortDate, todayLabel } from '../lib/present';

type View = 'board' | 'list' | 'timeline';
type Scope = 'ongoing' | 'done' | 'cancelled' | 'all';

export function JobBoard() {
  const user = useUser();
  const staff = isStaff(user.role);
  const { jobs } = useJobs();
  const { users } = useTeam();
  const [params, setParams] = useSearchParams();
  const [day, setDay] = useState('today');
  const [assignOpen, setAssignOpen] = useState(false);
  const view = (params.get('view') as View) || 'board';
  const scope = (params.get('scope') as Scope) || 'ongoing';
  const who = params.get('who') || 'all';
  const q = (params.get('q') || '').trim().toLowerCase();
  const setParam = (k: string, v: string) => setParams((p) => { p.set(k, v); return p; }, { replace: true });

  const mine = staff ? jobs : jobs.filter((j) => j.assigneeId === user.id);
  // Past days show the jobs assigned that day (like one tab of the old daily sheet); Today shows everything open.
  const days = [...new Set(mine.map((j) => shortDate(j.createdAt)))].filter((d) => d !== shortDate(new Date())).slice(-4);
  const byDay = day === 'today' ? mine : mine.filter((j) => shortDate(j.createdAt) === day);
  const byWho = who === 'all' ? byDay : byDay.filter((j) => j.assigneeId === who);
  const filtered = q ? byWho.filter((j) => `${j.client} ${j.title} ${j.assigneeName} ${j.type}`.toLowerCase().includes(q)) : byWho;
  const open = filtered.filter(isOpen);
  const rush = open.filter((j) => j.priority === 'rush').length;
  const cycle = open.filter((j) => j.stage === 'changes').length;
  const listJobs = scope === 'all' ? filtered : scope === 'ongoing' ? open : filtered.filter((j) => j.stage === (scope === 'done' ? 'approved' : 'cancelled'));

  return (
    <>
      <PageHead
        eyebrow={staff ? `All clients · ${todayLabel()}` : `My jobs · ${todayLabel()}`}
        title={staff ? 'Job' : 'My'} accent={staff ? 'board' : 'jobs'}
        summary={`${open.length} open jobs · ${rush} rush · ${cycle} in a correction cycle`}
        actions={staff && <>
          <label className="bc-btn bc-btn--secondary bc-btn--round" style={{ paddingRight: 10 }}>
            <Icon name="filter" size={16} />
            <span className="sr-only">Designer</span>
            <select value={who} onChange={(e) => setParam('who', e.target.value)} style={{ border: 0, background: 'transparent', outline: 'none', cursor: 'pointer' }}>
              <option value="all">All designers</option>
              {users.filter((u) => !isStaff(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <button type="button" className="bc-btn bc-btn--primary bc-btn--round bc-btn--lg" onClick={() => setAssignOpen(true)}><Icon name="plus" size={16} />Assign job</button>
        </>}
      />

      <div className="toolbar">
        <Seg label="Day" value={day} onChange={setDay} options={days.map((d) => ({ value: d, label: d })).concat({ value: 'today', label: 'Today' })} />
        <Seg label="View" value={view} onChange={(v) => setParam('view', v)} options={[{ value: 'board', label: 'Board' }, { value: 'list', label: 'List' }, { value: 'timeline', label: 'Timeline' }]} />
      </div>

      {view === 'board' && (
        <div className="board-scroll">
          <div className="board">
            {BOARD_COLUMNS.map((c) => {
              const col = open.filter((j) => j.stage === c.stage);
              return (
                <section key={c.stage} className="col bc-glass" aria-label={c.name}>
                  <span className="col__line" style={{ background: c.glow }} aria-hidden="true" />
                  <span className="col__glow" style={{ background: c.glow }} aria-hidden="true" />
                  <div className="col__head"><Badge tone={toneFor(c.stage)}>{c.name}</Badge><b className="col__count">{col.length}</b></div>
                  {col.map((j) => <JobCard key={j.id} job={j} glow={c.glow} />)}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {view === 'list' && (
        <div className="bc-glass panel--list">
          <div className="panel__head">
            <div><div className="lbl">{q ? `Search · “${params.get('q')}”` : 'List'}</div><h2 className="h2" style={{ marginTop: 4 }}>{listJobs.length} job{listJobs.length === 1 ? '' : 's'}</h2>
              {q && <button type="button" className="link-btn" style={{ marginTop: 6 }} onClick={() => setParams((p) => { p.delete('q'); return p; }, { replace: true })}>Clear search</button>}</div>
            <Seg label="Projects" value={scope} onChange={(v) => setParam('scope', v)} options={[
              { value: 'all', label: `All · ${filtered.length}` },
              { value: 'ongoing', label: `Ongoing · ${open.length}` },
              { value: 'done', label: `Done · ${filtered.filter((j) => j.stage === 'approved').length}` },
              { value: 'cancelled', label: `Cancelled · ${filtered.filter((j) => j.stage === 'cancelled').length}` },
            ]} />
          </div>
          {(scope === 'done' || scope === 'cancelled') && <p className="small muted" style={{ margin: '0 0 8px' }}>Finished in the last 90 days. Older jobs stay in Stats and Reports.</p>}
          <div className="table-wrap">
            <table className="table table--pad table--cards">
              <thead><tr><th>Job</th><th>Assigned to</th><th>Stage</th><th>Round</th><th>Deadline</th></tr></thead>
              <tbody>
                {listJobs.map((j) => (
                  <tr key={j.id}>
                    <td><Link to={`/approvals/${j.id}`} className="person" style={{ textDecoration: 'none' }}><Tile kind={j.kind} /><span><b>{j.client}</b> · {j.title}<br /><span className="caption">{j.type}</span></span></Link></td>
                    <td data-label="Assigned to">{j.assigneeName}</td>
                    <td data-label="Stage"><JobBadge job={j} /></td>
                    <td data-label="Round">{j.round}</td>
                    <td data-label="Deadline" className={j.dueToday ? 'accent-text' : undefined} style={{ fontWeight: j.dueToday ? 600 : 400 }}>{j.due}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {listJobs.length === 0 && <div className="empty">No jobs here.</div>}
          </div>
        </div>
      )}

      {view === 'timeline' && (
        <div className="bc-glass soon">
          <div className="lbl">Timeline</div>
          <h2 className="h2">Deadlines on a working-hours timeline</h2>
          <p className="muted">Arrives in Phase 4, once deadlines are counted in studio hours (Mon–Sat, 10:00 AM–8:00 PM).</p>
        </div>
      )}
      {staff && <AssignJobDialog open={assignOpen} onClose={() => setAssignOpen(false)} />}
    </>
  );
}

function toneFor(stage: Job['stage']) {
  return ({ assigned: 'neutral', in_progress: 'progress', admin_review: 'review', superadmin_review: 'review', with_client: 'client', changes: 'changes', approved: 'approved', cancelled: 'cancelled' } as const)[stage];
}

function JobCard({ job, glow }: { job: Job; glow: string }) {
  const who = job.assigneeName;
  return (
    <Link to={`/approvals/${job.id}`} className="job-card">
      <div className="job-card__top">
        <span className="lbl" style={{ fontSize: 11 }}>{job.client}</span>
        {job.priority === 'rush' && <Badge tone="urgent" small>{job.due.replace('Today, ', '').replace(':00', '')}</Badge>}
      </div>
      <div className="job-card__title">{job.title}</div>
      {job.progress !== undefined && job.stage === 'in_progress' && (
        <div className="prog" role="progressbar" aria-valuenow={job.progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progress"><span style={{ width: `${job.progress}%` }} /></div>
      )}
      <div className="job-card__foot">
        <span className="job-card__who"><Avatar name={who} size="xs" ring={glow} />{who}</span>
        <span>{job.sub}</span>
      </div>
    </Link>
  );
}
