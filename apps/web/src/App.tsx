import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ToastProvider } from './components/ui';
import type { Role } from './data/types';
import { SessionProvider, useSession } from './lib/session';
import { JobsProvider } from './lib/store';
import { AdminHome } from './pages/AdminHome';
import { ApprovalDetail } from './pages/ApprovalDetail';
import { Approvals } from './pages/Approvals';
import { ComingSoon } from './pages/ComingSoon';
import { DesignerHome } from './pages/DesignerHome';
import { JobBoard } from './pages/JobBoard';
import { Login } from './pages/Login';
import { SuperAdminHome } from './pages/SuperAdminHome';

const STAFF: Role[] = ['admin', 'super_admin'];
const MEMBERS: Role[] = ['designer', 'editor', 'retoucher'];

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useSession();
  return user ? children : <Navigate to="/login" replace />;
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
      <JobsProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<RequireAuth><AppShell /></RequireAuth>}>
                <Route index element={<Home />} />
                <Route path="jobs" element={<JobBoard />} />
                <Route path="approvals" element={<Only roles={STAFF}><Approvals /></Only>} />
                <Route path="approvals/:id" element={<ApprovalDetail />} />
                <Route path="clients" element={<Only roles={STAFF}><ComingSoon phase="Phase 4" title="Clients" text="Every client with its jobs, contacts, brand colours (used by the report templates) and NAS folder." /></Only>} />
                <Route path="stats" element={<Only roles={STAFF}><ComingSoon phase="Phase 5" title="Statistics" text="Day, week, month and year views of delivered, ongoing, pending and cancelled jobs, calculated from real data." /></Only>} />
                <Route path="team" element={<Only roles={STAFF}><ComingSoon phase="Phase 3 · Phase 5" title="Team" text="Users and roles (Phase 3), then each person’s performance and calculated rating (Phase 5)." /></Only>} />
                <Route path="reports" element={<Only roles={STAFF}><ComingSoon phase="Phase 6" title="Reports" text="Client reports as PDF and PPT in the client’s style, through Admin and Super Admin approval before sending." /></Only>} />
                <Route path="upload" element={<Only roles={MEMBERS}><Navigate to="/#upload" replace /></Only>} />
                <Route path="time" element={<Only roles={MEMBERS}><ComingSoon phase="Phase 4" title="Time log" text="Your timer sessions per job, shift hours and extended rush days." /></Only>} />
                <Route path="my-stats" element={<Only roles={MEMBERS}><ComingSoon phase="Phase 5" title="My stats" text="Your delivered jobs, average time, first-time approvals and rating. Only you, the Admin and the Super Admin see these." /></Only>} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </JobsProvider>
    </SessionProvider>
  );
}
