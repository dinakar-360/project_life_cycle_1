// App frame: side rail (desktop), top bar with search, studio status and the profile menu
// (where Sign out lives), and a bottom tab bar on phones.
import { isStaff, ROLE_LABEL, type Role } from '@cycle360/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import logoDark from '../assets/logos/360bc-logo-on-dark.png';
import logoLight from '../assets/logos/360bc-logo-on-light.png';
import { studioStatus } from '../lib/present';
import { useSession, useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { Bell, LiveChip } from './Bell';
import { Icon, type IconName } from './Icon';
import { Avatar } from './ui';
import { DesktopUpdate } from './DesktopUpdate';

export function Blobs() {
  return (
    <div className="blobs" aria-hidden="true">
      <span className="blob blob--red" /><span className="blob blob--amber" /><span className="blob blob--magenta" />
      <span className="blob blob--cobalt" /><span className="blob blob--teal" />
    </div>
  );
}

type NavDef = { to: string; label: string; icon: IconName; end?: boolean; count?: boolean; short?: string; group: string; roles?: Role[] };

const STAFF_NAV: NavDef[] = [
  { to: '/', label: 'Home', icon: 'home', end: true, group: 'Workspace' },
  { to: '/jobs', label: 'Jobs', icon: 'jobs', group: 'Workspace' },
  { to: '/approvals', label: 'Approvals', icon: 'approvals', count: true, group: 'Review' },
  { to: '/team', label: 'Team', icon: 'team', group: 'Studio' },
  { to: '/clients', label: 'Clients', icon: 'clients', group: 'Studio' },
  { to: '/stats', label: 'Stats', icon: 'stats', group: 'Insights' },
  { to: '/reports', label: 'Reports', icon: 'reports', group: 'Insights' },
  { to: '/system', label: 'System', icon: 'server', group: 'Insights', roles: ['super_admin'] },
];

const MEMBER_NAV: NavDef[] = [
  { to: '/', label: 'My work', icon: 'home', end: true, short: 'Today', group: 'Workspace' },
  { to: '/jobs', label: 'My jobs', icon: 'jobs', short: 'Jobs', group: 'Workspace' },
  { to: '/upload', label: 'Upload', icon: 'upload', group: 'Workspace' },
  { to: '/time', label: 'Time log', icon: 'clock', short: 'Time', group: 'Workspace' },
  { to: '/my-stats', label: 'My stats', icon: 'stats', short: 'Stats', group: 'Insights' },
  { to: '/reports', label: 'Reports', icon: 'reports', group: 'Insights' },
];

export function useApprovalCount(role: Role) {
  const { jobs } = useJobs();
  if (role === 'admin') return jobs.filter((j) => j.stage === 'admin_review').length;
  if (role === 'super_admin') return jobs.filter((j) => j.stage === 'superadmin_review').length;
  return 0;
}

/** Closes a popover on outside click or Escape. */
function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

function ProfileMenu() {
  const user = useUser();
  const { theme, toggleTheme, signOut } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const out = async () => { setOpen(false); await signOut(); navigate('/login'); };

  return (
    <div className="menu" ref={ref}>
      <button type="button" className="profile-btn bc-glass" aria-haspopup="menu" aria-expanded={open} aria-label={`${user.name}, ${ROLE_LABEL[user.role]}. Account menu`} onClick={() => setOpen((o) => !o)}>
        <Avatar name={user.name} size="md" />
        <span className="profile-btn__text"><b>{user.name}</b><span>{ROLE_LABEL[user.role]}</span></span>
        <Icon name="chevronDown" size={12} className="profile-btn__chev" />
      </button>
      {open && (
        <div className="menu__panel bc-glass" role="menu">
          <div className="menu__who">
            <Avatar name={user.name} size="lg" />
            <div style={{ minWidth: 0 }}><b>{user.name}</b><div className="caption ellipsis">{user.email}</div><div className="caption">{user.title}</div></div>
          </div>
          <button type="button" role="menuitem" className="menu__item" onClick={() => { setOpen(false); navigate('/account'); }}><Icon name="key" size={16} />Account and password</button>
          <button type="button" role="menuitemcheckbox" aria-checked={theme === 'dark'} className="menu__item" onClick={toggleTheme}>
            <Icon name={theme === 'dark' ? 'moon' : 'sun'} size={16} />Dark mode
            <span className={`switch${theme === 'dark' ? ' on' : ''}`} aria-hidden="true"><i /></span>
          </button>
          <hr className="menu__rule" />
          <button type="button" role="menuitem" className="menu__item menu__item--danger" onClick={out}><Icon name="logout" size={16} />Sign out</button>
        </div>
      )}
    </div>
  );
}

function TopBar() {
  const user = useUser();
  const { theme, toggleTheme } = useSession();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(() => studioStatus());
  useEffect(() => { const t = window.setInterval(() => setStatus(studioStatus()), 60_000); return () => window.clearInterval(t); }, []);

  function search(e: FormEvent) {
    e.preventDefault();
    const term = q.trim();
    navigate(term ? `/jobs?view=list&scope=all&q=${encodeURIComponent(term)}` : '/jobs');
  }

  return (
    <div className="topbar">
      <img className="topbar__logo" src={theme === 'dark' ? logoDark : logoLight} alt="360 BC The Brand Club" />
      <form className="search bc-glass" role="search" onSubmit={search}>
        <Icon name="search" size={16} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={isStaff(user.role) ? 'Search jobs, clients, people' : 'Search my jobs'} aria-label="Search jobs" />
      </form>
      <span className={`studio-chip bc-glass${status.open ? ' open' : ''}`} title="Studio hours: Mon – Sat, 10 AM – 8 PM">
        <span className="studio-chip__dot" aria-hidden="true" />{status.text}
      </span>
      <LiveChip />
      <button type="button" className="icon-btn top-ib top-ib--theme" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /></button>
      <Bell />
      <ProfileMenu />
    </div>
  );
}

/** Phone tab bar: four tabs plus More for staff, five tabs for members. */
function TabBar({ nav, count }: { nav: NavDef[]; count: number }) {
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  const ref = useDismiss<HTMLElement>(more, () => setMore(false));
  useEffect(() => setMore(false), [pathname]);
  const main = nav.length > 5 ? nav.slice(0, 4) : nav;
  const rest = nav.length > 5 ? nav.slice(4) : [];
  const restActive = rest.some((n) => pathname.startsWith(n.to));

  return (
    <nav aria-label="Main (phone)" className="tabbar bc-glass" ref={ref}>
      {main.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
          <span className="tab__icon"><Icon name={n.icon} size={20} />{n.count && count > 0 && <span className="nav-count" aria-label={`${count} waiting`}>{count}</span>}</span>
          {n.short ?? n.label}
        </NavLink>
      ))}
      {rest.length > 0 && (
        <>
          <button type="button" className={`tab${restActive || more ? ' active' : ''}`} aria-expanded={more} onClick={() => setMore((m) => !m)}>
            <span className="tab__icon"><Icon name="more" size={20} /></span>More
          </button>
          {more && (
            <div className="sheet bc-glass" role="menu">
              {rest.map((n) => (
                <NavLink key={n.to} to={n.to} role="menuitem" className={({ isActive }) => `sheet__item${isActive ? ' active' : ''}`}>
                  <span className="sheet__icon"><Icon name={n.icon} size={18} /></span>{n.label}
                </NavLink>
              ))}
            </div>
          )}
        </>
      )}
    </nav>
  );
}

