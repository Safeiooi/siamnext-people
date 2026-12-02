import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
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
} from '../shared/domainEngine.ts';
import { get, put } from '@vercel/blob';
import { accessGuard, employeeView, issueTicket } from './access.ts';
import { recordAttendance, setOfficeGeofence } from '../shared/attendance.ts';
import { savePlan } from '../shared/planning.ts';
import { sendReport, sendAttendanceReport } from './report.ts';
import type { CloudDatabase } from './cloudDb.ts';
import type { SqliteWorkspaceDb } from './db.ts';

export interface AppOptions {
  cloud?: boolean;
  uploadsDir?: string;
  staticDir?: string;
}

const MAX_PDF_BYTES = 10 * 1024 * 1024;

export function createApp(db: SqliteWorkspaceDb | CloudDatabase, options: AppOptions = {}) {
  const app = express();
  const uploadsDir = options.uploadsDir ?? path.resolve(process.cwd(), 'data', 'uploads');
  if (!options.cloud) fs.mkdirSync(uploadsDir, { recursive: true });

  app.use(express.json({ limit: '15mb' }));

  if (options.cloud) app.use('/api', accessGuard(process.env.HR_ACCESS_KEY ?? '',async () => db.readSnapshot()));
  const runMutate = <T>(res: Response, fn: () => T, status = 200) => {
    Promise.resolve(fn()).then(result => res.status(status).json(result)).catch(error =>
      res.status(error instanceof DomainError ? error.statusCode : 500).json({error:error instanceof DomainError ? error.message : 'บันทึกข้อมูลไม่สำเร็จ'}));
  };
  app.post('/api/work-plans', (req,res) => runMutate(res,()=>db.mutate(s=>savePlan(s,req.body)),201));
  app.patch('/api/work-plans/:id', (req,res) => runMutate(res,()=>db.mutate(s=>savePlan(s,req.body,req.params.id))));
  app.delete('/api/work-plans/:id',(req,res)=>runMutate(res,()=>db.mutate(s=>{
    if (!s.workPlans.some(p=>p.id===req.params.id)) throw new DomainError('ไม่พบแผนงาน',404);
    s.workPlans=s.workPlans.filter(p=>p.id!==req.params.id);return {ok:true};
  })));
  app.post('/api/reports/attendance/email',async(req,res)=>res.json(await sendAttendanceReport(await db.readSnapshot(),req.body?.filter,req.body?.recipient)));
  app.post('/api/reports/email',async(req,res)=>res.json(await sendReport(await db.readSnapshot(),req.body.month,req.body.recipient)));
  app.post('/api/employee-access',async(req,res)=>{
    if (!options.cloud || !process.env.HR_ACCESS_KEY) throw new DomainError('พร้อมใช้บนระบบจริงหลังเข้าสู่ระบบ',400);
    const emp=(await db.readSnapshot()).employees.find(e=>e.id===req.body.employeeId && e.status==='Active');
    if (!emp) throw new DomainError('ไม่พบพนักงาน',404);
    res.json({code:issueTicket(emp.id,process.env.HR_ACCESS_KEY,24)});
  });

  // Health & Bootstrap
  app.get('/api/health', (_req, res) => {
    res.json({ ok:true, mode:'persistent', engine:'node:sqlite', identity:res.locals.identity ?? 'admin', secured:!!options.cloud });
  });

  app.get('/api/bootstrap', async (_req, res) => {
    const s=await db.readSnapshot(), id=res.locals.identity;
    res.json(id && id!=='admin'?employeeView(s,id):s);
  });

  app.post('/api/reset', (_req, res) => {
    const snapshot = db.resetToSeed();
    res.json(snapshot);
  });

  app.post('/api/notifications/read', (_req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => {
        snap.activity = snap.activity.map((a) => ({ ...a, is_read: true }));
        return { ok: true };
      }),
    );
  });

  // Employees
  app.get('/api/employees', async (_req, res) => {
    res.json((await db.readSnapshot()).employees);
  });

  app.post('/api/employees', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => addEmployeeToSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/employees/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updateEmployeeInSnapshot(snap, req.params.id, req.body)),
    );
  });

  app.delete('/api/employees/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) =>
        updateEmployeeInSnapshot(snap, req.params.id, { status: 'Archived' }),
      ),
    );
  });

  // Departments
  app.get('/api/departments', async (_req, res) => {
    res.json((await db.readSnapshot()).departments);
  });

  app.post('/api/departments', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => upsertDepartmentInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/departments/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => upsertDepartmentInSnapshot(snap, req.body, req.params.id)),
    );
  });

  app.delete('/api/departments/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => {
        deleteDepartmentInSnapshot(snap, req.params.id);
        return { ok: true };
      }),
    );
  });

  // Leaves (HR Admin)
  app.get('/api/leaves', async (_req, res) => {
    res.json((await db.readSnapshot()).leaves);
  });

  app.post('/api/leaves', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => createLeaveInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/leaves/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) =>
        updateLeaveInSnapshot(snap, req.params.id, req.body, {
          isAdmin: true,
          actorName: snap.adminProfile.full_name_th,
          reviewerId: 'emp-02',
        }),
      ),
    );
  });

  // Employee Self-Service Endpoints
  app.post('/api/self/attendance', (req, res) => {
    const employeeId = options.cloud ? res.locals.identity : req.header('x-employee-id');
    if (!employeeId || employeeId === 'admin') {
      throw new DomainError('กรุณาเข้าสู่ระบบด้วยรหัสพนักงาน / Employee sign-in required', 403);
    }
    runMutate(res, () => db.mutate(s => recordAttendance(s, employeeId, req.body?.action, req.body?.requestId, new Date(), req.body?.location)), 201);
  });
  app.patch('/api/self/profile', (req, res) => {
    const empId = String(req.header('x-employee-id') || req.body.employee_id || 'emp-03');
    const allowedPatch = {
      phone: req.body.phone,
      location: req.body.location,
      about_th: req.body.about_th,
      about_en: req.body.about_en,
      bank_name: req.body.bank_name,
      bank_account_masked: req.body.bank_account_masked,
    };
    const cleaned = Object.fromEntries(
      Object.entries(allowedPatch).filter(([, v]) => v !== undefined),
    );
    runMutate(res, () =>
      db.mutate((snap) => {
        const emp = snap.employees.find((e) => e.id === empId);
        return updateEmployeeInSnapshot(snap, empId, cleaned, emp?.full_name_th ?? empId);
      }),
    );
  });

  app.post('/api/self/leaves', (req, res) => {
    const empId = String(req.header('x-employee-id') || req.body.employee_id || 'emp-03');
    runMutate(
      res,
      () =>
        db.mutate((snap) => {
          const emp = snap.employees.find((e) => e.id === empId);
          return createLeaveInSnapshot(
            snap,
            { ...req.body, employee_id: empId },
            emp?.full_name_th ?? empId,
          );
        }),
      201,
    );
  });

  app.patch('/api/self/leaves/:id', (req, res) => {
    const empId = String(req.header('x-employee-id') || req.body.employee_id || 'emp-03');
    runMutate(res, () =>
      db.mutate((snap) => {
        const existing = snap.leaves.find((l) => l.id === req.params.id);
        if (!existing) throw new DomainError('ไม่พบคำขอลา / Leave not found', 404);
        if (existing.employee_id !== empId) {
          throw new DomainError('ไม่มีสิทธิ์แก้ไขคำขอลาของผู้อื่น / Forbidden', 403);
        }
        const emp = snap.employees.find((e) => e.id === empId);
        return updateLeaveInSnapshot(
          snap,
          req.params.id,
          {
            leave_type: req.body.leave_type,
            start_date: req.body.start_date,
            end_date: req.body.end_date,
            reason: req.body.reason,
          },
          { isAdmin: false, actorName: emp?.full_name_th ?? empId },
        );
      }),
    );
  });

  // Jobs
  app.get('/api/jobs', async (_req, res) => {
    res.json((await db.readSnapshot()).jobs);
  });

  app.post('/api/jobs', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => createJobInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/jobs/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updateJobInSnapshot(snap, req.params.id, req.body)),
    );
  });

  // Candidates
  app.get('/api/candidates', async (_req, res) => {
    res.json((await db.readSnapshot()).candidates);
  });

  app.post('/api/candidates', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => createCandidateInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/candidates/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => {
        const idx = snap.candidates.findIndex((c) => c.id === req.params.id);
        if (idx === -1) throw new DomainError('ไม่พบผู้สมัคร / Candidate not found', 404);
        const updated = { ...snap.candidates[idx], ...req.body, id: req.params.id };
        snap.candidates[idx] = updated;
        return updated;
      }),
    );
  });

  app.patch('/api/candidates/:id/stage', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updateCandidateStageInSnapshot(snap, req.params.id, req.body.stage)),
    );
  });

  app.post('/api/candidates/:id/hire', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => hireCandidateInSnapshot(snap, req.params.id, req.body ?? {})),
    );
  });

  app.post('/api/candidates/:id/notes', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => addCandidateNoteInSnapshot(snap, req.params.id, req.body.content)),
      201,
    );
  });

  app.post('/api/candidates/:id/resume', async (req, res) => {
    const { filename, base64 } = req.body as { filename?: string; base64?: string };
    if (!filename || !base64) {
      throw new DomainError('กรุณาแนบไฟล์ PDF / Resume file payload is required');
    }
    const cleanBase64 = base64.includes(',') ? base64.split(',').pop()! : base64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.byteLength > MAX_PDF_BYTES) {
      throw new DomainError('ไฟล์เรซูเม่ต้องมีขนาดไม่เกิน 10 MB / PDF must be <= 10 MB');
    }
    if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new DomainError('รองรับเฉพาะไฟล์ PDF เท่านั้น (%PDF-) / Only valid PDF files are accepted');
    }
    const safeName = `${req.params.id}-${path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    if (!(await db.readSnapshot()).candidates.some(c=>c.id===req.params.id)) throw new DomainError('ไม่พบผู้สมัคร',404);
    let blobPath: string | undefined;
    if (options.cloud) {
      if (buffer.length>3*1024*1024) throw new DomainError('รองรับ PDF สูงสุด 3 MB บน Vercel',413);
      blobPath=(await put('resumes/'+encodeURIComponent(req.params.id)+'.pdf',buffer,{access:'private',addRandomSuffix:true})).pathname;
    } else fs.writeFileSync(path.join(uploadsDir, safeName), buffer);

    runMutate(res, () =>
      db.mutate((snap) => {
        const idx = snap.candidates.findIndex((c) => c.id === req.params.id);
        if (idx === -1) throw new DomainError('ไม่พบผู้สมัคร / Candidate not found', 404);
        const updated = {
          ...snap.candidates[idx],
          resume_filename: filename,
          ...(blobPath ? { resume_blob:blobPath } : {}),
          resume_url: `/api/candidates/${req.params.id}/resume`,
        };
        snap.candidates[idx] = updated;
        return updated;
      }),
    );
  });

  app.get('/api/candidates/:id/resume', async (req, res) => {
    if (options.cloud) {
      const candidate=(await db.readSnapshot()).candidates.find(c=>c.id===req.params.id);
      const asset=candidate?.resume_blob && await get(candidate.resume_blob,{access:'private'});
      if (!asset || !asset.stream) throw new DomainError('ไม่พบไฟล์',404);
      res.type('application/pdf').send(Buffer.from(await new Response(asset.stream).arrayBuffer()));return;
    }
    const files = fs.readdirSync(uploadsDir);
    const match = files.find((f) => f.startsWith(`${req.params.id}-`));
    if (!match) {
      res.status(404).json({ error: 'Resume PDF not uploaded yet' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.sendFile(path.join(uploadsDir, match));
  });

  // Interviews
  app.get('/api/interviews', async (_req, res) => {
    res.json((await db.readSnapshot()).interviews);
  });

  app.post('/api/interviews', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => upsertInterviewInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/interviews/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => upsertInterviewInSnapshot(snap, req.body, req.params.id)),
    );
  });

  // Payroll
  app.post('/api/payroll/generate', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => generatePayrollPeriodInSnapshot(snap, String(req.body.period))),
    );
  });

  app.patch('/api/payroll/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updatePayrollRecordInSnapshot(snap, req.params.id, req.body)),
    );
  });

  app.post('/api/payroll/:id/pay', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => markPayrollPaidInSnapshot(snap, req.params.id)),
    );
  });

  // Settings & Access Grants
  app.patch('/api/settings/office-geofence', (req, res) => {
    runMutate(res, () => db.mutate(s => setOfficeGeofence(s, req.body?.officeGeofence)));
  });

  app.patch('/api/settings', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updateSettingsInSnapshot(snap, req.body)),
    );
  });

  app.patch('/api/profile', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => updateAdminProfileInSnapshot(snap, req.body)),
    );
  });

  app.post('/api/access-grants', (req, res) => {
    runMutate(
      res,
      () => db.mutate((snap) => upsertAccessGrantInSnapshot(snap, req.body)),
      201,
    );
  });

  app.patch('/api/access-grants/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => upsertAccessGrantInSnapshot(snap, req.body, req.params.id)),
    );
  });

  app.delete('/api/access-grants/:id', (req, res) => {
    runMutate(res, () =>
      db.mutate((snap) => {
        snap.accessGrants = snap.accessGrants.filter((g) => g.id !== req.params.id);
        return { ok: true };
      }),
    );
  });

  // CSV Exports (UTF-8 BOM for Thai Excel compatibility)
  app.get('/api/export/:type', async (req, res) => {
    const snap = await db.readSnapshot();
    const deptById = new Map(snap.departments.map((d) => [d.id, d.name_th]));
    const empById = new Map(snap.employees.map((e) => [e.id, e]));
    const jobById = new Map(snap.jobs.map((j) => [j.id, j]));

    let csv = '';
    let filename = 'export.csv';

    switch (req.params.type) {
      case 'employees':
        filename = 'siamnext-employees.csv';
        csv = generateCsvContent(
          ['Emp Code', 'ชื่อ-นามสกุล', 'English Name', 'Email', 'เบอร์โทร', 'แผนก', 'ตำแหน่ง', 'รูปแบบงาน', 'เงินเดือน (THB)', 'สถานะ'],
          snap.employees.map((e) => [
            e.emp_code,
            e.full_name_th,
            e.full_name_en,
            e.email,
            e.phone,
            deptById.get(e.department_id ?? '') ?? 'ผู้บริหาร',
            e.job_title_th,
            e.contract_type,
            e.monthly_salary,
            e.status,
          ]),
        );
        break;
      case 'leaves':
        filename = 'siamnext-leaves.csv';
        csv = generateCsvContent(
          ['ID', 'พนักงาน', 'ประเภทการลา', 'วันเริ่ม', 'วันสิ้นสุด', 'วันทำงาน', 'เหตุผล', 'สถานะ'],
          snap.leaves.map((l) => [
            l.id,
            empById.get(l.employee_id)?.full_name_th ?? l.employee_id,
            l.leave_type,
            l.start_date,
            l.end_date,
            l.working_days,
            l.reason,
            l.status,
          ]),
        );
        break;
      case 'candidates':
        filename = 'siamnext-candidates.csv';
        csv = generateCsvContent(
          ['ID', 'ชื่อผู้สมัคร', 'Email', 'ตำแหน่ง', 'ขั้นตอน', 'ช่องทาง', 'ประสบการณ์ (ปี)', 'คะแนน'],
          snap.candidates.map((c) => [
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
        break;
      case 'jobs':
        filename = 'siamnext-jobs.csv';
        csv = generateCsvContent(
          ['ID', 'ตำแหน่ง', 'แผนก', 'รูปแบบ', 'สถานที่', 'เงินเดือนต่ำสุด', 'เงินเดือนสูงสุด', 'สถานะ'],
          snap.jobs.map((j) => [
            j.id,
            j.title_th,
            deptById.get(j.department_id) ?? j.department_id,
            j.employment_type,
            j.location,
            j.salary_min,
            j.salary_max,
            j.status,
          ]),
        );
        break;
      case 'payroll': {
        const period = String(req.query.period || '2026-11');
        filename = `siamnext-payroll-${period}.csv`;
        const rows = snap.payroll.filter((p) => p.period === period);
        csv = generateCsvContent(
          ['งวด', 'รหัสพนักงาน', 'ชื่อ-นามสกุล', 'เงินเดือนฐาน', 'โบนัส', 'เบี้ยเลี้ยง', 'ประกันสังคม', 'PVD', 'ภาษี ภ.ง.ด.1', 'หักอื่นๆ', 'สุทธิ (THB)', 'สถานะ'],
          rows.map((p) => {
            const emp = empById.get(p.employee_id);
            return [
              p.period,
              emp?.emp_code ?? p.employee_id,
              emp?.full_name_th ?? p.employee_id,
              p.base_salary,
              p.bonus,
              p.allowance,
              p.sso_employee,
              p.pvd_employee,
              p.withholding_tax,
              p.other_deductions,
              p.net_pay,
              p.status,
            ];
          }),
        );
        break;
      }
      default:
        throw new DomainError('Unsupported export type', 400);
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  });

  // Serve built frontend if available
  const staticDir = options.staticDir ?? path.resolve(process.cwd(), 'dist');
  if (!options.cloud && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    res.status(500).json({ error: options.cloud ? 'เกิดข้อผิดพลาดในระบบ' : msg });
  });

  return app;
}
