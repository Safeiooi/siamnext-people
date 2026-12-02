import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CalendarCheck,
  Clock3,
  Coffee,
  Download,
  Mail,
  RefreshCw,
  Utensils,
} from "lucide-react";
import {
  buildAttendanceReport,
  type AttendanceReportFilter,
} from "../../shared/attendanceReport.ts";
import {
  elapsed,
  scopeLabel,
  workbookName,
} from "../../shared/reportPresentation.ts";
import { useWorkspace } from "../context/WorkspaceContext.tsx";
import { ReportChart } from "./ReportChart.tsx";
import { ReportRecords } from "./ReportRecords.tsx";
import "../styles/reports.css";

const bangkokToday = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });

export default function AttendanceReports() {
  const { snapshot, mode, lang, refresh, notify } = useWorkspace();
  const t = (a: string, b: string) => (lang === "th" ? a : b);
  const [period, setPeriod] = useState<AttendanceReportFilter["period"]>("day");
  const [day, setDay] = useState(bangkokToday);
  const [month, setMonth] = useState(() => bangkokToday().slice(0, 7));
  const [scope, setScope] =
    useState<AttendanceReportFilter["scope"]>("organization");
  const [selected, setSelected] = useState("");
  const [recipient, setRecipient] = useState("owner");
  const [pending, setPending] = useState("");
  const managers = new Set(snapshot.employees.map((e) => e.reports_to));
  const options =
    scope === "department"
      ? snapshot.departments.map((d) => ({
          id: d.id,
          name: t(d.name_th, d.name_en),
        }))
      : snapshot.employees
          .filter((e) => scope !== "team" || managers.has(e.id))
          .map((e) => ({
            id: e.id,
            name: t(e.full_name_th, e.full_name_en) + " · " + e.emp_code,
          }));
  const target =
    scope === "organization"
      ? undefined
      : (options.find((o) => o.id === selected)?.id ?? options[0]?.id);
  const date = period === "month" ? month : day;
  const targetLabel = scope === "department"
    ? t("เลือกแผนก", "Select department")
    : scope === "team" ? t("เลือกหัวหน้าทีม", "Select team lead") : t("เลือกพนักงาน", "Select employee");
  const filter = useMemo(
    () => ({ period, date, scope, target }),
    [period, date, scope, target],
  );
  const report = useMemo(() => {
    if (!date || (scope !== "organization" && !target)) return null;
    try {
      return buildAttendanceReport(snapshot, filter);
    } catch {
      return null;
    }
  }, [snapshot, filter, date, scope, target]);
  const scopeName = scopeLabel(snapshot, filter, lang);
  const availableRecipients = snapshot.employees.filter(
    (e) => e.status === "Active" && e.email,
  );
  async function run(action: string, operation: () => Promise<void>) {
    if (pending) return;
    setPending(action);
    try {
      await operation();
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : t("ทำรายการไม่สำเร็จ", "Request failed"),
        "error",
      );
    } finally {
      setPending("");
    }
  }
  async function download() {
    if (!report) return;
    const { attendanceWorkbook } = await import(
      "../../shared/reportWorkbook.ts"
    );
    const blob = await attendanceWorkbook(report, scopeName, lang);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = workbookName(filter);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function email() {
    const response = await fetch("/api/reports/attendance/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filter, recipient }),
    });
    const result = await response.json();
    if (!response.ok || !result.messageId)
      throw new Error(
        result.error ?? t("ส่งรายงานไม่สำเร็จ", "Could not send report"),
      );
    notify(
      t(
        "ส่งรายงานและแนบไฟล์ Excel แล้ว",
        "Report sent with its Excel attachment",
      ),
    );
  }
  const totals = report?.totals;
  return (
    <div className="time-report">
      <header className="planner-header">
        <div>
          <p>
            {t(
              snapshot.settings.company_name_th,
              snapshot.settings.company_name_en,
            )}
          </p>
          <h1>
            {t("รายงานเวลาทำงานและวันลา", "Attendance and leave reports")}
          </h1>
        </div>
        <a className="btn" href="#/reports/plans">
          {t("แผนงานและบุคลากร", "Plans and people")} <ArrowUpRight size={16} />
        </a>
      </header>
      <section
        className="rep-card rep-controls"
        aria-label={t("ตัวกรองรายงาน", "Report filters")}
      >
        <div
          className="rep-switch"
          aria-label={t("ช่วงรายงาน", "Report period")}
        >
          {(["day", "month"] as const).map((p) => (
            <button
              key={p}
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
            >
              {p === "day" ? t("รายวัน", "Daily") : t("รายเดือน", "Monthly")}
            </button>
          ))}
        </div>
        <label>
          {period === "day" ? t("วันที่", "Date") : t("เดือน", "Month")}
          {period === "day" ? (
            <input
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          ) : (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          )}
        </label>
        <label>
          {t("มุมมอง", "Scope")}
          <select
            aria-label={t("มุมมอง", "Scope")}
            value={scope}
            onChange={(e) => {
              setSelected("");
              setScope(e.target.value as AttendanceReportFilter["scope"]);
            }}
          >
            <option value="organization">
              {t("ทั้งองค์กร", "Organization")}
            </option>
            <option value="person">{t("รายบุคคล", "Individual")}</option>
            <option value="team">{t("ทีม", "Team")}</option>
            <option value="department">{t("แผนก", "Department")}</option>
          </select>
        </label>
        {scope !== "organization" && (
          <label>
            {targetLabel}
            <select
              aria-label={targetLabel}
              value={target ?? ""}
              onChange={(e) => setSelected(e.target.value)}
            >
              {!options.length && (
                <option value="">{t("ไม่มีตัวเลือก", "No options")}</option>
              )}
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="btn rep-refresh"
          disabled={!!pending}
          onClick={() => void run("refresh", refresh)}
        >
          <RefreshCw size={15} />
          {t("อัปเดต", "Refresh")}
        </button>
      </section>
      {report && totals ? (
        <>
          <div className="rep-context">
            <strong>{scopeName}</strong>
            <span>
              {date} · {t("ข้อมูล ณ", "As of")}{" "}
              {new Date(report.asOf).toLocaleTimeString("en-GB", {
                timeZone: "Asia/Bangkok",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              {t("น. เวลาไทย", "Bangkok")}
            </span>
          </div>
          <section className="rep-metrics" aria-label={t("ยอดรวม", "Totals")}>
            {[
              {
                icon: Clock3,
                label: t("เวลาทำงาน", "Working time"),
                value: elapsed(totals.workMinutes),
                note:
                  t("เข้างาน ", "In ") +
                  totals.checkIns +
                  t(" · ออกงาน ", " · Out ") +
                  totals.checkOuts,
              },
              {
                icon: Coffee,
                label: t("พักเบรก", "Break time"),
                value: elapsed(totals.breakMinutes),
                note: t("ชั่วโมง:นาที", "Hours:minutes"),
              },
              {
                icon: Utensils,
                label: t("พักกลางวัน", "Lunch time"),
                value: elapsed(totals.lunchMinutes),
                note: t("ชั่วโมง:นาที", "Hours:minutes"),
              },
              {
                icon: CalendarCheck,
                label: t("วันลาอนุมัติ", "Approved leave"),
                value: totals.approvedLeaveDays + " " + t("วัน", "days"),
                note:
                  t("รออนุมัติ ", "Pending ") +
                  totals.pendingLeaveDays +
                  t(" วัน", " days"),
              },
            ].map(({ icon: Icon, label, value, note }) => (
              <article className="rep-card rep-metric" key={label}>
                <span>
                  <Icon size={17} />
                  {label}
                </span>
                <strong>{value}</strong>
                <small>{note}</small>
              </article>
            ))}
          </section>
          <ReportChart report={report} lang={lang} />
          <ReportRecords
            key={[period, date, scope, target].join("/")}
            report={report}
            lang={lang}
          />
          <section className="rep-card rep-delivery">
            <h2>{t("ส่งออกรายงาน", "Export report")}</h2>
            <div className="rep-send">
              <button
                className="btn btn-primary"
                disabled={!!pending}
                onClick={() => void run("excel", download)}
              >
                <Download size={16} />
                {pending === "excel"
                  ? t("กำลังสร้างไฟล์…", "Preparing…")
                  : t("ดาวน์โหลด Excel", "Download Excel")}
              </button>
              <label>
                {t("ผู้รับรายงานทางอีเมล", "Report recipient")}
                <select
                  aria-label={t("ผู้รับรายงานทางอีเมล", "Report recipient")}
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  disabled={mode === "demo" || !!pending}
                >
                  <option value="owner">
                    {t("เจ้าของระบบ", "Workspace owner")}
                  </option>
                  {availableRecipients.map((e) => (
                    <option key={e.id} value={e.id}>
                      {t(e.full_name_th, e.full_name_en)} · {e.email}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn"
                disabled={mode === "demo" || !!pending}
                onClick={() => void run("email", email)}
              >
                <Mail size={16} />
                {pending === "email"
                  ? t("กำลังส่ง…", "Sending…")
                  : t("ส่งรายงานทางอีเมล", "Email report")}
              </button>
            </div>
            {mode === "demo" && (
              <small>
                {t(
                  "เข้าสู่ระบบ HR เพื่อส่งอีเมลพร้อมไฟล์ Excel",
                  "Sign in as HR to send a report with its Excel attachment.",
                )}
              </small>
            )}
          </section>
        </>
      ) : (
        <p role="status" className="rep-card">
          {t(
            "เลือกช่วงเวลาและกลุ่มที่มีข้อมูลเพื่อดูรายงาน",
            "Select a valid date and scope to view the report.",
          )}
        </p>
      )}
    </div>
  );
}
