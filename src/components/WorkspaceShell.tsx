import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Calendar,
  ChevronDown,
  HelpCircle,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Users,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { UI_TEXT } from '../i18n/dictionary.ts';
import { Avatar, CommandPaletteModal } from './Common.tsx';

export function WorkspaceShell({
  children,
  showModeBarOnly = false,
}: {
  children: React.ReactNode;
  showModeBarOnly?: boolean;
}) {
  const {
    snapshot,
    mode,
    apiAvailable, secured, employeeOnly,
    setMode,
    lang,
    setLang,
    role,
    setRole,
    route,
    navigate,
    client,
    runAction,
    notify,
    toasts,
  } = useWorkspace();

  const t = UI_TEXT[lang];
  const [collapsed, setCollapsed] = useState(false);
  const [showCmd, setShowCmd] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCmd((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pendingLeaves = snapshot.leaves.filter((l) => l.status === 'Pending').length;
  const openJobs = snapshot.jobs.filter((j) => j.status === 'Open').length;
  const unreadCount = snapshot.activity.filter((a) => !a.is_read).length;

  const sectionTitle = (() => {
    if(route==='/planner') return lang==='th'?'แผนงานและปฏิทิน':'Work planner';
    if(route==='/reports') return lang==='th'?'รายงาน':'Reports';
    if (route.startsWith('/employee')) return t.navPeople;
    if (route.startsWith('/recruitment')) return t.navHiring;
    if (route.startsWith('/payroll')) return t.navPayroll;
    if (route.startsWith('/schedule')) return t.navInterviews;
    if (route.startsWith('/settings')) return t.navSettings;
    if (route.startsWith('/help')) return t.navGuide;
    return t.navOverview;
  })();

  const modeBanner = (
    <div className={`mode-banner no-print ${mode === 'demo' ? 'is-demo' : ''}`}>
      <div className="mode-banner-left">
        <span className="mode-dot" />
        <strong>{mode === 'demo' ? t.modeDemo : t.modePersistent}</strong>
        <span>— {mode === 'demo' ? t.modeDemoHint : t.modePersistentHint}</span>
        {mode === 'demo' ? (
          <button
            className="btn btn-sm"
            onClick={() =>
              runAction(
                () => client.reset(),
                lang === 'th' ? 'รีเซ็ตข้อมูลเดโมกลับสู่ค่าเริ่มต้นแล้ว' : 'Demo reset to seed',
              )
            }
          >
            <RotateCcw size={12} />
            {t.resetDemoBtn}
          </button>
        ) : null}
      </div>

      <div className="mode-banner-controls">
        {secured && <button className="btn btn-sm" onClick={async()=>{await fetch('/api/logout',{method:'POST'});location.assign('/')}}>{lang==='th'?'ออกจากระบบ':'Sign out'}</button>}
        {!secured && <div className="pill-toggle" role="group" aria-label="Storage mode">
          <button
            className={mode === 'persistent' ? 'active' : ''}
            disabled={!apiAvailable}
            onClick={() => setMode('persistent')}
            title={apiAvailable ? '' : 'Start API server to enable SQLite mode'}
          >
            SQLite Backend
          </button>
          <button
            className={mode === 'demo' ? 'active' : ''}
            onClick={() => setMode('demo')}
          >
            Demo (Reset on Refresh)
          </button>
        </div>

        }
        {!employeeOnly && <div className="pill-toggle" role="group" aria-label="Role switch">
          <button className={role === 'admin' ? 'active' : ''} onClick={() => setRole('admin')}>
            {t.roleHr}
          </button>
          <button className={role === 'employee' ? 'active' : ''} onClick={() => setRole('employee')}>
            {t.roleEmp}
          </button>
        </div>

        }
        <div className="pill-toggle" role="group" aria-label="Language switch">
          <button className={lang === 'th' ? 'active' : ''} onClick={() => setLang('th')}>
            TH
          </button>
          <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
            EN
          </button>
        </div>
      </div>
    </div>
  );

  if (showModeBarOnly) {
    return (
      <>
        {modeBanner}
        {children}
        <ToastStack toasts={toasts} />
      </>
    );
  }

  return (
    <>
      {modeBanner}
      <nav className="mobile-nav no-print" aria-label="Navigation"><select className="select" value={route} onChange={e=>navigate(e.target.value)}>{[['/dashboard',t.navOverview],['/planner',lang==='th'?'แผนงานและปฏิทิน':'Work planner'],['/reports',lang==='th'?'รายงาน':'Reports'],['/employee/manage',t.navPeople],['/employee/organization',lang==='th'?'ผังองค์กร':'Organization'],['/employee/time-off',lang==='th'?'วันลา':'Leave'],['/recruitment/candidates',t.navHiring],['/recruitment/pipeline','Pipeline'],['/recruitment/jobs',lang==='th'?'ตำแหน่งงาน':'Jobs'],['/payroll',t.navPayroll],['/schedule',t.navInterviews],['/settings',t.navSettings],['/help',t.navGuide]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></nav>
      <div className="app-shell">
        <aside className={`sidebar no-print ${collapsed ? 'collapsed' : ''}`}>
          <div className="sidebar-top">
            <div className="brand-row">
              <div className="brand-logo" style={{ cursor: 'pointer' }} onClick={() => navigate('/dashboard')}>
                <div className="brand-mark">S</div>
                {!collapsed && (
                  <div>
                    <div style={{ lineHeight: 1.1 }}>SiamNext</div>
                    <div style={{ fontSize: 10.5, fontWeight: 500, color: 'var(--quiet)' }}>
                      {t.brandSubtitle}
                    </div>
                  </div>
                )}
              </div>
              <button
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => setCollapsed(!collapsed)}
                title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
              </button>
            </div>

            {!collapsed && <div className="sidebar-section-label">{t.workspaceSection}</div>}

            <nav className="nav-list">
              <button
                className={`nav-item ${route === '/dashboard' ? 'active' : ''}`}
                onClick={() => navigate('/dashboard')}
              >
                <span className="nav-item-left">
                  <LayoutGrid size={16} />
                  {!collapsed && <span>{t.navOverview}</span>}
                </span>
              </button>

              <button
                className={`nav-item ${route.startsWith('/employee') ? 'active' : ''}`}
                onClick={() => navigate('/employee/manage')}
              >
                <span className="nav-item-left">
                  <Users size={16} />
                  {!collapsed && <span>{t.navPeople}</span>}
                </span>
                {!collapsed && pendingLeaves > 0 && (
                  <span className="nav-badge alert">{pendingLeaves}</span>
                )}
              </button>

              <button
                className={`nav-item ${route.startsWith('/recruitment') ? 'active' : ''}`}
                onClick={() => navigate('/recruitment/candidates')}
              >
                <span className="nav-item-left">
                  <Briefcase size={16} />
                  {!collapsed && <span>{t.navHiring}</span>}
                </span>
                {!collapsed && openJobs > 0 && <span className="nav-badge">{openJobs}</span>}
              </button>

              <button
                className={`nav-item ${route.startsWith('/payroll') ? 'active' : ''}`}
                onClick={() => navigate('/payroll')}
              >
                <span className="nav-item-left">
                  <Receipt size={16} />
                  {!collapsed && <span>{t.navPayroll}</span>}
                </span>
              </button>

              <button
                className={`nav-item ${route.startsWith('/schedule') ? 'active' : ''}`}
                onClick={() => navigate('/schedule')}
              >
                <span className="nav-item-left">
                  <Calendar size={16} />
                  {!collapsed && <span>{t.navInterviews}</span>}
                </span>
              </button>
              {['/planner','/reports'].map((path,i)=><button key={path} aria-label={i?'Reports':'Work planner'} className={'nav-item '+(route===path?'active':'')} onClick={()=>navigate(path)}><span className="nav-item-left">{i?<LayoutGrid size={16}/>:<Calendar size={16}/>} {!collapsed && (lang==='th'?['แผนงานและปฏิทิน','รายงาน'][i]:['Work planner','Reports'][i])}</span></button>)}
            </nav>
          </div>

          <div className="sidebar-bottom" style={{ position: 'relative' }}>
            <button
              className={`nav-item ${route.startsWith('/settings') ? 'active' : ''}`}
              onClick={() => navigate('/settings')}
            >
              <span className="nav-item-left">
                <Settings size={16} />
                {!collapsed && <span>{t.navSettings}</span>}
              </span>
            </button>
            <button
              className={`nav-item ${route.startsWith('/help') ? 'active' : ''}`}
              onClick={() => navigate('/help')}
            >
              <span className="nav-item-left">
                <HelpCircle size={16} />
                {!collapsed && <span>{t.navGuide}</span>}
              </span>
            </button>

            <button
              className="account-trigger"
              onClick={() => setShowAccountMenu((v) => !v)}
            >
              <Avatar
                name={snapshot.adminProfile.full_name_en}
                color={snapshot.adminProfile.avatar_color}
                size={32}
              />
              {!collapsed && (
                <>
                  <div className="account-meta">
                    <div className="account-name">
                      {lang === 'th'
                        ? snapshot.adminProfile.full_name_th
                        : snapshot.adminProfile.full_name_en}
                    </div>
                    <div className="account-role">
                      {lang === 'th' ? snapshot.adminProfile.title_th : snapshot.adminProfile.title_en}
                    </div>
                  </div>
                  <ChevronDown size={14} color="var(--quiet)" />
                </>
              )}
            </button>

            {showAccountMenu && (
              <div
                className="card card-compact"
                style={{
                  position: 'absolute',
                  bottom: 64,
                  left: 12,
                  right: 12,
                  zIndex: 80,
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <button
                  className="nav-item"
                  onClick={() => {
                    navigate('/settings');
                    setShowAccountMenu(false);
                  }}
                >
                  {lang === 'th' ? 'โปรไฟล์และตั้งค่า' : 'Profile & preferences'}
                </button>
                <button
                  className="nav-item"
                  onClick={() => {
                    setRole('employee');
                    setShowAccountMenu(false);
                  }}
                >
                  {lang === 'th' ? 'สลับเข้ามุมมองพนักงาน' : 'Switch to Employee Portal'}
                </button>
                {!secured && <button
                  className="nav-item"
                  onClick={() => {
                    runAction(
                      () => client.reset(),
                      mode === 'demo'
                        ? lang === 'th'
                          ? 'รีเซ็ตข้อมูลเดโมแล้ว'
                          : 'Demo reset'
                        : lang === 'th'
                          ? 'รีเซ็ตฐานข้อมูล SQLite กลับสู่ค่าเริ่มต้นแล้ว'
                          : 'SQLite database reset to seed',
                    );
                    setShowAccountMenu(false);
                  }}
                >
                  {mode === 'demo' ? t.resetDemoBtn : t.resetDbBtn}
                </button>}
              </div>
            )}
          </div>
        </aside>

        <div className="main-column">
          <header className="topbar no-print">
            <div className="breadcrumb">
              <span>{lang === 'th' ? snapshot.settings.company_name_th : snapshot.settings.company_name_en}</span>
              <span>/</span>
              <strong>{sectionTitle}</strong>
            </div>

            <div className="topbar-actions" style={{ position: 'relative' }}>
              <button className="cmd-trigger" onClick={() => setShowCmd(true)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Search size={13} />
                  <span>{t.searchPlaceholder}</span>
                </span>
                <span className="kbd-chip">⌘K</span>
              </button>

              <button
                className="icon-btn"
                aria-label={t.notifications}
                onClick={() => {
                  const next = !showNotifications;
                  setShowNotifications(next);
                  if (next && unreadCount > 0) {
                    runAction(() => client.markNotificationsRead());
                  }
                }}
              >
                <Bell size={16} />
                {unreadCount > 0 && <span className="unread-dot" />}
              </button>

              <button
                className="icon-btn"
                aria-label={t.shareWorkspace}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(window.location.href);
                  } catch {
                    // clipboard fallback
                  }
                  notify(t.copiedLink);
                }}
              >
                <Share2 size={16} />
              </button>

              {showNotifications && (
                <div
                  className="card card-compact"
                  style={{
                    position: 'absolute',
                    top: 44,
                    right: 0,
                    width: 340,
                    zIndex: 80,
                    boxShadow: 'var(--shadow-lg)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <strong>{t.notifications}</strong>
                    <button
                      className="btn btn-sm"
                      onClick={() => setShowNotifications(false)}
                    >
                      {lang === 'th' ? 'ปิด' : 'Close'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                    {snapshot.activity.slice(0, 6).map((act) => (
                      <div key={act.id} style={{ paddingBottom: 8, borderBottom: '1px solid var(--line-soft)' }}>
                        <div style={{ fontWeight: 600, fontSize: 12 }}>{act.actor_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {lang === 'th' ? act.action_th : act.action_en}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </header>

          <main className="content-wrap">{children}</main>

          <footer className="workspace-footer no-print">
            <span>{mode === 'demo' ? t.footerDemo : t.footerPersistent}</span>
            <span>SiamNext People · Thai HR & Payroll Workspace</span>
          </footer>
        </div>
      </div>

      {showCmd && <CommandPaletteModal onClose={() => setShowCmd(false)} />}
      <ToastStack toasts={toasts} />
    </>
  );
}

function ToastStack({ toasts }: { toasts: Array<{ id: string; text: string; kind: 'info' | 'error' }> }) {
  if (toasts.length === 0) return null;
  return (
    <div className="toast-container no-print">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
