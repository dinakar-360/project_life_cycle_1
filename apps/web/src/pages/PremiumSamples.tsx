// Premium redesign samples (for approval). Static sample data; nothing calls the server.
import { useState } from 'react';
import { Icon } from '../components/Icon';
import { initials, tileBg } from '../components/ui';
import '../premium-samples.css';

type Screen = 'dash' | 'jobs' | 'team';
type Pal = 'flame' | 'gold' | 'emerald' | 'indigo' | 'coral';
const PALS: { id: Pal; name: string; sw: string }[] = [
  { id: 'gold', name: 'Midnight Gold', sw: 'linear-gradient(135deg,#f6e2a4,#9a7424 60%,#1d2a44 60%)' },
  { id: 'emerald', name: 'Emerald Noir', sw: 'linear-gradient(135deg,#7af0c3,#057a57 60%,#e3b85c 60%)' },
  { id: 'indigo', name: 'Royal Indigo', sw: 'linear-gradient(135deg,#22d3ee,#7c5cff 50%,#c026d3)' },
  { id: 'coral', name: 'Coral & Teal', sw: 'linear-gradient(135deg,#ffc29b,#e2445c 60%,#2dd4bf 60%)' },
  { id: 'flame', name: '360 Flame (current)', sw: 'linear-gradient(135deg,#ff5a2a,#b80f2a)' },
];

const NAV: { group: string; items: { id: Screen | 'x'; label: string; icon: string; badge?: string }[] }[] = [
  { group: 'Workspace', items: [{ id: 'dash', label: 'Dashboard', icon: 'home' }, { id: 'jobs', label: 'Job board', icon: 'jobs', badge: '29' }] },
  { group: 'Review', items: [{ id: 'x', label: 'Approvals', icon: 'approvals', badge: '6' }, { id: 'x', label: 'With client', icon: 'clock' }] },
  { group: 'Studio', items: [{ id: 'team', label: 'Team', icon: 'team' }, { id: 'x', label: 'Clients', icon: 'clients' }] },
  { group: 'Insights', items: [{ id: 'x', label: 'Statistics', icon: 'stats' }, { id: 'x', label: 'Reports', icon: 'reports' }] },
];

const QUEUE = [
  { kind: 'HRD', job: 'Digital zone flyer', client: 'RLD', who: 'Hem', v: 'v2', wait: '12 min', tone: 'review', st: 'Your review' },
  { kind: 'ADP', job: 'Shareathon post', client: 'GT', who: 'Vicky', v: 'v1', wait: '40 min', tone: 'review', st: 'Your review' },
  { kind: 'BRO', job: 'Diwali reel 30s', client: 'Kalyan', who: 'Ram', v: 'v3', wait: '1 h 05', tone: 'urgent', st: 'Round 3' },
  { kind: 'AD', job: 'Hoarding 40×20', client: 'G Square', who: 'David', v: 'v2', wait: '2 h', tone: 'client', st: 'Super Admin' },
];

const COLS = [
  { name: 'Assigned', tone: 'neutral', cards: [{ kind: 'AD', t: 'New year hoarding', c: 'G Square', who: 'David', due: 'Tomorrow 6 PM' }] },
  { name: 'In progress', tone: 'progress', cards: [{ kind: 'ADP', t: 'Menu card refresh', c: 'Cafe 9', who: 'Hem', due: 'Today 5 PM', pct: 60 }, { kind: 'BRO', t: 'Product reel', c: 'Aura', who: 'Ram', due: 'Today 7 PM', pct: 30, rush: true }] },
  { name: 'Admin review', tone: 'review', cards: [{ kind: 'HRD', t: 'Digital zone flyer', c: 'RLD', who: 'Hem', due: 'Today 4 PM', round: 2 }, { kind: 'ADP', t: 'Shareathon post', c: 'GT', who: 'Vicky', due: 'Today 6 PM' }] },
  { name: 'With client', tone: 'client', cards: [{ kind: 'AD', t: 'Hoarding 40×20', c: 'G Square', who: 'David', due: 'Sent 2 h ago' }] },
  { name: 'Approved', tone: 'approved', cards: [{ kind: 'BRO', t: 'Brochure 8 pages', c: 'Lotus', who: 'Vicky', due: 'Done 11:20' }] },
];

