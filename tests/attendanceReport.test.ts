import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAttendanceReport,
  type AttendanceReportFilter,
} from "../shared/attendanceReport.ts";
import type {
  AttendanceAction,
  AttendanceEvent,
} from "../shared/attendance.ts";
import { createSeedSnapshot } from "../shared/seedData.ts";
import type { LeaveRequest } from "../shared/types.ts";

const day: AttendanceReportFilter = {
  period: "day",
  date: "2026-12-01",
  scope: "organization",
};
const asOf = new Date("2026-12-02T09:00:00+07:00");

function fixture() {
  const s = createSeedSnapshot();
  const [manager, worker, other] = s.employees;
  s.employees = [manager, worker, other];
  manager.department_id = worker.department_id = s.departments[0].id;
  other.department_id = s.departments[1].id;
  manager.reports_to = other.reports_to = null;
  worker.reports_to = manager.id;
  s.leaves = [];
  s.attendance = [];
  s.holidays = [];
  return { s, manager, worker, other };
}

function punch(
  employee: string,
  action: AttendanceAction,
  local: string,
): AttendanceEvent {
  const at = new Date(local + ":00+07:00").toISOString();
  return { employee_id: employee, id: action + at, action, at };
}

test("overnight intervals split at Bangkok midnight and month end, preserving punches and local work mode only", () => {
  const { s, worker } = fixture();
  const emp = worker.id;
  const first = punch(emp, "check_in", "2026-11-30T23:00");
  first.location = {
    mode: "wfh",
    latitude: 13,
    longitude: 100,
    accuracyMeters: 8,
  };
  s.attendance = [
    first,
    punch(emp, "break_start", "2026-11-30T23:45"),
    punch(emp, "resume", "2026-12-01T00:15"),
    punch(emp, "lunch_start", "2026-12-01T01:30"),
    punch(emp, "resume", "2026-12-01T02:00"),
    punch(emp, "check_out", "2026-12-01T03:00"),
    punch(emp, "check_in", "2026-12-01T16:00"),
    punch(emp, "check_out", "2026-12-01T17:30"),
  ].reverse();
  const previous = buildAttendanceReport(
    s,
    { ...day, period: "month", date: "2026-11", scope: "person", target: emp },
    asOf,
  );
  assert.equal(previous.series.length, 30);
  assert.equal(previous.totals.workMinutes, 45);
  assert.equal(previous.totals.breakMinutes, 15);
  const previousRow = previous.rows.at(-1)!;
  assert.equal(previousRow.firstIn, first.at);
  assert.equal(previousRow.lastOut, null);
  assert.equal(previousRow.openShift, false);
  assert.equal(previousRow.events[0].workMode, "wfh");
  assert(!JSON.stringify(previous).includes("latitude"));
  const report = buildAttendanceReport(
    s,
    { ...day, scope: "person", target: emp },
    asOf,
  );
  assert.equal(report.rows.length, 1);
  assert.deepEqual(report.totals, {
    workMinutes: 225,
    breakMinutes: 15,
    lunchMinutes: 30,
    checkIns: 1,
    checkOuts: 2,
    approvedLeaveDays: 0,
    pendingLeaveDays: 0,
  });
  assert.equal(
    report.rows[0].lastOut,
    punch(emp, "check_out", "2026-12-01T17:30").at,
  );
  assert.equal(report.series[0].workMinutes, report.rows[0].workMinutes);
});

test("open shift uses as-of time and marks each affected date; no inferred check-ins or future time", () => {
  const { s, worker } = fixture();
  const id = worker.id;
  s.attendance = [
    punch(id, "check_in", "2026-12-01T23:00"),
    punch(id, "break_start", "2026-12-02T08:30"),
    punch(id, "resume", "2026-12-02T09:15"),
  ];
  const report = buildAttendanceReport(
    s,
    { ...day, scope: "person", target: id, period: "month", date: "2026-12" },
    asOf,
  );
  assert.equal(report.totals.workMinutes, 570);
  assert.equal(report.totals.breakMinutes, 30);
  assert.equal(report.rows[0].openShift, true);
  assert.equal(report.rows[1].openShift, true);
  assert.equal(report.rows[1].firstIn, null);
  assert.equal(report.rows[2].openShift, false);
  assert.equal(report.rows[2].workMinutes, 0);
});

test("scope and working-day leave calculations preserve holidays, pending/rejected details, and archived history", () => {
  const { s, manager, worker, other } = fixture();
  const base: LeaveRequest = {
    id: "annual",
    employee_id: worker.id,
    leave_type: "Annual Leave",
    start_date: "2026-11-27",
    end_date: "2026-12-01",
    working_days: 2,
    calendar_days: 5,
    reason: "private",
    status: "Approved",
    reviewed_by: null,
    reviewed_at: null,
    created_at: "2026-11-01",
  };
  s.holidays = [{ date: "2026-11-30", name_th: "หยุด", name_en: "Holiday" }];
  s.leaves = [
    base,
    { ...base, id: "pending", employee_id: manager.id, status: "Pending" },
    { ...base, id: "rejected", employee_id: other.id, status: "Rejected" },
  ];
  other.status = "Archived";
  const filter: AttendanceReportFilter = {
    period: "month",
    date: "2026-11",
    scope: "team",
    target: manager.id,
  };
  const result = buildAttendanceReport(s, filter, asOf);
  assert.deepEqual(
    new Set(result.rows.map((r) => r.employeeId)),
    new Set([manager.id, worker.id]),
  );
  assert.equal(result.totals.approvedLeaveDays, 1);
  assert.equal(result.totals.pendingLeaveDays, 1);
  assert.equal(result.series.at(-1)!.approvedLeaveDays, 0);
  assert.deepEqual(
    result.rows.find(
      (r) => r.date === "2026-11-28" && r.employeeId === worker.id,
    )!.leaves,
    [{ id: "annual", type: "Annual Leave", status: "Approved" }],
  );
  assert(!JSON.stringify(result).includes("private"));
  const department = buildAttendanceReport(
    s,
    { ...day, scope: "department", target: other.department_id! },
    asOf,
  );
  assert.deepEqual(
    department.rows.map((r) => r.employeeId),
    [other.id],
  );
  assert.equal(department.rows[0].leaves[0].status, "Rejected");
  assert.equal(department.totals.approvedLeaveDays, 0);
  assert.equal(department.totals.pendingLeaveDays, 0);
});

test("calendar range validates real dates, leap months, scopes and target ids", () => {
  const { s } = fixture();
  assert.equal(
    buildAttendanceReport(s, { ...day, period: "month", date: "2028-02" })
      .series.length,
    29,
  );
  for (const date of ["2027-02-29", "2028-02-30", "2026-11", "2026-12-00"]) {
    assert.throws(
      () => buildAttendanceReport(s, { ...day, date }),
      /date|period/,
    );
  }
  for (const scope of ["person", "team", "department"] as const) {
    assert.throws(
      () => buildAttendanceReport(s, { ...day, scope, target: "unknown" }),
      /scope/,
    );
  }
  assert.throws(
    () =>
      buildAttendanceReport(s, {
        ...day,
        scope: "bad",
      } as unknown as AttendanceReportFilter),
    /scope/,
  );
});
