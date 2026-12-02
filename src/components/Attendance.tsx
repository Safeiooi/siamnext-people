import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRightToLine,
  ArrowLeftFromLine,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Clock3,
  Coffee,
  CornerDownLeft,
  RefreshCw,
  Utensils,
} from "lucide-react";
import {
  allowedAttendanceActions,
  attendanceState,
} from "../../shared/attendance.ts";
import type {
  AttendanceAction,
  AttendanceEvent,
  CheckInLocation,
} from "../../shared/attendance.ts";
import type { Language } from "../../shared/types.ts";
import { useWorkspace } from "../context/WorkspaceContext.tsx";
import { LocationCheckIn } from "./CheckInLocation.tsx";
import "../styles/attendance.css";

const zone = "Asia/Bangkok";
const dateKey = (date: Date) =>
  date.toLocaleDateString("sv-SE", { timeZone: zone });
const locale = (lang: Language) => (lang === "th" ? "th-TH" : "en-GB");
const time = (value: string | number, lang: Language) =>
  new Date(value).toLocaleTimeString(locale(lang), {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
const states = {
  off: { th: "นอกเวลางาน", en: "Off duty" },
  working: { th: "กำลังทำงาน", en: "Working" },
  break: { th: "พักเบรก", en: "On a break" },
  lunch: { th: "พักกลางวัน", en: "At lunch" },
  leave: { th: "ลาอนุมัติแล้ว", en: "On leave" },
};
const actions = {
  check_in: { th: "เข้างาน", en: "Clock in", icon: ArrowRightToLine },
  check_out: { th: "ออกงาน", en: "Clock out", icon: ArrowLeftFromLine },
  break_start: { th: "พักเบรก", en: "Start break", icon: Coffee },
  lunch_start: { th: "พักกลางวัน", en: "Start lunch", icon: Utensils },
  resume: { th: "กลับเข้าทำงาน", en: "Resume work", icon: CornerDownLeft },
};

function useClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

// Include the active interval from yesterday when a shift crosses midnight.
function workedMinutes(events: AttendanceEvent[], day: string, now: number) {
  const begin = Date.parse(day + "T00:00:00+07:00");
  const end = Math.min(begin + 86_400_000, now);
  let total = 0;
  for (const [index, event] of events.entries()) {
    if (event.action !== "check_in" && event.action !== "resume") continue;
    const from = Math.max(Date.parse(event.at), begin);
    const until = Math.min(
      events[index + 1] ? Date.parse(events[index + 1].at) : now,
      end,
    );
    total += Math.max(until - from, 0);
  }
  return Math.floor(total / 60_000);
}

function duration(minutes: number, lang: Language) {
  const hours = Math.floor(minutes / 60),
    rest = minutes % 60;
  return lang === "th"
    ? (hours ? hours + " ชม. " : "") + rest + " นาที"
    : (hours ? hours + "h " : "") + rest + "m";
}

function StateLabel({
  state,
  lang,
}: {
  state: keyof typeof states;
  lang: Language;
}) {
  return (
    <span className={"attendance-status attendance-status--" + state}>
      <i aria-hidden="true" />
      {states[state][lang]}
    </span>
  );
}

function Events({
  events,
  lang,
}: {
  events: AttendanceEvent[];
  lang: Language;
}) {
  return (
    <ol className="att-events">
      {events.map((event) => {
        const item = actions[event.action],
          Icon = item.icon;
        return (
          <li key={event.id}>
            <Icon size={15} aria-hidden="true" />
            <div>
              <span>{item[lang]}</span>
              {event.location && (
                <details className="att-location-record">
                  <summary>{event.location.mode === "wfh" ? "WFH" : lang === "th" ? "ออฟฟิศ" : "Office"} · {lang === "th" ? "ดูพิกัด" : "View location"}</summary>
                  <span className="geo-coordinates">{event.location.latitude.toFixed(6)}, {event.location.longitude.toFixed(6)}</span>
                </details>
              )}
            </div>
            <time dateTime={event.at}>{time(event.at, lang)}</time>
          </li>
        );
      })}
    </ol>
  );
}

export function EmployeeAttendance({ employeeId }: { employeeId: string }) {
  const {
    snapshot,
    lang,
    client,
    runAction,
    secured,
    employeeOnly,
    mode,
    activeEmployeeId,
  } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const now = useClock(),
    today = dateKey(new Date(now));
  const records = useMemo(
    () => snapshot.attendance.filter((e) => e.employee_id === employeeId),
    [snapshot.attendance, employeeId],
  );
  const status = attendanceState(records, employeeId);
  const last = records.at(-1);
  const latestLocation = records.filter((entry) => entry.action === 'check_in').at(-1)?.location;
  const [historyDay, setHistoryDay] = useState("");
  const historyDate = historyDay || today;
  const filtered = records.filter(
    (e) => dateKey(new Date(e.at)) === historyDate,
  );
  const permit =
    (!secured || mode === "demo" || employeeOnly) &&
    activeEmployeeId === employeeId;
  const th = lang === "th";
  async function record(action: AttendanceAction, location?: CheckInLocation) {
    if (!permit || busy) return;
    setBusy(true);
    try {
      await runAction(
        () => client.recordAttendance(action, location),
        th ? "บันทึกเวลาแล้ว" : "Time recorded",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="attendance-console card"
      aria-label={th ? "ลงเวลาของฉัน" : "My time clock"}
    >
      <div className="att-clock-head">
        <h2>
          <Clock3 size={20} />
          {th ? "ลงเวลาของฉัน" : "My time clock"}
        </h2>
        <StateLabel state={status} lang={lang} />
      </div>
      <div className="att-clock-body">
        <div className="att-clock-current">
          <strong>{time(now, lang)}</strong>
          <span>
            {new Date(now).toLocaleDateString(locale(lang), {
              weekday: "short",
              day: "numeric",
              month: "short",
              timeZone: zone,
            })}{" "}
            · {th ? "กรุงเทพฯ" : "Bangkok"}
          </span>
        </div>
        <dl className="att-clock-details">
          <div>
            <dt>{th ? "เวลาทำงานวันนี้" : "Worked today"}</dt>
            <dd>{duration(workedMinutes(records, today, now), lang)}</dd>
          </div>
          {last && (
            <div>
              <dt>{th ? "รายการล่าสุด" : "Last event"}</dt>
              <dd>
                {actions[last.action][lang]} · {time(last.at, lang)}
              </dd>
            </div>
          )}
          {status !== "off" && latestLocation && (
            <div>
              <dt>{th ? "สถานที่ทำงาน" : "Workplace"}</dt>
              <dd>{latestLocation.mode === "wfh" ? "WFH" : th ? "ออฟฟิศ" : "Office"}</dd>
            </div>
          )}
        </dl>
      </div>
      {permit && status === "off" ? (
        <LocationCheckIn
          office={snapshot.settings.officeGeofence}
          busy={busy}
          onCheckIn={(location) => record("check_in", location)}
        />
      ) : permit ? (
        <div className="att-clock-actions">
          {allowedAttendanceActions(status).map((action) => {
            const item = actions[action],
              Icon = item.icon;
            return (
              <button
                type="button"
                disabled={busy}
                key={action}
                className={
                  "btn " +
                  (["check_in", "resume", "check_out"].includes(action)
                    ? "btn-primary"
                    : "")
                }
                onClick={() => record(action)}
              >
                <Icon size={16} />
                {item[lang]}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="att-note">
          {th
            ? "พนักงานลงเวลาด้วยบัญชีของตนเอง"
            : "Employees record time from their own account."}
        </p>
      )}
      <details className="att-history">
        <summary>
          <CalendarDays size={15} />
          {th ? "ประวัติลงเวลา" : "Attendance history"}
          <ChevronDown size={15} />
        </summary>
        <label className="att-date-field">
          {th ? "วันที่" : "Date"}
          <input
            aria-label={th ? "วันที่ประวัติลงเวลา" : "Attendance history date"}
            type="date"
            max={today}
            value={historyDate}
            onChange={(e) => setHistoryDay(e.target.value)}
          />
        </label>
        {filtered.length ? (
          <Events events={filtered} lang={lang} />
        ) : (
          <p className="att-note">
            {th ? "ไม่มีรายการลงเวลาในวันที่เลือก" : "No entries for this date."}
          </p>
        )}
      </details>
    </section>
  );
}

export function AttendancePage() {
  const { snapshot, lang, refresh, notify } = useWorkspace();
  const now = useClock(),
    today = dateKey(new Date(now)),
    th = lang === "th";
  const [date, setDate] = useState(""),
    [query, setQuery] = useState(""),
    [dept, setDept] = useState(""),
    [busy, setBusy] = useState(false);
  const viewed = date || today;
  const groups = useMemo(() => {
    const map = new Map<string, AttendanceEvent[]>();
    for (const event of snapshot.attendance) {
      if (dateKey(new Date(event.at)) > viewed) continue;
      const list = map.get(event.employee_id);
      if (list) list.push(event);
      else map.set(event.employee_id, [event]);
    }
    return map;
  }, [snapshot.attendance, viewed]);
  const names = new Map(
    snapshot.departments.map((d) => [d.id, th ? d.name_th : d.name_en]),
  );
  const rows = snapshot.employees
    .map((emp) => {
      const events = groups.get(emp.id) ?? [],
        state = attendanceState(events, emp.id),
        daily = events.filter((e) => dateKey(new Date(e.at)) === viewed);
      const leave =
        state === "off" &&
        snapshot.leaves.some(
          (l) =>
            l.employee_id === emp.id &&
            l.status === "Approved" &&
            l.start_date <= viewed &&
            l.end_date >= viewed,
        );
      return {
        emp,
        events: daily,
        state: leave ? ("leave" as const) : state,
        minutes: workedMinutes(events, viewed, now),
      };
    })
    .filter(
      (row) =>
        (row.emp.status === "Active" || row.events.length || row.minutes > 0) &&
        (!dept || row.emp.department_id === dept),
    );
  const selected = rows.filter(({ emp }) =>
    (emp.full_name_th + " " + emp.full_name_en + " " + emp.emp_code)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="att-overview">
      <header className="page-header">
        <div>
          <h1 className="page-title">{th ? "การลงเวลางาน" : "Attendance"}</h1>
          <p className="page-subtitle">
            {th
              ? "ตรวจเวลาเข้า ออก และช่วงพักของพนักงาน"
              : "Review employee shifts and breaks."}
          </p>
        </div>
        <div className="att-clock-actions">
          <a href="#/reports" className="btn"><ChartNoAxesColumn size={15}/>{th ? "ดูรายงาน" : "View reports"}</a>
          <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await refresh();
              notify(th ? "อัปเดตรายการแล้ว" : "Attendance updated");
            } catch {
              notify(th ? "โหลดข้อมูลไม่สำเร็จ" : "Refresh failed", "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          <RefreshCw size={15} />
          {th ? "อัปเดต" : "Refresh"}
        </button>
        </div>
      </header>
      <div className="att-filters">
        <label>
          {th ? "วันที่ (กรุงเทพฯ)" : "Date (Bangkok)"}
          <input
            type="date"
            value={viewed}
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          {th ? "แผนก" : "Department"}
          <select value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">{th ? "ทุกแผนก" : "All departments"}</option>
            {[...names].map(([id, name]) => (
              <option value={id} key={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <section
        className="att-stats"
        aria-label={th ? "สรุปสถานะ" : "Status summary"}
      >
        {[
          {
            label: states.working[lang],
            n: rows.filter((r) => r.state === "working").length,
            Icon: Check,
          },
          {
            label: th ? "พักอยู่" : "On break",
            n: rows.filter((r) => r.state === "lunch" || r.state === "break")
              .length,
            Icon: Coffee,
          },
          {
            label: states.leave[lang],
            n: rows.filter((r) => r.state === "leave").length,
            Icon: CalendarDays,
          },
        ].map(({ label, n, Icon }) => (
          <div className="card" key={label}>
            <Icon size={18} />
            <span>{label}</span>
            <strong>{n}</strong>
          </div>
        ))}
      </section>
      <section className="att-roster card">
        <div className="att-roster-head">
          <h2>{th ? "รายการพนักงาน" : "Employee attendance"}</h2>
          <input
            type="search"
            aria-label={th ? "ค้นหาพนักงาน" : "Search employees"}
            placeholder={
              th ? "ค้นหาชื่อหรือรหัสพนักงาน" : "Search name or employee ID"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {selected.length === 0 ? (
          <p className="att-note">
            {th ? "ไม่พบพนักงานตามเงื่อนไขที่เลือก" : "No matching employees."}
          </p>
        ) : (
          selected.map(({ emp, state, minutes, events }) => (
            <details className="att-person" key={emp.id}>
              <summary>
                <span className="att-person-name">
                  <strong>{th ? emp.full_name_th : emp.full_name_en}</strong>
                  <small>
                    {emp.emp_code}
                    {emp.department_id && names.has(emp.department_id)
                      ? " · " + names.get(emp.department_id)
                      : ""}
                  </small>
                </span>
                <StateLabel state={state} lang={lang} />
                <span className="att-worked">{duration(minutes, lang)}</span>
                <ChevronDown size={16} />
              </summary>
              {events.length ? (
                <Events events={events} lang={lang} />
              ) : (
                <p className="att-note">
                  {th
                    ? "ไม่มีรายการลงเวลาในวันที่เลือก"
                    : "No entries for this date."}
                </p>
              )}
            </details>
          ))
        )}
      </section>
    </div>
  );
}