const TEAM = [
  { n: 'Hem', role: 'Designer', mail: 'hem@360bc.local', open: 4, ontime: 96, rating: 4.7, st: 'Working', tone: 'progress' },
  { n: 'Vicky', role: 'Designer', mail: 'vicky@360bc.local', open: 3, ontime: 91, rating: 4.4, st: 'Working', tone: 'progress' },
  { n: 'Ram', role: 'Video editor', mail: 'ram@360bc.local', open: 2, ontime: 84, rating: 4.0, st: 'Overdue 1', tone: 'urgent' },
  { n: 'David', role: 'Designer', mail: 'david@360bc.local', open: 5, ontime: 88, rating: 4.2, st: 'Working', tone: 'progress' },
  { n: 'Priya', role: 'Video editor', mail: 'priya@360bc.local', open: 0, ontime: 93, rating: 4.5, st: 'On leave', tone: 'neutral' },
];

const BARS = [[6, 3], [8, 4], [7, 5], [10, 4], [9, 6], [12, 5], [11, 7], [13, 6], [9, 5], [14, 7], [12, 8], [15, 6]];

function Av({ n, s = 32 }: { n: string; s?: number }) {
  const hue = [...n].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return <span className="px-av" style={{ width: s, height: s, fontSize: s * 0.38, background: `linear-gradient(135deg, hsl(${hue} 70% 58%), hsl(${(hue + 40) % 360} 70% 42%))` }}>{initials(n)}</span>;
}
const Pill = ({ tone, children }: { tone: string; children: React.ReactNode }) => <span className={`px-pill px-pill--${tone}`}><i />{children}</span>;

