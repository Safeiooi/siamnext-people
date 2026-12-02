import writeXlsxFile, { type SheetData } from "write-excel-file/universal";
import type { AttendanceReport } from "./attendanceReport.ts";
import type { Language } from "./types.ts";
import {
  actionName,
  employeeTotals,
  leaveName,
  leaveStatus,
  reportTime,
} from "./reportPresentation.ts";

export async function attendanceWorkbook(
  report: AttendanceReport,
  scope: string,
  lang: Language = "th",
) {
  const th = lang === "th",
    t = (a: string, b: string) => (th ? a : b);
  const makeSheet = (
    name: string,
    headers: string[],
    widths: number[],
    rows: SheetData,
  ) => ({
    sheet: name,
    stickyRowsCount: 1,
    columns: widths.map((width) => ({ width })),
    data: [
      headers.map((value) => ({
        value,
        fontWeight: "bold" as const,
        color: "#FFFFFF",
        backgroundColor: "#20504D",
      })),
      ...rows,
    ],
  });
  const period = report.filter.date;
  const totals = report.totals;
  const work = t("ทำงาน (นาที)", "Work (min)"),
    rest = t("พักเบรก (นาที)", "Break (min)"),
    lunch = t("กลางวัน (นาที)", "Lunch (min)");
  const approved = t("ลาอนุมัติ (วันทำงาน)", "Approved leave (days)"),
    pending = t("ลารออนุมัติ (วันทำงาน)", "Pending leave (days)");
  const date = t("วันที่", "Date"),
    code = t("รหัสพนักงาน", "Employee code"),
    name = t("พนักงาน", "Employee"),
    department = t("แผนก", "Department");
  const rows = report.rows;
  const sheets = [
    makeSheet(
      t("สรุป", "Summary"),
      [t("รายการ", "Measure"), t("ค่า", "Value")],
      [33, 54],
      [
        [t("ช่วงรายงาน", "Period"), period],
        [t("ขอบเขต", "Scope"), scope],
        [
          t("ข้อมูล ณ (กรุงเทพฯ)", "As of (Bangkok)"),
          new Date(report.asOf).toLocaleString("sv-SE", {
            timeZone: "Asia/Bangkok",
          }),
        ],
        [work, totals.workMinutes],
        [rest, totals.breakMinutes],
        [lunch, totals.lunchMinutes],
        [approved, totals.approvedLeaveDays],
        [pending, totals.pendingLeaveDays],
        [t("เข้างาน (ครั้ง)", "Clock-ins"), totals.checkIns],
        [t("ออกงาน (ครั้ง)", "Clock-outs"), totals.checkOuts],
      ],
    ),
    makeSheet(
      t("รายบุคคล", "Employees"),
      [code, name, department, work, rest, lunch, approved, pending],
      [17, 31, 26, 18, 18, 18, 20, 22],
      employeeTotals(report).map((p) => [
        p.code,
        th ? p.nameTh : p.nameEn,
        th ? p.departmentTh : p.departmentEn,
        p.work,
        p.rest,
        p.lunch,
        p.approved,
        p.pending,
      ]),
    ),
    makeSheet(
      t("รายวัน", "Daily"),
      [
        date,
        code,
        name,
        department,
        t("เข้าครั้งแรก", "First clock-in"),
        t("ออกครั้งสุดท้าย", "Last clock-out"),
        work,
        rest,
        lunch,
        approved,
        pending,
        t("สถานะกะ", "Shift status"),
      ],
      [16, 17, 31, 26, 19, 19, 18, 18, 18, 20, 22, 22],
      rows.map((r) => [
        r.date,
        r.employeeCode,
        th ? r.employeeNameTh : r.employeeNameEn,
        th ? r.departmentNameTh : r.departmentNameEn,
        reportTime(r.firstIn),
        reportTime(r.lastOut),
        r.workMinutes,
        r.breakMinutes,
        r.lunchMinutes,
        r.approvedLeaveDays,
        r.pendingLeaveDays,
        r.openShift ? t("ยังไม่ออกงาน", "Open shift") : "",
      ]),
    ),
    makeSheet(
      t("รายการลงเวลา", "Clock events"),
      [
        date,
        code,
        name,
        t("รายการ", "Event"),
        t("เวลา (กรุงเทพฯ)", "Time (Bangkok)"),
        t("สถานที่ทำงาน", "Work mode"),
      ],
      [16, 17, 31, 22, 22, 18],
      rows.flatMap((r) =>
        r.events.map((e) => [
          r.date,
          r.employeeCode,
          th ? r.employeeNameTh : r.employeeNameEn,
          actionName(e.action, lang),
          reportTime(e.at),
          e.workMode === "office"
            ? t("ออฟฟิศ", "Office")
            : e.workMode === "wfh"
              ? "WFH"
              : "",
        ]),
      ),
    ),
    makeSheet(
      t("รายการลา", "Leave records"),
      [date, code, name, t("ประเภทการลา", "Leave type"), t("สถานะ", "Status")],
      [16, 17, 31, 25, 21],
      rows.flatMap((r) =>
        r.leaves.map((l) => [
          r.date,
          r.employeeCode,
          th ? r.employeeNameTh : r.employeeNameEn,
          leaveName(l.type, lang),
          leaveStatus(l.status, lang),
        ]),
      ),
    ),
  ];
  return writeXlsxFile(sheets).toBlob();
}
