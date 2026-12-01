import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../server/app.ts';
import { SqliteWorkspaceDb } from '../server/db.ts';
import { THAI_HOLIDAYS_2026 } from '../shared/seedData.ts';
import {
  calculateLeaveDays,
  calculateThaiPayroll,
  wouldCreateReportingCycle,
} from '../shared/thaiRules.ts';
import type { Employee, WorkspaceSnapshot } from '../shared/types.ts';

test('Thai 2026 SSO wage cap (17,500 THB -> max 875 THB) and progressive PND.1 tax', () => {
  const highEarner = calculateThaiPayroll({
    base_salary: 68_000,
    bonus: 0,
    allowance: 1_000,
    other_deductions: 0,
    pvd_rate: 0.05,
    extra_tax_allowance: 0,
    sso_rate: 0.05,
    sso_wage_cap: 17_500,
  });

  assert.equal(highEarner.sso_employee, 875);
  assert.equal(highEarner.sso_employer, 875);
  assert.equal(highEarner.pvd_employee, 3_400);
  assert.ok(highEarner.withholding_tax > 0);
  assert.equal(
    highEarner.net_pay,
    highEarner.gross_pay -
      (highEarner.sso_employee + highEarner.pvd_employee + highEarner.withholding_tax),
  );

  // Under minimum tax threshold: 15,000 THB/mo -> 5% SSO = 750 THB, 0 PIT tax
  const entryEarner = calculateThaiPayroll({
    base_salary: 15_000,
    bonus: 0,
    allowance: 0,
    other_deductions: 0,
    pvd_rate: 0,
    extra_tax_allowance: 0,
    sso_rate: 0.05,
    sso_wage_cap: 17_500,
  });

  assert.equal(entryEarner.sso_employee, 750);
  assert.equal(entryEarner.withholding_tax, 0);
});

test('Thai holiday-aware leave working days exclude Songkran and weekends', () => {
  // 2026-04-13..2026-04-15 are Songkran holidays (Mon-Wed), 2026-04-16..17 are Thu-Fri
  const result = calculateLeaveDays('2026-04-13', '2026-04-17', THAI_HOLIDAYS_2026);
  assert.equal(result.calendar_days, 5);
  assert.equal(result.working_days, 2);
});

test('Reporting line cycle prevention detects direct and indirect loops', () => {
  const emps = [
    { id: 'e1', reports_to: null },
    { id: 'e2', reports_to: 'e1' },
    { id: 'e3', reports_to: 'e2' },
  ] as Employee[];

  assert.equal(wouldCreateReportingCycle('e1', 'e3', emps), true);
  assert.equal(wouldCreateReportingCycle('e2', 'e2', emps), true);
  assert.equal(wouldCreateReportingCycle('e3', 'e1', emps), false);
});

test('Express + SQLite full API lifecycle: seed, leave approval, hire, payroll lock, PDF, reset', async () => {
  const tmpUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'siamnext-uploads-'));
  const db = new SqliteWorkspaceDb(':memory:');
  const app = createApp(db, { uploadsDir: tmpUploads, staticDir: path.join(tmpUploads, 'none') });
  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const bootRes = await fetch(`${baseUrl}/api/bootstrap`);
    assert.equal(bootRes.status, 200);
    const snap = (await bootRes.json()) as WorkspaceSnapshot;
    assert.equal(snap.employees.length, 20);
    assert.equal(snap.departments.length, 5);
    assert.equal(snap.jobs.length, 5);
    assert.equal(snap.candidates.length, 14);

    // 1. Approve leave lv-01 -> edit resets to Pending
    const approveRes = await fetch(`${baseUrl}/api/leaves/lv-01`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Approved' }),
    });
    assert.equal(approveRes.status, 200);
    const approved = (await approveRes.json()) as { status: string };
    assert.equal(approved.status, 'Approved');

    // 2. Hire candidate cand-01 -> creates SN-0021
    const hireRes = await fetch(`${baseUrl}/api/candidates/cand-01/hire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(hireRes.status, 200);
    const hiredPayload = (await hireRes.json()) as { employee: Employee; candidate: { stage: string } };
    assert.equal(hiredPayload.candidate.stage, 'Hired');
    assert.equal(hiredPayload.employee.emp_code, 'SN-0021');

    // 3. Edit draft payroll -> Mark paid -> verify locked (403)
    const editPayRes = await fetch(`${baseUrl}/api/payroll/pay-202611-emp-05`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bonus: 5000 }),
    });
    assert.equal(editPayRes.status, 200);

    const markPaidRes = await fetch(`${baseUrl}/api/payroll/pay-202611-emp-05/pay`, {
      method: 'POST',
    });
    assert.equal(markPaidRes.status, 200);

    const editLockedRes = await fetch(`${baseUrl}/api/payroll/pay-202611-emp-05`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bonus: 9999 }),
    });
    assert.equal(editLockedRes.status, 403);

    // 4. PDF resume magic-header validation
    const invalidPdfRes = await fetch(`${baseUrl}/api/candidates/cand-02/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'fake.pdf',
        base64: Buffer.from('NOT_A_PDF').toString('base64'),
      }),
    });
    assert.equal(invalidPdfRes.status, 400);

    const validPdfRes = await fetch(`${baseUrl}/api/candidates/cand-02/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'resume.pdf',
        base64: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64'),
      }),
    });
    assert.equal(validPdfRes.status, 200);

    // 5. UTF-8 BOM CSV Export (fetch.text() strips BOM per spec, so inspect raw bytes)
    const csvRes = await fetch(`${baseUrl}/api/export/employees`);
    assert.equal(csvRes.status, 200);
    const csvBuf = Buffer.from(await csvRes.arrayBuffer());
    assert.deepEqual(Array.from(csvBuf.subarray(0, 3)), [0xef, 0xbb, 0xbf]);
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.includes('SN-0021'));

    // 6. Reset restores clean 20-employee seed
    const resetRes = await fetch(`${baseUrl}/api/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetSnap = (await resetRes.json()) as WorkspaceSnapshot;
    assert.equal(resetSnap.employees.length, 20);
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpUploads, { recursive: true, force: true });
  }
});
