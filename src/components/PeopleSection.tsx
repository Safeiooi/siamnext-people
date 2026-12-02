import { leaveEligibility } from '../../shared/leaveEligibility.ts';
import React, { useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Download,
  Edit3,
  GitBranch,
  Plus,
  Search,
  UserPlus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  formatAttendanceMinutes,
  formatCurrency,
  formatDateLocalized,
  getEmployeeLeaveSummary,
} from '../../shared/thaiRules.ts';
import type {
  ContractType,
  Employee,
  EmployeeStatus,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
} from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  CONTRACT_LABELS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  UI_TEXT,
} from '../i18n/dictionary.ts';
import { Avatar, Drawer, Modal, StatusBadge } from './Common.tsx';

export function PeopleSection({ subRoute }: { subRoute: 'manage' | 'organization' | 'time-off' }) {
  const { lang, navigate, snapshot } = useWorkspace();
  const t = UI_TEXT[lang];
  const pendingCount = snapshot.leaves.filter((l) => l.status === 'Pending').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'บุคลากรและวันลา' : 'PEOPLE & TIME OFF'}</div>
          <h1 className="page-title">{t.navPeople}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'จัดการทะเบียนประวัติพนักงาน สายการบังคับบัญชา และอนุมัติการลาตามกฎหมายแรงงานไทย'
              : 'Manage Thai employee directory, reporting lines, and labor-law compliant leave approvals.'}
          </p>
        </div>
      </div>

      <div className="subnav-tabs">
        <button
          className={`subnav-tab ${subRoute === 'manage' ? 'active' : ''}`}
          onClick={() => navigate('/employee/manage')}
        >
          {t.tabDirectory}
        </button>
        <button
          className={`subnav-tab ${subRoute === 'organization' ? 'active' : ''}`}
          onClick={() => navigate('/employee/organization')}
        >
          {t.tabOrg}
        </button>
        <button
          className={`subnav-tab ${subRoute === 'time-off' ? 'active' : ''}`}
          onClick={() => navigate('/employee/time-off')}
        >
          {t.tabLeaves}
          {pendingCount > 0 && <span className="nav-badge alert">{pendingCount}</span>}
        </button>
      </div>

      {subRoute === 'manage' && <PeopleDirectory />}
      {subRoute === 'organization' && <TeamMap />}
      {subRoute === 'time-off' && <LeaveDesk />}
    </div>
  );
}

