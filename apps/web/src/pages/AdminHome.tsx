// Admin dashboard (approved screen: Main).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AssignJobDialog } from '../components/AssignJobDialog';
import { Icon } from '../components/Icon';
import { ApprovalRow } from '../components/ApprovalRow';
import { Avatar, Badge, PageHead, Seg } from '../components/ui';
import { STATS } from '../data/mock';
import { useUser } from '../lib/session';
import { useJobs, useTeam } from '../lib/store';
import { isStaff } from '@cycle360/shared';
import { greeting, isOpen, todayLabel } from '../lib/present';

type Period = 'today' | 'week' | 'month' | 'year';
type Filter = 'all' | 'rush' | 'changes';

export function AdminHome() {
  const user = useUser();
  const { jobs } = useJobs();
  const { users } = useTeam();
  const [period, setPeriod] = useState<Period>('today');
  const [filter, setFilter] = useState<Filter>('all');
  const [assignOpen, setAssignOpen] = useState(false);

  const waiting = jobs.filter((j) => j.stage === 'admin_review');
  const rush = waiting.filter((j) => j.priority === 'rush');
  const corrections = waiting.filter((j) => j.round > 1);
  const shown = filter === 'rush' ? rush : filter === 'changes' ? corrections : waiting;
  const inProgress = jobs.filter((j) => j.stage === 'in_progress');
  const dueToday = jobs.filter((j) => j.dueToday && isOpen(j));
  const firstRush = dueToday.find((j) => j.priority === 'rush');
  const open = jobs.filter(isOpen);
  const count = (s: string) => jobs.filter((j) => j.stage === s).length;

  const team = useMemo(() => {
    return users.filter((u) => u.isActive && !isStaff(u.role))
      .map((u) => ({ name: u.name, n: open.filter((j) => j.assigneeId === u.id).length }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 6);
  }, [open, users]);
  const maxLoad = Math.max(6, ...team.map((t) => t.n));

  const pipeline = [
    { label: 'Assigned', tone: 'neutral', n: count('assigned'), bg: 'linear-gradient(#9a9aa2,#6b6b73)' },
    { label: 'In progress', tone: 'progress', n: count('in_progress'), bg: 'linear-gradient(#5b84ff,#1d3fd1)' },
    { label: 'Internal review', tone: 'review', n: count('admin_review') + count('superadmin_review'), bg: 'linear-gradient(#ffc24d,#e08a00)' },
    { label: 'With client', tone: 'client', n: count('with_client'), bg: 'linear-gradient(#2ee0d0,#0b8f86)' },
    { label: 'Changes requested', tone: 'changes', n: count('changes'), bg: 'linear-gradient(#ff9a6b,#e2481f)' },
  ] as const;

  const pct = Math.round((STATS.deliveredWeek / STATS.weeklyTarget) * 100);

  return (
    <>
      <PageHead
        live eyebrow={`Live · ${todayLabel()}`} title={greeting()} accent={user.name}
        summary={<>{waiting.length === 0 ? 'Nothing is waiting for your approval.' : `${waiting.length} creative${waiting.length === 1 ? ' needs' : 's need'} your eye.`}{firstRush && <> {firstRush.client}’s {firstRush.title} is due at {firstRush.due.replace('Today, ', '').replace(':00', '')}.</>}</>}
        actions={<>
          <label className="search bc-glass"><Icon name="search" size={16} /><input type="search" placeholder="Search jobs, clients, people" aria-label="Search" /></label>
          <button type="button" className="bc-btn bc-btn--secondary icon-btn" aria-label="Notifications (Phase 4)" title="Notifications arrive in Phase 4"><Icon name="bell" size={18} /></button>
          <button type="button" className="bc-btn bc-btn--primary bc-btn--round bc-btn--lg" onClick={() => setAssignOpen(true)}><Icon name="plus" size={16} />New job</button>
          <span aria-label={`${user.name}, Admin`}><Avatar name={user.name} size="lg" /></span>
        </>}
      />

      <div className="toolbar">
        <Seg label="Period" value={period} onChange={setPeriod} options={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }, { value: 'year', label: 'Year' }]} />
        <button type="button" className="bc-btn bc-btn--secondary bc-btn--sm bc-btn--round" style={{ padding: '10px 16px' }}>All clients<Icon name="chevronDown" size={12} /></button>
      </div>

      <section aria-label="Today" className="grid-stats">
        <div className="hero">
          <span className="hero__ring" aria-hidden="true" />
          <div className="lbl">Waiting your approval</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
            <span className="num" style={{ fontSize: 64 }}>{waiting.length}</span>
            {rush.length > 0 && <span className="hero__pill">{rush.length} rush</span>}
          </div>
          <Link to="/approvals" className="hero__link">Review now<Icon name="arrowRight" size={14} /></Link>
        </div>
        <div className="card bc-glass">
          <div className="card__top"><div className="lbl">In progress</div><span className="icon-tile icon-tile--blue" aria-hidden="true"><Icon name="trend" size={18} /></span></div>
          <span className="num">{inProgress.length}</span>
          <svg viewBox="0 0 200 40" width="100%" height="40" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="sp1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2f5bff" stopOpacity=".35" /><stop offset="1" stopColor="#2f5bff" stopOpacity="0" /></linearGradient></defs>
            <path d="M0 30 L25 26 L50 28 L75 18 L100 22 L125 12 L150 16 L175 8 L200 10 L200 40 L0 40Z" fill="url(#sp1)" />
            <path d="M0 30 L25 26 L50 28 L75 18 L100 22 L125 12 L150 16 L175 8 L200 10" fill="none" stroke="#2f5bff" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <div className="small muted">across <b style={{ color: 'var(--ink)' }}>{new Set(inProgress.map((j) => j.assigneeId)).size}</b> designers and editors</div>
        </div>
        <div className="card bc-glass">
          <div className="card__top"><div className="lbl">Due today</div><span className="icon-tile icon-tile--orange" aria-hidden="true"><Icon name="clock" size={18} /></span></div>
          <span className="num">{dueToday.length}</span>
          <div className="mini-bars" aria-hidden="true">{[30, 55, 100, 70, 45, 25].map((h, i) => <span key={i} className={i === 2 ? 'hot' : ''} style={{ height: `${h}%` }} />)}</div>
          <div className="small muted">{firstRush ? <><Badge tone="urgent">Rush</Badge> {firstRush.client}, {firstRush.due.replace('Today, ', '')}</> : 'No rush jobs today'}</div>
        </div>
        <div className="card bc-glass">
          <div className="card__top"><div className="lbl">Delivered · week · sample</div><span className="icon-tile icon-tile--green" aria-hidden="true"><Icon name="check" size={18} /></span></div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}><span className="num">{STATS.deliveredWeek}</span><span style={{ marginBottom: 6 }}><Badge tone="approved">{STATS.deliveredDelta} vs last week</Badge></span></div>
          <div className="bar bar--glow" style={{ marginTop: 14 }}><span style={{ width: `${pct}%` }} /></div>
          <div className="small muted"><b style={{ color: 'var(--ink)' }}>{pct}%</b> of the {STATS.weeklyTarget} weekly target</div>
        </div>
      </section>

      <section className="split">
        <div className="bc-glass panel--list split__main" style={{ gap: 0 }}>
          <div className="panel__head">
            <div><div className="lbl">Queue</div><h2 className="h2" style={{ marginTop: 4 }}>Approvals waiting</h2></div>
            <Seg label="Filter" value={filter} onChange={setFilter} options={[
              { value: 'all', label: `All · ${waiting.length}` }, { value: 'rush', label: `Rush · ${rush.length}` }, { value: 'changes', label: `Changes · ${corrections.length}` },
            ]} />
          </div>
          {shown.map((j) => <ApprovalRow key={j.id} job={j} />)}
          {shown.length === 0 && <div className="empty">Nothing waiting here. Nice work.</div>}
        </div>

        <div className="split__side">
          <div className="panel bc-glass">
            <div className="lbl">Pipeline</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '4px 0 16px' }}><span className="num" style={{ fontSize: 40 }}>{open.length}</span><span className="small muted">open jobs</span></div>
            <div className="stack" aria-hidden="true">{pipeline.map((p) => <span key={p.label} style={{ flex: p.n, background: p.bg }} />)}</div>
            <div className="kv-list">{pipeline.map((p) => <div key={p.label}><Badge tone={p.tone}>{p.label}</Badge><b>{p.n}</b></div>)}</div>
          </div>
          <div className="panel bc-glass">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 }}>
              <div><div className="lbl">Today</div><h2 className="h2 h2--sm" style={{ marginTop: 4 }}>Team load</h2></div><span className="caption">open jobs</span>
            </div>
            {team.map((t) => {
              const hot = t.n >= 6;
              return (
                <div className="load-row" key={t.name}>
                  <Avatar name={t.name} ring={hot ? 'conic-gradient(#ffb020,#ef4046,#ffb020)' : 'conic-gradient(#ff2d87,#ef4046,#ff2d87)'} />
                  <div className="load-row__body">
                    <div className="load-row__top"><span>{t.name}</span><b>{t.n}</b></div>
                    <div className="bar bar--thin"><span style={{ width: `${Math.round((t.n / maxLoad) * 100)}%`, background: hot ? 'linear-gradient(90deg,#ffb020,#ef4046)' : 'linear-gradient(90deg,#ff2d87,#ef4046)' }} /></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <AssignJobDialog open={assignOpen} onClose={() => setAssignOpen(false)} />
    </>
  );
}
