import {
  buildPayrollRecord,
  calculateLeaveDays,
  calculateThaiPayroll,
  wouldCreateReportingCycle,
} from './thaiRules.ts';
import { leaveEligibility } from './leaveEligibility.ts';
import type {
  AccessGrant,
  ActivityLog,
  AdminProfile,
  Candidate,
  CandidateNote,
  CandidateStage,
  Department,
  Employee,
  Interview,
  JobOpening,
  LeaveRequest,
  LeaveStatus,
  PayrollRecord,
  WorkspaceSettings,
  WorkspaceSnapshot,
} from './types.ts';

export class DomainError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-4);
  return `${prefix}-${ts}${rand}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function appendActivity(
  snapshot: WorkspaceSnapshot,
  actorName: string,
  actionTh: string,
  actionEn: string,
  entityType: string,
  entityId: string,
): ActivityLog {
  const entry: ActivityLog = {
    id: uid('act'),
    actor_name: actorName,
    action_th: actionTh,
    action_en: actionEn,
    entity_type: entityType,
    entity_id: entityId,
    created_at: nowIso(),
    is_read: false,
  };
  snapshot.activity = [entry, ...snapshot.activity].slice(0, 50);
  return entry;
}

export function nextEmployeeCode(employees: ReadonlyArray<Employee>): string {
  let maxNum = 0;
  for (const e of employees) {
    const match = /(\d+)$/.exec(e.emp_code);
    if (match) {
      maxNum = Math.max(maxNum, Number(match[1]));
    }
  }
  return `SN-${String(maxNum + 1).padStart(4, '0')}`;
}

export function addEmployeeToSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<Employee, 'id' | 'emp_code'>,
  actor = snapshot.adminProfile.full_name_th,
): Employee {
  if (!input.full_name_th.trim() && !input.full_name_en.trim()) {
    throw new DomainError('กรุณาระบุชื่อพนักงาน / Employee name is required');
  }
  if (!input.email.trim()) {
    throw new DomainError('กรุณาระบุอีเมลพนักงาน / Employee email is required');
  }
  if (input.reports_to) {
    const mgr = snapshot.employees.find((e) => e.id === input.reports_to && e.status === 'Active');
    if (!mgr) {
      throw new DomainError('หัวหน้าสายงานต้องเป็นพนักงานที่ยังปฏิบัติงานอยู่ / Manager must be an active employee');
    }
  }

  const created: Employee = {
    ...input,
    id: uid('emp'),
    emp_code: nextEmployeeCode(snapshot.employees),
  };
  snapshot.employees = [...snapshot.employees, created];
  appendActivity(
    snapshot,
    actor,
    `เพิ่มพนักงานใหม่: ${created.full_name_th || created.full_name_en} (${created.emp_code})`,
    `Added employee ${created.full_name_en || created.full_name_th} (${created.emp_code})`,
    'employee',
    created.id,
  );
  return created;
}

export function updateEmployeeInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  patch: Partial<Employee>,
  actor = snapshot.adminProfile.full_name_th,
): Employee {
  const idx = snapshot.employees.findIndex((e) => e.id === id);
  if (idx === -1) throw new DomainError('ไม่พบข้อมูลพนักงาน / Employee not found', 404);

  const current = snapshot.employees[idx];
  const nextManager = patch.reports_to !== undefined ? patch.reports_to : current.reports_to;
  if (nextManager) {
    const mgr = snapshot.employees.find((e) => e.id === nextManager && e.status === 'Active');
    if (!mgr) {
      throw new DomainError('หัวหน้าสายงานต้องเป็นพนักงานที่ยังปฏิบัติงานอยู่ / Manager must be active');
    }
    if (wouldCreateReportingCycle(id, nextManager, snapshot.employees)) {
      throw new DomainError('สายการรายงานห้ามวนเป็นวงกลม / A reporting line cannot form a loop');
    }
  }

  const updated: Employee = { ...current, ...patch, id: current.id, emp_code: current.emp_code };
  // If archiving an employee, clear direct reports or prevent orphan loops
  if (updated.status === 'Archived') {
    snapshot.employees = snapshot.employees.map((e) =>
      e.reports_to === id ? { ...e, reports_to: updated.reports_to } : e,
    );
  }
  snapshot.employees[idx] = updated;

  appendActivity(
    snapshot,
    actor,
    `อัปเดตข้อมูลพนักงาน: ${updated.full_name_th || updated.full_name_en}`,
    `Updated employee ${updated.full_name_en || updated.full_name_th}`,
    'employee',
    id,
  );
  return updated;
}

export function createLeaveInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: {
    employee_id: string;
    leave_type: LeaveRequest['leave_type'];
    start_date: string;
    end_date: string;
    reason: string;
  },
  actor?: string,
): LeaveRequest {
  const emp = snapshot.employees.find((e) => e.id === input.employee_id && e.status === 'Active');
  if (!emp) throw new DomainError('ไม่พบพนักงานที่เลือก / Active employee not found', 404);
  if (!input.start_date || !input.end_date) {
    throw new DomainError('กรุณาระบุวันที่เริ่มต้นและสิ้นสุด / Start and end dates are required');
  }

  const { calendar_days, working_days } = calculateLeaveDays(
    input.start_date,
    input.end_date,
    snapshot.holidays,
  );
  if (calendar_days < 1 || calendar_days > 365) {
    throw new DomainError('ช่วงวันลาต้องอยู่ระหว่าง 1 ถึง 365 วัน / Leave range must be 1–365 days');
  }

  const eligibility = leaveEligibility(snapshot, emp.id, input.leave_type, input.start_date, input.end_date);
  if (eligibility.conflicts) {
    throw new DomainError(
      'ช่วงวันที่นี้ซ้อนทับกับคำขอลาที่รออนุมัติหรืออนุมัติแล้ว / Dates overlap with an existing leave request',
    );
  }

  const created: LeaveRequest = {
    id: uid('lv'),
    employee_id: input.employee_id,
    leave_type: input.leave_type,
    start_date: input.start_date,
    end_date: input.end_date,
    calendar_days,
    working_days,
    reason: input.reason.trim(),
    status: 'Pending',
    reviewed_by: null,
    reviewed_at: null,
    created_at: nowIso(),
  };

  snapshot.leaves = [created, ...snapshot.leaves];
  appendActivity(
    snapshot,
    actor ?? emp.full_name_th,
    `${emp.full_name_th} ยื่นคำขอ${input.leave_type} (${working_days} วันทำงาน)${eligibility.exceedsQuota ? ' · เกินสิทธิคงเหลือ รอ HR พิจารณา' : ''}`,
    `${emp.full_name_en} requested ${input.leave_type} (${working_days} working days)${eligibility.exceedsQuota ? ' · exceeds remaining allowance, HR review needed' : ''}`,
    'leave',
    created.id,
  );
  return created;
}

export function updateLeaveInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  patch: {
    leave_type?: LeaveRequest['leave_type'];
    start_date?: string;
    end_date?: string;
    reason?: string;
    status?: LeaveStatus;
  },
  options: { isAdmin: boolean; actorName: string; reviewerId?: string | null },
): LeaveRequest {
  const idx = snapshot.leaves.findIndex((l) => l.id === id);
  if (idx === -1) throw new DomainError('ไม่พบคำขอลา / Leave request not found', 404);
  const current = snapshot.leaves[idx];

  // Employee self-service can only edit Pending requests and cannot approve/reject
  if (!options.isAdmin && current.status !== 'Pending') {
    throw new DomainError('แก้ไขได้เฉพาะคำขอที่รออนุมัติเท่านั้น / Only pending requests can be edited', 403);
  }

  const isStatusActionOnly =
    options.isAdmin &&
    patch.status !== undefined &&
    patch.start_date === undefined &&
    patch.end_date === undefined &&
    patch.leave_type === undefined &&
    patch.reason === undefined;

  if (isStatusActionOnly && patch.status) {
    const updated: LeaveRequest = {
      ...current,
      status: patch.status,
      reviewed_by: options.reviewerId ?? 'emp-02',
      reviewed_at: nowIso(),
    };
    snapshot.leaves[idx] = updated;
    const emp = snapshot.employees.find((e) => e.id === current.employee_id);
    appendActivity(
      snapshot,
      options.actorName,
      `${patch.status === 'Approved' ? 'อนุมัติ' : patch.status === 'Rejected' ? 'ไม่อนุมัติ' : 'ปรับสถานะ'}ใบลาของ ${emp?.full_name_th ?? current.employee_id}`,
      `${patch.status} leave request for ${emp?.full_name_en ?? current.employee_id}`,
      'leave',
      id,
    );
    return updated;
  }

  const nextStart = patch.start_date ?? current.start_date;
  const nextEnd = patch.end_date ?? current.end_date;
  const { calendar_days, working_days } = calculateLeaveDays(nextStart, nextEnd, snapshot.holidays);
  if (calendar_days < 1 || calendar_days > 365) {
    throw new DomainError('ช่วงวันลาต้องอยู่ระหว่าง 1 ถึง 365 วัน / Leave range must be 1–365 days');
  }

  const eligibility = leaveEligibility(snapshot, current.employee_id, patch.leave_type ?? current.leave_type, nextStart, nextEnd, id);
  if (eligibility.conflicts) {
    throw new DomainError('ช่วงวันที่ซ้อนทับกับคำขอลาเดิม / Dates overlap with another leave request');
  }

  // Editing leave details resets status to Pending (matching reference behavior)
  const updated: LeaveRequest = {
    ...current,
    leave_type: patch.leave_type ?? current.leave_type,
    start_date: nextStart,
    end_date: nextEnd,
    calendar_days,
    working_days,
    reason: patch.reason !== undefined ? patch.reason.trim() : current.reason,
    status: 'Pending',
    reviewed_by: null,
    reviewed_at: null,
  };
  snapshot.leaves[idx] = updated;
  appendActivity(
    snapshot,
    options.actorName,
    `แก้ไขคำขอลา (${id}) และส่งตรวจใหม่${eligibility.exceedsQuota ? ' · เกินสิทธิคงเหลือ' : ''}`,
    `Edited leave request (${id})${eligibility.exceedsQuota ? ' · exceeds remaining allowance' : ''}`,
    'leave',
    id,
  );
  return updated;
}

export function createJobInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<JobOpening, 'id' | 'created_at'>,
  actor = snapshot.adminProfile.full_name_th,
): JobOpening {
  if (!input.title_th.trim() && !input.title_en.trim()) {
    throw new DomainError('กรุณาระบุชื่อตำแหน่งงาน / Job title is required');
  }
  if (input.salary_max < input.salary_min) {
    throw new DomainError('เงินเดือนสูงสุดต้องมากกว่าหรือเท่ากับขั้นต่ำ / Max salary must be >= min salary');
  }
  const created: JobOpening = {
    ...input,
    id: uid('job'),
    created_at: nowIso(),
  };
  snapshot.jobs = [created, ...snapshot.jobs];
  appendActivity(
    snapshot,
    actor,
    `เปิดรับสมัครตำแหน่งใหม่: ${created.title_th || created.title_en}`,
    `Opened job position: ${created.title_en || created.title_th}`,
    'job',
    created.id,
  );
  return created;
}

export function updateJobInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  patch: Partial<JobOpening>,
  actor = snapshot.adminProfile.full_name_th,
): JobOpening {
  const idx = snapshot.jobs.findIndex((j) => j.id === id);
  if (idx === -1) throw new DomainError('ไม่พบตำแหน่งงาน / Job not found', 404);
  const updated: JobOpening = { ...snapshot.jobs[idx], ...patch, id };
  if (updated.salary_max < updated.salary_min) {
    throw new DomainError('เงินเดือนสูงสุดต้องมากกว่าหรือเท่ากับขั้นต่ำ / Max salary must be >= min salary');
  }
  snapshot.jobs[idx] = updated;
  appendActivity(
    snapshot,
    actor,
    `อัปเดตตำแหน่งงาน: ${updated.title_th || updated.title_en}`,
    `Updated job opening: ${updated.title_en || updated.title_th}`,
    'job',
    id,
  );
  return updated;
}

export function createCandidateInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<Candidate, 'id' | 'created_at' | 'resume_filename' | 'resume_url' | 'hired_employee_id'>,
  actor = snapshot.adminProfile.full_name_th,
): Candidate {
  if (!input.full_name.trim() || !input.email.trim()) {
    throw new DomainError('กรุณาระบุชื่อและอีเมลผู้สมัคร / Candidate name and email are required');
  }
  const created: Candidate = {
    ...input,
    id: uid('cand'),
    resume_filename: null,
    resume_url: null,
    hired_employee_id: null,
    created_at: nowIso(),
  };
  snapshot.candidates = [created, ...snapshot.candidates];
  appendActivity(
    snapshot,
    actor,
    `เพิ่มผู้สมัครใหม่: ${created.full_name}`,
    `Added candidate ${created.full_name}`,
    'candidate',
    created.id,
  );
  return created;
}

export function updateCandidateStageInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  stage: CandidateStage,
  actor = snapshot.adminProfile.full_name_th,
): Candidate {
  const idx = snapshot.candidates.findIndex((c) => c.id === id);
  if (idx === -1) throw new DomainError('ไม่พบข้อมูลผู้สมัคร / Candidate not found', 404);
  const updated = { ...snapshot.candidates[idx], stage };
  snapshot.candidates[idx] = updated;
  appendActivity(
    snapshot,
    actor,
    `ย้ายสถานะผู้สมัคร ${updated.full_name} ไปยัง ${stage}`,
    `Moved ${updated.full_name} to ${stage}`,
    'candidate',
    id,
  );
  return updated;
}

export function hireCandidateInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  options: { monthly_salary?: number; start_date?: string } = {},
  actor = snapshot.adminProfile.full_name_th,
): { candidate: Candidate; employee: Employee } {
  const idx = snapshot.candidates.findIndex((c) => c.id === id);
  if (idx === -1) throw new DomainError('ไม่พบข้อมูลผู้สมัคร / Candidate not found', 404);
  const cand = snapshot.candidates[idx];
  if (cand.stage === 'Rejected') {
    throw new DomainError('ไม่สามารถรับผู้สมัครที่ถูกปฏิเสธเข้าทำงานได้ / Cannot hire a rejected candidate');
  }
  if (cand.hired_employee_id) {
    const existing = snapshot.employees.find((e) => e.id === cand.hired_employee_id);
    if (existing) return { candidate: cand, employee: existing };
  }

  const job = snapshot.jobs.find((j) => j.id === cand.job_id);
  const defaultSalary = job ? Math.round((job.salary_min + job.salary_max) / 2) : 55000;
  const deptLead = snapshot.employees.find(
    (e) => e.department_id === job?.department_id && e.reports_to === 'emp-01' && e.status === 'Active',
  );

  const employee = addEmployeeToSnapshot(
    snapshot,
    {
      full_name_th: cand.full_name,
      full_name_en: cand.full_name,
      nickname_th: cand.full_name.split(' ')[0].slice(0, 4),
      email: cand.email,
      phone: cand.phone || '08x-xxx-xxxx',
      location: cand.location || 'สาทร, กรุงเทพฯ',
      department_id: job?.department_id ?? 'dept-eng',
      job_title_th: job?.title_th ?? 'พนักงานใหม่',
      job_title_en: job?.title_en ?? 'Team Member',
      contract_type: 'Hybrid - Fulltime',
      reports_to: deptLead?.id ?? 'emp-01',
      start_date: options.start_date ?? nowIso().slice(0, 10),
      monthly_salary: options.monthly_salary ?? defaultSalary,
      pvd_rate: snapshot.settings.pvd_default_rate,
      extra_tax_allowance: 0,
      bank_name: 'ธนาคารกสิกรไทย (KBank)',
      bank_account_masked: 'xxx-x-x0000-x',
      attendance_minutes: 0,
      status: 'Active',
      avatar_color: cand.avatar_color,
      about_th: `รับเข้าทำงานจากระบบสรรหา (${cand.source}) ประสบการณ์ ${cand.experience_years} ปี`,
      about_en: `Hired via recruiting pipeline (${cand.source}), ${cand.experience_years} yrs experience.`,
      leave_quota_annual: snapshot.settings.default_annual_leave,
      leave_quota_sick: snapshot.settings.default_sick_leave,
      leave_quota_personal: snapshot.settings.default_personal_leave,
    },
    actor,
  );

  const updatedCand: Candidate = {
    ...cand,
    stage: 'Hired',
    hired_employee_id: employee.id,
  };
  snapshot.candidates[idx] = updatedCand;
  appendActivity(
    snapshot,
    actor,
    `รับ ${cand.full_name} เข้าทำงานในรหัส ${employee.emp_code}`,
    `Hired ${cand.full_name} as ${employee.emp_code}`,
    'candidate',
    cand.id,
  );
  return { candidate: updatedCand, employee };
}

export function addCandidateNoteInSnapshot(
  snapshot: WorkspaceSnapshot,
  candidateId: string,
  content: string,
  authorName = snapshot.adminProfile.full_name_th,
): CandidateNote {
  if (!content.trim()) throw new DomainError('กรุณากรอกข้อความบันทึก / Note content is required');
  const cand = snapshot.candidates.find((c) => c.id === candidateId);
  if (!cand) throw new DomainError('ไม่พบผู้สมัคร / Candidate not found', 404);
  const note: CandidateNote = {
    id: uid('note'),
    candidate_id: candidateId,
    author_name: authorName,
    content: content.trim(),
    created_at: nowIso(),
  };
  snapshot.candidateNotes = [note, ...snapshot.candidateNotes];
  return note;
}

export function upsertInterviewInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<Interview, 'id' | 'created_at'>,
  existingId?: string,
  actor = snapshot.adminProfile.full_name_th,
): Interview {
  if (!input.title.trim() || !input.candidate_id || !input.interviewer_id || !input.scheduled_at) {
    throw new DomainError('กรุณากรอกข้อมูลนัดสัมภาษณ์ให้ครบถ้วน / Interview details are required');
  }
  const startMs = new Date(input.scheduled_at).getTime();
  if (Number.isNaN(startMs)) {
    throw new DomainError('รูปแบบวันเวลาไม่ถูกต้อง / Invalid date-time format');
  }
  const endMs = startMs + input.duration_minutes * 60_000;

  if (input.status === 'Scheduled') {
    for (const iv of snapshot.interviews) {
      if (iv.id === existingId || iv.status !== 'Scheduled') continue;
      const s2 = new Date(iv.scheduled_at).getTime();
      const e2 = s2 + iv.duration_minutes * 60_000;
      const overlaps = startMs < e2 && s2 < endMs;
      if (overlaps && (iv.candidate_id === input.candidate_id || iv.interviewer_id === input.interviewer_id)) {
        throw new DomainError(
          'เวลาสัมภาษณ์ซ้อนทับกับตารางของแคนดิเดตหรือผู้สัมภาษณ์ / Schedule conflicts with another interview',
        );
      }
    }
  }

  if (existingId) {
    const idx = snapshot.interviews.findIndex((i) => i.id === existingId);
    if (idx === -1) throw new DomainError('ไม่พบนัดสัมภาษณ์ / Interview not found', 404);
    const updated: Interview = { ...snapshot.interviews[idx], ...input, id: existingId };
    snapshot.interviews[idx] = updated;
    appendActivity(
      snapshot,
      actor,
      `อัปเดตนัดสัมภาษณ์: ${updated.title}`,
      `Updated interview: ${updated.title}`,
      'interview',
      existingId,
    );
    return updated;
  }

  const created: Interview = {
    ...input,
    id: uid('int'),
    created_at: nowIso(),
  };
  snapshot.interviews = [...snapshot.interviews, created];
  appendActivity(
    snapshot,
    actor,
    `นัดหมายสัมภาษณ์ใหม่: ${created.title}`,
    `Scheduled interview: ${created.title}`,
    'interview',
    created.id,
  );
  return created;
}

export function generatePayrollPeriodInSnapshot(
  snapshot: WorkspaceSnapshot,
  period: string,
  actor = snapshot.adminProfile.full_name_th,
): PayrollRecord[] {
  if (!/^\d{4}-\d{2}$/.test(period)) {
    throw new DomainError('รูปแบบงวดเงินเดือนต้องเป็น YYYY-MM / Invalid period format');
  }
  const [y, m] = period.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

  const eligible = snapshot.employees.filter(
    (e) => e.status === 'Active' && e.start_date <= lastDay,
  );
  const existingForPeriod = new Set(
    snapshot.payroll.filter((p) => p.period === period).map((p) => p.employee_id),
  );

  const added: PayrollRecord[] = [];
  for (const emp of eligible) {
    if (existingForPeriod.has(emp.id)) continue;
    const rec = buildPayrollRecord(
      `pay-${period.replace('-', '')}-${emp.id}`,
      period,
      emp,
      snapshot.settings,
      {
        bonus: 0,
        allowance: emp.department_id === 'dept-eng' ? 1500 : 1000,
        other_deductions: 0,
        status: 'Draft',
        note: 'จัดเตรียมงวดเงินเดือนอัตโนมัติ (คำนวณ SSO/PVD/ภ.ง.ด.1)',
      },
    );
    added.push(rec);
  }

  if (added.length > 0) {
    snapshot.payroll = [...snapshot.payroll, ...added];
    appendActivity(
      snapshot,
      actor,
      `จัดเตรียมงวดเงินเดือน ${period} จำนวน ${added.length} รายการ`,
      `Prepared ${added.length} payroll records for ${period}`,
      'payroll',
      period,
    );
  }
  return snapshot.payroll.filter((p) => p.period === period);
}

export function updatePayrollRecordInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  patch: {
    base_salary?: number;
    bonus?: number;
    allowance?: number;
    other_deductions?: number;
    note?: string;
  },
  actor = snapshot.adminProfile.full_name_th,
): PayrollRecord {
  const idx = snapshot.payroll.findIndex((p) => p.id === id);
  if (idx === -1) throw new DomainError('ไม่พบรายการเงินเดือน / Payroll record not found', 404);
  const current = snapshot.payroll[idx];
  if (current.status === 'Paid') {
    throw new DomainError('รายการที่จ่ายแล้วถูกล็อกไม่สามารถแก้ไขได้ / Paid records are locked', 403);
  }

  const emp = snapshot.employees.find((e) => e.id === current.employee_id);
  const base = patch.base_salary ?? current.base_salary;
  const bonus = patch.bonus ?? current.bonus;
  const allowance = patch.allowance ?? current.allowance;
  const otherDeductions = patch.other_deductions ?? current.other_deductions;

  const calc = calculateThaiPayroll({
    base_salary: base,
    bonus,
    allowance,
    other_deductions: otherDeductions,
    pvd_rate: emp?.pvd_rate ?? snapshot.settings.pvd_default_rate,
    extra_tax_allowance: emp?.extra_tax_allowance ?? 0,
    sso_rate: snapshot.settings.sso_rate,
    sso_wage_cap: snapshot.settings.sso_wage_cap,
  });

  if (otherDeductions > calc.gross_pay) {
    throw new DomainError('ยอดหักอื่นๆ ต้องไม่เกินรายได้รวม / Deductions cannot exceed gross pay');
  }

  const updated: PayrollRecord = {
    ...current,
    base_salary: base,
    bonus,
    allowance,
    other_deductions: otherDeductions,
    sso_employee: calc.sso_employee,
    sso_employer: calc.sso_employer,
    pvd_employee: calc.pvd_employee,
    pvd_employer: calc.pvd_employer,
    withholding_tax: calc.withholding_tax,
    gross_pay: calc.gross_pay,
    total_deductions: calc.total_deductions,
    net_pay: calc.net_pay,
    note: patch.note !== undefined ? patch.note : current.note,
  };
  snapshot.payroll[idx] = updated;
  appendActivity(
    snapshot,
    actor,
    `ปรับปรุงเงินเดือนงวด ${current.period} ของ ${emp?.full_name_th ?? current.employee_id}`,
    `Updated ${current.period} payroll for ${emp?.full_name_en ?? current.employee_id}`,
    'payroll',
    id,
  );
  return updated;
}

export function markPayrollPaidInSnapshot(
  snapshot: WorkspaceSnapshot,
  id: string,
  actor = snapshot.adminProfile.full_name_th,
): PayrollRecord {
  const idx = snapshot.payroll.findIndex((p) => p.id === id);
  if (idx === -1) throw new DomainError('ไม่พบรายการเงินเดือน / Payroll record not found', 404);
  const current = snapshot.payroll[idx];
  if (current.status === 'Paid') return current;

  const updated: PayrollRecord = {
    ...current,
    status: 'Paid',
    paid_at: nowIso(),
  };
  snapshot.payroll[idx] = updated;
  const emp = snapshot.employees.find((e) => e.id === current.employee_id);
  appendActivity(
    snapshot,
    actor,
    `ยืนยันจ่ายเงินเดือนงวด ${current.period} ให้ ${emp?.full_name_th ?? current.employee_id}`,
    `Marked ${current.period} payroll as Paid for ${emp?.full_name_en ?? current.employee_id}`,
    'payroll',
    id,
  );
  return updated;
}

export function upsertDepartmentInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<Department, 'id'>,
  existingId?: string,
): Department {
  if (!input.name_th.trim() && !input.name_en.trim()) {
    throw new DomainError('กรุณาระบุชื่อแผนก / Department name is required');
  }
  if (existingId) {
    const idx = snapshot.departments.findIndex((d) => d.id === existingId);
    if (idx === -1) throw new DomainError('ไม่พบแผนก / Department not found', 404);
    const updated = { ...snapshot.departments[idx], ...input, id: existingId };
    snapshot.departments[idx] = updated;
    return updated;
  }
  const created: Department = { ...input, id: uid('dept') };
  snapshot.departments = [...snapshot.departments, created];
  return created;
}

export function deleteDepartmentInSnapshot(snapshot: WorkspaceSnapshot, id: string): void {
  const hasEmployees = snapshot.employees.some((e) => e.department_id === id && e.status === 'Active');
  const hasJobs = snapshot.jobs.some((j) => j.department_id === id && j.status === 'Open');
  if (snapshot.workPlans.some(p=>p.scope==='department' && p.target===id)) throw new DomainError('แผนกนี้มีแผนงานอยู่ / Department has work plans');
  if (hasEmployees || hasJobs) {
    throw new DomainError(
      'ไม่สามารถลบแผนกที่มีพนักงานหรือตำแหน่งเปิดรับอยู่ได้ / Cannot delete department with assigned employees or open jobs',
    );
  }
  snapshot.departments = snapshot.departments.filter((d) => d.id !== id);
}

export function upsertAccessGrantInSnapshot(
  snapshot: WorkspaceSnapshot,
  input: Omit<AccessGrant, 'id' | 'created_at'>,
  existingId?: string,
): AccessGrant {
  if (!input.contact.trim()) {
    throw new DomainError('กรุณาระบุอีเมลหรือเบอร์โทรศัพท์ / Contact email or phone is required');
  }
  if (existingId) {
    const idx = snapshot.accessGrants.findIndex((g) => g.id === existingId);
    if (idx === -1) throw new DomainError('ไม่พบสิทธิ์ผู้ใช้ / Access grant not found', 404);
    const updated = { ...snapshot.accessGrants[idx], ...input, id: existingId };
    snapshot.accessGrants[idx] = updated;
    return updated;
  }
  const created: AccessGrant = { ...input, id: uid('grant'), created_at: nowIso() };
  snapshot.accessGrants = [created, ...snapshot.accessGrants];
  return created;
}

export function updateSettingsInSnapshot(
  snapshot: WorkspaceSnapshot,
  patch: Partial<WorkspaceSettings>,
): WorkspaceSettings {
  // The general settings form can be older than the most recent office-location change.
  snapshot.settings = { ...snapshot.settings, ...patch, officeGeofence: snapshot.settings.officeGeofence };
  return snapshot.settings;
}

export function updateAdminProfileInSnapshot(
  snapshot: WorkspaceSnapshot,
  patch: Partial<AdminProfile>,
): AdminProfile {
  snapshot.adminProfile = { ...snapshot.adminProfile, ...patch };
  return snapshot.adminProfile;
}

export function generateCsvContent(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number) => {
    const raw = String(val ?? '');
    const s = typeof val === 'string' && /^[\s]*[=+@-]/.test(raw) ? "'"+raw : raw;
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  // UTF-8 BOM so Microsoft Excel on Windows displays Thai characters properly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function generateInterviewIcs(interview: Interview, candidateName: string, interviewerName: string): string {
  const start = new Date(interview.scheduled_at);
  const end = new Date(start.getTime() + interview.duration_minutes * 60_000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SiamNext People//Thai HR Workspace//TH',
    'BEGIN:VEVENT',
    `UID:${interview.id}@siamnext.co.th`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${interview.title} - ${candidateName}`,
    `DESCRIPTION:Candidate: ${candidateName}\\nInterviewer: ${interviewerName}\\nNotes: ${interview.notes}`,
    `LOCATION:${interview.location}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