export function PremiumSamples() {
  const [screen, setScreen] = useState<Screen>('dash');
  const [dark, setDark] = useState(true);
  const [pal, setPal] = useState<Pal>('gold');
  const [range, setRange] = useState<'week' | 'month'>('month');
  const title = screen === 'dash' ? 'Dashboard' : screen === 'jobs' ? 'Job board' : 'Team';

  return (
    <div className="px" data-px-theme={dark ? 'dark' : 'light'} data-px-pal={pal}>
      <aside className="px-side">
        <div className="px-brand"><span className="px-logo">360</span><div><b>Cycle 360</b><small>360 BC · Studio</small></div></div>
        <nav>
          {NAV.map((g) => (
            <div key={g.group} className="px-group">
              <div className="px-group__lbl">{g.group}</div>
              {g.items.map((it) => (
                <button key={it.label} type="button" className={`px-nav${it.id === screen ? ' on' : ''}`} onClick={() => it.id !== 'x' && setScreen(it.id)}>
                  <Icon name={it.icon} size={18} /><span>{it.label}</span>{it.badge && <em>{it.badge}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="px-side__card">
          <div className="px-ring-sm" />
          <b>Studio open</b><small>Until 8:00 PM · Thu</small>
          <span className="px-bar"><i style={{ width: '72%' }} /></span>
        </div>
      </aside>

      <div className="px-main">
        <header className="px-top">
          <button type="button" className="px-ib px-only-m" aria-label="Menu"><Icon name="more" size={18} /></button>
          <label className="px-search"><Icon name="search" size={16} /><input placeholder="Search jobs, clients, people" /><kbd>Ctrl K</kbd></label>
          <div className="px-top__r">
            <span className="px-live"><i />Live</span>
            <button type="button" className="px-ib" aria-label="Theme" onClick={() => setDark((d) => !d)}><Icon name={dark ? 'sun' : 'moon'} size={18} /></button>
            <button type="button" className="px-ib px-dot" aria-label="Notifications"><Icon name="bell" size={18} /></button>
            <button type="button" className="px-me"><Av n="Dinakar" s={34} /><span><b>Dinakar</b><small>Admin</small></span><Icon name="arrowRight" size={14} /></button>
          </div>
        </header>

        <div className="px-content" key={screen}>
          <div className="px-pal" role="group" aria-label="Colour samples">
            <small>Colour samples</small>
            {PALS.map((p) => <button key={p.id} type="button" className={pal === p.id ? 'on' : ''} onClick={() => setPal(p.id)}><i style={{ background: p.sw }} />{p.name}</button>)}
          </div>
          <div className="px-head">
            <div><div className="px-crumb">Home <span>›</span> {title}</div><h1>{screen === 'dash' ? <>Good evening, <span className="px-grad">Dinakar</span></> : title}</h1></div>
            <div className="px-head__r">
              {screen === 'jobs' && <div className="px-seg"><button type="button" className="on">Board</button><button type="button">List</button></div>}
              <button type="button" className="px-btn px-btn--ghost"><Icon name="download" size={16} />Export</button>
              <button type="button" className="px-btn"><Icon name="plus" size={16} />Assign job</button>
            </div>
          </div>

          {screen === 'dash' && <Dashboard range={range} setRange={setRange} />}
          {screen === 'jobs' && <Board />}
          {screen === 'team' && <Team />}
        </div>
      </div>

      <nav className="px-tabbar">
        {[['dash', 'home', 'Home'], ['jobs', 'jobs', 'Jobs'], ['x', 'approvals', 'Review'], ['team', 'team', 'Team'], ['x', 'more', 'More']].map(([id, ic, l]) => (
          <button key={l} type="button" className={id === screen ? 'on' : ''} onClick={() => id !== 'x' && setScreen(id as Screen)}><Icon name={ic} size={20} /><span>{l}</span></button>
        ))}
      </nav>
    </div>
  );
}

function Dashboard({ range, setRange }: { range: string; setRange: (r: 'week' | 'month') => void }) {
  const max = 24;
  return (
    <>
      <section className="px-kpis">
        <div className="px-card px-hero">
          <span className="px-rings" aria-hidden="true" />
          <div className="px-hero__icon"><Icon name="clock" size={20} /></div>
          <div className="px-kpi">14</div><div className="px-kpi__lbl">Due today</div>
          <div className="px-hero__foot"><span>9 done</span><span>5 to go</span></div>
          <span className="px-bar px-bar--light"><i style={{ width: '64%' }} /></span>
        </div>
        <div className="px-card px-hero px-hero--ink">
          <span className="px-rings" aria-hidden="true" />
          <div className="px-hero__icon"><Icon name="approvals" size={20} /></div>
          <div className="px-kpi">6</div><div className="px-kpi__lbl">Waiting for your review</div>
          <div className="px-hero__foot"><span>Oldest 1 h 05</span><span className="px-up">↓ 2 vs yesterday</span></div>
        </div>
        <div className="px-mini-stack">
          <div className="px-card px-mini"><span className="px-mini__ic px-tone--urgent"><Icon name="alert" size={18} /></span><div><div className="px-mini__v">2</div><div className="px-mini__l">Overdue</div></div><svg viewBox="0 0 80 28" className="px-spark px-spark--red"><path d="M0 22 L12 18 L24 20 L36 12 L48 15 L60 8 L80 10" /></svg></div>
          <div className="px-card px-mini"><span className="px-mini__ic px-tone--client"><Icon name="clients" size={18} /></span><div><div className="px-mini__v">5</div><div className="px-mini__l">With client</div></div><svg viewBox="0 0 80 28" className="px-spark"><path d="M0 18 L12 20 L24 14 L36 16 L48 10 L60 12 L80 6" /></svg></div>
        </div>
      </section>

      <section className="px-row">
        <div className="px-card px-chart">
          <div className="px-card__head">
            <div><small>Delivered · December</small><div className="px-big">142 <span className="px-up">↑ 18%</span></div></div>
            <div className="px-seg">{(['week', 'month'] as const).map((r) => <button key={r} type="button" className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r === 'week' ? 'Week' : 'Month'}</button>)}</div>
          </div>
          <div className="px-bars">
            {BARS.map(([d, e], i) => (
              <div key={i} className="px-bars__col">
                <div className="px-bars__stack" style={{ height: `${((d + e) / max) * 100}%` }}>
                  <i className="e" style={{ flex: e }} /><i className="d" style={{ flex: d }} />
                </div>
                <span>{i + 1}</span>
              </div>
            ))}
          </div>
          <div className="px-legend"><span><i className="d" />Design</span><span><i className="e" />Video</span><span className="px-muted">Working days in December</span></div>
        </div>

        <div className="px-card px-donut-card">
          <div className="px-card__head"><div><small>On time · this month</small></div><button type="button" className="px-ib px-ib--s" aria-label="More"><Icon name="more" size={16} /></button></div>
          <div className="px-donut">
            <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" className="trk" /><circle cx="60" cy="60" r="50" className="val" strokeDasharray={`${0.92 * 314} 314`} /><defs><linearGradient id="pxg" x1="0" x2="1"><stop offset="0" style={{ stopColor: 'var(--g1)' }} /><stop offset="1" style={{ stopColor: 'var(--g3)' }} /></linearGradient></defs></svg>
            <div><b>92%</b><small>Target 90%</small></div>
          </div>
          <div className="px-top3">
            {TEAM.slice(0, 3).map((p, i) => (
              <div key={p.n} className="px-top3__row"><span className="px-rank">{i + 1}</span><Av n={p.n} s={30} /><span><b>{p.n}</b><small>{p.role}</small></span><span className="px-star">★ {p.rating.toFixed(1)}</span></div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-row px-row--b">
        <div className="px-card px-table-card">
          <div className="px-card__head"><div><b className="px-h3">Review queue</b><small>Oldest first</small></div><button type="button" className="px-link">View all <Icon name="arrowRight" size={14} /></button></div>
          <div className="px-table">
            <div className="px-tr px-th"><span>Creative</span><span>Designer</span><span>Version</span><span>Waiting</span><span>Status</span><span /></div>
            {QUEUE.map((q) => (
              <div key={q.job} className="px-tr">
                <span className="px-job"><span className="px-thumb" style={{ background: tileBg(q.kind) }} /><span><b>{q.job}</b><small>{q.client}</small></span></span>
                <span className="px-who" data-l="Designer"><Av n={q.who} s={26} />{q.who}</span>
                <span data-l="Version"><code className="px-code">{q.v}</code></span>
                <span data-l="Waiting" className="px-muted">{q.wait}</span>
                <span data-l="Status"><Pill tone={q.tone}>{q.st}</Pill></span>
                <span className="px-act"><button type="button" className="px-btn px-btn--s">Review</button></span>
              </div>
            ))}
          </div>
        </div>

        <div className="px-card px-feed">
          <div className="px-card__head"><div><b className="px-h3">Activity</b><small>Today</small></div></div>
          {[
            ['approved', 'check', 'Client approved G Square hoarding', '11:20'],
            ['review', 'upload', 'Hem sent v2 of RLD flyer', '11:08'],
            ['urgent', 'alert', 'Ram’s Diwali reel went to round 3', '10:52'],
            ['neutral', 'jobs', 'You assigned Cafe 9 menu to Hem', '10:15'],
          ].map(([t, ic, txt, at]) => (
            <div key={txt} className="px-feed__row"><span className={`px-feed__ic px-tone--${t}`}><Icon name={ic} size={14} /></span><span>{txt}</span><small>{at}</small></div>
          ))}
        </div>
      </section>
    </>
  );
}

function Board() {
  return (
    <div className="px-board">
      {COLS.map((col) => (
        <div key={col.name} className="px-col">
          <div className="px-col__head"><Pill tone={col.tone}>{col.name}</Pill><em>{col.cards.length}</em><button type="button" className="px-ib px-ib--s" aria-label="Add"><Icon name="plus" size={14} /></button></div>
          {col.cards.map((c) => (
            <div key={c.t} className="px-kcard">
              <div className="px-kcard__art" style={{ background: tileBg(c.kind) }}>
                <span className="px-kcard__kind">{c.kind}</span>
                {'rush' in c && c.rush && <span className="px-kcard__flag">Rush</span>}
                {'round' in c && c.round && <span className="px-kcard__flag px-kcard__flag--dark">Round {c.round}</span>}
              </div>
              <div className="px-kcard__body">
                <small>{c.c}</small>
                <b>{c.t}</b>
                {'pct' in c && c.pct !== undefined && <span className="px-bar"><i style={{ width: `${c.pct}%` }} /></span>}
                <div className="px-kcard__foot"><span><Icon name="clock" size={13} />{c.due}</span><Av n={c.who} s={24} /></div>
              </div>
            </div>
          ))}
          <button type="button" className="px-add">+ Assign here</button>
        </div>
      ))}
    </div>
  );
}

function Team() {
  return (
    <>
      <section className="px-team-cards">
        {TEAM.slice(0, 4).map((p) => (
          <div key={p.n} className="px-card px-person">
            <div className="px-person__cover" />
            <Av n={p.n} s={56} />
            <b>{p.n}</b><small>{p.role}</small>
            <div className="px-person__stats"><span><b>{p.open}</b><small>Open</small></span><span><b>{p.ontime}%</b><small>On time</small></span><span><b>★ {p.rating.toFixed(1)}</b><small>Rating</small></span></div>
          </div>
        ))}
      </section>
      <div className="px-card px-table-card">
        <div className="px-card__head"><div><b className="px-h3">Everyone</b><small>5 people · 2 roles</small></div><label className="px-search px-search--s"><Icon name="search" size={14} /><input placeholder="Search people" /></label></div>
        <div className="px-table px-table--team">
          <div className="px-tr px-th"><span>Person</span><span>Role</span><span>Open jobs</span><span>On time</span><span>Rating</span><span>Status</span></div>
          {TEAM.map((p) => (
            <div key={p.n} className="px-tr">
              <span className="px-job"><Av n={p.n} s={36} /><span><b>{p.n}</b><small>{p.mail}</small></span></span>
              <span data-l="Role">{p.role}</span>
              <span data-l="Open jobs">{p.open}</span>
              <span data-l="On time"><span className="px-meter"><i style={{ width: `${p.ontime}%` }} /></span>{p.ontime}%</span>
              <span data-l="Rating" className="px-star">★ {p.rating.toFixed(1)}</span>
              <span data-l="Status"><Pill tone={p.tone}>{p.st}</Pill></span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
