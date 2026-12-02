import type { AttendanceAction, AttendanceEvent } from "./attendance.ts";
import { DomainError } from "./domainEngine.ts";
import { calculateLeaveDays } from "./thaiRules.ts";
import type { Employee, LeaveRequest, WorkspaceSnapshot } from "./types.ts";

export interface AttendanceReportFilter {
  period: "day" | "month";
  date: string;
  scope: "organization" | "person" | "team" | "department";
  target?: string;
}

export interface AttendanceReportTotals {
  workMinutes: number;
  breakMinutes: number;
  lunchMinutes: number;
  checkIns: number;
  checkOuts: number;
  approvedLeaveDays: number;
  pendingLeaveDays: number;
}

export interface AttendanceReportRow extends AttendanceReportTotals {
  date: string;
  employeeId: string;
  employeeCode: string;
  employeeNameTh: string;
  employeeNameEn: string;
  departmentId: string | null;
  departmentNameTh: string;
  departmentNameEn: string;
  firstIn: string | null;
  lastOut: string | null;
  openShift: boolean;
  events: {
    action: AttendanceAction;
    at: string;
    workMode?: "office" | "wfh";
  }[];
  leaves: {
    id: string;
    type: LeaveRequest["leave_type"];
    status: LeaveRequest["status"];
  }[];
}

export interface AttendanceReport {
  filter: AttendanceReportFilter;
  startDate: string;
  endDate: string;
  asOf: string;
  rows: AttendanceReportRow[];
  series: (AttendanceReportTotals & { date: string })[];
  totals: AttendanceReportTotals;
}

const dayMs = 86_400_000;
const bangkokOffsetMs = 7 * 3_600_000;
const emptyTotals = (): AttendanceReportTotals => ({
  workMinutes: 0,
  breakMinutes: 0,
  lunchMinutes: 0,
  checkIns: 0,
  checkOuts: 0,
  approvedLeaveDays: 0,
  pendingLeaveDays: 0,
});

function reportRange(filter: AttendanceReportFilter) {
  const isMonth = filter?.period === "month";
  if (
    (!isMonth && filter?.period !== "day") ||
    typeof filter.date !== "string" ||
    !(isMonth ? /^\d{4}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/).test(filter.date)
  ) {
    throw new DomainError(
      "กรุณาเลือกวันหรือเดือนรายงานที่ถูกต้อง / Invalid report period",
    );
  }
  const first = isMonth ? filter.date + "-01" : filter.date;
  const midnight = Date.parse(first + "T00:00:00Z");
  if (
    !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== first
  ) {
    throw new DomainError("วันที่ไม่มีอยู่ในปฏิทิน / Invalid calendar date");
  }
  const end = new Date(midnight);
  if (isMonth) end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 1);
  const dates: string[] = [];
  for (let time = midnight; time < end.getTime(); time += dayMs) {
    dates.push(new Date(time).toISOString().slice(0, 10));
  }
  return {
    dates,
    begin: midnight - bangkokOffsetMs,
    end: end.getTime() - bangkokOffsetMs,
  };
}

function selectPeople(
  s: WorkspaceSnapshot,
  { scope, target }: AttendanceReportFilter,
): Employee[] {
  if (scope === "organization") return s.employees;
  if (scope === "department" && s.departments.some((d) => d.id === target)) {
    return s.employees.filter((e) => e.department_id === target);
  }
  if (
    (scope === "person" || scope === "team") &&
    s.employees.some((e) => e.id === target)
  ) {
    return s.employees.filter(
      (e) => e.id === target || (scope === "team" && e.reports_to === target),
    );
  }
  throw new DomainError("กรุณาเลือกพนักงาน ทีม หรือแผนกที่มีอยู่ / Unknown report scope");
}

function addTotals(
  target: AttendanceReportTotals,
  source: AttendanceReportTotals,
) {
  target.workMinutes += source.workMinutes;
  target.breakMinutes += source.breakMinutes;
  target.lunchMinutes += source.lunchMinutes;
  target.checkIns += source.checkIns;
  target.checkOuts += source.checkOuts;
  target.approvedLeaveDays += source.approvedLeaveDays;
  target.pendingLeaveDays += source.pendingLeaveDays;
}

function groupByEmployee<T extends { employee_id: string }>(
  records: readonly T[],
) {
  const grouped = new Map<string, T[]>();
  for (const record of records) {
    const group = grouped.get(record.employee_id);
    if (group) group.push(record);
    else grouped.set(record.employee_id, [record]);
  }
  return grouped;
}

/** Half-open time ranges place a punch at Bangkok midnight on the following day.
 * Never infer an unrecorded check-in or check-out from a report boundary. */
