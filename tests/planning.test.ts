import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { SqliteWorkspaceDb } from "../server/db.ts";
import { createSeedSnapshot } from "../shared/seedData.ts";
import {
  savePlan,
  assignedTo,
  monthPlans,
  type WorkPlan,
} from "../shared/planning.ts";
import { employeeView, identify, issueTicket } from "../server/access.ts";
import { createApp } from "../server/app.ts";
import type { AddressInfo } from "node:net";

const plan: Omit<WorkPlan, "id"> = {
  title: "December roster",
  scope: "organization",
  target: "",
  start: "2026-11-30T22:00",
  end: "2026-12-01T06:00",
  status: "planned",
  note: "",
};
test("plans survive SQLite reopen; cross-month shift appears in both months", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hr-test-")),
    file = path.join(dir, "test.sqlite");
  try {
    const a = new SqliteWorkspaceDb(file, true);
    assert.equal(a.readSnapshot().employees.length, 0);
    const p = a.mutate((s) => savePlan(s, plan));
    a.close();
    const b = new SqliteWorkspaceDb(file, true);
    try {
      assert.equal(b.readSnapshot().workPlans[0].id, p.id);
      for (const month of ["2026-11", "2026-12"])
        assert.equal(monthPlans(b.readSnapshot(), month).length, 1);
      assert.throws(() =>
        b.mutate((s) => savePlan(s, { ...plan, end: plan.start })),
      );
      assert.throws(() =>
        b.mutate((s) =>
          savePlan(s, { ...plan, scope: "team", target: "missing" }),
        ),
      );
    } finally {
      b.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("employee sees personal, organization, department and direct team plans only", () => {
  const s = createSeedSnapshot(),
    e = s.employees.find((e) => e.department_id && e.reports_to)!;
  for (const [scope, target] of [
    ["person", e.id],
    ["department", e.department_id],
    ["team", e.reports_to],
    ["organization", ""],
    ["person", s.employees.find((p) => p.id !== e.id)!.id],
  ] as const) {
    savePlan(s, { ...plan, scope, target: target ?? "" });
  }
  const view = employeeView(s, e.id);
  assert.equal(view.workPlans.length, 4);
  assert.equal(view.employees.length, 1);
  assert.equal(view.accessGrants.length, 0);
  assert(view.workPlans.every((p) => assignedTo(s, p, e.id)));
  assert(
    view.payroll.every((p) => p.employee_id === e.id && p.status === "Paid"),
  );
});
test("cloud API enforces signed identity and blocks employee access to HR reports", async () => {
  const db = new SqliteWorkspaceDb(":memory:");
  const old = process.env.HR_ACCESS_KEY;
  process.env.HR_ACCESS_KEY = "test-only-signing-key";
  const app = createApp(db, { cloud: true }),
    server = app.listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    assert.equal((await fetch(base + "/api/bootstrap")).status, 401);
    const id = db
        .readSnapshot()
        .employees.find((e) => e.status === "Active")!.id,
      ticket = issueTicket(id, process.env.HR_ACCESS_KEY, 1);
    assert.equal(identify(ticket + "x", process.env.HR_ACCESS_KEY), undefined);
    const hdr = { Cookie: "sn_session=" + ticket, "x-employee-id": "other" };
    const view = await (
      await fetch(base + "/api/bootstrap", { headers: hdr })
    ).json();
    assert.deepEqual(
      view.employees.map((e: { id: string }) => e.id),
      [id],
    );
    assert.equal(
      (
        await fetch(base + "/api/reports/email", {
          method: "POST",
          headers: hdr,
        })
      ).status,
      403,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    if (old === undefined) delete process.env.HR_ACCESS_KEY;
    else process.env.HR_ACCESS_KEY = old;
  }
});
