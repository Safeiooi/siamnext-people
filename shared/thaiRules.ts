import type {
  CurrencyCode,
  DateEra,
  Employee,
  Language,
  LeaveRequest,
  LeaveType,
  PayrollRecord,
  ThaiHoliday,
  WorkspaceSettings,
} from './types.ts';

/**
 * 2026 (พ.ศ. 2569) Thailand Social Security & PND.1 Personal Income Tax rules.
 * Effective 1 Jan 2026: SSO Phase 1 wage cap is 17,500 THB -> max 875 THB/mo at 5%.
 */
export interface PayrollCalculationInput {
  base_salary: number;
  bonus: number;
  allowance: number;
  other_deductions: number;
  pvd_rate: number;
  extra_tax_allowance: number;
  sso_rate: number;
  sso_wage_cap: number;
}

export interface PayrollCalculationOutput {
  sso_employee: number;
  sso_employer: number;
  pvd_employee: number;
  pvd_employer: number;
  withholding_tax: number;
  gross_pay: number;
  total_deductions: number;
  net_pay: number;
  annual_taxable_income: number;
}

const THAI_PIT_BRACKETS: ReadonlyArray<{ limit: number; rate: number }> = [
  { limit: 150_000, rate: 0 },
  { limit: 300_000, rate: 0.05 },
  { limit: 500_000, rate: 0.1 },
  { limit: 750_000, rate: 0.15 },
  { limit: 1_000_000, rate: 0.2 },
  { limit: 2_000_000, rate: 0.25 },
  { limit: 5_000_000, rate: 0.3 },
  { limit: Infinity, rate: 0.35 },
];

/** Compute progressive Thai annual personal income tax (ภ.ง.ด.91/ภ.ง.ด.1). */
export function computeAnnualThaiPIT(netTaxableIncome: number): number {
  if (netTaxableIncome <= 0) return 0;
  let remaining = netTaxableIncome;
  let prevLimit = 0;
  let tax = 0;

  for (const bracket of THAI_PIT_BRACKETS) {
    const bandWidth = bracket.limit === Infinity ? remaining : bracket.limit - prevLimit;
    const taxableInBand = Math.min(remaining, bandWidth);
    if (taxableInBand <= 0) break;
    tax += taxableInBand * bracket.rate;
    remaining -= taxableInBand;
    prevLimit = bracket.limit;
    if (remaining <= 0) break;
  }

  return Math.round(tax);
}

/** Calculate monthly Thai payroll breakdown (SSO, PVD, PND.1 WHT, Gross, Net). */
export function calculateThaiPayroll(input: PayrollCalculationInput): PayrollCalculationOutput {
  const base = Math.max(0, Math.round(input.base_salary));
  const bonus = Math.max(0, Math.round(input.bonus));
  const allowance = Math.max(0, Math.round(input.allowance));
  const otherDeductions = Math.max(0, Math.round(input.other_deductions));

  const ssoBase = Math.min(base, Math.max(0, input.sso_wage_cap));
  const ssoEmployee = base >= 1650 ? Math.round(ssoBase * input.sso_rate) : 0;
  const ssoEmployer = ssoEmployee;

  const pvdRate = Math.max(0, Math.min(0.15, input.pvd_rate));
  const pvdEmployee = Math.round(base * pvdRate);
  const pvdEmployer = pvdEmployee;

  // Annualize regular monthly income; treat current-month bonus conservatively as one-off or annualized base + bonus
  const annualGross = base * 12 + allowance * 12 + bonus;
  const expenseDeduction = Math.min(annualGross * 0.5, 100_000);
  const personalAllowance = 60_000;
  const annualSso = ssoEmployee * 12;
  const annualPvd = Math.min(pvdEmployee * 12, 500_000);
  const extraAllowance = Math.max(0, Math.round(input.extra_tax_allowance));

  const annualTaxableIncome = Math.max(
    0,
    annualGross - expenseDeduction - personalAllowance - annualSso - annualPvd - extraAllowance,
  );
  const annualTax = computeAnnualThaiPIT(annualTaxableIncome);

  // Regular monthly PND.1 withholding + incremental tax if bonus was added
  const regularGrossAnnual = base * 12 + allowance * 12;
  const regularExpense = Math.min(regularGrossAnnual * 0.5, 100_000);
  const regularTaxable = Math.max(
    0,
    regularGrossAnnual - regularExpense - personalAllowance - annualSso - annualPvd - extraAllowance,
  );
  const regularAnnualTax = computeAnnualThaiPIT(regularTaxable);
  const bonusTaxDelta = Math.max(0, annualTax - regularAnnualTax);
  const withholdingTax = Math.round(regularAnnualTax / 12) + bonusTaxDelta;

  const grossPay = base + bonus + allowance;
  const statutoryAndOther = ssoEmployee + pvdEmployee + withholdingTax + otherDeductions;
  const totalDeductions = Math.min(grossPay, statutoryAndOther);
  const netPay = Math.max(0, grossPay - totalDeductions);

  return {
    sso_employee: ssoEmployee,
    sso_employer: ssoEmployer,
    pvd_employee: pvdEmployee,
    pvd_employer: pvdEmployer,
    withholding_tax: withholdingTax,
    gross_pay: grossPay,
    total_deductions: totalDeductions,
    net_pay: netPay,
    annual_taxable_income: annualTaxableIncome,
  };
}

