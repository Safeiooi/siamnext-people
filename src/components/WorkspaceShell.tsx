import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  Clock3,
  FileCheck2,
  LayoutDashboard,
  LogIn,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Settings2,
  SlidersHorizontal,
  Sun,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext.tsx";
import { UI_TEXT } from "../i18n/dictionary.ts";
import {
  toggleSound,
  toggleTheme,
  useInterfacePreferences,
} from "../services/interfacePreferences.ts";
import { CommandPaletteModal } from "./Common.tsx";
import "./workspace-shell.css";

type Panel = "preferences" | "notifications" | "navigation" | null;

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
    secured,
    employeeOnly,
    lang,
    setLang,
    role,
    setRole,
    route,
    client,
    runAction,
    notify,
    toasts,
  } = useWorkspace();
  const t = UI_TEXT[lang],
    th = lang === "th";
  const tr = (thai: string, en: string) => (th ? thai : en);
  const { theme, sound } = useInterfacePreferences();
  const [collapsed, setCollapsed] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [search, setSearch] = useState(false);
  const header = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  function dismiss(restore = false) {
    setPanel(null);
    if (restore) opener.current?.focus();
  }
  function togglePanel(name: Panel, button: HTMLButtonElement) {
    opener.current = button;
    setPanel((open) => (open === name ? null : name));
  }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "Escape" && panel) {
        dismiss(true);
        return;
      }
      if (
        !showModeBarOnly &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setPanel(null);
        setSearch((v) => !v);
      }
    }
    function outside(event: PointerEvent) {
      if (!header.current?.contains(event.target as Node)) setPanel(null);
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
    };
  }, [panel, showModeBarOnly]);
  useEffect(() => {
    setPanel(null);
    setSearch(false);
  }, [route, role]);
  const groups = [
    {
      label: tr("พื้นที่ทำงาน", "Workspace"),
      items: [
        {
          path: "/dashboard",
          name: tr("ภาพรวม", "Overview"),
          icon: LayoutDashboard,
        },
        {
          path: "/attendance",
          name: tr("เวลาทำงาน", "Attendance"),
          icon: Clock3,
        },
        {
          path: "/employee/time-off",
          name: tr("คำขอลา", "Leave requests"),
          icon: FileCheck2,
        },
        {
          path: "/planner",
          name: tr("แผนงานและปฏิทิน", "Work planner"),
          icon: CalendarDays,
        },
      ],
    },
    {
      label: tr("บริหารบุคคล", "People management"),
      items: [
        {
          path: "/employee/manage",
          name: tr("บุคลากร", "People"),
          icon: UsersRound,
        },
        {
          path: "/recruitment/candidates",
          name: tr("สรรหา", "Recruitment"),
          icon: BriefcaseBusiness,
        },
        {
          path: "/schedule",
          name: tr("นัดสัมภาษณ์", "Interviews"),
          icon: CalendarDays,
        },
        { path: "/payroll", name: tr("เงินเดือน", "Payroll"), icon: Receipt },
        { path: "/reports", name: tr("รายงาน", "Reports"), icon: ChartColumn },
      ],
    },
  ];
  const settingsItems = [
    { path: "/settings", name: t.navSettings, icon: Settings2 },
    { path: "/help", name: t.navGuide, icon: CircleHelp },
  ];
  const current = route.startsWith("/recruitment/")
    ? "/recruitment/candidates"
    : route === "/employee/organization"
      ? "/employee/manage"
      : route.startsWith("/reports/") ? "/reports" : route;
  const sectionTitle = showModeBarOnly
    ? tr("บริการพนักงาน", "Employee services")
    : [...groups.flatMap((g) => g.items), ...settingsItems].find(
        (n) => n.path === current,
      )?.name;
  const unread = snapshot.activity.filter((a) => !a.is_read).length;

  function links(compact: boolean) {
    return groups.map((group) => (
      <div className="shell-nav-group" key={group.label}>
        {!compact && <div className="sidebar-section-label">{group.label}</div>}
        {group.items.map(({ path, name, icon: Icon }) => (
          <a
            key={path}
            href={"#" + path}
            title={name}
            aria-label={name}
            aria-current={path === current ? "page" : undefined}
            className={"nav-item " + (path === current ? "active" : "")}
            onClick={() => dismiss()}
          >
            <Icon size={19} />
            {!compact && <span>{name}</span>}
          </a>
        ))}
      </div>
    ));
  }
  function settingsLinks(compact: boolean) {
    return settingsItems.map(({ path, name, icon: Icon }) => (
      <a
        href={"#" + path}
        onClick={() => dismiss()}
        key={path}
        title={name}
        aria-label={name}
        className={"nav-item " + (path === current ? "active" : "")}
        aria-current={path === current ? "page" : undefined}
      >
        <Icon size={17} />
        {!compact && name}
      </a>
    ));
  }
  const employeeSwitch = !employeeOnly && (
    <button
      type="button"
      className="nav-item shell-persona"
      title={role === "admin" ? t.roleEmp : t.roleHr}
      onClick={() => {
        setRole(role === "admin" ? "employee" : "admin");
        dismiss();
      }}
    >
      <LogIn size={18} />
      <span>
        {role === "admin"
          ? tr("เปิดมุมมองพนักงาน", "Employee view")
          : tr("กลับหน้าฝ่ายบุคคล", "HR workspace")}
      </span>
    </button>
  );

  const bar = (
    <header className="topbar shell-bar no-print" ref={header}>
      <div className="shell-location">
        {!showModeBarOnly && (
          <button
            className="icon-btn shell-mobile-menu"
            aria-label={tr("เมนูหลัก", "Main menu")}
            aria-expanded={panel === "navigation"}
            aria-controls="shell-navigation"
            onClick={(e) => togglePanel("navigation", e.currentTarget)}
          >
            <Menu size={20} />
          </button>
        )}
        <strong>{sectionTitle}</strong>
        {mode === "demo" && (
          <span className="shell-demo">{tr("โหมดทดลอง", "Demo")}</span>
        )}
      </div>
      <div className="topbar-actions shell-actions">
        {!showModeBarOnly && (
          <button
            className="icon-btn"
            title={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            onClick={() => {
              dismiss();
              setSearch(true);
            }}
          >
            <Search size={18} />
          </button>
        )}
        <button
          className="icon-btn"
          aria-label={tr("โหมดมืด", "Dark mode")}
          aria-pressed={theme === "dark"}
          title={tr("โหมดมืด", "Dark mode")}
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {!employeeOnly && (
          <button
            className="icon-btn"
            title={t.notifications}
            aria-label={t.notifications + (unread ? " (" + unread + ")" : "")}
            aria-expanded={panel === "notifications"}
            aria-controls="shell-alerts"
            onClick={(e) => {
              togglePanel("notifications", e.currentTarget);
              if (panel !== "notifications" && unread)
                void runAction(() => client.markNotificationsRead());
            }}
          >
            <Bell size={18} />
            {unread > 0 && <span className="unread-dot" />}
          </button>
        )}
        <button
          className="icon-btn"
          title={tr("ตัวเลือกพื้นที่ทำงาน", "Workspace options")}
          aria-label={tr("ตัวเลือกพื้นที่ทำงาน", "Workspace options")}
          aria-controls="shell-options"
          aria-expanded={panel === "preferences"}
          onClick={(e) => togglePanel("preferences", e.currentTarget)}
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>
      {panel === "navigation" && !showModeBarOnly && (
        <nav
          id="shell-navigation"
          className="shell-popup shell-nav-popup"
          aria-label={tr("เมนูหลัก", "Main menu")}
        >
          {links(false)}
          {settingsLinks(false)}
          {employeeSwitch}
        </nav>
      )}
      {panel === "preferences" && (
        <section
          id="shell-options"
          className="shell-popup"
          aria-label={tr("ตัวเลือกพื้นที่ทำงาน", "Workspace options")}
        >
          <div className="shell-popup-head">
            <strong>{tr("ตัวเลือกพื้นที่ทำงาน", "Workspace options")}</strong>
            <button
              className="icon-btn"
              aria-label={tr("ปิด", "Close")}
              onClick={() => dismiss(true)}
            >
              <X size={17} />
            </button>
          </div>
          <button
            className="shell-option"
            aria-pressed={sound}
            onClick={toggleSound}
          >
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{tr("เสียงแจ้งเตือน", "Notification sound")}</span>
            <b>{sound ? tr("เปิด", "On") : tr("ปิด", "Off")}</b>
          </button>
          <label className="shell-option">
            <span>{tr("ภาษา", "Language")}</span>
            <select
              aria-label={tr("ภาษา", "Language")}
              value={lang}
              onChange={(e) => setLang(e.target.value === "en" ? "en" : "th")}
            >
              <option value="th">ไทย</option>
              <option value="en">English</option>
            </select>
          </label>
          {employeeSwitch}
          <button
            className="shell-option"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                notify(t.copiedLink);
              } catch {
                notify(tr("คัดลอกลิงก์ไม่ได้", "Unable to copy link"), "error");
              }
            }}
          >
            {t.shareWorkspace}
          </button>
          {!secured && (
            <a
              className="shell-option"
              href={mode === "demo" ? "/?mode=persistent" : "/?mode=demo"}
            >
              {mode === "demo"
                ? tr("เปิดระบบจริง", "Open live workspace")
                : tr("เปิดโหมดทดลอง", "Open demo")}
            </a>
          )}
          {!secured && (
            <button
              className="shell-option"
              onClick={() => {
                if (
                  window.confirm(
                    mode === "demo" ? t.resetDemoBtn + "?" : t.resetDbBtn + "?",
                  )
                )
                  void runAction(
                    () => client.reset(),
                    tr("รีเซ็ตข้อมูลแล้ว", "Workspace reset"),
                  );
                dismiss();
              }}
            >
              {mode === "demo" ? t.resetDemoBtn : t.resetDbBtn}
            </button>
          )}
          {secured && (
            <button
              className="shell-option"
              onClick={async () => {
                try {
                  const r = await fetch("/api/logout", { method: "POST" });
                  if (!r.ok) throw new Error();
                  location.assign("/");
                } catch {
                  notify(tr("ออกจากระบบไม่สำเร็จ", "Sign out failed"), "error");
                }
              }}
            >
              {tr("ออกจากระบบ", "Sign out")}
            </button>
          )}
        </section>
      )}
      {panel === "notifications" && (
        <section
          id="shell-alerts"
          className="shell-popup"
          aria-label={t.notifications}
        >
          <div className="shell-popup-head">
            <strong>{t.notifications}</strong>
            <button
              className="icon-btn"
              aria-label={tr("ปิด", "Close")}
              onClick={() => dismiss(true)}
            >
              <X size={17} />
            </button>
          </div>
          {snapshot.activity.length === 0 && (
            <p>{tr("ยังไม่มีการแจ้งเตือน", "No notifications yet")}</p>
          )}
          {snapshot.activity.slice(0, 8).map((a) => (
            <article className="shell-notice" key={a.id}>
              <b>{a.actor_name}</b>
              <p>{th ? a.action_th : a.action_en}</p>
            </article>
          ))}
        </section>
      )}
    </header>
  );

  const feedback = (
    <div
      className="toast-container no-print"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div
          className={"toast " + (toast.kind === "error" ? "error" : "")}
          key={toast.id}
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
  if (showModeBarOnly)
    return (
      <>
        {bar}
        {children}
        {feedback}
      </>
    );
  return (
    <div className="app-shell">
      <aside className={"sidebar no-print " + (collapsed ? "collapsed" : "")}>
        <div className="sidebar-top">
          <div className="brand-row">
            <a
              className="brand-logo"
              href="#/dashboard"
              aria-label="SiamNext People"
            >
              <img src="/brand-mark.svg" alt="" width="34" height="34" />
              {!collapsed && (
                <span>
                  SiamNext <small>People</small>
                </span>
              )}
            </a>
          </div>
          <nav aria-label={tr("เมนูหลัก", "Main menu")}>{links(collapsed)}</nav>
        </div>
        <div className="sidebar-bottom">
          {settingsLinks(collapsed)}
          {!collapsed && employeeSwitch}
          <button
            className="icon-btn shell-collapse"
            title={
              collapsed
                ? tr("ขยายเมนู", "Expand sidebar")
                : tr("ย่อเมนู", "Collapse sidebar")
            }
            aria-label={
              collapsed
                ? tr("ขยายเมนู", "Expand sidebar")
                : tr("ย่อเมนู", "Collapse sidebar")
            }
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
        </div>
      </aside>
      <div className="main-column">
        {bar}
        <main className="content-wrap">{children}</main>
      </div>
      {search && <CommandPaletteModal onClose={() => setSearch(false)} />}
      {feedback}
    </div>
  );
}
