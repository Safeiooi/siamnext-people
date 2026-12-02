import React, { useState } from 'react';
import { BookOpen, Building2, Check, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import type { CurrencyCode, DateEra, Department, UserRole } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { Avatar, Modal, StatusBadge } from './Common.tsx';
import { OfficeLocationSettings } from './CheckInLocation.tsx';
import '../styles/attendance.css';

export function PreferencesPage() {
  const { snapshot, lang, client, runAction, setRole, setActiveEmployeeId } = useWorkspace();
  const [tab, setTab] = useState<'workspace' | 'office' | 'profile' | 'departments' | 'access'>('workspace');
  const [settingsForm, setSettingsForm] = useState(() => {
    const { officeGeofence, ...companySettings } = snapshot.settings;
    return companySettings;
  });
  const [profileForm, setProfileForm] = useState(snapshot.adminProfile);
  const [deptModal, setDeptModal] = useState<{ open: boolean; item: Department | null }>({
    open: false,
    item: null,
  });
  const [grantSearch, setGrantSearch] = useState('');
  const [showGrantModal, setShowGrantModal] = useState(false);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'การตั้งค่าระบบของบริษัท' : 'YOUR WORKSPACE'}</div>
          <h1 className="page-title">{lang === 'th' ? 'ตั้งค่าบริษัทและสิทธิ์ผู้ใช้' : 'Preferences'}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'ปรับแต่งข้อมูลนิติบุคคล อัตราประกันสังคม/PVD แผนก และการจัดการสิทธิ์พนักงาน'
              : 'Make this workspace your own with Thai company settings, SSO rules, departments, and team access.'}
          </p>
        </div>
      </div>

      <div className="subnav-tabs">
        <button className={`subnav-tab ${tab === 'workspace' ? 'active' : ''}`} onClick={() => setTab('workspace')}>
          {lang === 'th' ? 'ข้อมูลบริษัทและกฎหมายไทย' : 'Workspace & Thai Rules'}
        </button>
        <button className={`subnav-tab ${tab === 'office' ? 'active' : ''}`} onClick={() => setTab('office')}>
          {lang === 'th' ? 'จุดเช็คอิน' : 'Check-in location'}
        </button>
        <button className={`subnav-tab ${tab === 'profile' ? 'active' : ''}`} onClick={() => setTab('profile')}>
          {lang === 'th' ? 'โปรไฟล์ผู้ดูแล' : 'My profile'}
        </button>
        <button className={`subnav-tab ${tab === 'departments' ? 'active' : ''}`} onClick={() => setTab('departments')}>
          {lang === 'th' ? 'แผนกในองค์กร' : 'Departments'}
        </button>
        <button className={`subnav-tab ${tab === 'access' ? 'active' : ''}`} onClick={() => setTab('access')}>
          {lang === 'th' ? 'สิทธิ์การเข้าถึงทีม' : 'Team access'}
        </button>
      </div>

      {tab === 'office' && <OfficeLocationSettings />}

      {tab === 'workspace' && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            runAction(
              () => client.updateSettings(settingsForm),
              lang === 'th' ? 'บันทึกการตั้งค่าบริษัทแล้ว' : 'Workspace settings saved',
            );
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label>{lang === 'th' ? 'ชื่อบริษัท (ภาษาไทย)' : 'Company Name (TH)'}</label>
              <input
                className="input"
                value={settingsForm.company_name_th}
                onChange={(e) => setSettingsForm({ ...settingsForm, company_name_th: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'ชื่อบริษัท (ภาษาอังกฤษ)' : 'Company Name (EN)'}</label>
              <input
                className="input"
                value={settingsForm.company_name_en}
                onChange={(e) => setSettingsForm({ ...settingsForm, company_name_en: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'เลขประจำตัวผู้เสียภาษี (13 หลัก)' : 'Thai Tax ID'}</label>
              <input
                className="input"
                value={settingsForm.tax_id}
                onChange={(e) => setSettingsForm({ ...settingsForm, tax_id: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'สกุลเงิน / รูปแบบปี' : 'Currency & Calendar'}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  className="select"
                  style={{ flex: 1 }}
                  value={settingsForm.currency}
                  onChange={(e) => setSettingsForm({ ...settingsForm, currency: e.target.value as CurrencyCode })}
                >
                  <option value="THB">THB (฿ บาท)</option>
                  <option value="USD">USD ($)</option>
                </select>
                <select
                  className="select"
                  style={{ flex: 1 }}
                  value={settingsForm.date_era}
                  onChange={(e) => setSettingsForm({ ...settingsForm, date_era: e.target.value as DateEra })}
                >
                  <option value="BE">{lang === 'th' ? 'ปี พ.ศ. (2569)' : 'Buddhist Era (2569)'}</option>
                  <option value="AD">{lang === 'th' ? 'ปี ค.ศ. (2026)' : 'Gregorian (2026)'}</option>
                </select>
              </div>
            </div>
            <div className="field full">
              <label>{lang === 'th' ? 'ที่อยู่สำนักงานใหญ่' : 'Office Address'}</label>
              <input
                className="input"
                value={settingsForm.location}
                onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'เพดานค่าจ้างประกันสังคม ม.33 (บาท)' : 'SSO Wage Cap (THB)'}</label>
              <input
                className="input"
                type="number"
                value={settingsForm.sso_wage_cap}
                onChange={(e) => setSettingsForm({ ...settingsForm, sso_wage_cap: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'อัตราประกันสังคม (%)' : 'SSO Rate (%)'}</label>
              <input
                className="input"
                type="number"
                step={0.5}
                value={settingsForm.sso_rate * 100}
                onChange={(e) => setSettingsForm({ ...settingsForm, sso_rate: Number(e.target.value) / 100 })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'โควตาลาพักร้อนเริ่มต้น (วัน/ปี)' : 'Default Annual Leave'}</label>
              <input
                className="input"
                type="number"
                value={settingsForm.default_annual_leave}
                onChange={(e) => setSettingsForm({ ...settingsForm, default_annual_leave: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'โควตาลาป่วย / ลากิจ (วัน/ปี)' : 'Sick / Personal Leave'}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="number"
                  value={settingsForm.default_sick_leave}
                  onChange={(e) => setSettingsForm({ ...settingsForm, default_sick_leave: Number(e.target.value) })}
                />
                <input
                  className="input"
                  type="number"
                  value={settingsForm.default_personal_leave}
                  onChange={(e) => setSettingsForm({ ...settingsForm, default_personal_leave: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button className="btn btn-primary" type="submit">
              {lang === 'th' ? 'บันทึกการตั้งค่า' : 'Save settings'}
            </button>
          </div>
        </form>
      )}

      {tab === 'profile' && (
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            runAction(
              () => client.updateAdminProfile(profileForm),
              lang === 'th' ? 'อัปเดตโปรไฟล์ผู้ดูแลแล้ว' : 'Profile updated',
            );
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <Avatar name={profileForm.full_name_en} color={profileForm.avatar_color} size={46} />
            <div>
              <strong>{lang === 'th' ? profileForm.full_name_th : profileForm.full_name_en}</strong>
              <div style={{ fontSize: 12, color: 'var(--quiet)' }}>{profileForm.email}</div>
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label>{lang === 'th' ? 'ชื่อแสดงผล (ไทย)' : 'Thai Display Name'}</label>
              <input
                className="input"
                value={profileForm.full_name_th}
                onChange={(e) => setProfileForm({ ...profileForm, full_name_th: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{lang === 'th' ? 'ชื่อแสดงผล (อังกฤษ)' : 'English Name'}</label>
              <input
                className="input"
                value={profileForm.full_name_en}
                onChange={(e) => setProfileForm({ ...profileForm, full_name_en: e.target.value })}
              />
            </div>
            <div className="field full">
              <label>Email</label>
              <input
                className="input"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              />
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <button className="btn btn-primary" type="submit">
              {lang === 'th' ? 'บันทึกโปรไฟล์' : 'Save profile'}
            </button>
          </div>
        </form>
      )}

      {tab === 'departments' && (
        <div>
          <div className="toolbar">
            <span style={{ color: 'var(--muted)' }}>
              {lang === 'th'
                ? 'แผนกที่มีพนักงานหรือตำแหน่งงานเปิดรับจะไม่สามารถลบได้'
                : 'Departments with active employees or open jobs cannot be deleted.'}
            </span>
            <button
              className="btn btn-primary"
              onClick={() => setDeptModal({ open: true, item: null })}
            >
              <Plus size={14} />
              {lang === 'th' ? 'เพิ่มแผนกใหม่' : 'Add department'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {snapshot.departments.map((d) => {
              const count = snapshot.employees.filter(
                (e) => e.department_id === d.id && e.status === 'Active',
              ).length;
              return (
                <div key={d.id} className="card card-compact" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 12, height: 12, borderRadius: 999, backgroundColor: d.color }} />
                    <div>
                      <strong>{lang === 'th' ? d.name_th : d.name_en}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--quiet)' }}>
                        {d.short_label} · {count} {lang === 'th' ? 'พนักงาน' : 'employees'}
                      </div>
                    </div>
                  </div>
                  <div className="toolbar-group">
                    <button
                      className="btn btn-sm"
                      onClick={() => setDeptModal({ open: true, item: d })}
                    >
                      {lang === 'th' ? 'แก้ไข' : 'Edit'}
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() =>
                        runAction(
                          () => client.deleteDepartment(d.id),
                          lang === 'th' ? 'ลบแผนกเรียบร้อย' : 'Department removed',
                        )
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'access' && (
        <div>
          <div className="toolbar">
            <div className="search-input-wrap">
              <Search size={14} />
              <input
                className="input"
                value={grantSearch}
                onChange={(e) => setGrantSearch(e.target.value)}
                placeholder={lang === 'th' ? 'ค้นหาอีเมลหรือชื่อบัญชี...' : 'Search email or account...'}
              />
            </div>
            <button className="btn btn-primary" onClick={() => setShowGrantModal(true)}>
              <Plus size={14} />
              {lang === 'th' ? 'เพิ่มสิทธิ์การเข้าถึง' : 'Add access grant'}
            </button>
          </div>

          <div className="info-banner">
            <span>
              <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              {lang === 'th'
                ? 'ระบบสิทธิ์เชื่อมต่อกับโปรไฟล์พนักงาน SiamNext · กด "เข้าสู่พอร์ทัลพนักงาน" เพื่อทดลองมุมมองของบุคคลนั้นได้ทันที'
                : 'Access grants link company accounts to employee profiles. Preview any employee portal directly.'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {snapshot.accessGrants
              .filter(
                (g) =>
                  !grantSearch.trim() ||
                  g.contact.toLowerCase().includes(grantSearch.toLowerCase()) ||
                  g.account_label.toLowerCase().includes(grantSearch.toLowerCase()),
              )
              .map((grant) => {
                const emp = snapshot.employees.find((e) => e.id === grant.employee_id);
                return (
                  <div
                    key={grant.id}
                    className="card card-compact"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <Avatar name={grant.account_label} color={emp?.avatar_color ?? '#357af6'} size={36} />
                      <div>
                        <div style={{ fontWeight: 600 }}>{grant.contact}</div>
                        <div style={{ fontSize: 12, color: 'var(--quiet)' }}>
                          {emp ? (lang === 'th' ? emp.full_name_th : emp.full_name_en) : grant.account_label} ·{' '}
                          {grant.role === 'admin' ? 'HR Administrator' : 'Employee'}
                        </div>
                      </div>
                    </div>

                    <div className="toolbar-group">
                      <StatusBadge
                        tone={
                          grant.verification_status === 'Authorized'
                            ? 'green'
                            : grant.verification_status === 'Pending'
                              ? 'amber'
                              : 'red'
                        }
                      >
                        {grant.verification_status}
                      </StatusBadge>
                      {emp && grant.role === 'employee' && (
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            setActiveEmployeeId(emp.id);
                            setRole('employee');
                          }}
                        >
                          {lang === 'th' ? 'ทดลองเข้ามุมมองพนักงานนี้' : 'Preview Employee View'}
                        </button>
                      )}
                      {grant.verification_status === 'Pending' ? (
                        <button
                          className="btn btn-sm btn-blue"
                          onClick={() =>
                            runAction(
                              () =>
                                client.upsertAccessGrant(
                                  {
                                    ...grant,
                                    verification_status: 'Authorized',
                                    employee_id: grant.employee_id ?? 'emp-20',
                                  },
                                  grant.id,
                                ),
                              lang === 'th' ? 'อนุมัติและผูกบัญชีแล้ว' : 'Account verified & linked',
                            )
                          }
                        >
                          <Check size={13} />
                          {lang === 'th' ? 'ยืนยันและผูกโปรไฟล์' : 'Verify and link'}
                        </button>
                      ) : (
                        <button
                          className="btn btn-sm"
                          onClick={() =>
                            runAction(
                              () =>
                                client.upsertAccessGrant(
                                  {
                                    ...grant,
                                    verification_status:
                                      grant.verification_status === 'Authorized' ? 'Disabled' : 'Authorized',
                                  },
                                  grant.id,
                                ),
                              lang === 'th' ? 'ปรับสถานะสิทธิ์แล้ว' : 'Access updated',
                            )
                          }
                        >
                          {grant.verification_status === 'Authorized'
                            ? lang === 'th'
                              ? 'ระงับสิทธิ์'
                              : 'Disable'
                            : lang === 'th'
                              ? 'เปิดใช้งาน'
                              : 'Enable'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {deptModal.open && (
        <DepartmentModal
          existing={deptModal.item}
          onClose={() => setDeptModal({ open: false, item: null })}
        />
      )}

      {showGrantModal && <AccessGrantModal onClose={() => setShowGrantModal(false)} />}
    </div>
  );
}

function DepartmentModal({ existing, onClose }: { existing: Department | null; onClose: () => void }) {
  const { lang, client, runAction } = useWorkspace();
  const [form, setForm] = useState({
    name_th: existing?.name_th ?? '',
    name_en: existing?.name_en ?? '',
    short_label: existing?.short_label ?? 'NEW',
    color: existing?.color ?? '#357af6',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        client.upsertDepartment(
          { ...form, name_en: form.name_en || form.name_th },
          existing?.id,
        ),
      lang === 'th' ? 'บันทึกแผนกเรียบร้อย' : 'Department saved',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={existing ? (lang === 'th' ? 'แก้ไขแผนก' : 'Edit department') : lang === 'th' ? 'เพิ่มแผนกใหม่' : 'Add department'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>{lang === 'th' ? 'ยกเลิก' : 'Cancel'}</button>
          <button className="btn btn-primary" form="dept-form" type="submit">{lang === 'th' ? 'บันทึก' : 'Save'}</button>
        </>
      }
    >
      <form id="dept-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field full">
          <label>{lang === 'th' ? 'ชื่อแผนก (ไทย)*' : 'Department Name (TH)*'}</label>
          <input className="input" required value={form.name_th} onChange={(e) => setForm({ ...form, name_th: e.target.value })} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ชื่อย่อ (Short label)' : 'Short label'}</label>
          <input className="input" maxLength={6} value={form.short_label} onChange={(e) => setForm({ ...form, short_label: e.target.value.toUpperCase() })} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'สีประจำแผนก' : 'Color'}</label>
          <input className="input" type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
        </div>
      </form>
    </Modal>
  );
}

function AccessGrantModal({ onClose }: { onClose: () => void }) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const [form, setForm] = useState({
    contact: '',
    role: 'employee' as UserRole,
    employee_id: snapshot.employees[2]?.id ?? '',
    account_label: '',
    verification_status: 'Authorized' as const,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = snapshot.employees.find((x) => x.id === form.employee_id);
    const res = await runAction(
      () =>
        client.upsertAccessGrant({
          ...form,
          account_label: form.account_label || emp?.full_name_th || form.contact,
        }),
      lang === 'th' ? 'เพิ่มสิทธิ์ผู้ใช้เรียบร้อย' : 'Access grant added',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={lang === 'th' ? 'เพิ่มสิทธิ์การเข้าถึงระบบ' : 'Add access grant'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>{lang === 'th' ? 'ยกเลิก' : 'Cancel'}</button>
          <button className="btn btn-primary" form="grant-form" type="submit">{lang === 'th' ? 'บันทึก' : 'Save'}</button>
        </>
      }
    >
      <form id="grant-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field full">
          <label>{lang === 'th' ? 'อีเมลบริษัทหรือเบอร์โทร*' : 'Company Email or Phone*'}</label>
          <input className="input" required value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'บทบาท (Role)' : 'Login role'}</label>
          <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}>
            <option value="employee">{lang === 'th' ? 'พนักงานทั่วไป (Employee)' : 'Employee'}</option>
            <option value="admin">{lang === 'th' ? 'ผู้ดูแล HR (HR Admin)' : 'HR Administrator'}</option>
          </select>
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'ผูกกับพนักงาน' : 'Link employee'}</label>
          <select className="select" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
            {snapshot.employees.map((e) => (
              <option key={e.id} value={e.id}>{e.emp_code} · {e.full_name_th}</option>
            ))}
          </select>
        </div>
      </form>
    </Modal>
  );
}

export function GuidePage() {
  const { lang, navigate } = useWorkspace();
  const [query, setQuery] = useState('');

  const cards = [
    {
      title: lang === 'th' ? 'ทะเบียนพนักงาน (People Directory)' : 'People directory',
      desc:
        lang === 'th'
          ? 'เพิ่ม แก้ไข จัดเก็บพนักงาน ดูข้อมูลธนาคาร PVD และส่งออกไฟล์ CSV ที่เปิดใน Excel ภาษาไทยไม่เพี้ยน'
          : 'Manage employee profiles, salaries, PVD rates, and UTF-8 BOM CSV exports.',
      path: '/employee/manage',
    },
    {
      title: lang === 'th' ? 'ผังองค์กร (Team Map)' : 'Team map',
      desc:
        lang === 'th'
          ? 'ดูโครงสร้างผู้บังคับบัญชาแบบต้นไม้ ปรับเปลี่ยนหัวหน้างานพร้อมระบบป้องกันสายงานวนลูปอัตโนมัติ'
          : 'Interactive reporting tree with cycle-prevention validation.',
      path: '/employee/organization',
    },
    {
      title: lang === 'th' ? 'ศูนย์จัดการวันลา (Leave Desk)' : 'Leave desk',
      desc:
        lang === 'th'
          ? 'คำนวณวันทำงานจริงโดยหักวันหยุดเสาร์-อาทิตย์และวันหยุดนักขัตฤกษ์ไทย 2569 พร้อมเช็กวันลาซ้อนทับ'
          : 'Calculates working days excluding Thai public holidays & validates overlaps.',
      path: '/employee/time-off',
    },
    {
      title: lang === 'th' ? 'คลังผู้สมัครและ Kanban (Hiring)' : 'Talent pool & Kanban',
      desc:
        lang === 'th'
          ? 'อัปโหลดเรซูเม่ PDF ลากวางย้ายสเตจ และกดปุ่ม Hire เพื่อสร้างทะเบียนพนักงานให้อัตโนมัติ'
          : 'Upload PDF resumes, drag across stages, and convert hires to employees.',
      path: '/recruitment/candidates',
    },
    {
      title: lang === 'th' ? 'เงินเดือนและภาษีไทย (Compensation)' : 'Thai Payroll & e-Payslip',
      desc:
        lang === 'th'
          ? 'รองรับประกันสังคม ม.33 ปี 2569 (เพดาน ฿17,500 สูงสุด ฿875) กองทุน PVD ภ.ง.ด.1 และพิมพ์สลิปเงินเดือน'
          : '2026 Thai SSO (฿17,500 cap), PVD, progressive PND.1 WHT, and printable e-Payslips.',
      path: '/payroll',
    },
    {
      title: lang === 'th' ? 'ตารางสัมภาษณ์ (Interviews)' : 'Interview scheduling',
      desc:
        lang === 'th'
          ? 'จัดการนัดสัมภาษณ์ ตรวจเวลาซ้อนทับของทั้งผู้สมัครและผู้สัมภาษณ์ พร้อมส่งออกไฟล์ปฏิทิน .ics'
          : 'Conflict-checked interview calendar with .ics export.',
      path: '/schedule',
    },
  ];

  const q = query.trim().toLowerCase();
  const filtered = cards.filter(
    (c) => !q || c.title.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q),
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'ศูนย์ช่วยเหลือและกฎหมายแรงงาน' : 'HELP CENTER'}</div>
          <h1 className="page-title">{lang === 'th' ? 'คู่มือใช้งาน SiamNext People' : 'Workspace Guide'}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'สรุปฟีเจอร์และกฎการคำนวณ HR & Payroll สำหรับบริษัทไทย'
              : 'Quick reference for every Thai HR, recruiting, and payroll workflow.'}
          </p>
        </div>
        <div className="search-input-wrap">
          <Search size={14} />
          <input
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'th' ? 'ค้นหาหัวข้อคู่มือ...' : 'Search guide...'}
          />
        </div>
      </div>

      <div className="info-banner">
        <span>
          <Building2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {lang === 'th'
            ? 'อ้างอิงหลักเกณฑ์ปี 2569: ประกันสังคม ม.33 อัตรา 5% เพดานค่าจ้าง ฿17,500 (สูงสุด ฿875/เดือน) · ค่าใช้จ่าย ม.40(1) 50% สูงสุด ฿100,000 · ค่าลดหย่อนส่วนตัว ฿60,000'
            : '2026 Thai Statutory Reference: SSO M.33 5% up to ฿17,500 wage cap (max ฿875/mo) · PND.1 progressive PIT brackets.'}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {filtered.map((card) => (
          <div key={card.path} className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <BookOpen size={16} color="var(--chart-blue)" />
              <h3 style={{ margin: 0, fontSize: 15 }}>{card.title}</h3>
            </div>
            <p style={{ color: 'var(--muted)', margin: '0 0 14px', fontSize: 12.5 }}>{card.desc}</p>
            <button className="btn btn-sm" onClick={() => navigate(card.path)}>
              {lang === 'th' ? 'เปิดโมดูลนี้' : 'Open module'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
