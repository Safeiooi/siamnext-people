import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import {
  attendanceState,
  recordAttendance,
  type AttendanceAction,
} from "../shared/attendance.ts";
import {
  createLeaveInSnapshot,
  updateLeaveInSnapshot,
} from "../shared/domainEngine.ts";
import { leaveEligibility } from "../shared/leaveEligibility.ts";
import { createSeedSnapshot } from "../shared/seedData.ts";
import { createApp } from "../server/app.ts";
import { SqliteWorkspaceDb } from "../server/db.ts";
import { issueTicket } from "../server/access.ts";

test("overnight shift excludes lunch and breaks; retries do not double-credit minutes", () => {
  const snap = createSeedSnapshot(),
    emp = snap.employees[0];
  const original = emp.attendance_minutes;
  const steps: [AttendanceAction, string][] = [
    ["check_in", "2026-12-01T16:00:00Z"],
    ["break_start", "2026-12-01T17:30:00Z"],
    ["resume", "2026-12-01T17:45:00Z"],
    ["lunch_start", "2026-12-01T20:00:00Z"],
    ["resume", "2026-12-01T20:30:00Z"],
    ["check_out", "2026-12-02T00:00:00Z"],
  ];
  for (const [index, [action, time]] of steps.entries()) {
    const requestId = "test-event-id-" + index;
    const saved = recordAttendance(
      snap,
      emp.id,
      action,
      requestId,
      new Date(time),
    );
    assert.equal(
      recordAttendance(snap, emp.id, action, requestId).id,
      saved.id,
    );
  }
  assert.equal(emp.attendance_minutes - original, 435);
  assert.equal(snap.attendance.length, 6);
  assert.equal(attendanceState(snap.attendance, emp.id), "off");
  assert.throws(() =>
    recordAttendance(snap, emp.id, "check_out", "invalid-sequence"),
  );
  emp.status = "Archived";
  assert.throws(() =>
    recordAttendance(snap, emp.id, "check_in", "archived-account"),
  );
});

test("earlier SQLite files gain attendance history and retain it after restart", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "siamnext-clock-"));
  const file = path.join(directory, "workspace.sqlite");
  try {
    const fixture = new SqliteWorkspaceDb(file);
    const id = fixture.readSnapshot().employees[0].id;
    fixture.close();
    const oldFile = new DatabaseSync(file);
    oldFile.exec("DROP TABLE attendance_events");
    oldFile.close();
    const upgraded = new SqliteWorkspaceDb(file);
    assert.deepEqual(upgraded.readSnapshot().attendance, []);
    upgraded.mutate((s) =>
      recordAttendance(s, id, "check_in", "recorded-request"),
    );
    upgraded.close();
    const restored = new SqliteWorkspaceDb(file);
    try {
      assert.equal(
        attendanceState(restored.readSnapshot().attendance, id),
        "working",
      );
    } finally {
      restored.close();
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("employee attendance uses the signed identity and server clock; HR can read the register", async () => {
  const db = new SqliteWorkspaceDb(":memory:");
  const old = process.env.HR_ACCESS_KEY,
    key = "attendance-test-only";
  process.env.HR_ACCESS_KEY = key;
  const server = createApp(db, { cloud: true }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url =
      "http://127.0.0.1:" + (server.address() as AddressInfo).port + "/api";
    const [me, other] = db.readSnapshot().employees;
    const cookie = (id: string) => "sn_session=" + issueTicket(id, key, 1);
    const post = (identity: string) =>
      fetch(url + "/self/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: identity,
          "x-employee-id": other.id,
        },
        body: JSON.stringify({
          employee_id: other.id,
          at: "2000-01-01T00:00:00Z",
          action: "check_in",
          requestId: "new-check-in-0123",
        }),
      });
    assert.equal((await post("")).status, 401);
    assert.equal((await post(cookie("admin"))).status, 403);
    const before = Date.now(),
      response = await post(cookie(me.id));
    assert.equal(response.status, 201);
    const record = await response.json();
    assert.equal(record.employee_id, me.id);
    assert(Date.parse(record.at) >= before);
    for (const [id, expected] of [
      [me.id, 1],
      [other.id, 0],
      ["admin", 1],
    ] as const) {
      const boot = await fetch(url + "/bootstrap", {
        headers: { Cookie: cookie(id) },
      });
      assert.equal((await boot.json()).attendance.length, expected);
    }
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    db.close();
    if (old === undefined) delete process.env.HR_ACCESS_KEY;
    else process.env.HR_ACCESS_KEY = old;
  }
});

test("leave eligibility covers separate annual allowances, excludes the edited reservation, and flags HR review", () => {
  const s = createSeedSnapshot(),
    employee = s.employees[0];
  s.holidays = [];
  s.leaves = [];
  employee.leave_quota_annual = 1;
  const payload = {
    employee_id: employee.id,
    leave_type: "Annual Leave" as const,
    start_date: "2026-12-31",
    end_date: "2027-01-01",
    reason: "Family",
  };
  const req = createLeaveInSnapshot(s, payload);
  const check = (exclude?: string) =>
    leaveEligibility(
      s,
      employee.id,
      payload.leave_type,
      payload.start_date,
      payload.end_date,
      exclude,
    );
  assert.equal(check().conflicts, true);
  assert.deepEqual(check(req.id).periods, [
    { year: 2026, requested: 1, remaining: 1 },
    { year: 2027, requested: 1, remaining: 1 },
  ]);
  assert.equal(check(req.id).exceedsQuota, false);
  updateLeaveInSnapshot(
    s,
    req.id,
    { end_date: "2027-01-04" },
    { isAdmin: false, actorName: "employee" },
  );
  assert.match(s.activity[0].action_en, /exceeds remaining allowance/);
  assert.equal(s.leaves[0].status, "Pending");
  assert.throws(() =>
    createLeaveInSnapshot(s, {
      ...payload,
      start_date: "2026-02-30",
      end_date: "2026-03-09",
    }),
  );
});
