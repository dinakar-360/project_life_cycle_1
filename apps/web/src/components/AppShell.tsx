import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import logoDark from '../assets/logos/360bc-logo-on-dark.png';
import logoLight from '../assets/logos/360bc-logo-on-light.png';
import { useSession, useUser } from '../lib/session';
import { useJobs } from '../lib/store';
import { isStaff, type Role } from '@cycle360/shared';
import { Icon, type IconName } from './Icon';

export function Blobs() {
  return (
    <div className="blobs" aria-hidden="true">
      <span className="blob blob--red" /><span className="blob blob--amber" /><span className="blob blob--magenta" />
      <span className="blob blob--cobalt" /><span className="blob blob--teal" />
    </div>
  );
}

type NavDef = { to: string; label: string; icon: IconName; end?: boolean; count?: boolean };

const STAFF_NAV: NavDef[] = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/jobs', label: 'Jobs', icon: 'jobs' },
  { to: '/approvals', label: 'Approvals', icon: 'approvals', count: true },
  { to: '/clients', label: 'Clients', icon: 'clients' },
  { to: '/stats', label: 'Stats', icon: 'stats' },
  { to: '/team', label: 'Team', icon: 'team' },
  { to: '/reports', label: 'Reports', icon: 'reports' },
  { to: '/account', label: 'Account', icon: 'key' },
];

const MEMBER_NAV: NavDef[] = [
  { to: '/', label: 'My work', icon: 'home', end: true },
  { to: '/jobs', label: 'My jobs', icon: 'jobs' },
  { to: '/upload', label: 'Upload', icon: 'upload' },
  { to: '/time', label: 'Time log', icon: 'clock' },
  { to: '/my-stats', label: 'My stats', icon: 'stats' },
  { to: '/account', label: 'Account', icon: 'key' },
];

export function useApprovalCount(role: Role) {
  const { jobs } = useJobs();
  if (role === 'admin') return jobs.filter((j) => j.stage === 'admin_review').length;
  if (role === 'super_admin') return jobs.filter((j) => j.stage === 'superadmin_review').length;
  return 0;
}

export function AppShell() {
  const user = useUser();
  const { theme, toggleTheme, signOut } = useSession();
  const navigate = useNavigate();
  const count = useApprovalCount(user.role);
  const nav = isStaff(user.role) ? STAFF_NAV : MEMBER_NAV;

  return (
    <div className="liquid">
      <Blobs />
      <div className="shell">
        <nav aria-label="Main" className="side bc-glass">
          <img className="side__logo" src={theme === 'dark' ? logoDark : logoLight} alt="360 BC The Brand Club" />
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <Icon name={n.icon} />
              {n.label}
              {n.count && count > 0 && <span className="nav-count" aria-label={`${count} waiting`}>{count}</span>}
            </NavLink>
          ))}
          <span className="side__spacer" />
          <button type="button" className="nav-item" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button type="button" className="nav-item" onClick={async () => { await signOut(); navigate('/login'); }}>
            <Icon name="logout" />
            Sign out
          </button>
        </nav>
        <main className="main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