/** Build a PayrollRecord for an employee & pay period from workspace settings. */
export function buildPayrollRecord(
  id: string,
  period: string,
  employee: Employee,
  settings: WorkspaceSettings,
  overrides: {
    bonus?: number;
    allowance?: number;
    other_deductions?: number;
    status?: 'Draft' | 'Paid';
    paid_at?: string | null;
    note?: string;
  } = {},
): PayrollRecord {
  const bonus = overrides.bonus ?? 0;
  const allowance = overrides.allowance ?? 0;
  const otherDeductions = overrides.other_deductions ?? 0;

  const calc = calculateThaiPayroll({
    base_salary: employee.monthly_salary,
    bonus,
    allowance,
    other_deductions: otherDeductions,
    pvd_rate: employee.pvd_rate,
    extra_tax_allowance: employee.extra_tax_allowance,
    sso_rate: settings.sso_rate,
    sso_wage_cap: settings.sso_wage_cap,
  });

  return {
    id,
    period,
    employee_id: employee.id,
    base_salary: employee.monthly_salary,
    bonus,
    allowance,
    sso_employee: calc.sso_employee,
    sso_employer: calc.sso_employer,
    pvd_employee: calc.pvd_employee,
    pvd_employer: calc.pvd_employer,
    withholding_tax: calc.withholding_tax,
    other_deductions: otherDeductions,
    gross_pay: calc.gross_pay,
    total_deductions: calc.total_deductions,
    net_pay: calc.net_pay,
    status: overrides.status ?? 'Draft',
    paid_at: overrides.paid_at ?? null,
    note: overrides.note ?? '',
  };
}

/** Compute inclusive calendar days & working days (excluding weekends and Thai holidays). */
export function calculateLeaveDays(
  startDate: string,
  endDate: string,
  holidays: ReadonlyArray<ThaiHoliday>,
): { calendar_days: number; working_days: number } {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
      Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start ||
      start.toISOString().slice(0,10) !== startDate || end.toISOString().slice(0,10) !== endDate) {
    return { calendar_days: 0, working_days: 0 };
  }

  const holidaySet = new Set(holidays.map((h) => h.date));
  let calendarDays = 0;
  let workingDays = 0;

  const cursor = new Date(start);
  while (cursor <= end && calendarDays < 400) {
    calendarDays += 1;
    const dayOfWeek = cursor.getUTCDay();
    const iso = cursor.toISOString().slice(0, 10);
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidaySet.has(iso)) {
      workingDays += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { calendar_days: calendarDays, working_days: workingDays };
}

/** Check if two date ranges [s1, e1] and [s2, e2] overlap inclusively. */
export function dateRangesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
  return s1 <= e2 && s2 <= e1;
}

/** Compute leave balance summary for a single employee across approved & pending requests. */
export function getEmployeeLeaveSummary(
  employee: Employee,
  leaves: ReadonlyArray<LeaveRequest>,
  year = Number(new Intl.DateTimeFormat('en', {year: 'numeric', timeZone: 'Asia/Bangkok'}).format(new Date())),
  holidays: readonly ThaiHoliday[] = [],
): Record<
  'Annual Leave' | 'Sick Leave' | 'Personal Leave',
  { quota: number; used: number; pending: number; remaining: number }
