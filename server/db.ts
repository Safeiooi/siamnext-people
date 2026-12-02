import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createSeedSnapshot } from '../shared/seedData.ts';
import type {
  AccessGrant,
  ActivityLog,
  AdminProfile,
  Candidate,
  CandidateNote,
  Department,
  Employee,
  Interview,
  JobOpening,
  LeaveRequest,
  PayrollRecord,
  ThaiHoliday,
  WorkspaceSettings,
  WorkspaceSnapshot,
} from '../shared/types.ts';

export class SqliteWorkspaceDb {
  private db: DatabaseSync;
  readonly dbPath: string;

  constructor(dbPath = path.resolve(process.cwd(), 'data', 'siamnext.db'), privateCloud = false) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
    this.seedIfEmpty(privateCloud);
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = OFF;

      CREATE TABLE IF NOT EXISTS workspace_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attendance_events (
        id TEXT NOT NULL,
        employee_id TEXT NOT NULL,
        action TEXT NOT NULL,
        at TEXT NOT NULL,
        UNIQUE(employee_id, id)
      );

      CREATE TABLE IF NOT EXISTS check_in_locations (
        employee_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        location_json TEXT NOT NULL,
        PRIMARY KEY (employee_id, event_id)
      );

      CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        name_th TEXT NOT NULL,
        name_en TEXT NOT NULL,
        short_label TEXT NOT NULL,
        color TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS employees (
        id TEXT PRIMARY KEY,
        emp_code TEXT NOT NULL,
        full_name_th TEXT NOT NULL,
        full_name_en TEXT NOT NULL,
        nickname_th TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        location TEXT NOT NULL,
        department_id TEXT,
        job_title_th TEXT NOT NULL,
        job_title_en TEXT NOT NULL,
        contract_type TEXT NOT NULL,
        reports_to TEXT,
        start_date TEXT NOT NULL,
        monthly_salary INTEGER NOT NULL,
        pvd_rate REAL NOT NULL,
        extra_tax_allowance INTEGER NOT NULL,
        bank_name TEXT NOT NULL,
        bank_account_masked TEXT NOT NULL,
        attendance_minutes INTEGER NOT NULL,
        status TEXT NOT NULL,
        avatar_color TEXT NOT NULL,
        about_th TEXT NOT NULL,
        about_en TEXT NOT NULL,
        leave_quota_annual INTEGER NOT NULL,
        leave_quota_sick INTEGER NOT NULL,
        leave_quota_personal INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS holidays (
        date TEXT PRIMARY KEY,
        name_th TEXT NOT NULL,
        name_en TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS leaves (
        id TEXT PRIMARY KEY,
        employee_id TEXT NOT NULL,
        leave_type TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        calendar_days INTEGER NOT NULL,
        working_days INTEGER NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL,
        reviewed_by TEXT,
        reviewed_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        title_th TEXT NOT NULL,
        title_en TEXT NOT NULL,
        department_id TEXT NOT NULL,
        employment_type TEXT NOT NULL,
        location TEXT NOT NULL,
        status TEXT NOT NULL,
        salary_min INTEGER NOT NULL,
        salary_max INTEGER NOT NULL,
        description_th TEXT NOT NULL,
        description_en TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS candidates (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        location TEXT NOT NULL,
        job_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        source TEXT NOT NULL,
        experience_years INTEGER NOT NULL,
        rating INTEGER NOT NULL,
        avatar_color TEXT NOT NULL,
        resume_filename TEXT,
        resume_url TEXT,
        hired_employee_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS candidate_notes (
        id TEXT PRIMARY KEY,
        candidate_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS interviews (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        candidate_id TEXT NOT NULL,
        interviewer_id TEXT NOT NULL,
        scheduled_at TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        location TEXT NOT NULL,
        status TEXT NOT NULL,
        notes TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payroll (
        id TEXT PRIMARY KEY,
        period TEXT NOT NULL,
        employee_id TEXT NOT NULL,
        base_salary INTEGER NOT NULL,
        bonus INTEGER NOT NULL,
        allowance INTEGER NOT NULL,
        sso_employee INTEGER NOT NULL,
        sso_employer INTEGER NOT NULL,
        pvd_employee INTEGER NOT NULL,
        pvd_employer INTEGER NOT NULL,
        withholding_tax INTEGER NOT NULL,
        other_deductions INTEGER NOT NULL,
        gross_pay INTEGER NOT NULL,
        total_deductions INTEGER NOT NULL,
        net_pay INTEGER NOT NULL,
        status TEXT NOT NULL,
        paid_at TEXT,
        note TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS access_grants (
        id TEXT PRIMARY KEY,
        contact TEXT NOT NULL,
        role TEXT NOT NULL,
        employee_id TEXT,
        account_label TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        actor_name TEXT NOT NULL,
        action_th TEXT NOT NULL,
        action_en TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        is_read INTEGER NOT NULL
      );
    `);
  }

  private seedIfEmpty(privateCloud: boolean): void {
    const row = this.db.prepare("SELECT COUNT(*) AS cnt FROM workspace_kv WHERE key = 'settings'").get() as { cnt: number };
    if (row.cnt === 0) {
      const seed = createSeedSnapshot();
      if (privateCloud) {
        Object.assign(seed.settings,{tax_id:'',branch_name:'',location:''});
        Object.assign(seed.adminProfile,{full_name_th:'ฝ่ายบุคคล',full_name_en:'Human Resources',email:process.env.HR_REPORT_OWNER ?? ''});
        Object.assign(seed, { employees:[], payroll:[], candidates:[], candidateNotes:[], leaves:[],
          interviews:[], jobs:[], activity:[], accessGrants:[], departments:[] });
      }
      this.writeSnapshot(seed);
    }
  }

  resetToSeed(): WorkspaceSnapshot {
    const seed = createSeedSnapshot();
    this.writeSnapshot(seed);
    return seed;
  }

  readSnapshot(): WorkspaceSnapshot {
    const settingsRow = this.db
      .prepare("SELECT value FROM workspace_kv WHERE key = 'settings'")
      .get() as { value: string } | undefined;
    const profileRow = this.db
      .prepare("SELECT value FROM workspace_kv WHERE key = 'adminProfile'")
      .get() as { value: string } | undefined;

    const seed = createSeedSnapshot();
    const settings: WorkspaceSettings = settingsRow
      ? { ...seed.settings, ...JSON.parse(settingsRow.value) }
      : seed.settings;
    const adminProfile: AdminProfile = profileRow
      ? JSON.parse(profileRow.value)
      : seed.adminProfile;

    const departments = this.db.prepare('SELECT * FROM departments').all() as unknown as Department[];
    const employees = this.db
      .prepare('SELECT * FROM employees ORDER BY emp_code ASC')
      .all() as unknown as Employee[];
    const holidays = this.db
      .prepare('SELECT * FROM holidays ORDER BY date ASC')
      .all() as unknown as ThaiHoliday[];
    const leaves = this.db
      .prepare('SELECT * FROM leaves ORDER BY created_at DESC')
      .all() as unknown as LeaveRequest[];
    const jobs = this.db
      .prepare('SELECT * FROM jobs ORDER BY created_at DESC')
      .all() as unknown as JobOpening[];
    const candidates = this.db
      .prepare('SELECT * FROM candidates ORDER BY created_at DESC')
      .all() as unknown as Candidate[];
    const resumeFiles: Record<string,string> = JSON.parse(String(this.db.prepare("SELECT value FROM workspace_kv WHERE key='resumeFiles'").get()?.value ?? '{}'));
    const candidateNotes = this.db
      .prepare('SELECT * FROM candidate_notes ORDER BY created_at DESC')
      .all() as unknown as CandidateNote[];
    const interviews = this.db
      .prepare('SELECT * FROM interviews ORDER BY scheduled_at ASC')
      .all() as unknown as Interview[];
    const payroll = this.db
      .prepare('SELECT * FROM payroll ORDER BY period DESC, employee_id ASC')
      .all() as unknown as PayrollRecord[];
    const accessGrants = this.db
      .prepare('SELECT * FROM access_grants ORDER BY created_at DESC')
      .all() as unknown as AccessGrant[];
    const activityRows = this.db
      .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 50')
      .all() as Array<Omit<ActivityLog, 'is_read'> & { is_read: number }>;

    const attendanceRows = this.db.prepare(`
      SELECT e.id, e.employee_id, e.action, e.at, l.location_json
      FROM attendance_events e LEFT JOIN check_in_locations l
        ON l.event_id = e.id AND l.employee_id = e.employee_id
      ORDER BY e.rowid
    `).all() as unknown as (WorkspaceSnapshot['attendance'][number] & {location_json: string | null})[];

    return {
      attendance: attendanceRows.map(({location_json, ...event}) =>
        location_json ? {...event, location: JSON.parse(location_json)} : event
      ),
      workPlans: JSON.parse(String(this.db.prepare("SELECT value FROM workspace_kv WHERE key='workPlans'").get()?.value ?? '[]')),
      settings,
      adminProfile,
      departments,
      employees,
      holidays,
      leaves,
      jobs,
      candidates: candidates.map(c=>({...c, resume_blob:resumeFiles[c.id]})),
      candidateNotes,
      interviews,
      payroll,
      accessGrants,
      activity: activityRows.map((a) => ({ ...a, is_read: Boolean(a.is_read) })),
    };
  }

  writeSnapshot(snapshot: WorkspaceSnapshot): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare('INSERT OR REPLACE INTO workspace_kv (key, value) VALUES (?, ?)')
        .run('settings', JSON.stringify(snapshot.settings));
      this.db
        .prepare('INSERT OR REPLACE INTO workspace_kv (key, value) VALUES (?, ?)')
        .run('adminProfile', JSON.stringify(snapshot.adminProfile));

      this.db.prepare('INSERT OR REPLACE INTO workspace_kv (key, value) VALUES (?, ?)').run('workPlans', JSON.stringify(snapshot.workPlans ?? []));
      this.db.prepare('INSERT OR REPLACE INTO workspace_kv (key, value) VALUES (?, ?)').run('resumeFiles',JSON.stringify(Object.fromEntries(snapshot.candidates.filter(c=>c.resume_blob).map(c=>[c.id,c.resume_blob]))));
      const tables = [
        'check_in_locations',
        'attendance_events',
        'departments',
        'employees',
        'holidays',
        'leaves',
        'jobs',
        'candidates',
        'candidate_notes',
        'interviews',
        'payroll',
        'access_grants',
        'activity_logs',
      ];
      for (const t of tables) {
        this.db.exec(`DELETE FROM ${t}`);
      }

      const insertEvent = this.db.prepare('INSERT INTO attendance_events (id, employee_id, action, at) VALUES (?, ?, ?, ?)');
      const insertLocation = this.db.prepare('INSERT INTO check_in_locations (employee_id, event_id, location_json) VALUES (?, ?, ?)');
      for (const event of snapshot.attendance) {
        insertEvent.run(event.id, event.employee_id, event.action, event.at);
        if (event.location) insertLocation.run(event.employee_id, event.id, JSON.stringify(event.location));
      }

      const insertDept = this.db.prepare(
        'INSERT INTO departments (id, name_th, name_en, short_label, color) VALUES (?, ?, ?, ?, ?)',
      );
      for (const d of snapshot.departments) {
        insertDept.run(d.id, d.name_th, d.name_en, d.short_label, d.color);
      }

      const insertEmp = this.db.prepare(`
        INSERT INTO employees (
          id, emp_code, full_name_th, full_name_en, nickname_th, email, phone, location,
          department_id, job_title_th, job_title_en, contract_type, reports_to, start_date,
          monthly_salary, pvd_rate, extra_tax_allowance, bank_name, bank_account_masked,
          attendance_minutes, status, avatar_color, about_th, about_en,
          leave_quota_annual, leave_quota_sick, leave_quota_personal
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const e of snapshot.employees) {
        insertEmp.run(
          e.id,
          e.emp_code,
          e.full_name_th,
          e.full_name_en,
          e.nickname_th,
          e.email,
          e.phone,
          e.location,
          e.department_id,
          e.job_title_th,
          e.job_title_en,
          e.contract_type,
          e.reports_to,
          e.start_date,
          e.monthly_salary,
          e.pvd_rate,
          e.extra_tax_allowance,
          e.bank_name,
          e.bank_account_masked,
          e.attendance_minutes,
          e.status,
          e.avatar_color,
          e.about_th,
          e.about_en,
          e.leave_quota_annual,
          e.leave_quota_sick,
          e.leave_quota_personal,
        );
      }

      const insertHol = this.db.prepare(
        'INSERT INTO holidays (date, name_th, name_en) VALUES (?, ?, ?)',
      );
      for (const h of snapshot.holidays) {
        insertHol.run(h.date, h.name_th, h.name_en);
      }

      const insertLeave = this.db.prepare(`
        INSERT INTO leaves (
          id, employee_id, leave_type, start_date, end_date, calendar_days, working_days,
          reason, status, reviewed_by, reviewed_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const l of snapshot.leaves) {
        insertLeave.run(
          l.id,
          l.employee_id,
          l.leave_type,
          l.start_date,
          l.end_date,
          l.calendar_days,
          l.working_days,
          l.reason,
          l.status,
          l.reviewed_by,
          l.reviewed_at,
          l.created_at,
        );
      }

      const insertJob = this.db.prepare(`
        INSERT INTO jobs (
          id, title_th, title_en, department_id, employment_type, location,
          status, salary_min, salary_max, description_th, description_en, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const j of snapshot.jobs) {
        insertJob.run(
          j.id,
          j.title_th,
          j.title_en,
          j.department_id,
          j.employment_type,
          j.location,
          j.status,
          j.salary_min,
          j.salary_max,
          j.description_th,
          j.description_en,
          j.created_at,
        );
      }

      const insertCand = this.db.prepare(`
        INSERT INTO candidates (
          id, full_name, email, phone, location, job_id, stage, source,
          experience_years, rating, avatar_color, resume_filename, resume_url,
          hired_employee_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of snapshot.candidates) {
        insertCand.run(
          c.id,
          c.full_name,
          c.email,
          c.phone,
          c.location,
          c.job_id,
          c.stage,
          c.source,
          c.experience_years,
          c.rating,
          c.avatar_color,
          c.resume_filename,
          c.resume_url,
          c.hired_employee_id,
          c.created_at,
        );
      }

      const insertNote = this.db.prepare(
        'INSERT INTO candidate_notes (id, candidate_id, author_name, content, created_at) VALUES (?, ?, ?, ?, ?)',
      );
      for (const n of snapshot.candidateNotes) {
        insertNote.run(n.id, n.candidate_id, n.author_name, n.content, n.created_at);
      }

      const insertIv = this.db.prepare(`
        INSERT INTO interviews (
          id, title, candidate_id, interviewer_id, scheduled_at,
          duration_minutes, location, status, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const iv of snapshot.interviews) {
        insertIv.run(
          iv.id,
          iv.title,
          iv.candidate_id,
          iv.interviewer_id,
          iv.scheduled_at,
          iv.duration_minutes,
          iv.location,
          iv.status,
          iv.notes,
          iv.created_at,
        );
      }

      const insertPay = this.db.prepare(`
        INSERT INTO payroll (
          id, period, employee_id, base_salary, bonus, allowance,
          sso_employee, sso_employer, pvd_employee, pvd_employer,
          withholding_tax, other_deductions, gross_pay, total_deductions,
          net_pay, status, paid_at, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of snapshot.payroll) {
        insertPay.run(
          p.id,
          p.period,
          p.employee_id,
          p.base_salary,
          p.bonus,
          p.allowance,
          p.sso_employee,
          p.sso_employer,
          p.pvd_employee,
          p.pvd_employer,
          p.withholding_tax,
          p.other_deductions,
          p.gross_pay,
          p.total_deductions,
          p.net_pay,
          p.status,
          p.paid_at,
          p.note,
        );
      }

      const insertGrant = this.db.prepare(`
        INSERT INTO access_grants (
          id, contact, role, employee_id, account_label, verification_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const g of snapshot.accessGrants) {
        insertGrant.run(
          g.id,
          g.contact,
          g.role,
          g.employee_id,
          g.account_label,
          g.verification_status,
          g.created_at,
        );
      }

      const insertAct = this.db.prepare(`
        INSERT INTO activity_logs (
          id, actor_name, action_th, action_en, entity_type, entity_id, created_at, is_read
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const a of snapshot.activity) {
        insertAct.run(
          a.id,
          a.actor_name,
          a.action_th,
          a.action_en,
          a.entity_type,
          a.entity_id,
          a.created_at,
          a.is_read ? 1 : 0,
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  mutate<T>(fn: (snapshot: WorkspaceSnapshot) => T): T {
    const snap = this.readSnapshot();
    const result = fn(snap);
    this.writeSnapshot(snap);
    return result;
  }

  close(): void {
    this.db.close();
  }
}
