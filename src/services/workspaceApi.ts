import {
  DomainError,
  addCandidateNoteInSnapshot,
  addEmployeeToSnapshot,
  createCandidateInSnapshot,
  createJobInSnapshot,
  createLeaveInSnapshot,
  deleteDepartmentInSnapshot,
  generateCsvContent,
  generatePayrollPeriodInSnapshot,
  hireCandidateInSnapshot,
  markPayrollPaidInSnapshot,
  updateAdminProfileInSnapshot,
  updateCandidateStageInSnapshot,
  updateEmployeeInSnapshot,
  updateJobInSnapshot,
  updateLeaveInSnapshot,
  updatePayrollRecordInSnapshot,
  updateSettingsInSnapshot,
  upsertAccessGrantInSnapshot,
  upsertDepartmentInSnapshot,
  upsertInterviewInSnapshot,
} from '../../shared/domainEngine.ts';
import { recordAttendance, setOfficeGeofence, type AttendanceAction, type AttendanceEvent, type CheckInLocation, type OfficeGeofence } from '../../shared/attendance.ts';
import { savePlan, type WorkPlan } from '../../shared/planning.ts';
import { createSeedSnapshot } from '../../shared/seedData.ts';
import type {
  AccessGrant,
  AdminProfile,
  Candidate,
  CandidateNote,
  CandidateStage,
  Department,
  Employee,
  Interview,
  JobOpening,
  LeaveRequest,
  PayrollRecord,
  WorkspaceMode,
  WorkspaceSettings,
  WorkspaceSnapshot,
} from '../../shared/types.ts';

// Strictly in-memory demo store: zero localStorage/IndexedDB persistence, resets on page reload!
let demoSnapshot: WorkspaceSnapshot = createSeedSnapshot();
const demoPdfBlobs = new Map<string, string>();

export function resetDemoInMemory(): WorkspaceSnapshot {
  demoSnapshot = createSeedSnapshot();
  for (const url of demoPdfBlobs.values()) {
    URL.revokeObjectURL(url);
  }
  demoPdfBlobs.clear();
  return structuredClone(demoSnapshot);
}

async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore non-json error
    }
    throw new DomainError(msg, res.status);
  }
  return (await res.json()) as T;
}

export async function detectInitialMode(): Promise<{ mode: WorkspaceMode; apiAvailable: boolean }> {
  const params = new URLSearchParams(window.location.search);
  const queryMode = params.get('mode');

  let backendEnabled = true;
  try {
    const cfgRes = await fetch('/config.json', { cache: 'no-store' });
    if (cfgRes.ok) {
      const cfg = (await cfgRes.json()) as { backend?: boolean; defaultMode?: WorkspaceMode };
      backendEnabled = cfg.backend !== false && cfg.defaultMode !== 'demo';
    }
  } catch {
    backendEnabled = true;
  }

  let apiAvailable = false;
  try {
    const health = await fetch('/api/health', { cache: 'no-store' });
    apiAvailable = health.ok;
  } catch {
    apiAvailable = false;
  }

  if (queryMode === 'demo') return { mode: 'demo', apiAvailable };
  if (queryMode === 'persistent' && apiAvailable) return { mode: 'persistent', apiAvailable };
  return {
    mode: backendEnabled && apiAvailable ? 'persistent' : 'demo',
    apiAvailable,
  };
}

