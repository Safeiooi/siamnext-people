import { useState } from "react";
import type { AttendanceReport } from "../../shared/attendanceReport.ts";
import type { Language } from "../../shared/types.ts";

export function ReportChart({
  report,
  lang,
}: {
  report: AttendanceReport;
  lang: Language;
}) {
  const [metric, setMetric] = useState<"time" | "leave">("time");
  const thai = lang === "th";
  const t = (a: string, b: string) => (thai ? a : b);
  const monthly = report.filter.period === "month";
  const leave = metric === "leave";
  const labels = leave
    ? [t("อนุมัติ", "Approved"), t("รออนุมัติ", "Pending")]
    : [t("ทำงาน", "Work"), t("พักเบรก", "Break"), t("พักกลางวัน", "Lunch")];
  const source = monthly
    ? report.series.map((row) => ({
        row,
        name: row.date.slice(-2),
        key: row.date,
      }))
    : report.rows.map((row) => ({
        row,
        name: thai ? row.employeeNameTh : row.employeeNameEn,
        key: row.employeeId,
      }));
  const points = source.map(({ row, name, key }) => {
    const values = leave
      ? [row.approvedLeaveDays, row.pendingLeaveDays]
      : [row.workMinutes, row.breakMinutes, row.lunchMinutes];
    return { key, name, values, total: values.reduce((sum, n) => sum + n, 0) };
  });
  const display = monthly
    ? points
    : points
        .filter((p) => p.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 8);
  const maximum = Math.max(1, ...display.map((p) => p.total));
  const unit = leave ? t("วันทำงาน", "days") : t("นาที", "min");
  return (
    <section className="rep-card">
      <div className="rep-section-head">
        <h2>
          {monthly
            ? t("แนวโน้มรายวัน", "Daily trend")
            : t("เปรียบเทียบรายบุคคล", "Employee comparison")}
        </h2>
        <div className="rep-switch">
          <button aria-pressed={!leave} onClick={() => setMetric("time")}>
            {t("เวลา", "Time")}
          </button>
          <button aria-pressed={leave} onClick={() => setMetric("leave")}>
            {t("วันลา", "Leave")}
          </button>
        </div>
      </div>
      <div className="rep-legend">
        {labels.map((label, i) => (
          <span key={label}>
            <i className={"rep-color-" + (leave ? i + 3 : i)} />
            {label}
          </span>
        ))}
        <small>{unit}</small>
      </div>
      {!display.some((p) => p.total > 0) ? (
        <p className="rep-empty">
          {t(
            "ยังไม่มีข้อมูลสำหรับกราฟนี้ในช่วงที่เลือก",
            "No chart data for this period.",
          )}
        </p>
      ) : monthly ? (
        <div
          className="rep-chart-scroll"
          tabIndex={0}
          aria-label={t("กราฟรายวัน", "Daily chart")}
        >
          <div className="rep-columns">
            {display.map((p) => {
              const description =
                p.name +
                " · " +
                labels
                  .map((l, i) => l + " " + p.values[i] + " " + unit)
                  .join(" · ");
              return (
                <div
                  key={p.key}
                  className="rep-column"
                  title={description}
                  aria-label={description}
                >
                  <div className="rep-column-stack">
                    {p.values.map((v, i) => (
                      <i
                        key={i}
                        className={"rep-color-" + (leave ? i + 3 : i)}
                        style={{ height: (100 * v) / maximum + "%" }}
                      />
                    ))}
                  </div>
                  <small>{p.name}</small>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rep-bars">
          {display.map((p) => (
            <div key={p.key} className="rep-bar-row">
              <span>{p.name}</span>
              <div
                className="rep-bar-track"
                title={labels
                  .map((l, i) => l + " " + p.values[i] + " " + unit)
                  .join(" · ")}
              >
                {p.values.map((v, i) => (
                  <i
                    key={i}
                    className={"rep-color-" + (leave ? i + 3 : i)}
                    style={{ width: (100 * v) / maximum + "%" }}
                  />
                ))}
              </div>
              <b>{p.total.toLocaleString()}</b>
            </div>
          ))}
          {points.filter((p) => p.total > 0).length > 8 && (
            <small>
              {t("แสดง 8 คนที่มียอดสูงสุด", "Showing the eight highest totals")}
            </small>
          )}
        </div>
      )}
    </section>
  );
}
