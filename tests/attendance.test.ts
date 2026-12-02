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
  distanceMeters,
  recordAttendance,
  setOfficeGeofence,
  type AttendanceAction,
  type CheckInLocation,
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

const wfh: CheckInLocation = {
  mode: "wfh",
  latitude: 13.742,
  longitude: 100.524,
  accuracyMeters: 8,
};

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
      action === "check_in" ? wfh : undefined,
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
    oldFile.exec("DROP TABLE check_in_locations");
    oldFile
      .prepare(
        "INSERT INTO attendance_events (id,employee_id,action,at) VALUES (?,?,?,?)",
      )
      .run("historic-event", id, "check_out", "2026-11-30T00:00:00Z");
    oldFile.exec(
      "UPDATE workspace_kv SET value=json_remove(value,'$.officeGeofence') WHERE key='settings'",
    );
    oldFile.close();
    const upgraded = new SqliteWorkspaceDb(file);
    assert.equal(upgraded.readSnapshot().attendance[0].location, undefined);
    assert.equal(upgraded.readSnapshot().settings.officeGeofence, null);
    upgraded.mutate((s) =>
      recordAttendance(s, id, "check_in", "recorded-request", new Date(), wfh),
    );
    upgraded.close();
    const restored = new SqliteWorkspaceDb(file);
    try {
      assert.equal(
        attendanceState(restored.readSnapshot().attendance, id),
        "working",
      );
      assert.deepEqual(restored.readSnapshot().attendance[1].location, wfh);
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
          location: wfh,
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
    assert.deepEqual(record.location, wfh);
    const changeOffice = (id: string, officeGeofence: unknown) =>
      fetch(url + "/settings/office-geofence", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: cookie(id) },
        body: JSON.stringify({ officeGeofence }),
      });
    const office = { latitude: -34, longitude: 170, radiusMeters: 200 };
    assert.equal((await changeOffice(me.id, office)).status, 403);
    assert.equal(
      (await changeOffice("admin", { ...office, latitude: "-34" })).status,
      400,
    );
    assert.equal((await changeOffice("admin", office)).status, 200);
    await fetch(url + "/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie("admin") },
      body: JSON.stringify({ officeGeofence: null }),
    });
    assert.deepEqual(db.readSnapshot().settings.officeGeofence, office);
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

test("office check-in verifies coordinates and radius; WFH records coordinates independently", () => {
  const s = createSeedSnapshot(),
    id = s.employees[0].id,
    now = new Date();
  const office = { latitude: -41, longitude: 179.999, radiusMeters: 250 };
  const atOffice: CheckInLocation = {
    latitude: -41,
    longitude: -179.999,
    mode: "office",
    accuracyMeters: 5,
  };
  const enter = (location?: CheckInLocation) =>
    recordAttendance(s, id, "check_in", "test-location-1", now, location);
  assert.throws(() => enter(atOffice), /HR/);
  setOfficeGeofence(s, office);
  assert.throws(() => enter(), /location/);
  assert.throws(() => enter({ ...atOffice, latitude: 91 }), /location/);
  assert.throws(() => enter({ ...atOffice, longitude: -181 }), /location/);
  assert.throws(() => enter({ ...atOffice, accuracyMeters: -1 }), /location/);
  assert.throws(
    () => enter({ ...atOffice, mode: "remote" as "wfh" }),
    /location/,
  );
  assert.throws(
    () => enter({ ...atOffice, longitude: 179 }),
    /Outside office radius/,
  );
  assert.equal(s.attendance.length, 0);
  const exactDistance = distanceMeters(office, atOffice);
  assert(exactDistance > 160 && exactDistance < 175);
  setOfficeGeofence(s, { ...office, radiusMeters: exactDistance });
  const located = enter(atOffice);
  assert.equal(located.location?.distanceMeters, exactDistance);
  assert.equal(located.location?.office?.radiusMeters, exactDistance);
  setOfficeGeofence(s, null);
  assert.deepEqual(enter(atOffice), located);
  const out = recordAttendance(s, id, "check_out", "test-location-2", now, wfh);
  assert.equal(out.location, undefined);
  const remote = recordAttendance(
    s,
    id,
    "check_in",
    "test-location-3",
    now,
    wfh,
  );
  assert.deepEqual(remote.location, wfh);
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