function addAttendance(
  rows: AttendanceReportRow[],
  records: AttendanceEvent[],
  begin: number,
  end: number,
  asOf: number,
) {
  const punches = records
    .map((event) => ({ event, time: Date.parse(event.at) }))
    .filter((p) => p.time <= asOf)
    .sort((a, b) => a.time - b.time);
  const minutes = rows.map(() => ({ work: 0, break: 0, lunch: 0 }));
  const asOfEnd = Math.min(asOf, end);
  let openFrom: number | undefined;
  for (const [i, { event, time }] of punches.entries()) {
    if (event.action === "check_in") openFrom = time;
    else if (event.action === "check_out") openFrom = undefined;
    if (time >= end) continue;
    const index = Math.floor((time - begin) / dayMs);
    const row = rows[index];
    if (row) {
      const mode = event.location?.mode;
      row.events.push({
        action: event.action,
        at: event.at,
        ...(mode ? { workMode: mode } : {}),
      });
      if (event.action === "check_in") {
        row.checkIns++;
        row.firstIn ??= event.at;
      } else if (event.action === "check_out") {
        row.checkOuts++;
        row.lastOut = event.at;
      }
    }
    if (event.action === "check_out") continue;
    const kind =
      event.action === "break_start"
        ? "break"
        : event.action === "lunch_start"
          ? "lunch"
          : "work";
    const nextTime = Math.min(punches[i + 1]?.time ?? asOfEnd, asOfEnd);
    let cursor = Math.max(time, begin);
    while (cursor < nextTime) {
      const day = Math.floor((cursor - begin) / dayMs);
      const boundary = Math.min(nextTime, begin + (day + 1) * dayMs);
      minutes[day][kind] += boundary - cursor;
      cursor = boundary;
    }
  }
  // Unclosed shifts are provisional. A known later checkout closes even the days
  // falling before that checkout, including when it is outside the report period.
  for (const [i, row] of rows.entries()) {
    const start = begin + i * dayMs;
    row.openShift =
      openFrom !== undefined && openFrom < start + dayMs && asOf >= start;
    row.workMinutes = Math.floor(minutes[i].work / 60_000);
    row.breakMinutes = Math.floor(minutes[i].break / 60_000);
    row.lunchMinutes = Math.floor(minutes[i].lunch / 60_000);
  }
}

export function buildAttendanceReport(
  snapshot: WorkspaceSnapshot,
  filter: AttendanceReportFilter,
  now = new Date(),
): AttendanceReport {
  const range = reportRange(filter);
  const selected = selectPeople(snapshot, filter);
  const asOf = now.getTime();
  if (!Number.isFinite(asOf)) throw new DomainError("Invalid report timestamp");
  const dates = range.dates;
  const startDate = dates[0],
    endDate = dates[dates.length - 1];
  const workingDays = dates.map(
    (date) =>
      calculateLeaveDays(date, date, snapshot.holidays).working_days > 0,
  );
  const departments = new Map(snapshot.departments.map((d) => [d.id, d]));
  const punches = groupByEmployee(snapshot.attendance ?? []);
  const leaveByEmployee = groupByEmployee(
    snapshot.leaves.filter(
      (l) => l.start_date <= endDate && l.end_date >= startDate,
    ),
  );
  const series = dates.map((date) => ({ date, ...emptyTotals() }));
  const totals = emptyTotals();
  const rows: AttendanceReportRow[] = [];
  for (const employee of selected) {
    const dept = departments.get(employee.department_id ?? "");
    const daily: AttendanceReportRow[] = dates.map((date) => ({
      date,
      employeeId: employee.id,
      employeeCode: employee.emp_code,
      employeeNameTh: employee.full_name_th,
      employeeNameEn: employee.full_name_en,
      departmentId: employee.department_id,
      departmentNameTh: dept?.name_th ?? "",
      departmentNameEn: dept?.name_en ?? "",
      firstIn: null,
      lastOut: null,
      events: [],
      leaves: [],
      openShift: false,
      ...emptyTotals(),
    }));
    addAttendance(
      daily,
      punches.get(employee.id) ?? [],
      range.begin,
      range.end,
      asOf,
    );
    for (const [i, row] of daily.entries()) {
      for (const leave of leaveByEmployee.get(employee.id) ?? []) {
        if (row.date < leave.start_date || row.date > leave.end_date) continue;
        row.leaves.push({
          id: leave.id,
          type: leave.leave_type,
          status: leave.status,
        });
        if (!workingDays[i]) continue;
        if (leave.status === "Approved") row.approvedLeaveDays = 1;
        if (leave.status === "Pending") row.pendingLeaveDays = 1;
      }
      const regularDay =
        employee.status === "Active" && employee.start_date <= row.date;
      if (
        regularDay ||
        row.events.length ||
        row.leaves.length ||
        row.workMinutes ||
        row.breakMinutes ||
        row.lunchMinutes ||
        row.openShift
      ) {
        rows.push(row);
        addTotals(series[i], row);
      }
    }
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.employeeCode.localeCompare(b.employeeCode),
  );
  for (const bucket of series) addTotals(totals, bucket);
  return {
    filter: { ...filter },
    startDate,
    endDate,
    asOf: now.toISOString(),
    rows,
    series,
    totals,
  };
}
