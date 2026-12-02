import React from 'react';
import { AttendancePage } from './components/Attendance.tsx';
import { AccessGate } from './components/AccessGate.tsx';
const Planner = React.lazy(async () => ({default:(await import('./components/Planner.tsx')).Planner}));
const AttendanceReports = React.lazy(() => import('./components/AttendanceReports.tsx'));
import { EmployeePortal } from './components/EmployeePortal.tsx';
import { HiringSection } from './components/HiringSection.tsx';
import { InterviewsPage } from './components/InterviewsPage.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { PayrollPage } from './components/PayrollPage.tsx';
import { PeopleSection } from './components/PeopleSection.tsx';
const GuidePage = React.lazy(async () => ({default:(await import('./components/PreferencesAndGuide.tsx')).GuidePage}));
const PreferencesPage = React.lazy(async () => ({default:(await import('./components/PreferencesAndGuide.tsx')).PreferencesPage}));
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.tsx';

function WorkspaceRouter() {
  const { role, route, loading, lang } = useWorkspace();

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        กำลังโหลด SiamNext People...
      </div>
    );
  }

  if (role === 'employee') {
    return (
      <WorkspaceShell showModeBarOnly>
        <EmployeePortal />
      </WorkspaceShell>
    );
  }

  let content: React.ReactNode = <OverviewPage />;
  if (route === '/attendance') { content = <AttendancePage />; }
  else if (route === '/reports') { content = <AttendanceReports />; }
  else if (route === '/planner' || route === '/reports/plans') { content = <Planner reports={route === '/reports/plans'}/>; }
  else if (route === '/employee/organization') {
    content = <PeopleSection subRoute="organization" />;
  } else if (route === '/employee/time-off') {
    content = <PeopleSection subRoute="time-off" />;
  } else if (route.startsWith('/employee')) {
    content = <PeopleSection subRoute="manage" />;
  } else if (route === '/recruitment/pipeline') {
    content = <HiringSection subRoute="pipeline" />;
  } else if (route === '/recruitment/jobs') {
    content = <HiringSection subRoute="jobs" />;
  } else if (route.startsWith('/recruitment')) {
    content = <HiringSection subRoute="candidates" />;
  } else if (route.startsWith('/payroll')) {
    content = <PayrollPage />;
  } else if (route.startsWith('/schedule')) {
    content = <InterviewsPage />;
  } else if (route.startsWith('/settings')) {
    content = <PreferencesPage />;
  } else if (route.startsWith('/help')) {
    content = <GuidePage />;
  }

  return <WorkspaceShell><React.Suspense fallback={<p role="status">{lang==='th'?'กำลังเปิดหน้า…':'Loading page…'}</p>}>{content}</React.Suspense></WorkspaceShell>;
}

export function App() {
  return (
    <AccessGate>{session=><WorkspaceProvider session={session}><WorkspaceRouter /></WorkspaceProvider>}</AccessGate>
  );
}

export default App;
