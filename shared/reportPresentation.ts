import type {
  AttendanceReport,
  AttendanceReportFilter,
} from "./attendanceReport.ts";
import type {
  Language,
  WorkspaceSnapshot,
  LeaveType,
  LeaveStatus,
} from "./types.ts";
import type { AttendanceAction } from "./attendance.ts";

const actionNames: Record<AttendanceAction, [string, string]> = {
  check_in: ["เข้างาน", "Clock in"],
  check_out: ["ออกงาน", "Clock out"],
  break_start: ["พักเบรก", "Break"],
  lunch_start: ["พักกลางวัน", "Lunch"],
  resume: ["กลับเข้าทำงาน", "Resume"],
};
const leaveTypes: Record<LeaveType, string> = {
  "Annual Leave": "พักร้อน",
  "Sick Leave": "ป่วย",
  "Personal Leave": "กิจ",
  "Maternity Leave": "คลอด",
  "Ordination Leave": "อุปสมบท",
  "Unpaid Leave": "ไม่รับค่าจ้าง",
};
const leaveStates: Record<LeaveStatus, string> = {
  Approved: "อนุมัติ",
  Pending: "รออนุมัติ",
  Rejected: "ไม่อนุมัติ",
};
export const actionName = (v: AttendanceAction, l: Language) =>
  actionNames[v][l === "th" ? 0 : 1];
export const leaveName = (v: LeaveType, l: Language) =>
  l === "th" ? leaveTypes[v] : v;
export const leaveStatus = (v: LeaveStatus, l: Language) =>
  l === "th" ? leaveStates[v] : v;
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Bangkok",
  hourCycle: "h23",
});
export const reportTime = (iso: string | null) =>
  iso ? clock.format(new Date(iso)) : "—";
export const elapsed = (minutes: number) =>
  Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
export function scopeLabel(
  s: WorkspaceSnapshot,
  f: AttendanceReportFilter,
  lang: Language,
) {
  const th = lang === "th";
  if (f.scope === "organization")
    return th ? s.settings.company_name_th : s.settings.company_name_en;
  if (f.scope === "department") {
    const d = s.departments.find((d) => d.id === f.target);
    return (
      (th ? "แผนก " : "Department · ") +
      (d ? (th ? d.name_th : d.name_en) : "—")
    );
  }
  const e = s.employees.find((e) => e.id === f.target);
  return (
    (f.scope === "team" ? (th ? "ทีมหัวหน้า " : "Team led by ") : "") +
    (e ? (th ? e.full_name_th : e.full_name_en) : "—")
  );
}
export function employeeTotals(report: AttendanceReport) {
  const people = new Map<
    string,
    {
      id: string;
      nameTh: string;
      nameEn: string;
      code: string;
      departmentTh: string;
      departmentEn: string;
      work: number;
      rest: number;
      lunch: number;
      approved: number;
      pending: number;
    }
  >();
  for (const r of report.rows) {
    let p = people.get(r.employeeId);
    if (!p) {
      p = {
        id: r.employeeId,
        nameTh: r.employeeNameTh,
        nameEn: r.employeeNameEn,
        code: r.employeeCode,
        departmentTh: r.departmentNameTh,
        departmentEn: r.departmentNameEn,
        work: 0,
        rest: 0,
        lunch: 0,
        approved: 0,
        pending: 0,
      };
      people.set(p.id, p);
    }
    p.work += r.workMinutes;
    p.rest += r.breakMinutes;
    p.lunch += r.lunchMinutes;
    p.approved += r.approvedLeaveDays;
    p.pending += r.pendingLeaveDays;
  }
  return Array.from(people.values());
}
export const workbookName = (f: AttendanceReportFilter) =>
  "attendance-" +
  f.period +
  "-" +
  f.date +
  "-" +
  f.scope +
  (f.scope !== "organization" && f.target ? "-" + f.target.replace(/[^a-zA-Z0-9_-]/g, "") : "") +
  ".xlsx";