function SideStatus() {
  const [status, setStatus] = useState(() => studioStatus());
  useEffect(() => { const t = window.setInterval(() => setStatus(studioStatus()), 60_000); return () => window.clearInterval(t); }, []);
  const [head, tail] = status.text.split(' · ');
  return (
    <div className={`side__status${status.open ? ' open' : ''}`} title="Studio hours: Mon – Sat, 10 AM – 8 PM">
      <span className="side__ring" aria-hidden="true" />
      <b><i aria-hidden="true" />{head}</b>
      <small>{tail}</small>
    </div>
  );
}

export function AppShell() {
  const user = useUser();
  const { theme } = useSession();
  const count = useApprovalCount(user.role);
  const nav = (isStaff(user.role) ? STAFF_NAV : MEMBER_NAV).filter((n) => !n.roles || n.roles.includes(user.role));
  const { pathname } = useLocation();

  return (
    <div className="liquid">
      <Blobs />
      <div className="shell">
        <nav aria-label="Main" className="side">
          <div className="side__head">
            <img className="side__logo" src={theme === 'dark' ? logoDark : logoLight} alt="360 BC The Brand Club" />
            <span className="side__app">Cycle<b>360</b></span>
          </div>
          {[...new Set(nav.map((n) => n.group))].map((g) => (
            <div key={g} className="side__group">
              <div className="side__label">{g}</div>
              {nav.filter((n) => n.group === g).map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                  <Icon name={n.icon} />
                  <span>{n.label}</span>
                  {n.count && count > 0 && <span className="nav-count" aria-label={`${count} waiting`}>{count}</span>}
                </NavLink>
              ))}
            </div>
          ))}
          <span className="side__spacer" />
          <SideStatus />
        </nav>
        <div className="main-col">
          <TopBar />
          <main className="main" key={pathname}>
            <DesktopUpdate />
            <Outlet />
          </main>
        </div>
      </div>
      <TabBar nav={nav} count={count} />
    </div>
  );
}
