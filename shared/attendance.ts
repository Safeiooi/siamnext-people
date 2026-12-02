import { appendActivity, DomainError } from "./domainEngine.ts";
import type { WorkspaceSnapshot } from "./types.ts";

export type AttendanceAction =
  "check_in" | "break_start" | "lunch_start" | "resume" | "check_out";
export type AttendanceState = "off" | "working" | "break" | "lunch";
interface Coordinates {
  latitude: number;
  longitude: number;
}
export interface OfficeGeofence extends Coordinates {
  radiusMeters: number;
}
export interface CheckInLocation extends Coordinates {
  mode: "office" | "wfh";
  accuracyMeters: number;
}
export interface RecordedLocation extends CheckInLocation {
  office?: OfficeGeofence;
  distanceMeters?: number;
}
export interface AttendanceEvent {
  id: string;
  employee_id: string;
  action: AttendanceAction;
  at: string;
  location?: RecordedLocation;
}

function validCoordinates(point: Coordinates | undefined): boolean {
  return (
    !!point &&
    Number.isFinite(point.latitude) &&
    Math.abs(point.latitude) <= 90 &&
    Number.isFinite(point.longitude) &&
    Math.abs(point.longitude) <= 180
  );
}

export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const radians = Math.PI / 180;
  const halfLat = ((b.latitude - a.latitude) * radians) / 2;
  const halfLon = ((b.longitude - a.longitude) * radians) / 2;
  const haversine =
    Math.sin(halfLat) ** 2 +
    Math.cos(a.latitude * radians) *
      Math.cos(b.latitude * radians) *
      Math.sin(halfLon) ** 2;
  return (
    2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, haversine))))
  );
}

export function setOfficeGeofence(
  snapshot: WorkspaceSnapshot,
  office: OfficeGeofence | null,
) {
  if (office === null) {
    snapshot.settings.officeGeofence = null;
  } else {
    if (
      !validCoordinates(office) ||
      !Number.isFinite(office.radiusMeters) ||
      office.radiusMeters <= 0
    ) {
      throw new DomainError(
        "พิกัดออฟฟิศหรือรัศมีไม่ถูกต้อง / Enter valid office coordinates and a positive radius",
      );
    }
    const { latitude, longitude, radiusMeters } = office;
    snapshot.settings.officeGeofence = { latitude, longitude, radiusMeters };
  }
  return snapshot.settings;
}

function verifyLocation(
  office: OfficeGeofence | null,
  location?: CheckInLocation,
): RecordedLocation {
  if (
    !location ||
    !validCoordinates(location) ||
    !Number.isFinite(location.accuracyMeters) ||
    location.accuracyMeters < 0 ||
    (location.mode !== "office" && location.mode !== "wfh")
  ) {
    throw new DomainError(
      "กรุณาเลือกสถานที่ทำงานและอนุญาตการใช้พิกัด / Select your work location and allow location access",
    );
  }
  const { mode, latitude, longitude, accuracyMeters } = location;
  const recorded: RecordedLocation = {
    mode,
    latitude,
    longitude,
    accuracyMeters,
  };
  if (mode === "office") {
    if (!office)
      throw new DomainError(
        "HR ยังไม่ได้ตั้งพิกัดออฟฟิศ / HR has not set the office location",
        409,
      );
    const distance = distanceMeters(office, location);
    if (distance > office.radiusMeters) {
      throw new DomainError(
        `อยู่นอกรัศมีออฟฟิศ / Outside office radius (${Math.ceil(distance)} m / ${office.radiusMeters} m)`,
        422,
      );
    }
    recorded.distanceMeters = distance;
    recorded.office = { ...office };
  }
  return recorded;
}

const states: Record<AttendanceAction, AttendanceState> = {
  check_in: "working",
  break_start: "break",
  lunch_start: "lunch",
  resume: "working",
  check_out: "off",
};
const nextActions: Record<AttendanceState, readonly AttendanceAction[]> = {
  off: ["check_in"],
  working: ["break_start", "lunch_start", "check_out"],
  break: ["resume"],
  lunch: ["resume"],
};
const descriptions: Record<AttendanceAction, [string, string]> = {
  check_in: ["เข้างาน", "checked in"],
  break_start: ["เริ่มพักเบรก", "started a break"],
  lunch_start: ["เริ่มพักกลางวัน", "started lunch"],
  resume: ["กลับเข้าทำงาน", "resumed work"],
  check_out: ["ออกงาน", "checked out"],
};

export function attendanceState(
  events: readonly AttendanceEvent[],
  employeeId: string,
): AttendanceState {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].employee_id === employeeId) return states[events[i].action];
  }
  return "off";
}

export function allowedAttendanceActions(
  state: AttendanceState,
): readonly AttendanceAction[] {
  return nextActions[state];
}

export function recordAttendance(
  snapshot: WorkspaceSnapshot,
  employeeId: string,
  action: AttendanceAction,
  requestId: string,
  now = new Date(),
  location?: CheckInLocation,
): AttendanceEvent {
  const employee = snapshot.employees.find(
    (e) => e.id === employeeId && e.status === "Active",
  );
  if (!employee)
    throw new DomainError(
      "ต้องเป็นพนักงานที่มีสถานะปฏิบัติงาน / Active employee required",
      403,
    );
  if (!Object.hasOwn(states, action))
    throw new DomainError("รายการลงเวลาไม่ถูกต้อง / Invalid attendance action");
  if (
    typeof requestId !== "string" ||
    !/^[a-zA-Z0-9-]{12,80}$/.test(requestId)
  ) {
    throw new DomainError("รหัสรายการไม่ถูกต้อง / Invalid attendance request ID");
  }
  const previous = snapshot.attendance.find(
    (e) => e.employee_id === employeeId && e.id === requestId,
  );
  if (previous) {
    if (previous.action === action) return previous;
    throw new DomainError(
      "รหัสรายการนี้ถูกใช้งานแล้ว / Request ID already used",
      409,
    );
  }
  const current = attendanceState(snapshot.attendance, employeeId);
  if (!allowedAttendanceActions(current).includes(action)) {
    throw new DomainError(
      "สถานะการลงเวลาเปลี่ยนแล้ว กรุณาตรวจสอบก่อนลงเวลาอีกครั้ง / Invalid attendance transition",
      409,
    );
  }
  const event: AttendanceEvent = {
    id: requestId,
    employee_id: employeeId,
    action,
    at: now.toISOString(),
  };
  if (action === "check_in")
    event.location = verifyLocation(snapshot.settings.officeGeofence, location);
  snapshot.attendance.push(event);
  if (action === "check_out") {
    // Preserve imported totals and credit only completed working intervals in this shift.
    let workedMs = 0;
    let finish = now.getTime();
    for (let i = snapshot.attendance.length - 2; i >= 0; i--) {
      const prior = snapshot.attendance[i];
      if (prior.employee_id !== employeeId) continue;
      const time = Date.parse(prior.at);
      if (states[prior.action] === "working")
        workedMs += Math.max(0, finish - time);
      if (prior.action === "check_in") break;
      finish = time;
    }
    employee.attendance_minutes += Math.floor(workedMs / 60000);
  }
  const [th, en] = descriptions[action];
  appendActivity(
    snapshot,
    employee.full_name_th,
    employee.full_name_th + " " + th,
    employee.full_name_en + " " + en,
    "attendance",
    event.id,
  );
  return event;
}
