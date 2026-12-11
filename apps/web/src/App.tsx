import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Role } from '@cycle360/shared';
import { AppShell, Blobs } from './components/AppShell';
import { ToastProvider } from './components/ui';
import { SessionProvider, useSession } from './lib/session';
import { JobsProvider } from './lib/store';
import { Account } from './pages/Account';
import { AdminHome } from './pages/AdminHome';
import { ApprovalDetail } from './pages/ApprovalDetail';
import { Approvals } from './pages/Approvals';
import { ComingSoon } from './pages/ComingSoon';
import { DesignerHome } from './pages/DesignerHome';
import { JobBoard } from './pages/JobBoard';
import { Login } from './pages/Login';
import { Phase4Samples } from './pages/Phase4Samples';
import { PremiumSamples } from './pages/PremiumSamples';
import { SuperAdminHome } from './pages/SuperAdminHome';
import { Team } from './pages/Team';

const STAFF: Role[] = ['admin', 'super_admin'];
const MEMBERS: Role[] = ['member'];

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, checking } = useSession();
  const { pathname } = useLocation();
  if (checking) {
    return <div className="liquid"><Blobs /><div className="login"><p className="lead" role="status">Opening Cycle 360…</p></div></div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && pathname !== '/account') return <Navigate to="/account" replace />;
  return children;
}

function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useSession();
  return user && roles.includes(user.role) ? children : <Navigate to="/" replace />;
}

function ReportsSoon() {
  const { user } = useSession();
  return user?.role === 'member'
    ? <ComingSoon phase="Phase 6" title="My reports" text="One report per client per month: everything you made for that client, as PDF and PPT in the client’s style. You build it; the Admin and Super Admin approve it before it goes out." />
    : <ComingSoon phase="Phase 6" title="Reports" text="Monthly client reports made by each designer and editor. You approve them here (Admin, then Super Admin) and send them to the client." />;
}

function Home() {
  const { user } = useSession();
  if (user?.role === 'super_admin') return <SuperAdminHome />;
  if (user?.role === 'admin') return <AdminHome />;
  return <DesignerHome />;
}

export default function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <JobsProvider>
          <BrowserRouter>
            <Routes>
              {import.meta.env.DEV && <Route path="/samples/premium" element={<PremiumSamples />} />}
              <Route path="/login" element={<Login />} />
              <Route element={<RequireAuth><AppShell /></RequireAuth>}>
                <Route index element={<Home />} />
                <Route path="jobs" element={<JobBoard />} />
                <Route path="approvals" element={<Only roles={STAFF}><Approvals /></Only>} />
                <Route path="approvals/:id" element={<ApprovalDetail />} />
                <Route path="team" element={<Only roles={STAFF}><Team /></Only>} />
                <Route path="account" element={<Account />} />
                {import.meta.env.DEV && <Route path="samples/phase4" element={<Phase4Samples />} />}
                <Route path="clients" element={<Only roles={STAFF}><ComingSoon phase="Phase 4" title="Clients" text="Every client with its jobs, contacts, brand colours (used by the report templates) and NAS folder." /></Only>} />
                <Route path="stats" element={<Only roles={STAFF}><ComingSoon phase="Phase 5" title="Statistics" text="Day, week, month and year views of delivered, ongoing, pending and cancelled jobs, calculated from real data." /></Only>} />
                <Route path="reports" element={<ReportsSoon />} />
                <Route path="upload" element={<Only roles={MEMBERS}><Navigate to="/#upload" replace /></Only>} />
                <Route path="time" element={<Only roles={MEMBERS}><ComingSoon phase="Phase 4" title="Time log" text="Your timer sessions per job, shift hours and extended rush days." /></Only>} />
                <Route path="my-stats" element={<Only roles={MEMBERS}><ComingSoon phase="Phase 5" title="My stats" text="Your delivered jobs, average time, first-time approvals and rating. Only you, the Admin and the Super Admin see these." /></Only>} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </JobsProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
