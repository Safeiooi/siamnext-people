import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, FileText, Plus, User } from 'lucide-react';
import {
  formatCurrency,
  formatDateLocalized,
  formatPeriodLocalized,
  getEmployeeLeaveSummary,
} from '../../shared/thaiRules.ts';
import type { LeaveRequest, PayrollRecord } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { LEAVE_STATUS_LABELS, LEAVE_TYPE_LABELS, UI_TEXT } from '../i18n/dictionary.ts';
import { EmployeeAttendance } from './Attendance.tsx';
import { assignedTo } from '../../shared/planning.ts';
import { Avatar, PayslipModal, StatusBadge } from './Common.tsx';
import { LeaveRequestModal } from './PeopleSection.tsx';

export function EmployeePortal() {
  const { snapshot, lang, activeEmployeeId, setActiveEmployeeId, setRole, client, runAction, employeeOnly } =
    useWorkspace();
  const t = UI_TEXT[lang];
  const [tab, setTab] = useState<'overview' | 'leaves' | 'payslips' | 'profile'>('overview');
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);

  const activeEmployees = snapshot.employees.filter((e) => e.status === 'Active');
  const me = activeEmployees.find((e) => e.id === activeEmployeeId) ?? activeEmployees[0];

  const [profileForm, setProfileForm] = useState({
    phone: me?.phone ?? '',
    location: me?.location ?? '',
    bank_name: me?.bank_name ?? '',
    bank_account_masked: me?.bank_account_masked ?? '',
    about_th: me?.about_th ?? '',
  });

  React.useEffect(()=>{
    if (!employeeOnly && me && me.id!==activeEmployeeId) setActiveEmployeeId(me.id);
  },[me?.id,activeEmployeeId,employeeOnly,setActiveEmployeeId]);

  // Sync form when switching preview employee
  React.useEffect(() => {
    if (me) {
      setProfileForm({
        phone: me.phone,
        location: me.location,
        bank_name: me.bank_name,
        bank_account_masked: me.bank_account_masked,
        about_th: me.about_th,
      });
    }
  }, [me?.id]);

  const myLeaves = useMemo(
    () => snapshot.leaves.filter((l) => l.employee_id === me?.id),
    [snapshot.leaves, me?.id],
  );
  const myPayslips = useMemo(
    () =>
      snapshot.payroll
        .filter((p) => p.employee_id === me?.id && p.status === 'Paid')
        .sort((a, b) => b.period.localeCompare(a.period)),
    [snapshot.payroll, me?.id],
  );

  if (!me) return <section className="card"><p>ยังไม่มีพนักงานในระบบ</p>{!employeeOnly && <button className="btn" onClick={()=>setRole('admin')}>กลับไปหน้าฝ่ายบุคคล</button>}</section>;

  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'});
  const balances = getEmployeeLeaveSummary(me, snapshot.leaves, Number(today.slice(0,4)),snapshot.holidays);
  const plans = snapshot.workPlans.filter(p=>employeeOnly || assignedTo(snapshot,p,me.id)).sort((a,b)=>a.start.localeCompare(b.start));
  const dept = snapshot.departments.find((d) => d.id === me.department_id);

  return (
    <div className="ess-shell">
      <header className="ess-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img src="/brand-mark.svg" alt="" width="32" height="32"/>
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {lang === 'th' ? snapshot.settings.company_name_th : snapshot.settings.company_name_en}
            </div>
            <div style={{ fontSize: 11, color: 'var(--quiet)' }}>{t.employeeSelfEyebrow}</div>
          </div>
        </div>

        <div className="toolbar-group">
          {!employeeOnly && <select
            className="select"
            value={me.id}
            onChange={(e) => setActiveEmployeeId(e.target.value)}
            aria-label="Select employee persona"
          >
            {activeEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.emp_code} · {lang === 'th' ? `${emp.full_name_th} (${emp.nickname_th})` : emp.full_name_en}
              </option>
            ))}
          </select>}
          {!employeeOnly && <button className="btn btn-primary" onClick={() => setRole('admin')}>
            {lang === 'th' ? 'กลับไปหน้า HR Admin' : 'Switch to HR Admin'}
          </button>}
        </div>
      </header>

      <main className="ess-main">
        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Avatar name={me.full_name_en} color={me.avatar_color} size={52} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 className="page-title" style={{ fontSize: 22 }}>
                  {lang === 'th' ? `สวัสดี, ${me.full_name_th}` : `Welcome, ${me.full_name_en}`}
                </h1>
                <StatusBadge tone="blue">{lang === 'th' ? 'พนักงานประจำ' : 'Employee'}</StatusBadge>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                {me.emp_code} · {lang === 'th' ? me.job_title_th : me.job_title_en} ·{' '}
                {dept ? (lang === 'th' ? dept.name_th : dept.name_en) : ''}
              </div>
            </div>
          </div>

          <button
            className="btn btn-primary"
            onClick={() => {
              setEditingLeave(null);
              setShowLeaveModal(true);
            }}
          >
            <Plus size={14} />
            {lang === 'th' ? 'ยื่นใบลาใหม่' : 'Submit leave request'}
          </button>
        </div>

        <div className="subnav-tabs">
          <button className={`subnav-tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
            {t.essOverview}
          </button>
          <button className={`subnav-tab ${tab === 'leaves' ? 'active' : ''}`} onClick={() => setTab('leaves')}>
            {t.essLeaves} ({myLeaves.length})
          </button>
          <button className={`subnav-tab ${tab === 'payslips' ? 'active' : ''}`} onClick={() => setTab('payslips')}>
            {t.essPayslips} ({myPayslips.length})
          </button>
          <button className={`subnav-tab ${tab === 'profile' ? 'active' : ''}`} onClick={() => setTab('profile')}>
            {t.essProfile}
          </button>
        </div>

        {tab === 'overview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <EmployeeAttendance key={me.id} employeeId={me.id}/>
            <details className="card my-plans">
              <summary>{lang==='th'?'แผนงานของฉัน':'My work plans'} ({plans.length})</summary>
              {plans.map(p=><p key={p.id}><strong>{p.title}</strong> · {p.start.replace('T',' ')} – {p.end.replace('T',' ')} · {p.note}</p>)}
              {plans.length===0&&<p>{lang==='th'?'ยังไม่มีแผนที่ได้รับมอบหมาย':'No assignments yet'}</p>}
            </details>
            <div className="overview-leave-stats" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
              {(['Annual Leave', 'Sick Leave', 'Personal Leave'] as const).map((type) => {
                const b = balances[type];
                return (
                  <div key={type} className="card">
                    <div className="kpi-label">{LEAVE_TYPE_LABELS[type][lang]}</div>
                    <div className="kpi-value">
                      {b.remaining} <span style={{ fontSize: 14, color: 'var(--quiet)' }}>/ {b.quota} {lang === 'th' ? 'วัน' : 'd'}</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--soft)', margin: '8px 0' }}>
                      <div
                        style={{
                          width: `${Math.min(100, Math.round((b.remaining / Math.max(1, b.quota)) * 100))}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'var(--chart-blue)',
                        }}
                      />
                    </div>
                    <div className="kpi-hint">
                      {lang === 'th'
                        ? `ใช้ไปแล้ว ${b.used} วัน · รออนุมัติ ${b.pending} วัน`
                        : `Used ${b.used} · Pending ${b.pending}`}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="overview-grid">
              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
                  {lang === 'th' ? 'สลิปเงินเดือนล่าสุดของคุณ' : 'Latest Paid Payslip'}
                </h3>
                {myPayslips[0] ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--chart-navy)' }}>
                        {formatCurrency(myPayslips[0].net_pay, snapshot.settings.currency)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {formatPeriodLocalized(myPayslips[0].period, lang, snapshot.settings.date_era)} ·{' '}
                        {lang === 'th' ? `หักภาษี ภ.ง.ด.1 ${formatCurrency(myPayslips[0].withholding_tax)}` : `Tax ${formatCurrency(myPayslips[0].withholding_tax)}`}
                      </div>
                    </div>
                    <button className="btn" onClick={() => setSelectedSlip(myPayslips[0])}>
                      <FileText size={14} />
                      {lang === 'th' ? 'เปิดดูสลิป / พิมพ์' : 'View Payslip'}
                    </button>
                  </div>
                ) : (
                  <div style={{ color: 'var(--quiet)' }}>{lang === 'th' ? 'ยังไม่มีสลิปที่จ่ายแล้ว' : 'No paid payslips yet'}</div>
                )}
              </div>

              <div className="card">
                <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>
                  <Calendar size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  {lang === 'th' ? 'วันหยุดนักขัตฤกษ์ถัดไป' : 'Upcoming Public Holidays'}
                </h3>
                {snapshot.holidays
                  .filter((h) => h.date >= today)
                  .slice(0, 3)
                  .map((h) => (
                    <div key={h.date} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span>{lang === 'th' ? h.name_th : h.name_en}</span>
                      <span style={{ color: 'var(--quiet)' }}>
                        {formatDateLocalized(h.date, lang, snapshot.settings.date_era)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'leaves' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {myLeaves.length === 0 ? (
              <div className="card">{lang === 'th' ? 'ยังไม่มีประวัติการลา' : 'No leave requests yet'}</div>
            ) : (
              myLeaves.map((lv) => (
                <div key={lv.id} className="card card-compact" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{LEAVE_TYPE_LABELS[lv.leave_type][lang]}</strong>
                      <StatusBadge
                        tone={lv.status === 'Approved' ? 'green' : lv.status === 'Rejected' ? 'red' : 'amber'}
                      >
                        {LEAVE_STATUS_LABELS[lv.status][lang]}
                      </StatusBadge>
                    </div>
                    <div style={{ fontSize: 12.5, marginTop: 4 }}>
                      {formatDateLocalized(lv.start_date, lang, snapshot.settings.date_era)} –{' '}
                      {formatDateLocalized(lv.end_date, lang, snapshot.settings.date_era)} · {lv.working_days}{' '}
                      {lang === 'th' ? 'วันทำงาน' : 'working days'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>{lv.reason}</div>
                  </div>

                  {lv.status === 'Pending' && (
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingLeave(lv);
                        setShowLeaveModal(true);
                      }}
                    >
                      <Edit3 size={13} />
                      {lang === 'th' ? 'แก้ไขคำขอ' : 'Edit request'}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'payslips' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {myPayslips.map((rec) => (
              <div key={rec.id} className="card card-compact" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    {formatPeriodLocalized(rec.period, lang, snapshot.settings.date_era)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {lang === 'th'
                      ? `รายได้รวม ${formatCurrency(rec.gross_pay)} · หัก SSO ${formatCurrency(rec.sso_employee)} · PVD ${formatCurrency(rec.pvd_employee)} · ภาษี ${formatCurrency(rec.withholding_tax)}`
                      : `Gross ${formatCurrency(rec.gross_pay)} · SSO ${formatCurrency(rec.sso_employee)} · PVD ${formatCurrency(rec.pvd_employee)} · WHT ${formatCurrency(rec.withholding_tax)}`}
                  </div>
                </div>
                <div className="toolbar-group">
                  <strong style={{ fontSize: 15, color: 'var(--chart-navy)' }}>
                    {formatCurrency(rec.net_pay, snapshot.settings.currency)}
                  </strong>
                  <button className="btn btn-sm btn-primary" onClick={() => setSelectedSlip(rec)}>
                    <FileText size={13} />
                    {lang === 'th' ? 'ดูสลิป / พิมพ์' : 'View / Print'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'profile' && (
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () => client.updateSelfProfile(profileForm),
                lang === 'th' ? 'อัปเดตข้อมูลส่วนตัวเรียบร้อย' : 'Profile updated',
              );
            }}
          >
            <div className="info-banner">
              <span>
                <User size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                {lang === 'th'
                  ? 'ตำแหน่งงาน แผนก เงินเดือน และวันเริ่มงานดูแลโดยฝ่ายบุคคล (HR) คุณสามารถแก้ไขข้อมูลติดต่อและบัญชีรับเงินเดือนได้ด้านล่าง'
                  : 'Job title, department, salary, and start date are maintained by HR. Update your personal details below.'}
              </span>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>{lang === 'th' ? 'เบอร์โทรศัพท์' : 'Phone'}</label>
                <input
                  className="input"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
              </div>
              <div className="field">
                <label>{lang === 'th' ? 'ที่อยู่ปัจจุบัน' : 'Location'}</label>
                <input
                  className="input"
                  value={profileForm.location}
                  onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
                />
              </div>
              <div className="field">
                <label>{lang === 'th' ? 'ธนาคารรับเงินเดือน' : 'Bank'}</label>
                <input
                  className="input"
                  value={profileForm.bank_name}
                  onChange={(e) => setProfileForm({ ...profileForm, bank_name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>{lang === 'th' ? 'เลขบัญชี (แสดงแบบย่อ)' : 'Masked Account'}</label>
                <input
                  className="input"
                  value={profileForm.bank_account_masked}
                  onChange={(e) => setProfileForm({ ...profileForm, bank_account_masked: e.target.value })}
                />
              </div>
              <div className="field full">
                <label>{lang === 'th' ? 'แนะนำตัว / ความถนัด' : 'Bio'}</label>
                <textarea
                  className="textarea"
                  value={profileForm.about_th}
                  onChange={(e) => setProfileForm({ ...profileForm, about_th: e.target.value })}
                />
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <button className="btn btn-primary" type="submit">
                {lang === 'th' ? 'บันทึกข้อมูลส่วนตัว' : 'Save basic info'}
              </button>
            </div>
          </form>
        )}
      </main>

      {showLeaveModal && (
        <LeaveRequestModal
          isSelfService
          defaultEmployeeId={me.id}
          existing={editingLeave}
          onClose={() => setShowLeaveModal(false)}
        />
      )}

      {selectedSlip && (
        <PayslipModal
          record={selectedSlip}
          employee={me}
          onClose={() => setSelectedSlip(null)}
        />
      )}
    </div>
  );
}
