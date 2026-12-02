import { DomainError } from "../shared/domainEngine.ts";
import { monthPlans } from "../shared/planning.ts";
import type { WorkspaceSnapshot } from "../shared/types.ts";

import {
  buildAttendanceReport,
  type AttendanceReportFilter,
} from "../shared/attendanceReport.ts";
import { scopeLabel, workbookName } from "../shared/reportPresentation.ts";
import { attendanceWorkbook } from "../shared/reportWorkbook.ts";

function recipientAddress(s: WorkspaceSnapshot, recipient: string) {
  const employee = s.employees.find(
    (e) => e.id === recipient && e.status === "Active",
  );
  const address =
    recipient === "owner" ? process.env.HR_REPORT_OWNER : employee?.email;
  if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    throw new DomainError("โปรดเลือกผู้รับที่มีอีเมล");
  return address;
}

export async function sendReport(
  s: WorkspaceSnapshot,
  month: string,
  recipient: string,
) {
  const address = recipientAddress(s, recipient);
  const plans = monthPlans(s, month);
  const text = [
    s.settings.company_name_th,
    "รายงานแผนงาน " + month,
    "พนักงานที่ปฏิบัติงาน " +
      s.employees.filter((e) => e.status === "Active").length +
      " คน",
    "แผนงานทั้งหมด " + plans.length + " รายการ",
    "ยังไม่เริ่ม " + plans.filter((p) => p.status === "planned").length,
    "กำลังดำเนินการ " + plans.filter((p) => p.status === "active").length,
    "เสร็จแล้ว " + plans.filter((p) => p.status === "done").length,
  ].join("\n");
  return deliver(address, "รายงานแผนงาน " + month + " · SiamNext People", text);
}

export async function sendAttendanceReport(
  s: WorkspaceSnapshot,
  filter: AttendanceReportFilter,
  recipient: string,
) {
  const address = recipientAddress(s, recipient);
  const report = buildAttendanceReport(s, filter);
  const label = scopeLabel(s, filter, "th");
  const blob = await attendanceWorkbook(report, label);
  if (blob.size > 4200000)
    throw new DomainError(
      "ไฟล์เกินขนาดส่งเมล กรุณาเลือกช่วงเวลาหรือกลุ่มที่เล็กลง",
      413,
    );
  const attachment = {
    filename: workbookName(filter),
    content_type:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    content: Buffer.from(await blob.arrayBuffer()).toString("base64"),
  };
  const subject = "รายงานเวลาทำงานและวันลา " + filter.date + " · " + label;
  const text = [
    subject,
    "เข้างาน " +
      report.totals.checkIns +
      " ครั้ง · ออกงาน " +
      report.totals.checkOuts +
      " ครั้ง",
    "ทำงาน " +
      report.totals.workMinutes +
      " นาที · พักเบรก " +
      report.totals.breakMinutes +
      " นาที · พักกลางวัน " +
      report.totals.lunchMinutes +
      " นาที",
    "ลาอนุมัติ " +
      report.totals.approvedLeaveDays +
      " วันทำงาน · รออนุมัติ " +
      report.totals.pendingLeaveDays +
      " วันทำงาน",
    "รายละเอียดอยู่ในไฟล์ Excel ที่แนบ",
  ].join("\n");
  return deliver(address, subject, text, [attachment]);
}
async function deliver(
  address: string,
  subject: string,
  text: string,
  attachments?: { filename: string; content_type: string; content: string }[],
) {
  const key = process.env.AGENTMAIL_API_KEY,
    inbox = process.env.AGENTMAIL_INBOX;
  if (!key || !inbox)
    throw new DomainError("ยังไม่ได้เชื่อมต่อกล่องอีเมลผู้ส่ง", 503);
  const response = await fetch(
    "https://api.agentmail.to/v0/inboxes/" +
      encodeURIComponent(inbox) +
      "/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: [address],
        subject,
        attachments,
        text,
      }),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new DomainError(
      response.status === 403
        ? "ผู้ให้บริการยังไม่อนุญาตผู้รับนี้ โปรดตรวจการยืนยันเจ้าของกล่อง"
        : "ผู้ให้บริการอีเมลปฏิเสธคำขอ (" + response.status + ")",
      502,
    );
  const result = await response.json();
  if (!result.message_id)
    throw new DomainError("ไม่ได้รับเลขอ้างอิงการส่งอีเมล", 502);
  return { messageId: result.message_id };
}
