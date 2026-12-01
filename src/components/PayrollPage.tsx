import React, { useMemo, useState } from 'react';
import { Check, Download, Edit3, FileText, Lock, Play } from 'lucide-react';
import {
  calculateThaiPayroll,
  formatCurrency,
  formatPeriodLocalized,
} from '../../shared/thaiRules.ts';
import type { Employee, PayrollRecord } from '../../shared/types.ts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { PAYROLL_STATUS_LABELS, UI_TEXT } from '../i18n/dictionary.ts';
import { Avatar, Modal, PayslipModal, StatusBadge } from './Common.tsx';

export function PayrollPage() {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const t = UI_TEXT[lang];
  const [period, setPeriod] = useState(()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Bangkok'}).slice(0,7));
  const [editingRow, setEditingRow] = useState<PayrollRecord | null>(null);
  const [slipPair, setSlipPair] = useState<{ record: PayrollRecord; employee: Employee } | null>(null);

  const periodRows = useMemo(
    () => snapshot.payroll.filter((p) => p.period === period),
    [snapshot.payroll, period],
  );

  const totalNet = periodRows.reduce((s, r) => s + r.net_pay, 0);
  const totalSso = periodRows.reduce((s, r) => s + r.sso_employee + r.sso_employer, 0);
  const totalPvd = periodRows.reduce((s, r) => s + r.pvd_employee + r.pvd_employer, 0);
  const totalTax = periodRows.reduce((s, r) => s + r.withholding_tax, 0);
  const paidCount = periodRows.filter((r) => r.status === 'Paid').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="eyebrow">{lang === 'th' ? 'บัญชีเงินเดือนและภาษีไทย' : 'THAI PAYROLL & TAX'}</div>
          <h1 className="page-title">{t.navPayroll}</h1>
          <p className="page-subtitle">
            {lang === 'th'
              ? 'คำนวณเงินเดือน ประกันสังคม ม.33 (เพดาน ฿17,500) กองทุนสำรองเลี้ยงชีพ (PVD) และภาษีหัก ณ ที่จ่าย ภ.ง.ด.1 อัตโนมัติ'
              : 'Monthly Thai payroll with 2026 SSO (฿17,500 cap), PVD, PND.1 withholding tax, and e-Payslips.'}
          </p>
        </div>

        <div className="toolbar-group">
          <input
            type="month"
            className="input"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
          <button
            className="btn"
            onClick={() => client.downloadExportCsv('payroll', snapshot, period)}
          >
            <Download size={14} />
            {lang === 'th' ? 'ส่งออก CSV' : 'Export CSV'}
          </button>
          <button
            className="btn btn-primary"
            onClick={() =>
              runAction(
                () => client.generatePayroll(period),
                lang === 'th'
                  ? `จัดเตรียมงวดเงินเดือน ${formatPeriodLocalized(period, 'th', snapshot.settings.date_era)} แล้ว`
                  : `Prepared payroll for ${period}`,
              )
            }
          >
            <Play size={14} />
            {lang === 'th' ? 'จัดเตรียมงวดเงินเดือน' : 'Prepare payroll'}
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">{lang === 'th' ? 'ยอดจ่ายสุทธิรวม (Net Payroll)' : 'Total net payroll'}</div>
          <div className="kpi-value">{formatCurrency(totalNet, snapshot.settings.currency)}</div>
          <div className="kpi-hint">{formatPeriodLocalized(period, lang, snapshot.settings.date_era)}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{lang === 'th' ? 'สถานะการจ่ายงวดนี้' : 'Payments recorded'}</div>
          <div className="kpi-value">
            {paidCount} / {periodRows.length}
          </div>
          <div className="kpi-hint">{lang === 'th' ? 'คน (ยืนยันจ่ายแล้วล็อกแก้ไข)' : 'Locked once marked paid'}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{lang === 'th' ? 'ประกันสังคม + PVD รวม (2 ฝั่ง)' : 'SSO + PVD (Emp + Co)'}</div>
          <div className="kpi-value">{formatCurrency(totalSso + totalPvd, snapshot.settings.currency)}</div>
          <div className="kpi-hint">
            SSO {formatCurrency(totalSso, snapshot.settings.currency)} · PVD {formatCurrency(totalPvd, snapshot.settings.currency)}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">{lang === 'th' ? 'ภาษีหัก ณ ที่จ่าย ภ.ง.ด.1 รวม' : 'Total PND.1 WHT'}</div>
          <div className="kpi-value">{formatCurrency(totalTax, snapshot.settings.currency)}</div>
          <div className="kpi-hint">{lang === 'th' ? 'คำนวณแบบขั้นบันได 0%–35%' : 'Progressive PIT brackets'}</div>
        </div>
      </div>

      {periodRows.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>
            {lang === 'th'
              ? `ยังไม่มีข้อมูลเงินเดือนสำหรับงวด ${formatPeriodLocalized(period, 'th', snapshot.settings.date_era)}`
              : `No payroll records prepared for ${period}`}
          </div>
          <button
            className="btn btn-primary"
            onClick={() =>
              runAction(() => client.generatePayroll(period), lang === 'th' ? 'สร้างงวดเงินเดือนแล้ว' : 'Payroll generated')
            }
          >
            {lang === 'th' ? 'กดเพื่อจัดเตรียมงวดเงินเดือนอัตโนมัติ' : 'Prepare payroll now'}
          </button>
        </div>
      ) : (
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{lang === 'th' ? 'พนักงาน' : 'Employee'}</th>
                  <th>{lang === 'th' ? 'เงินเดือนฐาน' : 'Base Salary'}</th>
                  <th>{lang === 'th' ? 'โบนัส/เบี้ยเลี้ยง' : 'Bonus + Allow.'}</th>
                  <th>{lang === 'th' ? 'ประกันสังคม' : 'SSO (5%)'}</th>
                  <th>PVD</th>
                  <th>{lang === 'th' ? 'ภาษี ภ.ง.ด.1' : 'PND.1 Tax'}</th>
                  <th>{lang === 'th' ? 'สุทธิ (Net Pay)' : 'Net Pay'}</th>
                  <th>{lang === 'th' ? 'สถานะ' : 'Status'}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {periodRows.map((row) => {
                  const emp = snapshot.employees.find((e) => e.id === row.employee_id);
                  if (!emp) return null;
                  return (
                    <tr key={row.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Avatar name={emp.full_name_en} color={emp.avatar_color} size={30} />
                          <div>
                            <div style={{ fontWeight: 600 }}>
                              {lang === 'th' ? emp.full_name_th : emp.full_name_en}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--quiet)' }}>
                              {emp.emp_code} · {lang === 'th' ? emp.job_title_th : emp.job_title_en}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{formatCurrency(row.base_salary, snapshot.settings.currency)}</td>
                      <td>{formatCurrency(row.bonus + row.allowance, snapshot.settings.currency)}</td>
                      <td>{formatCurrency(row.sso_employee, snapshot.settings.currency)}</td>
                      <td>{formatCurrency(row.pvd_employee, snapshot.settings.currency)}</td>
                      <td>{formatCurrency(row.withholding_tax, snapshot.settings.currency)}</td>
                      <td style={{ fontWeight: 700, color: 'var(--chart-navy)' }}>
                        {formatCurrency(row.net_pay, snapshot.settings.currency)}
                      </td>
                      <td>
                        <StatusBadge tone={row.status === 'Paid' ? 'green' : 'neutral'}>
                          {row.status === 'Paid' && <Lock size={11} />}
                          {PAYROLL_STATUS_LABELS[row.status][lang]}
                        </StatusBadge>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="toolbar-group" style={{ justifyContent: 'flex-end' }}>
                          <button
                            className="btn btn-sm"
                            onClick={() => setSlipPair({ record: row, employee: emp })}
                          >
                            <FileText size={12} />
                            {lang === 'th' ? 'สลิป' : 'Slip'}
                          </button>
                          {row.status === 'Draft' && (
                            <>
                              <button className="btn btn-sm" onClick={() => setEditingRow(row)}>
                                <Edit3 size={12} />
                                {lang === 'th' ? 'แก้ไข' : 'Edit'}
                              </button>
                              <button
                                className="btn btn-sm btn-blue"
                                onClick={() =>
                                  runAction(
                                    () => client.markPayrollPaid(row.id),
                                    lang === 'th'
                                      ? `ยืนยันจ่ายเงินเดือนให้ ${emp.full_name_th} แล้ว`
                                      : `Marked paid for ${emp.full_name_en}`,
                                  )
                                }
                              >
                                <Check size={12} />
                                {lang === 'th' ? 'ยืนยันจ่าย' : 'Mark paid'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingRow && (
        <EditPayrollModal record={editingRow} onClose={() => setEditingRow(null)} />
      )}

      {slipPair && (
        <PayslipModal
          record={slipPair.record}
          employee={slipPair.employee}
          onClose={() => setSlipPair(null)}
        />
      )}
    </div>
  );
}

function EditPayrollModal({ record, onClose }: { record: PayrollRecord; onClose: () => void }) {
  const { snapshot, lang, client, runAction } = useWorkspace();
  const emp = snapshot.employees.find((e) => e.id === record.employee_id);
  const [base, setBase] = useState(record.base_salary);
  const [bonus, setBonus] = useState(record.bonus);
  const [allowance, setAllowance] = useState(record.allowance);
  const [otherDeductions, setOtherDeductions] = useState(record.other_deductions);
  const [note, setNote] = useState(record.note);

  const preview = calculateThaiPayroll({
    base_salary: base,
    bonus,
    allowance,
    other_deductions: otherDeductions,
    pvd_rate: emp?.pvd_rate ?? snapshot.settings.pvd_default_rate,
    extra_tax_allowance: emp?.extra_tax_allowance ?? 0,
    sso_rate: snapshot.settings.sso_rate,
    sso_wage_cap: snapshot.settings.sso_wage_cap,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        client.updatePayroll(record.id, {
          base_salary: base,
          bonus,
          allowance,
          other_deductions: otherDeductions,
          note,
        }),
      lang === 'th' ? 'ปรับปรุงรายการเงินเดือนและคำนวณภาษีใหม่แล้ว' : 'Payroll updated',
    );
    if (res) onClose();
  };

  return (
    <Modal
      title={`${lang === 'th' ? 'แก้ไขเงินเดือน' : 'Edit payroll'} · ${lang === 'th' ? emp?.full_name_th : emp?.full_name_en}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          </button>
          <button className="btn btn-primary" form="pay-edit-form" type="submit">
            {lang === 'th' ? 'บันทึกการคำนวณ' : 'Save changes'}
          </button>
        </>
      }
    >
      <form id="pay-edit-form" onSubmit={handleSubmit} className="form-grid">
        <div className="field">
          <label>{lang === 'th' ? 'เงินเดือนฐาน (THB)' : 'Base Salary (THB)'}</label>
          <input className="input" type="number" min={0} value={base} onChange={(e) => setBase(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'เบี้ยเลี้ยง / ค่าล่วงเวลา (THB)' : 'Allowance / OT (THB)'}</label>
          <input className="input" type="number" min={0} value={allowance} onChange={(e) => setAllowance(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'โบนัสพิเศษ (THB)' : 'Bonus (THB)'}</label>
          <input className="input" type="number" min={0} value={bonus} onChange={(e) => setBonus(Number(e.target.value))} />
        </div>
        <div className="field">
          <label>{lang === 'th' ? 'หักอื่นๆ (เช่น ขาด/สาย/กยศ.)' : 'Other Deductions'}</label>
          <input className="input" type="number" min={0} value={otherDeductions} onChange={(e) => setOtherDeductions(Number(e.target.value))} />
        </div>
        <div className="field full">
          <label>{lang === 'th' ? 'หมายเหตุงวดจ่าย' : 'Note'}</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>

      <div className="info-banner" style={{ marginTop: 14, marginBottom: 0, flexDirection: 'column', alignItems: 'stretch' }}>
        <div style={{ fontWeight: 700 }}>
          {lang === 'th' ? 'ตัวอย่างคำนวณภาษี & ประกันสังคมอัตโนมัติ' : 'Live Thai Statutory Calculation Preview'}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{lang === 'th' ? 'ประกันสังคม (5%):' : 'SSO (5%):'}</span>
          <strong>{formatCurrency(preview.sso_employee, snapshot.settings.currency)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{lang === 'th' ? `PVD (${Math.round((emp?.pvd_rate ?? 0.05) * 100)}%):` : 'PVD:'}</span>
          <strong>{formatCurrency(preview.pvd_employee, snapshot.settings.currency)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{lang === 'th' ? 'ภาษี ภ.ง.ด.1 ประจำเดือน:' : 'Monthly PND.1 Tax:'}</span>
          <strong>{formatCurrency(preview.withholding_tax, snapshot.settings.currency)}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--blue-faint)', paddingTop: 6 }}>
          <span>{lang === 'th' ? 'เงินได้สุทธิ (Net Pay):' : 'Net Pay:'}</span>
          <strong>{formatCurrency(preview.net_pay, snapshot.settings.currency)}</strong>
        </div>
      </div>
    </Modal>
  );
}
