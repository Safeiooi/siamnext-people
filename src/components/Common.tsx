import React, { useEffect, useMemo, useState } from 'react';
import { Printer, Search, X } from 'lucide-react';
import {
  formatCurrency,
  formatDateLocalized,
  formatPeriodLocalized,
} from '../../shared/thaiRules.ts';
import type { Employee, PayrollRecord } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';

export function Avatar({
  name,
  color = '#357af6',
  size = 32,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const initials = useMemo(() => {
    const clean = name.trim();
    if (!clean) return 'SN';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }, [name]);

  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {initials}
    </span>
  );
}

export function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: 'blue' | 'green' | 'amber' | 'red' | 'neutral';
  children: React.ReactNode;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  large = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  large?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className={`modal ${large ? 'modal-lg' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-header">
          <h3 className="modal-title">{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </aside>
    </div>
  );
}

export function CommandPaletteModal({ onClose }: { onClose: () => void }) {
  const { snapshot, lang, navigate } = useWorkspace();
  const [query, setQuery] = useState('');

  const quickNav = [
    { path: '/attendance', label: lang === 'th' ? 'ลงเวลาเข้างาน ออกงาน และพัก' : 'Attendance and breaks' },
    { path: '/planner', label: lang === 'th' ? 'แผนงานและปฏิทิน' : 'Work planner' },
    { path: '/reports', label: lang === 'th' ? 'รายงาน' : 'Reports' },
    { path: '/dashboard', label: lang === 'th' ? 'ภาพรวมบริษัท (Overview)' : 'Overview' },
    { path: '/employee/manage', label: lang === 'th' ? 'ทะเบียนพนักงาน (Directory)' : 'People directory' },
    { path: '/employee/organization', label: lang === 'th' ? 'ผังองค์กร (Team Map)' : 'Team map' },
    { path: '/employee/time-off', label: lang === 'th' ? 'ศูนย์จัดการวันลา (Leave Desk)' : 'Leave desk' },
    { path: '/recruitment/candidates', label: lang === 'th' ? 'คลังผู้สมัคร (Talent Pool)' : 'Talent pool' },
    { path: '/recruitment/pipeline', label: lang === 'th' ? 'บอร์ดสรรหา (Hiring Board)' : 'Hiring board' },
    { path: '/payroll', label: lang === 'th' ? 'เงินเดือนและภาษี (Payroll)' : 'Compensation & Payroll' },
    { path: '/schedule', label: lang === 'th' ? 'ตารางสัมภาษณ์ (Interviews)' : 'Interviews' },
    { path: '/settings', label: lang === 'th' ? 'ตั้งค่าบริษัท (Preferences)' : 'Preferences' },
  ];

  const q = query.trim().toLowerCase();
  const filteredNav = quickNav.filter((n) => !q || n.label.toLowerCase().includes(q));
  const matchedEmployees = q
    ? snapshot.employees
        .filter(
          (e) =>
            e.full_name_th.toLowerCase().includes(q) ||
            e.full_name_en.toLowerCase().includes(q) ||
            e.job_title_th.toLowerCase().includes(q) ||
            e.emp_code.toLowerCase().includes(q),
        )
        .slice(0, 5)
    : [];
  const matchedCandidates = q
    ? snapshot.candidates
        .filter(
          (c) =>
            c.full_name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q),
        )
        .slice(0, 5)
    : [];

  return (
    <Modal
      title={lang === 'th' ? 'ค้นหาด่วนในระบบ (Command Palette)' : 'Search your workspace'}
      onClose={onClose}
    >
      <div className="search-input-wrap" style={{ marginBottom: 14 }}>
        <Search size={15} />
        <input
          className="input"
          style={{ width: '100%' }}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            lang === 'th'
              ? 'พิมพ์ชื่อพนักงาน ผู้สมัคร หรือเมนูที่ต้องการ...'
              : 'Type an employee, candidate, or section...'
          }
        />
      </div>

      <div className="eyebrow" style={{ marginBottom: 6 }}>
        {lang === 'th' ? 'เมนูนำทางด่วน' : 'QUICK NAVIGATION'}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
        {filteredNav.map((item) => (
          <button
            key={item.path}
            className="nav-item"
            onClick={() => {
              navigate(item.path);
              onClose();
            }}
          >
            <span>{item.label}</span>
            <span className="kbd-chip">↵</span>
          </button>
        ))}
      </div>

      {matchedEmployees.length > 0 && (
        <>
          <div className="eyebrow" style={{ marginBottom: 6 }}>
            {lang === 'th' ? 'พนักงานที่ตรงกัน' : 'MATCHING EMPLOYEES'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
            {matchedEmployees.map((emp) => (
              <button
                key={emp.id}
                className="nav-item"
                onClick={() => {
                  navigate('/employee/manage');
                  onClose();
                }}
              >
                <span className="nav-item-left">
                  <Avatar name={emp.full_name_en} color={emp.avatar_color} size={24} />
                  <span>
                    {lang === 'th' ? emp.full_name_th : emp.full_name_en} · {emp.emp_code}
                  </span>
                </span>
                <span style={{ color: 'var(--quiet)', fontSize: 11 }}>{emp.job_title_th}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {matchedCandidates.length > 0 && (
        <>
          <div className="eyebrow" style={{ marginBottom: 6 }}>
            {lang === 'th' ? 'ผู้สมัครงานที่ตรงกัน' : 'MATCHING CANDIDATES'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {matchedCandidates.map((cand) => (
              <button
                key={cand.id}
                className="nav-item"
                onClick={() => {
                  navigate('/recruitment/candidates');
                  onClose();
                }}
              >
                <span>{cand.full_name}</span>
                <StatusBadge tone="blue">{cand.stage}</StatusBadge>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

export function PayslipModal({
  record,
  employee,
  onClose,
}: {
  record: PayrollRecord;
  employee: Employee;
  onClose: () => void;
}) {
  const { snapshot, lang } = useWorkspace();
  const { settings, departments } = snapshot;
  const dept = departments.find((d) => d.id === employee.department_id);

  return (
    <Modal
      large
      title={
        lang === 'th'
          ? `สลิปเงินเดือนอิเล็กทรอนิกส์ (e-Payslip) — ${formatPeriodLocalized(record.period, 'th', settings.date_era)}`
          : `Electronic Payslip — ${formatPeriodLocalized(record.period, 'en', settings.date_era)}`
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ปิดหน้าต่าง' : 'Close'}
          </button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={14} />
            {lang === 'th' ? 'พิมพ์ / บันทึกเป็น PDF' : 'Print / Save PDF'}
          </button>
        </>
      }
    >
      <div
        style={{
          border: '1px solid var(--line)',
          borderRadius: 12,
          padding: 20,
          background: '#fff',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            borderBottom: '1px solid var(--line)',
            paddingBottom: 14,
            marginBottom: 14,
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              {lang === 'th' ? settings.company_name_th : settings.company_name_en}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {settings.location}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
              {lang === 'th' ? 'เลขประจำตัวผู้เสียภาษี:' : 'Tax ID:'} {settings.tax_id}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--blue-deep)' }}>
              {lang === 'th' ? 'ใบแจ้งเงินเดือน (PAYSLIP)' : 'PAYSLIP'}
            </div>
            <div style={{ fontSize: 12 }}>
              {lang === 'th' ? 'งวดเดือน:' : 'Pay Period:'}{' '}
              <strong>{formatPeriodLocalized(record.period, lang, settings.date_era)}</strong>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
              {record.paid_at
                ? `${lang === 'th' ? 'วันที่จ่าย:' : 'Paid date:'} ${formatDateLocalized(record.paid_at, lang, settings.date_era)}`
                : lang === 'th'
                  ? 'สถานะ: ร่าง (รอโอนจ่าย)'
                  : 'Status: Draft'}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            background: 'var(--ground)',
            padding: 12,
            borderRadius: 8,
            marginBottom: 16,
            fontSize: 12,
          }}
        >
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'รหัสพนักงาน: ' : 'Emp Code: '}</span>
            <strong>{employee.emp_code}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'ชื่อ-นามสกุล: ' : 'Name: '}</span>
            <strong>{lang === 'th' ? employee.full_name_th : employee.full_name_en}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'แผนก: ' : 'Department: '}</span>
            <strong>{dept ? (lang === 'th' ? dept.name_th : dept.name_en) : 'Executive'}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'ตำแหน่ง: ' : 'Title: '}</span>
            <strong>{lang === 'th' ? employee.job_title_th : employee.job_title_en}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'บัญชีรับเงินเดือน: ' : 'Bank Account: '}</span>
            <strong>
              {employee.bank_name} · {employee.bank_account_masked}
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'อัตราสะสม PVD: ' : 'PVD Rate: '}</span>
            <strong>{Math.round(employee.pvd_rate * 100)}%</strong>
          </div>
        </div>

        <div className="form-grid" style={{ gap: 16, marginBottom: 16 }}>
          <div style={{ border: '1px solid var(--line-soft)', borderRadius: 8, padding: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--green-ink)' }}>
              {lang === 'th' ? 'รายการเงินได้ (Earnings)' : 'Earnings'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'เงินเดือนฐาน (Base Salary)' : 'Base Salary'}</span>
              <span>{formatCurrency(record.base_salary, settings.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'ค่าล่วงเวลา / เบี้ยเลี้ยง' : 'Allowance / OT'}</span>
              <span>{formatCurrency(record.allowance, settings.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'โบนัส / เงินพิเศษ' : 'Bonus'}</span>
              <span>{formatCurrency(record.bonus, settings.currency)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '1px solid var(--line)',
                paddingTop: 8,
                marginTop: 8,
                fontWeight: 700,
              }}
            >
              <span>{lang === 'th' ? 'รวมเงินได้ (Gross Pay)' : 'Total Earnings'}</span>
              <span>{formatCurrency(record.gross_pay, settings.currency)}</span>
            </div>
          </div>

          <div style={{ border: '1px solid var(--line-soft)', borderRadius: 8, padding: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8, color: 'var(--red-ink)' }}>
              {lang === 'th' ? 'รายการหัก (Deductions)' : 'Deductions'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'ประกันสังคม (ม.33 5%)' : 'Social Security (SSO)'}</span>
              <span>{formatCurrency(record.sso_employee, settings.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'กองทุนสำรองเลี้ยงชีพ (PVD)' : 'Provident Fund (PVD)'}</span>
              <span>{formatCurrency(record.pvd_employee, settings.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'ภาษีหัก ณ ที่จ่าย (ภ.ง.ด.1)' : 'Withholding Tax (PND.1)'}</span>
              <span>{formatCurrency(record.withholding_tax, settings.currency)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>{lang === 'th' ? 'รายการหักอื่นๆ' : 'Other Deductions'}</span>
              <span>{formatCurrency(record.other_deductions, settings.currency)}</span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '1px solid var(--line)',
                paddingTop: 8,
                marginTop: 8,
                fontWeight: 700,
              }}
            >
              <span>{lang === 'th' ? 'รวมรายการหัก' : 'Total Deductions'}</span>
              <span>{formatCurrency(record.total_deductions, settings.currency)}</span>
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--blue-wash)',
            border: '1px solid var(--blue-faint)',
            borderRadius: 10,
            padding: '14px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--blue-deep)' }}>
              {lang === 'th' ? 'เงินได้สุทธิโอนเข้าบัญชี (Net Pay)' : 'Net Pay'}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {lang === 'th'
                ? `ส่วนนายจ้างสมทบเพิ่ม: ประกันสังคม ${formatCurrency(record.sso_employer, settings.currency)} · PVD ${formatCurrency(record.pvd_employer, settings.currency)}`
                : `Employer match: SSO ${formatCurrency(record.sso_employer, settings.currency)} · PVD ${formatCurrency(record.pvd_employer, settings.currency)}`}
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--chart-navy)' }}>
            {formatCurrency(record.net_pay, settings.currency)}
          </div>
        </div>

        {record.note && (
          <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
            {lang === 'th' ? 'หมายเหตุ:' : 'Note:'} {record.note}
          </div>
        )}
      </div>
    </Modal>
  );
}