function PeopleDirectory() {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [contractFilter, setContractFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Archived' | 'ALL'>('Active');
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'leaves'>('overview');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [leaveForEmp, setLeaveForEmp] = useState<Employee | null>(null);

  const activeCount = snapshot.employees.filter((e) => e.status === 'Active').length;
  const awayToday = snapshot.leaves.filter(
    (l) => l.status === 'Approved' && l.start_date <= '2026-11-29' && l.end_date >= '2026-11-29',
  ).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.employees.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (deptFilter !== 'ALL' && (e.department_id ?? 'NONE') !== deptFilter) return false;
      if (contractFilter !== 'ALL' && e.contract_type !== contractFilter) return false;
      if (!q) return true;
      return (
        e.full_name_th.toLowerCase().includes(q) ||
        e.full_name_en.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.job_title_th.toLowerCase().includes(q) ||
        e.emp_code.toLowerCase().includes(q)
      );
    });
  }, [snapshot.employees, search, deptFilter, contractFilter, statusFilter]);

  const selectedEmp = snapshot.employees.find((e) => e.id === selectedEmpId) ?? null;

  return (
    <div>
      <div className="info-banner">
        <span>
          <strong>{activeCount}</strong> {lang === 'th' ? 'พนักงานปัจจุบัน' : 'Team members'} ·{' '}
          <strong>{snapshot.departments.length}</strong> {lang === 'th' ? 'แผนก' : 'Teams'} ·{' '}
          <strong>{awayToday}</strong> {lang === 'th' ? 'ลาวันนี้' : 'Away today'}
        </span>
        <span style={{ fontSize: 11.5 }}>
          {lang === 'th' ? 'คลิกแถวเพื่อดูโปรไฟล์และโควตาวันลา' : 'Click any person to view profile & leave balances'}
        </span>
      </div>

      <div className="toolbar">
        <div className="toolbar-group">
          <div className="search-input-wrap">
            <Search size={14} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'th' ? 'ค้นหาชื่อ อีเมล รหัส...' : 'Search name, email, code...'}
            />
          </div>
          <select className="select" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="ALL">{lang === 'th' ? 'ทุกแผนก' : 'All departments'}</option>
            {snapshot.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'th' ? d.name_th : d.name_en}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={contractFilter}
            onChange={(e) => setContractFilter(e.target.value)}
          >
            <option value="ALL">{lang === 'th' ? 'ทุกรูปแบบงาน' : 'All arrangements'}</option>
            {Object.keys(CONTRACT_LABELS).map((c) => (
              <option key={c} value={c}>
                {CONTRACT_LABELS[c as ContractType][lang]}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as EmployeeStatus | 'ALL')}
          >
            <option value="Active">{lang === 'th' ? 'เฉพาะปฏิบัติงาน' : 'Active only'}</option>
            <option value="Archived">{lang === 'th' ? 'พ้นสภาพ / เก็บถาวร' : 'Archived'}</option>
            <option value="ALL">{lang === 'th' ? 'ทุกสถานะ' : 'All statuses'}</option>
          </select>
        </div>

        <div className="toolbar-group">
          <button
            className="btn"
            onClick={() => client.downloadExportCsv('employees', snapshot)}
          >
            <Download size={14} />
            {lang === 'th' ? 'ส่งออก CSV' : 'Export CSV'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingEmp(null);
              setShowAddModal(true);
            }}
          >
            <UserPlus size={14} />
            {lang === 'th' ? 'เพิ่มพนักงาน' : 'Add person'}
          </button>
        </div>
      </div>

      <div className="table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>{lang === 'th' ? 'พนักงาน' : 'Person'}</th>
                <th>{lang === 'th' ? 'ตำแหน่งและแผนก' : 'Role & team'}</th>
                <th>{lang === 'th' ? 'รูปแบบงาน' : 'Arrangement'}</th>
                <th>{lang === 'th' ? 'เงินเดือน (THB)' : 'Monthly Salary'}</th>
                <th>{lang === 'th' ? 'วันเริ่มงาน' : 'Joined'}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((emp) => {
                const dept = snapshot.departments.find((d) => d.id === emp.department_id);
                return (
                  <tr
                    key={emp.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setSelectedEmpId(emp.id);
                      setDrawerTab('overview');
                    }}
                  >
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Avatar name={emp.full_name_en} color={emp.avatar_color} size={34} />
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {lang === 'th' ? `${emp.full_name_th} (${emp.nickname_th})` : emp.full_name_en}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
                            {emp.emp_code} · {emp.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>
                        {lang === 'th' ? emp.job_title_th : emp.job_title_en}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
                        {dept ? (lang === 'th' ? dept.name_th : dept.name_en) : lang === 'th' ? 'ผู้บริหาร' : 'Executive'}
                      </div>
                    </td>
                    <td>
                      <StatusBadge tone={emp.status === 'Active' ? 'blue' : 'neutral'}>
                        {CONTRACT_LABELS[emp.contract_type][lang]}
                      </StatusBadge>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {formatCurrency(emp.monthly_salary, snapshot.settings.currency)}
                    </td>
                    <td style={{ color: 'var(--muted)' }}>
                      {formatDateLocalized(emp.start_date, lang, snapshot.settings.date_era)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEmpId(emp.id);
                          setDrawerTab('overview');
                        }}
                      >
                        {lang === 'th' ? 'ดูโปรไฟล์' : 'View profile'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedEmp && (
        <Drawer
          title={lang === 'th' ? selectedEmp.full_name_th : selectedEmp.full_name_en}
          onClose={() => setSelectedEmpId(null)}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Avatar name={selectedEmp.full_name_en} color={selectedEmp.avatar_color} size={46} />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong>{selectedEmp.emp_code}</strong>
                  <StatusBadge tone={selectedEmp.status === 'Active' ? 'green' : 'neutral'}>
                    {selectedEmp.status === 'Active'
                      ? lang === 'th'
                        ? 'ปฏิบัติงาน'
                        : 'Active'
                      : lang === 'th'
                        ? 'เก็บถาวร'
                        : 'Archived'}
                  </StatusBadge>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  {lang === 'th' ? selectedEmp.job_title_th : selectedEmp.job_title_en}
                </div>
              </div>
            </div>
            <div className="toolbar-group">
              <button
                className="btn btn-sm"
                onClick={() => {
                  setEditingEmp(selectedEmp);
                  setShowAddModal(true);
                }}
              >
                <Edit3 size={13} />
                {lang === 'th' ? 'แก้ไข' : 'Edit'}
              </button>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => setLeaveForEmp(selectedEmp)}
              >
                <CalendarPlus size={13} />
                {lang === 'th' ? 'ยื่นลาให้' : 'Request time off'}
              </button>
            </div>
          </div>

          <div className="subnav-tabs" style={{ marginBottom: 14 }}>
            <button
              className={`subnav-tab ${drawerTab === 'overview' ? 'active' : ''}`}
              onClick={() => setDrawerTab('overview')}
            >
              {lang === 'th' ? 'ข้อมูลพนักงาน' : 'Overview'}
            </button>
            <button
              className={`subnav-tab ${drawerTab === 'leaves' ? 'active' : ''}`}
              onClick={() => setDrawerTab('leaves')}
            >
              {lang === 'th' ? 'ประวัติวันลาและโควตา' : 'Time off'} (
              {snapshot.leaves.filter((l) => l.employee_id === selectedEmp.id).length})
            </button>
          </div>

          {drawerTab === 'overview' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card card-compact">
                <div className="eyebrow">{lang === 'th' ? 'ข้อมูลติดต่อและการทำงาน' : 'PERSONAL & WORK INFO'}</div>
                <div className="form-grid" style={{ marginTop: 8 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'อีเมล' : 'Email'}</div>
                    <div>{selectedEmp.email}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'เบอร์โทร' : 'Phone'}</div>
                    <div>{selectedEmp.phone}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'สถานที่ทำงาน' : 'Location'}</div>
                    <div>{selectedEmp.location}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'วันเริ่มงาน' : 'Start date'}</div>
                    <div>{formatDateLocalized(selectedEmp.start_date, lang, snapshot.settings.date_era)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'ชั่วโมงเข้างานเดือนนี้' : 'Attendance'}</div>
                    <div>{formatAttendanceMinutes(selectedEmp.attendance_minutes, lang)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{lang === 'th' ? 'เงินเดือน & PVD' : 'Salary & PVD'}</div>
                    <strong>
                      {formatCurrency(selectedEmp.monthly_salary, snapshot.settings.currency)} · PVD{' '}
                      {Math.round(selectedEmp.pvd_rate * 100)}%
                    </strong>
                  </div>
                </div>
              </div>

              {selectedEmp.reports_to && (
                <div className="card card-compact">
                  <div className="eyebrow">{lang === 'th' ? 'รายงานตรงต่อ' : 'REPORTS TO'}</div>
                  {(() => {
                    const mgr = snapshot.employees.find((m) => m.id === selectedEmp.reports_to);
                    if (!mgr) return <div>-</div>;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                        <Avatar name={mgr.full_name_en} color={mgr.avatar_color} size={28} />
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {lang === 'th' ? mgr.full_name_th : mgr.full_name_en}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
                            {lang === 'th' ? mgr.job_title_th : mgr.job_title_en}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="card card-compact">
                <div className="eyebrow">{lang === 'th' ? 'แนะนำตัวและหน้าที่หลัก' : 'ABOUT'}</div>
                <p style={{ margin: '6px 0 0', color: 'var(--muted)' }}>
                  {lang === 'th' ? selectedEmp.about_th : selectedEmp.about_en}
                </p>
              </div>

              {selectedEmp.status === 'Active' && (
                <button
                  className="btn btn-danger"
                  onClick={async () => {
                    await runAction(
                      () => client.archiveEmployee(selectedEmp.id),
                      lang === 'th' ? 'จัดเก็บประวัติพนักงานแล้ว' : 'Employee archived',
                    );
                    setSelectedEmpId(null);
                  }}
                >
                  <Archive size={14} />
                  {lang === 'th' ? 'จัดเก็บประวัติพนักงาน' : 'Archive employee'}
                </button>
              )}
            </div>
          ) : (
            <EmployeeLeaveTab employee={selectedEmp} />
          )}
        </Drawer>
      )}

      {showAddModal && (
        <EmployeeFormModal
          employee={editingEmp}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {leaveForEmp && (
        <LeaveRequestModal
          defaultEmployeeId={leaveForEmp.id}
          onClose={() => setLeaveForEmp(null)}
        />
      )}
    </div>
  );
}

function EmployeeLeaveTab({ employee }: { employee: Employee }) {
  const { snapshot, lang } = useWorkspace();
  const summary = getEmployeeLeaveSummary(employee, snapshot.leaves, undefined, snapshot.holidays);
  const empLeaves = snapshot.leaves.filter((l) => l.employee_id === employee.id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card card-compact">
        <div className="eyebrow">{lang === 'th' ? 'โควตาวันลาคงเหลือประจำปี' : 'ANNUAL LEAVE BALANCES'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 8 }}>
          {(['Annual Leave', 'Sick Leave', 'Personal Leave'] as const).map((type) => {
            const b = summary[type];
            return (
              <div key={type} style={{ padding: 10, borderRadius: 8, background: 'var(--ground)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{LEAVE_TYPE_LABELS[type][lang]}</div>
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
                  {b.remaining} / {b.quota}
                </div>
                <div style={{ fontSize: 11, color: 'var(--quiet)' }}>
                  {lang === 'th' ? `ใช้ไป ${b.used} · รออนุมัติ ${b.pending}` : `Used ${b.used} · Pending ${b.pending}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {empLeaves.map((l) => (
        <div key={l.id} className="card card-compact">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <strong>{LEAVE_TYPE_LABELS[l.leave_type][lang]}</strong>
            <StatusBadge
              tone={l.status === 'Approved' ? 'green' : l.status === 'Rejected' ? 'red' : 'amber'}
            >
              {LEAVE_STATUS_LABELS[l.status][lang]}
            </StatusBadge>
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {formatDateLocalized(l.start_date, lang, snapshot.settings.date_era)} –{' '}
            {formatDateLocalized(l.end_date, lang, snapshot.settings.date_era)} ({l.working_days}{' '}
            {lang === 'th' ? 'วันทำงาน' : 'working days'})
          </div>
          <div style={{ fontSize: 12, color: 'var(--quiet)', marginTop: 4 }}>{l.reason}</div>
        </div>
      ))}
    </div>
  );
}

function EmployeeFormModal({
  employee,
  onClose,
}: {
  employee: Employee | null;
  onClose: () => void;
}) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [form, setForm] = useState({
    full_name_th: employee?.full_name_th ?? '',
    full_name_en: employee?.full_name_en ?? '',
    nickname_th: employee?.nickname_th ?? '',
    email: employee?.email ?? '',
    phone: employee?.phone ?? '081-000-0000',
    location: employee?.location ?? 'สาทร, กรุงเทพฯ',
    department_id: employee?.department_id ?? snapshot.departments[0]?.id ?? '',
    job_title_th: employee?.job_title_th ?? '',
    job_title_en: employee?.job_title_en ?? '',
    contract_type: employee?.contract_type ?? ('Hybrid - Fulltime' as ContractType),
    reports_to: employee?.reports_to ?? 'emp-01',
    start_date: employee?.start_date ?? '2026-11-29',
    monthly_salary: employee?.monthly_salary ?? 45000,
    pvd_rate: employee?.pvd_rate ?? snapshot.settings.pvd_default_rate,
    extra_tax_allowance: employee?.extra_tax_allowance ?? 0,
    bank_name: employee?.bank_name ?? 'ธนาคารกสิกรไทย (KBank)',
    bank_account_masked: employee?.bank_account_masked ?? 'xxx-x-x0000-x',
    attendance_minutes: employee?.attendance_minutes ?? 8400,
    status: employee?.status ?? ('Active' as EmployeeStatus),
    avatar_color: employee?.avatar_color ?? '#357af6',
    about_th: employee?.about_th ?? '',
    about_en: employee?.about_en ?? '',
    leave_quota_annual: employee?.leave_quota_annual ?? snapshot.settings.default_annual_leave,
    leave_quota_sick: employee?.leave_quota_sick ?? snapshot.settings.default_sick_leave,
    leave_quota_personal: employee?.leave_quota_personal ?? snapshot.settings.default_personal_leave,
  });

  const activeOthers = snapshot.employees.filter(
    (e) => e.status === 'Active' && e.id !== employee?.id,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...form,
      department_id: form.department_id || null,
      reports_to: form.reports_to || null,
      full_name_en: form.full_name_en || form.full_name_th,
      job_title_en: form.job_title_en || form.job_title_th,
    };
    const res = await runAction(
      () => (employee ? client.updateEmployee(employee.id, payload) : client.addEmployee(payload)),
      employee
        ? lang === 'th'
          ? 'บันทึกข้อมูลพนักงานแล้ว'
          : 'Employee updated'
        : lang === 'th'
          ? 'เพิ่มพนักงานใหม่แล้ว'
          : 'Employee added',
    );
    if (res) onClose();
  };

  return (
    <Modal
      large
      title={
        employee
          ? lang === 'th'
            ? 'แก้ไขข้อมูลพนักงาน'
            : 'Edit employee'
          : lang === 'th'
            ? 'เพิ่มพนักงานใหม่'
            : 'Add person'
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="emp-form" type="submit">
            {lang === 'th' ? 'บันทึกข้อมูล' : 'Save person'}
          </button>
        </>
      }
    >
      <form id="emp-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label>{lang === 'th' ? 'ชื่อ-นามสกุล (ภาษาไทย)*' : 'Thai Full Name*'}</label>
          <input
            className="input"
            required
            value={form.full_name_th}
            onChange={(e) => setForm({ ...form, full_name_th: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ชื่อภาษาอังกฤษ' : 'English Name'}</label>
          <input
            className="input"
            value={form.full_name_en}
            onChange={(e) => setForm({ ...form, full_name_en: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ชื่อเล่น' : 'Nickname'}</label>
          <input
            className="input"
            value={form.nickname_th}
            onChange={(e) => setForm({ ...form, nickname_th: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Email*</label>
          <input
            className="input"
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เบอร์โทรศัพท์' : 'Phone'}</label>
          <input
            className="input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สถานที่ทำงาน' : 'Location'}</label>
          <input
            className="input"
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'แผนก' : 'Department'}</label>
          <select
            className="select"
            value={form.department_id}
            onChange={(e) => setForm({ ...form, department_id: e.target.value })}
          >
            <option value="">{lang === 'th' ? 'ผู้บริหาร (Executive)' : 'Executive'}</option>
            {snapshot.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'th' ? d.name_th : d.name_en}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ตำแหน่งงาน (ไทย)*' : 'Job Title*'}</label>
          <input
            className="input"
            required
            value={form.job_title_th}
            onChange={(e) => setForm({ ...form, job_title_th: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'รูปแบบการทำงาน' : 'Contract Type'}</label>
          <select
            className="select"
            value={form.contract_type}
            onChange={(e) => setForm({ ...form, contract_type: e.target.value as ContractType })}
          >
            {Object.keys(CONTRACT_LABELS).map((k) => (
              <option key={k} value={k}>
                {CONTRACT_LABELS[k as ContractType][lang]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'หัวหน้าสายงาน (Reports to)' : 'Reports to'}</label>
          <select
            className="select"
            value={form.reports_to}
            onChange={(e) => setForm({ ...form, reports_to: e.target.value })}
          >
            <option value="">{lang === 'th' ? 'ไม่มี (ระดับสูงสุด)' : 'None (Top-level)'}</option>
            {activeOthers.map((m) => (
              <option key={m.id} value={m.id}>
                {lang === 'th' ? m.full_name_th : m.full_name_en}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'วันเริ่มงาน*' : 'Start date*'}</label>
          <input
            className="input"
            type="date"
            required
            value={form.start_date}
            onChange={(e) => setForm({ ...form, start_date: e.target.value })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เงินเดือนฐาน (บาท/เดือน)*' : 'Monthly Salary (THB)*'}</label>
          <input
            className="input"
            type="number"
            min={0}
            required
            value={form.monthly_salary}
            onChange={(e) => setForm({ ...form, monthly_salary: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'อัตราสะสม PVD (%)' : 'PVD Contribution (%)'}</label>
          <input
            className="input"
            type="number"
            min={0}
            max={15}
            value={Math.round(form.pvd_rate * 100)}
            onChange={(e) => setForm({ ...form, pvd_rate: Number(e.target.value) / 100 })}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ธนาคารรับเงินเดือน' : 'Bank Name'}</label>
          <input
            className="input"
            value={form.bank_name}
            onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
          />
        </div>
        <div className="field full">
          <label>{lang === 'th' ? 'รายละเอียดหน้าที่งาน' : 'About'}</label>
          <textarea
            className="textarea"
            value={form.about_th}
            onChange={(e) => setForm({ ...form, about_th: e.target.value, about_en: e.target.value })}
          />
        </div>
      </form>
    </Modal>
  );
}

function TeamMap() {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [editMode, setEditMode] = useState(false);
  const [zoom, setZoom] = useState(1);

  const activeEmps = snapshot.employees.filter((e) => e.status === 'Active');
  const roots = activeEmps.filter((e) => !e.reports_to);

  const renderNode = (emp: Employee) => {
    const dept = snapshot.departments.find((d) => d.id === emp.department_id);
    const children = activeEmps.filter((c) => c.reports_to === emp.id);
    const matchesDept = selectedDept === 'ALL' || emp.department_id === selectedDept || !emp.department_id;

    return (
      <div key={emp.id} style={{ opacity: matchesDept ? 1 : 0.4 }}>
        <div className="org-node-card">
          <Avatar name={emp.full_name_en} color={dept?.color ?? emp.avatar_color} size={34} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600 }}>
              {lang === 'th' ? `${emp.full_name_th} (${emp.nickname_th})` : emp.full_name_en}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {lang === 'th' ? emp.job_title_th : emp.job_title_en}
            </div>
            {dept && (
              <span className="badge badge-neutral" style={{ marginTop: 4 }}>
                {lang === 'th' ? dept.name_th : dept.name_en}
              </span>
            )}
            {editMode && emp.reports_to !== null && (
              <div style={{ marginTop: 6 }}>
                <select
                  className="select"
                  style={{ height: 26, fontSize: 11 }}
                  value={emp.reports_to ?? ''}
                  onChange={(e) =>
                    runAction(
                      () =>
                        client.updateEmployee(emp.id, {
                          reports_to: e.target.value || null,
                        }),
                      lang === 'th' ? 'อัปเดตสายการบังคับบัญชาแล้ว' : 'Reporting line updated',
                    )
                  }
                >
                  <option value="">{lang === 'th' ? 'ไม่มีหัวหน้า' : 'No manager'}</option>
                  {activeEmps
                    .filter((m) => m.id !== emp.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        → {lang === 'th' ? m.full_name_th : m.full_name_en}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
        </div>
        {children.length > 0 && <div className="org-children">{children.map(renderNode)}</div>}
      </div>
    );
  };

  return (
    <div>
      <div className="toolbar">
        <div className="toolbar-group">
          <button
            className={`btn btn-sm ${selectedDept === 'ALL' ? 'btn-primary' : ''}`}
            onClick={() => setSelectedDept('ALL')}
          >
            {lang === 'th' ? `ทุกแผนก (${activeEmps.length})` : `All teams (${activeEmps.length})`}
          </button>
          {snapshot.departments.map((d) => (
            <button
              key={d.id}
              className={`btn btn-sm ${selectedDept === d.id ? 'btn-primary' : ''}`}
              onClick={() => setSelectedDept(d.id)}
            >
              {lang === 'th' ? d.name_th : d.name_en}
            </button>
          ))}
        </div>
        <div className="toolbar-group">
          <button className="btn btn-sm" onClick={() => setZoom((z) => Math.max(0.7, z - 0.1))}>
            <ZoomOut size={13} />
          </button>
          <button className="btn btn-sm" onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)}%
          </button>
          <button className="btn btn-sm" onClick={() => setZoom((z) => Math.min(1.2, z + 0.1))}>
            <ZoomIn size={13} />
          </button>
          <button
            className={`btn btn-sm ${editMode ? 'btn-blue' : ''}`}
            onClick={() => setEditMode(!editMode)}
          >
            <GitBranch size={13} />
            {lang === 'th' ? (editMode ? 'เสร็จสิ้นการแก้ไข' : 'แก้ไขสายการรายงาน') : editMode ? 'Done editing' : 'Edit reporting lines'}
          </button>
        </div>
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {roots.map(renderNode)}
        </div>
      </div>
    </div>
  );
}

function LeaveDesk() {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [statusTab, setStatusTab] = useState<'ALL' | LeaveStatus>('ALL');
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null);

  const pending = snapshot.leaves.filter((l) => l.status === 'Pending').length;
  const approved = snapshot.leaves.filter((l) => l.status === 'Approved').length;
  const rejected = snapshot.leaves.filter((l) => l.status === 'Rejected').length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.leaves.filter((l) => {
      if (statusTab !== 'ALL' && l.status !== statusTab) return false;
      if (!q) return true;
      const emp = snapshot.employees.find((e) => e.id === l.employee_id);
      return (
        (emp?.full_name_th ?? '').toLowerCase().includes(q) ||
        (emp?.full_name_en ?? '').toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q)
      );
    });
  }, [snapshot.leaves, snapshot.employees, statusTab, search]);

  return (
    <div>
      {pending > 0 && (
        <div className="amber-banner">
          <span>
            <strong>{pending}</strong>{' '}
            {lang === 'th'
              ? 'คำขอลาที่รอ HR พิจารณาอนุมัติ (หักวันหยุดเสาร์-อาทิตย์และวันหยุดนักขัตฤกษ์ไทยให้อัตโนมัติ)'
              : 'leave requests need a decision (Thai public holidays & weekends excluded automatically)'}
          </span>
        </div>
      )}

      <div className="toolbar">
        <div className="toolbar-group">
          <button
            className={`btn btn-sm ${statusTab === 'ALL' ? 'btn-primary' : ''}`}
            onClick={() => setStatusTab('ALL')}
          >
            {lang === 'th' ? `ทั้งหมด (${snapshot.leaves.length})` : `All requests (${snapshot.leaves.length})`}
          </button>
          <button
            className={`btn btn-sm ${statusTab === 'Pending' ? 'btn-primary' : ''}`}
            onClick={() => setStatusTab('Pending')}
          >
            {lang === 'th' ? `รอพิจารณา (${pending})` : `To review (${pending})`}
          </button>
          <button
            className={`btn btn-sm ${statusTab === 'Approved' ? 'btn-primary' : ''}`}
            onClick={() => setStatusTab('Approved')}
          >
            {lang === 'th' ? `อนุมัติแล้ว (${approved})` : `Approved (${approved})`}
          </button>
          <button
            className={`btn btn-sm ${statusTab === 'Rejected' ? 'btn-primary' : ''}`}
            onClick={() => setStatusTab('Rejected')}
          >
            {lang === 'th' ? `ไม่อนุมัติ (${rejected})` : `Rejected (${rejected})`}
          </button>
        </div>

        <div className="toolbar-group">
          <div className="search-input-wrap">
            <Search size={14} />
            <input
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'th' ? 'ค้นหาชื่อหรือเหตุผล...' : 'Search name or reason...'}
            />
          </div>
          <button className="btn" onClick={() => client.downloadExportCsv('leaves', snapshot)}>
            <Download size={14} />
            {lang === 'th' ? 'ส่งออก CSV' : 'Export'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingLeave(null);
              setShowNewModal(true);
            }}
          >
            <Plus size={14} />
            {lang === 'th' ? 'ยื่นใบลาใหม่' : 'New Request'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filtered.map((lv) => {
          const emp = snapshot.employees.find((e) => e.id === lv.employee_id);
          const dept = snapshot.departments.find((d) => d.id === emp?.department_id);
          return (
            <div key={lv.id} className="card card-compact">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar name={emp?.full_name_en ?? 'SN'} color={emp?.avatar_color} size={36} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{lang === 'th' ? emp?.full_name_th : emp?.full_name_en}</strong>
                      <span style={{ fontSize: 12, color: 'var(--quiet)' }}>
                        {dept ? (lang === 'th' ? dept.name_th : dept.name_en) : ''}
                      </span>
                      <StatusBadge
                        tone={lv.status === 'Approved' ? 'green' : lv.status === 'Rejected' ? 'red' : 'amber'}
                      >
                        {LEAVE_STATUS_LABELS[lv.status][lang]}
                      </StatusBadge>
                      <StatusBadge tone="blue">{LEAVE_TYPE_LABELS[lv.leave_type][lang]}</StatusBadge>
                    </div>
                    <div style={{ fontSize: 12.5, marginTop: 4 }}>
                      {formatDateLocalized(lv.start_date, lang, snapshot.settings.date_era)} –{' '}
                      {formatDateLocalized(lv.end_date, lang, snapshot.settings.date_era)} ·{' '}
                      <strong>
                        {lv.working_days} {lang === 'th' ? 'วันทำงาน' : 'working days'}
                      </strong>{' '}
                      <span style={{ color: 'var(--quiet)' }}>
                        ({lv.calendar_days} {lang === 'th' ? 'วันปฏิทิน' : 'calendar days'})
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{lv.reason}</div>
                  </div>
                </div>

                <div className="toolbar-group">
                  {lv.status === 'Pending' ? (
                    <>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          runAction(
                            () => client.updateLeave(lv.id, { status: 'Rejected' }),
                            lang === 'th' ? 'ปฏิเสธคำขอลาแล้ว' : 'Leave rejected',
                          )
                        }
                      >
                        {lang === 'th' ? 'ไม่อนุมัติ' : 'Reject'}
                      </button>
                      <button
                        className="btn btn-sm btn-blue"
                        onClick={() =>
                          runAction(
                            () => client.updateLeave(lv.id, { status: 'Approved' }),
                            lang === 'th' ? 'อนุมัติคำขอลาเรียบร้อย' : 'Leave approved',
                          )
                        }
                      >
                        {lang === 'th' ? 'อนุมัติ' : 'Approve'}
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingLeave(lv);
                        setShowNewModal(true);
                      }}
                    >
                      <Edit3 size={13} />
                      {lang === 'th' ? 'แก้ไข (ส่งตรวจใหม่)' : 'Edit'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showNewModal && (
        <LeaveRequestModal
          existing={editingLeave}
          onClose={() => setShowNewModal(false)}
        />
      )}
    </div>
  );
}

export function LeaveRequestModal({
  defaultEmployeeId,
  existing,
  isSelfService = false,
  onClose,
}: {
  defaultEmployeeId?: string;
  existing?: LeaveRequest | null;
  isSelfService?: boolean;
  onClose: () => void;
}) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const activeEmps = snapshot.employees.filter((e) => e.status === 'Active');
  const [employeeId, setEmployeeId] = useState(
    existing?.employee_id ?? defaultEmployeeId ?? activeEmps[0]?.id ?? '',
  );
  const [leaveType, setLeaveType] = useState<LeaveType>(existing?.leave_type ?? 'Annual Leave');
  const today = new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Bangkok'});
  const [startDate, setStartDate] = useState(existing?.start_date ?? today);
  const [endDate, setEndDate] = useState(existing?.end_date ?? today);
  const [sending,setSending] = useState(false);
  const check = leaveEligibility(snapshot, employeeId, leaveType, startDate, endDate, existing?.id);
  const invalid = !employeeId || check.conflicts || check.calendarDays < 1 || check.calendarDays > 365;
  const [reason, setReason] = useState(existing?.reason ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalid || sending) return;
    setSending(true);
    const res = await runAction(async () => {
      if (existing) {
        return client.updateLeave(
          existing.id,
          { leave_type: leaveType, start_date: startDate, end_date: endDate, reason },
          isSelfService,
        );
      }
      if (isSelfService) {
        return client.createSelfLeave({
          leave_type: leaveType,
          start_date: startDate,
          end_date: endDate,
          reason,
        });
      }
      return client.createLeave({
        employee_id: employeeId,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason,
      });
    }, lang === 'th' ? 'บันทึกคำขอลาเรียบร้อยแล้ว' : 'Leave request saved');
    setSending(false);
    if (res) onClose();
  };

  return (
    <Modal
      title={
        existing
          ? lang === 'th'
            ? 'แก้ไขคำขอลา'
            : 'Edit leave request'
          : lang === 'th'
            ? 'ยื่นคำขอลาใหม่'
            : 'New leave request'
      }
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="leave-form" type="submit" disabled={invalid || sending}>
            {lang === 'th' ? 'ส่งคำขอลา' : 'Submit request'}
          </button>
        </>
      }
    >
      <form id="leave-form" onSubmit={handleSubmit} className="form-grid">
        {!isSelfService && !existing && (
          <div className="field full">
            <label>{lang === 'th' ? 'พนักงาน*' : 'Employee*'}</label>
            <select
              className="select"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {activeEmps.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.emp_code} · {lang === 'th' ? emp.full_name_th : emp.full_name_en}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field full">
          <label>{lang === 'th' ? 'ประเภทการลา*' : 'Leave type*'}</label>
          <select
            className="select"
            value={leaveType}
            onChange={(e) => setLeaveType(e.target.value as LeaveType)}
          >
            {Object.keys(LEAVE_TYPE_LABELS).map((lt) => (
              <option key={lt} value={lt}>
                {LEAVE_TYPE_LABELS[lt as LeaveType][lang]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ตั้งแต่วันที่*' : 'Leave from*'}</label>
          <input
            className="input"
            type="date"
            required
            value={startDate}
            onChange={(e) => {setStartDate(e.target.value); if(e.target.value>endDate)setEndDate(e.target.value)}}
          />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ถึงวันที่*' : 'Leave to*'}</label>
          <input
            className="input"
            type="date"
            required
            min={startDate}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <section className="field full eligibility-preview" aria-live="polite">
          <strong>{lang==='th'?'ตรวจสอบสิทธิ์ลา':'Leave eligibility'}</strong>
          <p>{lang==='th'?'จำนวนวันทำงานที่ขอลา':'Requested working days'} · {check.workingDays}</p>
          {check.periods.map(p=><p key={p.year}>{p.year} · {lang==='th'?'คงเหลือ':'Available'} {p.remaining} {lang==='th'?'วัน':'days'}</p>)}
          {!invalid && check.workingDays===0 && <p>{lang==='th'?'ไม่มีวันทำงานในช่วงนี้ ยอดสิทธิ์คงเหลือจะเท่าเดิม':'No working days in this period. Your balance will stay the same.'}</p>}
          {check.exceedsQuota && <p className="warning">{lang==='th'?'เกินสิทธิ์คงเหลือ ส่งให้ HR พิจารณาได้':'Exceeds available balance. HR can review your request.'}</p>}
          {invalid && <p className="warning">{check.conflicts ? (lang==='th'?'ช่วงวันลาซ้อนกับคำขอเดิม':'Overlaps an existing request') : (lang==='th'?'เลือกพนักงานและช่วงวันที่ตั้งแต่ 1 ถึง 365 วัน':'Select an employee and a date range of 1 to 365 days.')}</p>}
        </section>
        <div className="field full">
          <label>{lang === 'th' ? 'เหตุผลการลา' : 'Reason'}</label>
          <textarea
            className="textarea"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={lang === 'th' ? 'ระบุเหตุผลหรือหมายเหตุการส่งต่อทีม...' : 'Enter leave reason...'}
          />
        </div>
      </form>
    </Modal>
  );
}