> {
  const first = year+'-01-01', last = year+'-12-31';
  const empLeaves = leaves.filter(l => l.employee_id === employee.id && dateRangesOverlap(l.start_date, l.end_date, first, last));
  const daysInYear = (l: LeaveRequest) => {
    if (l.start_date >= first && l.end_date <= last) return l.working_days;
    return calculateLeaveDays(l.start_date < first ? first : l.start_date, l.end_date > last ? last : l.end_date, holidays).working_days;
  };
  const sumBy = (type: LeaveType, status: 'Approved' | 'Pending') =>
    empLeaves
      .filter((l) => l.leave_type === type && l.status === status)
      .reduce((acc, l) => acc + daysInYear(l), 0);

  const annualUsed = sumBy('Annual Leave', 'Approved');
  const annualPending = sumBy('Annual Leave', 'Pending');
  const sickUsed = sumBy('Sick Leave', 'Approved');
  const sickPending = sumBy('Sick Leave', 'Pending');
  const personalUsed = sumBy('Personal Leave', 'Approved');
  const personalPending = sumBy('Personal Leave', 'Pending');

  return {
    'Annual Leave': {
      quota: employee.leave_quota_annual,
      used: annualUsed,
      pending: annualPending,
      remaining: Math.max(0, employee.leave_quota_annual - annualUsed - annualPending),
    },
    'Sick Leave': {
      quota: employee.leave_quota_sick,
      used: sickUsed,
      pending: sickPending,
      remaining: Math.max(0, employee.leave_quota_sick - sickUsed - sickPending),
    },
    'Personal Leave': {
      quota: employee.leave_quota_personal,
      used: personalUsed,
      pending: personalPending,
      remaining: Math.max(0, employee.leave_quota_personal - personalUsed - personalPending),
    },
  };
}

/** Detect reporting cycle if setting employee.reports_to = newManagerId. */
export function wouldCreateReportingCycle(
  employeeId: string,
  newManagerId: string | null,
  employees: ReadonlyArray<Employee>,
): boolean {
  if (!newManagerId) return false;
  if (newManagerId === employeeId) return true;

  const byId = new Map(employees.map((e) => [e.id, e]));
  let current: string | null = newManagerId;
  const visited = new Set<string>();

  while (current) {
    if (current === employeeId) return true;
    if (visited.has(current)) return true;
    visited.add(current);
    const mgr = byId.get(current);
    current = mgr?.reports_to ?? null;
  }

  return false;
}

/** Format THB / USD currency cleanly. */
export function formatCurrency(amount: number, currency: CurrencyCode = 'THB'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === 'USD') {
    const usd = Math.round(safe / 35);
    return `$${usd.toLocaleString('en-US')}`;
  }
  return `฿${safe.toLocaleString('th-TH')}`;
}

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** Format YYYY-MM-DD in Thai (พ.ศ./ค.ศ.) or English. */
export function formatDateLocalized(
  isoDate: string,
  lang: Language,
  era: DateEra = 'BE',
): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [y, m, d] = parts;
  const yearDisplay = lang === 'th' && era === 'BE' ? y + 543 : y;
  const monthLabel =
    lang === 'th' ? THAI_MONTHS_SHORT[m - 1] ?? '' : EN_MONTHS_SHORT[m - 1] ?? '';
  return `${d} ${monthLabel} ${yearDisplay}`;
}

/** Format YYYY-MM period label (e.g. พ.ย. 2569 / Nov 2026). */
export function formatPeriodLocalized(
  period: string,
  lang: Language,
  era: DateEra = 'BE',
): string {
  const [yStr, mStr] = period.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return period;
  const yearDisplay = lang === 'th' && era === 'BE' ? y + 543 : y;
  const monthLabel =
    lang === 'th' ? THAI_MONTHS_SHORT[m - 1] ?? '' : EN_MONTHS_SHORT[m - 1] ?? '';
  return `${monthLabel} ${yearDisplay}`;
}

/** Format minutes as 120h 32m or 120 ชม. 32 น. */
export function formatAttendanceMinutes(minutes: number, lang: Language): string {
  const h = Math.floor(Math.max(0, minutes) / 60);
  const m = Math.max(0, minutes) % 60;
  return lang === 'th' ? `${h} ชม. ${m} น.` : `${h}h ${m}m`;
}
