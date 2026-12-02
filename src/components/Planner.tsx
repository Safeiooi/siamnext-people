import React, { useState } from "react";
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  Plus,
  X,
} from "lucide-react";
import {
  monthPlans,
  type WorkPlan,
  type PlanScope,
  type PlanStatus,
} from "../../shared/planning.ts";
import { generateCsvContent } from "../../shared/domainEngine.ts";
import { useWorkspace } from "../context/WorkspaceContext.tsx";

const scopes: PlanScope[] = ["organization", "department", "team", "person"];
const statuses: PlanStatus[] = ["planned", "active", "done"];
const localeDate = (value: Date) =>
  value.toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
const empty = (day: string): Omit<WorkPlan, "id"> => ({
  title: "",
  scope: "organization",
  target: "",
  start: day + "T09:00",
  end: day + "T17:00",
  status: "planned",
  note: "",
});

export function Planner({ reports = false }: { reports?: boolean }) {
  const {
    snapshot: s,
    lang,
    client,
    mode,
    secured,
    notify,
    runAction,
    navigate,
  } = useWorkspace();
  const th = lang === "th",
    t = (a: string, b: string) => (th ? a : b);
  const today = localeDate(new Date());
  const [month, setMonth] = useState(today.slice(0, 7)),
    [day, setDay] = useState(""),
    [scope, setScope] = useState(""),
    [target, setTarget] = useState("");
  const [draft, setDraft] = useState<Omit<WorkPlan, "id"> | null>(null),
    [editing, setEditing] = useState(""),
    [busy, setBusy] = useState(false);
  const [recipient, setRecipient] = useState("owner"),
    [code, setCode] = useState(""),
    [employee, setEmployee] = useState("");
  const scopeName = (value: PlanScope) =>
    t(
      ["องค์กร", "แผนก", "ทีม", "รายบุคคล"][scopes.indexOf(value)],
      ["Organization", "Department", "Team", "Individual"][
        scopes.indexOf(value)
      ],
    );
  const statusName = (value: PlanStatus) =>
    t(
      ["ยังไม่เริ่ม", "กำลังทำ", "เสร็จแล้ว"][statuses.indexOf(value)],
      ["Planned", "In progress", "Completed"][statuses.indexOf(value)],
    );
  const employees = s.employees.filter((e) => e.status === "Active");
  const targets = (kind: string) =>
    kind === "department"
      ? s.departments.map((d) => [d.id, th ? d.name_th : d.name_en])
      : employees.map((e) => [e.id, th ? e.full_name_th : e.full_name_en]);
  const owner = (p: WorkPlan) =>
    p.scope === "organization"
      ? th
        ? s.settings.company_name_th
        : s.settings.company_name_en
      : (targets(p.scope).find(([id]) => id === p.target)?.[1] ?? p.target);
  const all = monthPlans(s, month);
  const plans = all.filter(
    (p) => (!scope || p.scope === scope) && (!target || p.target === target),
  );
  const selected = plans.filter(
    (p) => !day || (p.start.slice(0, 10) <= day && p.end.slice(0, 10) >= day),
  );
  const start = new Date(month + "-01T12:00:00Z"),
    blank = (start.getUTCDay() + 6) % 7;
  const days = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const events = [
    ...plans.map((p) => ({
      start: p.start.slice(0, 10),
      end: p.end.slice(0, 10),
      label: p.title,
      kind: "plan",
    })),
    ...(!scope
      ? s.holidays.map((h) => ({
          start: h.date,
          end: h.date,
          label: th ? h.name_th : h.name_en,
          kind: "holiday",
        }))
      : []),
    ...(!scope
      ? s.leaves
          .filter((l) => l.status === "Approved")
          .map((l) => ({
            start: l.start_date,
            end: l.end_date,
            label:
              t("ลา · ", "Leave · ") +
              (s.employees.find((e) => e.id === l.employee_id)?.full_name_th ??
                ""),
            kind: "leave",
          }))
      : []),
    ...(!scope
      ? s.interviews
          .filter((i) => i.status !== "Cancelled")
          .map((i) => ({
            start: localeDate(new Date(i.scheduled_at)),
            end: localeDate(new Date(i.scheduled_at)),
            label: i.title,
            kind: "interview",
          }))
      : []),
  ];
  const forDay = (value: string) =>
    events.filter((e) => e.start <= value && e.end >= value);
  const gotoMonth = (m: string) => {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) {
      setMonth(m);
      setDay("");
    }
  };
  const shift = (n: number) =>
    gotoMonth(
      new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, 1))
        .toISOString()
        .slice(0, 7),
    );
  const change = <K extends keyof Omit<WorkPlan, "id">>(
    key: K,
    value: WorkPlan[K],
  ) => setDraft((d) => d && { ...d, [key]: value });
  const edit = (p?: WorkPlan) => {
    setEditing(p?.id ?? "");
    setDraft(
      p
        ? { ...p }
        : empty(day || (month === today.slice(0, 7) ? today : month + "-01")),
    );
  };
  const reportCsv = () => {
    const csv = generateCsvContent(
      ["แผนงาน", "ระดับ", "ผู้รับผิดชอบ", "เริ่ม", "สิ้นสุด", "สถานะ"],
      all.map((p) => [
        p.title,
        scopeName(p.scope),
        owner(p),
        p.start,
        p.end,
        statusName(p.status),
      ]),
    );
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "work-plans-" + month + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="planner">
      <header className="planner-header">
        <div>
          <p>{th ? s.settings.company_name_th : s.settings.company_name_en}</p>
          <h1>
            {reports
              ? t("รายงานบุคลากร", "People reports")
              : t("แผนงานและปฏิทิน", "Work planner")}
          </h1>
        </div>
        {reports ? (
          <button className="btn" onClick={reportCsv}>
            <Download size={16} /> CSV
          </button>
        ) : (
          <button className="btn btn-primary" onClick={() => edit()}>
            <Plus size={17} />
            {t("เพิ่มแผนงาน", "New plan")}
          </button>
        )}
      </header>
      <nav className="planner-tabs">
        <button
          aria-current={!reports ? "page" : undefined}
          onClick={() => navigate("/planner")}
        >
          <CalendarDays size={16} />
          {t("ปฏิทินงาน", "Calendar")}
        </button>
        <button
          onClick={() => navigate("/reports")}
        >
          <ChartNoAxesColumn size={16} />
          {t("เวลางานและวันลา", "Attendance and leave")}
        </button>
        <button
          aria-current={reports ? "page" : undefined}
          onClick={() => navigate("/reports/plans")}
        >
          <ChartNoAxesColumn size={16} />
          {t("แผนงานและบุคลากร", "Plans and people")}
        </button>
      </nav>
      <div className="planner-tools">
        <div className="month-control">
          <button
            className="icon-btn"
            aria-label="Previous month"
            onClick={() => shift(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <input
            aria-label={t("เดือน", "Month")}
            type="month"
            value={month}
            onChange={(e) => gotoMonth(e.target.value)}
          />
          <button
            className="icon-btn"
            aria-label="Next month"
            onClick={() => shift(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        {!reports && (
          <>
            <select
              aria-label="Scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setTarget("");
              }}
            >
              <option value="">{t("ทุกระดับงาน", "All scopes")}</option>
              {scopes.map((k) => (
                <option key={k} value={k}>
                  {scopeName(k)}
                </option>
              ))}
            </select>
            {scope && scope !== "organization" && (
              <select
                aria-label="Assignee"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">{t("ทั้งหมด", "All")}</option>
                {targets(scope).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </div>
      {reports ? (
        <>
          <div className="plan-stats">
            {[
              [t("พนักงาน", "Employees"), employees.length],
              [t("แผนก", "Departments"), s.departments.length],
              [t("แผนประจำเดือน", "Monthly plans"), all.length],
            ].map(([l, n]) => (
              <div key={l}>
                <span>{l}</span>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <div className="report-grid">
            <section className="card">
              <h2>{t("ความคืบหน้าของแผนงาน", "Plan progress")}</h2>
              {statuses.map((k) => {
                const count = all.filter((p) => p.status === k).length;
                return (
                  <div className="chart-row" key={k}>
                    <span>{statusName(k)}</span>
                    <progress value={count} max={all.length || 1} />
                    <b>{count}</b>
                  </div>
                );
              })}
            </section>
            <section className="card">
              <h2>{t("พนักงานตามแผนก", "Employees by department")}</h2>
              {[
                ...s.departments.map((d) => [d.id, th ? d.name_th : d.name_en]),
                ["", t("ไม่ระบุแผนก", "Unassigned")],
              ].map(([id, label]) => {
                const n = employees.filter(
                  (e) => (e.department_id ?? "") === id,
                ).length;
                return (
                  <div className="chart-row" key={id}>
                    <span>{label}</span>
                    <progress value={n} max={employees.length || 1} />
                    <b>{n}</b>
                  </div>
                );
              })}
            </section>
          </div>
          <section className="card">
            <h2>{t("ส่งรายงานประจำเดือน", "Email monthly report")}</h2>
            <p>
              {t(
                "รายงานประกอบด้วยจำนวนพนักงานและยอดแผนงานแยกตามสถานะ",
                "The report includes headcount and plan totals by status.",
              )}
            </p>
            <div className="planner-tools">
              <label>
                {t("ผู้รับ", "Recipient")}
                <select
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                >
                  <option value="owner">
                    {t("เจ้าของระบบ", "Workspace owner")}
                  </option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name_th} · {e.email}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="btn btn-primary"
                disabled={busy || mode === "demo"}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await client.sendReport(month, recipient);
                    notify(
                      t("ผู้ให้บริการรับรายงานแล้ว", "Report accepted") +
                        " · " +
                        r.messageId,
                    );
                  } catch (e) {
                    notify(String(e), "error");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Mail size={16} />
                {t("ส่งรายงาน", "Send report")}
              </button>
            </div>
            {mode === "demo" && (
              <p>{t("ส่งเมลได้เมื่อเข้าสู่ระบบจริง", "Sign in to send email.")}</p>
            )}
          </section>
          {secured && (
            <section className="card">
              <h2>{t("ให้พนักงานเข้าระบบ", "Employee portal access")}</h2>
              <div className="planner-tools">
                <select
                  aria-label="Employee"
                  value={employee}
                  onChange={(e) => {
                    setEmployee(e.target.value);
                    setCode("");
                  }}
                >
                  <option value="">{t("เลือกพนักงาน", "Choose employee")}</option>
                  {targets("person").map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  disabled={!employee}
                  onClick={async () => {
                    try {
                      setCode((await client.accessCode(employee)).code);
                    } catch (e) {
                      notify(String(e), "error");
                    }
                  }}
                >
                  {t("ออกรหัสอายุ 24 ชั่วโมง", "Issue 24-hour access code")}
                </button>
              </div>
              {code && (
                <input
                  aria-label="Access code"
                  readOnly
                  value={code}
                  onFocus={(e) => e.target.select()}
                />
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <div className="calendar-grid">
            {(th
              ? ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"]
              : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
            ).map((w) => (
              <div className="weekday" key={w}>
                {w}
              </div>
            ))}
            {Array.from({ length: blank }, (_, i) => (
              <div className="blank" key={"b" + i} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = month + "-" + String(i + 1).padStart(2, "0"),
                items = forDay(d);
              return (
                <button
                  key={d}
                  className={
                    "day-cell " +
                    (d === day ? "chosen " : "") +
                    (d === today ? "today" : "")
                  }
                  aria-label={d + " · " + items.length}
                  aria-pressed={d === day}
                  onClick={() => setDay(d === day ? "" : d)}
                >
                  <b>{i + 1}</b>
                  {items.slice(0, 2).map((v, j) => (
                    <small key={j} className={v.kind}>
                      {v.label}
                    </small>
                  ))}
                  {items.length > 2 && <small>+{items.length - 2}</small>}
                </button>
              );
            })}
          </div>
          <section className="card">
            <div className="planner-header">
              <h2>{day || t("แผนงานประจำเดือน", "Monthly agenda")}</h2>
              {day && (
                <button className="btn" onClick={() => setDay("")}>
                  {t("ดูทั้งเดือน", "Show month")}
                </button>
              )}
            </div>
            {day &&
              forDay(day)
                .filter((e) => e.kind !== "plan")
                .map((e, i) => <p key={i}>{e.label}</p>)}
            {selected.length === 0 && (
              <p>{t("ยังไม่มีแผนงานในช่วงที่เลือก", "No plans in this period.")}</p>
            )}
            {selected.map((p) => (
              <article className="plan-row" key={p.id}>
                <div>
                  <small>
                    {scopeName(p.scope)} · {owner(p)}
                  </small>
                  <h3>{p.title}</h3>
                  <p>
                    {p.start.replace("T", " ")} – {p.end.replace("T", " ")} ·{" "}
                    {statusName(p.status)}
                  </p>
                  {p.note && <p>{p.note}</p>}
                </div>
                <button className="btn" onClick={() => edit(p)}>
                  {t("แก้ไข", "Edit")}
                </button>
              </article>
            ))}
          </section>
        </>
      )}
      {draft && (
        <div
          className="overlay"
          onKeyDown={(e) => {
            if (e.key === "Escape") setDraft(null);
          }}
        >
          <form
            className="modal plan-form"
            aria-modal="true"
            role="dialog"
            aria-label={t("รายละเอียดแผนงาน", "Plan details")}
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              try {
                const result = await runAction(
                  () => client.savePlan(draft, editing || undefined),
                  t("บันทึกแผนงานแล้ว", "Plan saved"),
                );
                if (result) {
                  gotoMonth(draft.start.slice(0, 7));
                  setDay("");
                  setDraft(null);
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="planner-header">
              <h2>
                {editing
                  ? t("แก้ไขแผนงาน", "Edit plan")
                  : t("เพิ่มแผนงาน", "New plan")}
              </h2>
              <button
                type="button"
                aria-label="Close"
                className="icon-btn"
                onClick={() => setDraft(null)}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              {t("ชื่อแผนงาน", "Plan title")}
              <input
                autoFocus
                required
                maxLength={120}
                value={draft.title}
                onChange={(e) => change("title", e.target.value)}
              />
            </label>
            <div className="form-grid">
              <label>
                {t("ระดับงาน", "Scope")}
                <select
                  value={draft.scope}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      scope: e.target.value as PlanScope,
                      target: "",
                    })
                  }
                >
                  {scopes.map((v) => (
                    <option key={v} value={v}>
                      {scopeName(v)}
                    </option>
                  ))}
                </select>
              </label>
              {draft.scope !== "organization" && (
                <label>
                  {draft.scope === "team"
                    ? t("หัวหน้าทีม", "Team lead")
                    : t("มอบหมายให้", "Assigned to")}
                  <select
                    required
                    value={draft.target}
                    onChange={(e) => change("target", e.target.value)}
                  >
                    <option value="">{t("กรุณาเลือก", "Select")}</option>
                    {targets(draft.scope).map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="form-grid">
              {(["start", "end"] as const).map((v, i) => (
                <label key={v}>
                  {i
                    ? t("สิ้นสุด (กรุงเทพฯ)", "End (Bangkok)")
                    : t("เริ่ม (กรุงเทพฯ)", "Start (Bangkok)")}
                  <input
                    type="datetime-local"
                    required
                    value={draft[v]}
                    onChange={(e) => change(v, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <label>
              {t("สถานะ", "Status")}
              <select
                aria-label={t("สถานะ", "Status")}
                value={draft.status}
                onChange={(e) => change("status", e.target.value as PlanStatus)}
              >
                {statuses.map((v) => (
                  <option key={v} value={v}>
                    {statusName(v)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("รายละเอียด", "Details")}
              <textarea
                maxLength={2000}
                value={draft.note}
                onChange={(e) => change("note", e.target.value)}
              />
            </label>
            <div className="planner-tools">
              {editing && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={async () => {
                    if (!confirm(t("ลบแผนงานนี้หรือไม่?", "Delete this plan?")))
                      return;
                    setBusy(true);
                    try {
                      if (
                        await runAction(
                          () => client.removePlan(editing),
                          t("ลบแล้ว", "Deleted"),
                        )
                      )
                        setDraft(null);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {t("ลบแผนงาน", "Delete plan")}
                </button>
              )}
              <button className="btn btn-primary" disabled={busy}>
                {t("บันทึกแผนงาน", "Save plan")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
