import { DomainError, uid } from "./domainEngine.ts";
import type { WorkspaceSnapshot } from "./types.ts";

export type PlanScope = "organization" | "department" | "team" | "person";
export type PlanStatus = "planned" | "active" | "done";
export interface WorkPlan {
  id: string;
  title: string;
  scope: PlanScope;
  target: string;
  start: string;
  end: string;
  status: PlanStatus;
  note: string;
}

export function savePlan(
  s: WorkspaceSnapshot,
  input: Omit<WorkPlan, "id">,
  id?: string,
) {
  const title = String(input.title ?? "").trim();
  const note = String(input.note ?? "").trim();
  const { scope, status, start, end } = input;
  const target = scope === "organization" ? "" : String(input.target ?? "");
  if (!title || title.length > 120 || note.length > 2000)
    throw new DomainError("ตรวจชื่อแผนงานและรายละเอียด / Invalid plan text");
  if (
    !["organization", "department", "team", "person"].includes(scope) ||
    !["planned", "active", "done"].includes(status)
  )
    throw new DomainError("ประเภทหรือสถานะไม่ถูกต้อง / Invalid scope or status");
  const validTime = (value: string) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value + "Z")) &&
    new Date(value + "Z").toISOString().slice(0, 16) === value;
  if (!validTime(start) || !validTime(end) || end <= start)
    throw new DomainError("เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม / Invalid date range");
  if (scope === "department" && !s.departments.some((d) => d.id === target))
    throw new DomainError("ไม่พบแผนก / Unknown department");
  if (
    (scope === "team" || scope === "person") &&
    !s.employees.some((e) => e.id === target && e.status === "Active")
  )
    throw new DomainError("ไม่พบพนักงาน / Unknown employee");
  const plans = s.workPlans;
  const plan = {
    id: id ?? uid("plan"),
    title,
    scope,
    target,
    start,
    end,
    status,
    note,
  };
  if (id) {
    const index = plans.findIndex((p) => p.id === id);
    if (index < 0) throw new DomainError("ไม่พบแผนงาน / Plan not found", 404);
    plans[index] = plan;
  } else plans.push(plan);
  return plan;
}

export function assignedTo(
  s: WorkspaceSnapshot,
  p: WorkPlan,
  employeeId: string,
) {
  const employee = s.employees.find((e) => e.id === employeeId);
  return (
    !!employee &&
    (p.scope === "organization" ||
      (p.scope === "department" && p.target === employee.department_id) ||
      (p.scope === "team" &&
        (p.target === employee.reports_to || p.target === employeeId)) ||
      (p.scope === "person" && p.target === employeeId))
  );
}

export function monthPlans(s: WorkspaceSnapshot, month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new DomainError("เดือนรายงานไม่ถูกต้อง / Invalid month");
  return s.workPlans
    .filter((p) => p.start.slice(0, 7) <= month && p.end.slice(0, 7) >= month)
    .sort((a, b) => a.start.localeCompare(b.start));
}
