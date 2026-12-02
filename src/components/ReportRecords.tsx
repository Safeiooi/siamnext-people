import { Fragment, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { AttendanceReport } from "../../shared/attendanceReport.ts";
import {
  actionName,
  elapsed,
  leaveName,
  leaveStatus,
  reportTime,
} from "../../shared/reportPresentation.ts";
import type { Language } from "../../shared/types.ts";

export function ReportRecords({
  report,
  lang,
}: {
  report: AttendanceReport;
  lang: Language;
}) {
  const [includeEmpty, setIncludeEmpty] = useState(false);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState("");
  const t = (a: string, b: string) => (lang === "th" ? a : b);
  const pageSize = 15;
  const rows = includeEmpty
    ? report.rows
    : report.rows.filter(
        (r) =>
          r.events.length ||
          r.leaves.length ||
          r.workMinutes ||
          r.breakMinutes ||
          r.lunchMinutes ||
          r.openShift,
      );
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const visible = rows.slice(current * pageSize, (current + 1) * pageSize);
  return (
    <section className="rep-card rep-records">
      <div className="rep-section-head">
        <h2>
          {t("รายละเอียดรายวัน", "Daily records")}{" "}
          <small>{rows.length.toLocaleString()}</small>
        </h2>
        <label>
          <input
            type="checkbox"
            checked={includeEmpty}
            onChange={(e) => {
              setIncludeEmpty(e.target.checked);
              setPage(0);
            }}
          />{" "}
          {t("รวมวันที่ไม่มีรายการ", "Include days without activity")}
        </label>
      </div>
      {rows.length === 0 ? (
        <p className="rep-empty">
          {t(
            "ไม่พบรายการลงเวลาหรือวันลาตามตัวกรอง",
            "No clock events or leave match these filters.",
          )}
        </p>
      ) : (
        <>
          <div
            className="rep-table-scroll"
            tabIndex={0}
            aria-label={t("ตารางลงเวลา", "Attendance records")}
          >
            <table className="rep-table">
              <thead>
                <tr>
                  {[
                    t("วันที่", "Date"),
                    t("พนักงาน", "Employee"),
                    t("เข้า–ออก", "First in – last out"),
                    t("ทำงาน", "Work"),
                    t("พักเบรก", "Break"),
                    t("กลางวัน", "Lunch"),
                    t(
                      "ลาอนุมัติ / รอ (วัน)",
                      "Leave approved / pending (days)",
                    ),
                  ].map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const key = row.date + "/" + row.employeeId;
                  const name =
                    lang === "th" ? row.employeeNameTh : row.employeeNameEn;
                  return (
                    <Fragment key={key}>
                      <tr>
                        <td>
                          <button
                            className="rep-row-button"
                            aria-expanded={expanded === key}
                            aria-label={
                              t("ดูรายการ", "View entries") +
                              " " +
                              name +
                              " " +
                              row.date
                            }
                            onClick={() =>
                              setExpanded(expanded === key ? "" : key)
                            }
                          >
                            <ChevronDown size={15} />
                            {row.date}
                          </button>
                        </td>
                        <td>
                          <strong>{name}</strong>
                          <small>
                            {row.employeeCode} ·{" "}
                            {lang === "th"
                              ? row.departmentNameTh
                              : row.departmentNameEn}
                          </small>
                        </td>
                        <td>
                          {reportTime(row.firstIn)} – {reportTime(row.lastOut)}
                          {row.openShift && (
                            <small>{t("ยังไม่ออกงาน", "Open shift")}</small>
                          )}
                        </td>
                        <td>{elapsed(row.workMinutes)}</td>
                        <td>{elapsed(row.breakMinutes)}</td>
                        <td>{elapsed(row.lunchMinutes)}</td>
                        <td>
                          {row.approvedLeaveDays} / {row.pendingLeaveDays}
                        </td>
                      </tr>
                      {expanded === key && (
                        <tr>
                          <td colSpan={7}>
                            <div className="rep-entries">
                              {row.events.map((e, i) => (
                                <span key={i}>
                                  <b>{reportTime(e.at)}</b>{" "}
                                  {actionName(e.action, lang)}{" "}
                                  {e.workMode === "office"
                                    ? t("· ออฟฟิศ", "· Office")
                                    : e.workMode === "wfh"
                                      ? "· WFH"
                                      : ""}
                                </span>
                              ))}
                              {row.leaves.map((l) => (
                                <span key={l.id}>
                                  {leaveName(l.type, lang)} ·{" "}
                                  {leaveStatus(l.status, lang)}
                                </span>
                              ))}
                              {!row.events.length && !row.leaves.length && (
                                <span>
                                  {t(
                                    "ไม่มีรายการบันทึกในวันนี้",
                                    "No entries recorded on this date",
                                  )}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="rep-foot">
            <small>
              {t(
                "เวลาไทย · ระยะเวลาเป็น ชั่วโมง:นาที",
                "Bangkok time · durations in hours:minutes",
              )}
            </small>
            {pages > 1 && (
              <div>
                <button
                  className="icon-btn"
                  aria-label={t("หน้าก่อน", "Previous page")}
                  disabled={!current}
                  onClick={() => setPage(current - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {current + 1} / {pages}
                </span>
                <button
                  className="icon-btn"
                  aria-label={t("หน้าถัดไป", "Next page")}
                  disabled={current + 1 >= pages}
                  onClick={() => setPage(current + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