export function createWorkspaceClient(mode: WorkspaceMode, activeEmployeeId: string) {
  const isDemo = mode === 'demo';
  const empHeader = { 'x-employee-id': activeEmployeeId };

  return {
    async recordAttendance(action: AttendanceAction, location?: CheckInLocation): Promise<AttendanceEvent> {
      const requestId = crypto.randomUUID();
      if (isDemo) return recordAttendance(demoSnapshot, activeEmployeeId, action, requestId, new Date(), location);
      return apiRequest<AttendanceEvent>('/api/self/attendance', {
        method: 'POST', headers: empHeader, body: JSON.stringify({action, requestId, location}),
      });
    },
    async updateOfficeGeofence(officeGeofence: OfficeGeofence | null): Promise<WorkspaceSettings> {
      if (isDemo) return setOfficeGeofence(demoSnapshot, officeGeofence);
      return apiRequest<WorkspaceSettings>('/api/settings/office-geofence', {
        method: 'PATCH', body: JSON.stringify({officeGeofence}),
      });
    },
    async savePlan(payload:Omit<WorkPlan,'id'>,id?:string) {
      if(isDemo) return savePlan(demoSnapshot,payload,id);
      return apiRequest<WorkPlan>('/api/work-plans'+(id?'/'+encodeURIComponent(id):''),{method:id?'PATCH':'POST',body:JSON.stringify(payload)});
    },
    async removePlan(id:string) {
      if(isDemo){demoSnapshot.workPlans=demoSnapshot.workPlans.filter(p=>p.id!==id);return {ok:true};}
      return apiRequest<{ok:boolean}>('/api/work-plans/'+encodeURIComponent(id),{method:'DELETE'});
    },
    async sendReport(month:string,recipient:string) {
      if(isDemo) throw new DomainError('กรุณาใช้ฐานข้อมูลจริงเพื่อส่งรายงาน');
      return apiRequest<{messageId:string}>('/api/reports/email',{method:'POST',body:JSON.stringify({month,recipient})});
    },
    async accessCode(employeeId:string) {
      return apiRequest<{code:string}>('/api/employee-access',{method:'POST',body:JSON.stringify({employeeId})});
    },
    async bootstrap(): Promise<WorkspaceSnapshot> {
      if (isDemo) return structuredClone(demoSnapshot);
      return apiRequest<WorkspaceSnapshot>('/api/bootstrap');
    },

    async reset(): Promise<WorkspaceSnapshot> {
      if (isDemo) return resetDemoInMemory();
      return apiRequest<WorkspaceSnapshot>('/api/reset', { method: 'POST' });
    },

    async markNotificationsRead(): Promise<void> {
      if (isDemo) {
        demoSnapshot.activity = demoSnapshot.activity.map((a) => ({ ...a, is_read: true }));
        return;
      }
      await apiRequest('/api/notifications/read', { method: 'POST' });
    },

    async addEmployee(payload: Omit<Employee, 'id' | 'emp_code'>): Promise<Employee> {
      if (isDemo) return addEmployeeToSnapshot(demoSnapshot, payload);
      return apiRequest<Employee>('/api/employees', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async updateEmployee(id: string, patch: Partial<Employee>): Promise<Employee> {
      if (isDemo) return updateEmployeeInSnapshot(demoSnapshot, id, patch);
      return apiRequest<Employee>(`/api/employees/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async archiveEmployee(id: string): Promise<Employee> {
      if (isDemo) return updateEmployeeInSnapshot(demoSnapshot, id, { status: 'Archived' });
      return apiRequest<Employee>(`/api/employees/${id}`, { method: 'DELETE' });
    },

    async createLeave(payload: {
      employee_id: string;
      leave_type: LeaveRequest['leave_type'];
      start_date: string;
      end_date: string;
      reason: string;
    }): Promise<LeaveRequest> {
      if (isDemo) return createLeaveInSnapshot(demoSnapshot, payload);
      return apiRequest<LeaveRequest>('/api/leaves', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async updateLeave(
      id: string,
      patch: Partial<LeaveRequest>,
      isSelfService = false,
    ): Promise<LeaveRequest> {
      if (isDemo) {
        const emp = demoSnapshot.employees.find((e) => e.id === activeEmployeeId);
        return updateLeaveInSnapshot(demoSnapshot, id, patch, {
          isAdmin: !isSelfService,
          actorName: isSelfService
            ? emp?.full_name_th ?? activeEmployeeId
            : demoSnapshot.adminProfile.full_name_th,
          reviewerId: isSelfService ? null : 'emp-02',
        });
      }
      if (isSelfService) {
        return apiRequest<LeaveRequest>(`/api/self/leaves/${id}`, {
          method: 'PATCH',
          headers: empHeader,
          body: JSON.stringify(patch),
        });
      }
      return apiRequest<LeaveRequest>(`/api/leaves/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async createSelfLeave(payload: {
      leave_type: LeaveRequest['leave_type'];
      start_date: string;
      end_date: string;
      reason: string;
    }): Promise<LeaveRequest> {
      if (isDemo) {
        const emp = demoSnapshot.employees.find((e) => e.id === activeEmployeeId);
        return createLeaveInSnapshot(
          demoSnapshot,
          { ...payload, employee_id: activeEmployeeId },
          emp?.full_name_th,
        );
      }
      return apiRequest<LeaveRequest>('/api/self/leaves', {
        method: 'POST',
        headers: empHeader,
        body: JSON.stringify(payload),
      });
    },

    async updateSelfProfile(patch: Partial<Employee>): Promise<Employee> {
      if (isDemo) {
        const emp = demoSnapshot.employees.find((e) => e.id === activeEmployeeId);
        return updateEmployeeInSnapshot(demoSnapshot, activeEmployeeId, patch, emp?.full_name_th);
      }
      return apiRequest<Employee>('/api/self/profile', {
        method: 'PATCH',
        headers: empHeader,
        body: JSON.stringify(patch),
      });
    },

    async createJob(payload: Omit<JobOpening, 'id' | 'created_at'>): Promise<JobOpening> {
      if (isDemo) return createJobInSnapshot(demoSnapshot, payload);
      return apiRequest<JobOpening>('/api/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async updateJob(id: string, patch: Partial<JobOpening>): Promise<JobOpening> {
      if (isDemo) return updateJobInSnapshot(demoSnapshot, id, patch);
      return apiRequest<JobOpening>(`/api/jobs/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async createCandidate(
      payload: Omit<Candidate, 'id' | 'created_at' | 'resume_filename' | 'resume_url' | 'hired_employee_id'>,
    ): Promise<Candidate> {
      if (isDemo) return createCandidateInSnapshot(demoSnapshot, payload);
      return apiRequest<Candidate>('/api/candidates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async updateCandidate(id: string, patch: Partial<Candidate>): Promise<Candidate> {
      if (isDemo) {
        const idx = demoSnapshot.candidates.findIndex((c) => c.id === id);
        if (idx === -1) throw new DomainError('Candidate not found', 404);
        demoSnapshot.candidates[idx] = { ...demoSnapshot.candidates[idx], ...patch, id };
        return demoSnapshot.candidates[idx];
      }
      return apiRequest<Candidate>(`/api/candidates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async moveCandidateStage(id: string, stage: CandidateStage): Promise<Candidate> {
      if (isDemo) return updateCandidateStageInSnapshot(demoSnapshot, id, stage);
      return apiRequest<Candidate>(`/api/candidates/${id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
    },

    async hireCandidate(
      id: string,
      options?: { monthly_salary?: number; start_date?: string },
    ): Promise<{ candidate: Candidate; employee: Employee }> {
      if (isDemo) return hireCandidateInSnapshot(demoSnapshot, id, options);
      return apiRequest<{ candidate: Candidate; employee: Employee }>(`/api/candidates/${id}/hire`, {
        method: 'POST',
        body: JSON.stringify(options ?? {}),
      });
    },

    async addCandidateNote(candidateId: string, content: string): Promise<CandidateNote> {
      if (isDemo) return addCandidateNoteInSnapshot(demoSnapshot, candidateId, content);
      return apiRequest<CandidateNote>(`/api/candidates/${candidateId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
    },

    async uploadCandidateResume(candidateId: string, file: File): Promise<Candidate> {
      if (file.size > 10 * 1024 * 1024) {
        throw new DomainError('ไฟล์ PDF ต้องขนาดไม่เกิน 10 MB / PDF must be <= 10 MB');
      }
      const buffer = await file.arrayBuffer();
      const head = new TextDecoder('ascii').decode(buffer.slice(0, 5));
      if (head !== '%PDF-') {
        throw new DomainError('กรุณาอัปโหลดไฟล์ PDF ที่ถูกต้อง (%PDF-) / Only valid PDF files are accepted');
      }

      if (isDemo) {
        const idx = demoSnapshot.candidates.findIndex((c) => c.id === candidateId);
        if (idx === -1) throw new DomainError('Candidate not found', 404);
        const blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
        demoPdfBlobs.set(candidateId, blobUrl);
        demoSnapshot.candidates[idx] = {
          ...demoSnapshot.candidates[idx],
          resume_filename: file.name,
          resume_url: blobUrl,
        };
        return demoSnapshot.candidates[idx];
      }

      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64 = btoa(binary);
      return apiRequest<Candidate>(`/api/candidates/${candidateId}/resume`, {
        method: 'POST',
        body: JSON.stringify({ filename: file.name, base64 }),
      });
    },

    async upsertInterview(
      payload: Omit<Interview, 'id' | 'created_at'>,
      existingId?: string,
    ): Promise<Interview> {
      if (isDemo) return upsertInterviewInSnapshot(demoSnapshot, payload, existingId);
      if (existingId) {
        return apiRequest<Interview>(`/api/interviews/${existingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest<Interview>('/api/interviews', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async generatePayroll(period: string): Promise<PayrollRecord[]> {
      if (isDemo) return generatePayrollPeriodInSnapshot(demoSnapshot, period);
      return apiRequest<PayrollRecord[]>('/api/payroll/generate', {
        method: 'POST',
        body: JSON.stringify({ period }),
      });
    },

    async updatePayroll(
      id: string,
      patch: Partial<Pick<PayrollRecord, 'base_salary' | 'bonus' | 'allowance' | 'other_deductions' | 'note'>>,
    ): Promise<PayrollRecord> {
      if (isDemo) return updatePayrollRecordInSnapshot(demoSnapshot, id, patch);
      return apiRequest<PayrollRecord>(`/api/payroll/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async markPayrollPaid(id: string): Promise<PayrollRecord> {
      if (isDemo) return markPayrollPaidInSnapshot(demoSnapshot, id);
      return apiRequest<PayrollRecord>(`/api/payroll/${id}/pay`, { method: 'POST' });
    },

    async updateSettings(patch: Partial<WorkspaceSettings>): Promise<WorkspaceSettings> {
      if (isDemo) return updateSettingsInSnapshot(demoSnapshot, patch);
      return apiRequest<WorkspaceSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async updateAdminProfile(patch: Partial<AdminProfile>): Promise<AdminProfile> {
      if (isDemo) return updateAdminProfileInSnapshot(demoSnapshot, patch);
      return apiRequest<AdminProfile>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    },

    async upsertDepartment(payload: Omit<Department, 'id'>, existingId?: string): Promise<Department> {
      if (isDemo) return upsertDepartmentInSnapshot(demoSnapshot, payload, existingId);
      if (existingId) {
        return apiRequest<Department>(`/api/departments/${existingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest<Department>('/api/departments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async deleteDepartment(id: string): Promise<void> {
      if (isDemo) {
        deleteDepartmentInSnapshot(demoSnapshot, id);
        return;
      }
      await apiRequest(`/api/departments/${id}`, { method: 'DELETE' });
    },

    async upsertAccessGrant(
      payload: Omit<AccessGrant, 'id' | 'created_at'>,
      existingId?: string,
    ): Promise<AccessGrant> {
      if (isDemo) return upsertAccessGrantInSnapshot(demoSnapshot, payload, existingId);
      if (existingId) {
        return apiRequest<AccessGrant>(`/api/access-grants/${existingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest<AccessGrant>('/api/access-grants', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    async deleteAccessGrant(id: string): Promise<void> {
      if (isDemo) {
        demoSnapshot.accessGrants = demoSnapshot.accessGrants.filter((g) => g.id !== id);
        return;
      }
      await apiRequest(`/api/access-grants/${id}`, { method: 'DELETE' });
    },

    async downloadExportCsv(
      type: 'employees' | 'leaves' | 'candidates' | 'jobs' | 'payroll',
      snapshot: WorkspaceSnapshot,
      period?: string,
    ): Promise<void> {
      let csvContent = '';
      const filename =
        type === 'payroll' ? `siamnext-payroll-${period || '2026-11'}.csv` : `siamnext-${type}.csv`;

      if (!isDemo) {
        const q = period ? `?period=${encodeURIComponent(period)}` : '';
        const res = await fetch(`/api/export/${type}${q}`);
        if (!res.ok) throw new DomainError('Export failed');
        csvContent = await res.text();
      } else {
        const deptById = new Map(snapshot.departments.map((d) => [d.id, d.name_th]));
        const empById = new Map(snapshot.employees.map((e) => [e.id, e]));
        const jobById = new Map(snapshot.jobs.map((j) => [j.id, j]));
        if (type === 'employees') {
          csvContent = generateCsvContent(
            ['Emp Code', 'ชื่อ-นามสกุล', 'Email', 'แผนก', 'ตำแหน่ง', 'เงินเดือน (THB)', 'สถานะ'],
            snapshot.employees.map((e) => [
              e.emp_code,
              e.full_name_th,
              e.email,
              deptById.get(e.department_id ?? '') ?? 'ผู้บริหาร',
              e.job_title_th,
              e.monthly_salary,
              e.status,
            ]),
          );
        } else if (type === 'leaves') {
          csvContent = generateCsvContent(
            ['ID', 'พนักงาน', 'ประเภท', 'วันเริ่ม', 'วันสิ้นสุด', 'วันทำงาน', 'สถานะ'],
            snapshot.leaves.map((l) => [
              l.id,
              empById.get(l.employee_id)?.full_name_th ?? l.employee_id,
              l.leave_type,
              l.start_date,
              l.end_date,
              l.working_days,
              l.status,
            ]),
          );
        } else if (type === 'candidates') {
          csvContent = generateCsvContent(
            ['ID', 'ผู้สมัคร', 'Email', 'ตำแหน่ง', 'ขั้นตอน', 'ช่องทาง', 'ประสบการณ์', 'คะแนน'],
            snapshot.candidates.map((c) => [
              c.id,
              c.full_name,
              c.email,
              jobById.get(c.job_id)?.title_th ?? c.job_id,
              c.stage,
              c.source,
              c.experience_years,
              c.rating,
            ]),
          );
        } else if (type === 'jobs') {
          csvContent = generateCsvContent(
            ['ID', 'ตำแหน่ง', 'แผนก', 'สถานที่', 'ขั้นต่ำ', 'สูงสุด', 'สถานะ'],
            snapshot.jobs.map((j) => [
              j.id,
              j.title_th,
              deptById.get(j.department_id) ?? j.department_id,
              j.location,
              j.salary_min,
              j.salary_max,
              j.status,
            ]),
          );
        } else {
          const p = period || '2026-11';
          csvContent = generateCsvContent(
            ['งวด', 'รหัส', 'พนักงาน', 'เงินเดือนฐาน', 'โบนัส', 'เบี้ยเลี้ยง', 'ประกันสังคม', 'PVD', 'ภ.ง.ด.1', 'สุทธิ'],
            snapshot.payroll
              .filter((r) => r.period === p)
              .map((r) => [
                r.period,
                empById.get(r.employee_id)?.emp_code ?? r.employee_id,
                empById.get(r.employee_id)?.full_name_th ?? r.employee_id,
                r.base_salary,
                r.bonus,
                r.allowance,
                r.sso_employee,
                r.pvd_employee,
                r.withholding_tax,
                r.net_pay,
              ]),
          );
        }
      }

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
}
