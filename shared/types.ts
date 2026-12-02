export type WorkspaceMode = 'persistent' | 'demo';
export type Language = 'th' | 'en';
export type UserRole = 'admin' | 'employee';
export type DateEra = 'BE' | 'AD';
export type CurrencyCode = 'THB' | 'USD';

export type ContractType =
  | 'Onsite - Fulltime'
  | 'Hybrid - Fulltime'
  | 'Remote - Fulltime'
  | 'Onsite - Parttime'
  | 'Contract';

export type EmployeeStatus = 'Active' | 'Archived';

export type LeaveType =
  | 'Annual Leave'
  | 'Sick Leave'
  | 'Personal Leave'
  | 'Maternity Leave'
  | 'Ordination Leave'
  | 'Unpaid Leave';

export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';

export type CandidateStage =
  | 'Applied'
  | 'Screening'
  | 'Interview'
  | 'Offer'
  | 'Hired'
  | 'Rejected';

export type CandidateSource =
  | 'Website'
  | 'Referral'
  | 'JobsDB'
  | 'LinkedIn'
  | 'Job board'
  | 'Community'
  | 'Other';

export type EmploymentType = 'Fulltime' | 'Parttime' | 'Contract' | 'Internship';
export type JobStatus = 'Open' | 'Paused' | 'Closed';
export type InterviewStatus = 'Scheduled' | 'Completed' | 'Cancelled';
export type PayrollStatus = 'Draft' | 'Paid';
export type VerificationStatus = 'Authorized' | 'Pending' | 'Disabled';

export interface Department {
  id: string;
  name_th: string;
  name_en: string;
  short_label: string;
  color: string;
}

export interface Employee {
  id: string;
  emp_code: string;
  full_name_th: string;
  full_name_en: string;
  nickname_th: string;
  email: string;
  phone: string;
  location: string;
  department_id: string | null;
  job_title_th: string;
  job_title_en: string;
  contract_type: ContractType;
  reports_to: string | null;
  start_date: string;
  monthly_salary: number;
  pvd_rate: number;
  extra_tax_allowance: number;
  bank_name: string;
  bank_account_masked: string;
  attendance_minutes: number;
  status: EmployeeStatus;
  avatar_color: string;
  about_th: string;
  about_en: string;
  leave_quota_annual: number;
  leave_quota_sick: number;
  leave_quota_personal: number;
}

export interface ThaiHoliday {
  date: string;
  name_th: string;
  name_en: string;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  calendar_days: number;
  working_days: number;
  reason: string;
  status: LeaveStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface JobOpening {
  id: string;
  title_th: string;
  title_en: string;
  department_id: string;
  employment_type: EmploymentType;
  location: string;
  status: JobStatus;
  salary_min: number;
  salary_max: number;
  description_th: string;
  description_en: string;
  created_at: string;
}

export interface Candidate {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  job_id: string;
  stage: CandidateStage;
  source: CandidateSource;
  experience_years: number;
  rating: number;
  avatar_color: string;
  resume_blob?: string;
  resume_filename: string | null;
  resume_url: string | null;
  hired_employee_id: string | null;
  created_at: string;
}

export interface CandidateNote {
  id: string;
  candidate_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export interface Interview {
  id: string;
  title: string;
  candidate_id: string;
  interviewer_id: string;
  scheduled_at: string;
  duration_minutes: number;
  location: string;
  status: InterviewStatus;
  notes: string;
  created_at: string;
}

export interface PayrollRecord {
  id: string;
  period: string;
  employee_id: string;
  base_salary: number;
  bonus: number;
  allowance: number;
  sso_employee: number;
  sso_employer: number;
  pvd_employee: number;
  pvd_employer: number;
  withholding_tax: number;
  other_deductions: number;
  gross_pay: number;
  total_deductions: number;
  net_pay: number;
  status: PayrollStatus;
  paid_at: string | null;
  note: string;
}

export interface WorkspaceSettings {
  officeGeofence: import('./attendance.ts').OfficeGeofence | null;
  company_name_th: string;
  company_name_en: string;
  tax_id: string;
  branch_name: string;
  location: string;
  currency: CurrencyCode;
  date_era: DateEra;
  sso_rate: number;
  sso_wage_cap: number;
  pvd_default_rate: number;
  default_annual_leave: number;
  default_sick_leave: number;
  default_personal_leave: number;
}

export interface AdminProfile {
  full_name_th: string;
  full_name_en: string;
  title_th: string;
  title_en: string;
  email: string;
  avatar_color: string;
}

export interface AccessGrant {
  id: string;
  contact: string;
  role: UserRole;
  employee_id: string | null;
  account_label: string;
  verification_status: VerificationStatus;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_name: string;
  action_th: string;
  action_en: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
  is_read: boolean;
}

export interface WorkspaceSnapshot {
  attendance: import('./attendance.ts').AttendanceEvent[];
  workPlans: import('./planning.ts').WorkPlan[];
  settings: WorkspaceSettings;
  adminProfile: AdminProfile;
  departments: Department[];
  employees: Employee[];
  holidays: ThaiHoliday[];
  leaves: LeaveRequest[];
  jobs: JobOpening[];
  candidates: Candidate[];
  candidateNotes: CandidateNote[];
  interviews: Interview[];
  payroll: PayrollRecord[];
  accessGrants: AccessGrant[];
  activity: ActivityLog[];
}
