import { DomainError } from "../shared/domainEngine.ts";
import { monthPlans } from "../shared/planning.ts";
import type { WorkspaceSnapshot } from "../shared/types.ts";

export async function sendReport(
  s: WorkspaceSnapshot,
  month: string,
  recipient: string,
) {
  const employee = s.employees.find(
    (e) => e.id === recipient && e.status === "Active",
  );
  const address =
    recipient === "owner" ? process.env.HR_REPORT_OWNER : employee?.email;
  if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    throw new DomainError("โปรดเลือกพนักงานที่มีอีเมล");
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
  const key = process.env.AGENTMAIL_API_KEY,
    inbox = process.env.AGENTMAIL_INBOX;
  if (!key || !inbox) throw new DomainError("ยังไม่ได้เชื่อมต่อกล่องอีเมลผู้ส่ง", 503);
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
        subject: "รายงานแผนงาน " + month + " · SiamNext People",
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
  if (!result.message_id) throw new DomainError("ไม่ได้รับเลขอ้างอิงการส่งอีเมล", 502);
  return { messageId: result.message_id };
}
