import {
  calculateLeaveDays,
  dateRangesOverlap,
  getEmployeeLeaveSummary,
} from "./thaiRules.ts";
import type { LeaveType, WorkspaceSnapshot } from "./types.ts";

export interface LeaveEligibility {
  calendarDays: number;
  workingDays: number;
  conflicts: boolean;
  periods: { year: number; requested: number; remaining: number }[];
  exceedsQuota: boolean;
}

/** Pending requests reserve days, and an edit releases its own reservation before recalculation. */
export function leaveEligibility(
  snapshot: WorkspaceSnapshot,
  employeeId: string,
  leaveType: LeaveType,
  startDate: string,
  endDate: string,
  excludeLeaveId?: string,
): LeaveEligibility {
  const employee = snapshot.employees.find((e) => e.id === employeeId);
  const { calendar_days, working_days } = calculateLeaveDays(
    startDate,
    endDate,
    snapshot.holidays,
  );
  const others = snapshot.leaves.filter(
    (l) => l.employee_id === employeeId && l.id !== excludeLeaveId,
  );
  const conflicts = others.some(
    (l) =>
      l.status !== "Rejected" &&
      dateRangesOverlap(l.start_date, l.end_date, startDate, endDate),
  );
  const periods: LeaveEligibility["periods"] = [];
  if (
    employee &&
    calendar_days > 0 &&
    calendar_days <= 365 &&
    (leaveType === "Annual Leave" ||
      leaveType === "Sick Leave" ||
      leaveType === "Personal Leave")
  ) {
    for (
      let year = Number(startDate.slice(0, 4));
      year <= Number(endDate.slice(0, 4));
      year++
    ) {
      const start = startDate < year + "-01-01" ? year + "-01-01" : startDate;
      const end = endDate > year + "-12-31" ? year + "-12-31" : endDate;
      const requested = calculateLeaveDays(
        start,
        end,
        snapshot.holidays,
      ).working_days;
      const balance = getEmployeeLeaveSummary(
        employee,
        others,
        year,
        snapshot.holidays,
      )[leaveType];
      periods.push({ year, requested, remaining: balance.remaining });
    }
  }
  return {
    calendarDays: calendar_days,
    workingDays: working_days,
    conflicts,
    periods,
    exceedsQuota: periods.some((p) => p.requested > p.remaining),
  };
}
