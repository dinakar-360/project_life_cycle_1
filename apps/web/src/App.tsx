import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Role } from '@cycle360/shared';
import { AppShell, Blobs } from './components/AppShell';
import { ToastProvider } from './components/ui';
import { SessionProvider, useSession } from './lib/session';
import { LiveProvider } from './lib/live';
import { JobsProvider } from './lib/store';
import { Account } from './pages/Account';
import { AdminHome } from './pages/AdminHome';
import { ApprovalDetail } from './pages/ApprovalDetail';
import { Approvals } from './pages/Approvals';
import { Clients } from './pages/Clients';
import { DesignerHome } from './pages/DesignerHome';
import { JobBoard } from './pages/JobBoard';
import { Login } from './pages/Login';
import { PremiumSamples } from './pages/PremiumSamples';
import { System } from './pages/System';
import { Reports } from './pages/Reports';
import { ReportDetail } from './pages/ReportDetail';
import { SuperAdminHome } from './pages/SuperAdminHome';
import { Team } from './pages/Team';
import { Stats } from './pages/Stats';
import { PersonStats } from './pages/PersonStats';
import { TimeLog } from './pages/TimeLog';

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
              <Route element={<RequireAuth><LiveProvider><AppShell /></LiveProvider></RequireAuth>}>
                <Route index element={<Home />} />
                <Route path="jobs" element={<JobBoard />} />
                <Route path="approvals" element={<Only roles={STAFF}><Approvals /></Only>} />
                <Route path="approvals/:id" element={<ApprovalDetail />} />
                <Route path="team" element={<Only roles={STAFF}><Team /></Only>} />
                <Route path="account" element={<Account />} />
                <Route path="clients" element={<Only roles={STAFF}><Clients /></Only>} />
                <Route path="stats" element={<Only roles={STAFF}><Stats /></Only>} />
                <Route path="stats/people/:id" element={<Only roles={STAFF}><PersonStats /></Only>} />
                <Route path="reports" element={<Reports />} />
                <Route path="reports/:id" element={<ReportDetail />} />
                <Route path="system" element={<Only roles={['super_admin']}><System /></Only>} />
                <Route path="upload" element={<Only roles={MEMBERS}><Navigate to="/#upload" replace /></Only>} />
                <Route path="time" element={<Only roles={MEMBERS}><TimeLog /></Only>} />
                <Route path="my-stats" element={<Only roles={MEMBERS}><PersonStats /></Only>} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </JobsProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
