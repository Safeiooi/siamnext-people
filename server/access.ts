import { createHmac, timingSafeEqual, createHash } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import type { WorkspaceSnapshot } from "../shared/types.ts";
import { assignedTo } from "../shared/planning.ts";

export function equalSecret(a: string, b: string) {
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}
export function issueTicket(
  identity: string,
  key: string,
  lifetimeHours: number,
) {
  const data = Buffer.from(
    JSON.stringify([identity, Date.now() + lifetimeHours * 3600000]),
  ).toString("base64url");
  return (
    data + "." + createHmac("sha256", key).update(data).digest("base64url")
  );
}
export function identify(ticket: string, key: string): string | undefined {
  try {
    const [data, signature] = ticket.split(".");
    if (
      !signature ||
      !equalSecret(
        createHmac("sha256", key).update(data).digest("base64url"),
        signature,
      )
    )
      return;
    const [id, expires] = JSON.parse(Buffer.from(data, "base64url").toString());
    if (typeof id === "string" && expires > Date.now()) return id;
  } catch {
    return;
  }
}
export function employeeView(
  s: WorkspaceSnapshot,
  id: string,
): WorkspaceSnapshot {
  return {
    ...s,
    employees: s.employees.filter((e) => e.id === id),
    attendance: s.attendance.filter(event => event.employee_id === id),
    workPlans: s.workPlans.filter((p) => assignedTo(s, p, id)),
    payroll: s.payroll.filter(
      (p) => p.employee_id === id && p.status === "Paid",
    ),
    leaves: s.leaves.filter((l) => l.employee_id === id),
    adminProfile: {
      full_name_th: "HR",
      full_name_en: "HR",
      avatar_color: "",
      email: "",
      title_th: "",
      title_en: "",
    },
    interviews: [],
    jobs: [],
    candidates: [],
    candidateNotes: [],
    accessGrants: [],
    activity: [],
  };
}
export function accessGuard(
  key: string,
  snapshot: () => Promise<WorkspaceSnapshot>,
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    res.set("Cache-Control", "private, no-store");
    if (
      !["GET", "HEAD"].includes(req.method) &&
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.headers.host
    ) {
      res.status(403).json({ error: "Origin mismatch" });
      return;
    }
    if (!key) {
      res.status(503).json({ error: "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบ" });
      return;
    }
    if (req.path === "/login" && req.method === "POST") {
      const code = String(req.body?.code ?? "");
      const id = equalSecret(code, key) ? "admin" : identify(code, key);
      if (!id) {
        res.status(401).json({ error: "รหัสเข้าสู่ระบบไม่ถูกต้องหรือหมดอายุ" });
        return;
      }
      const ticket = id === "admin" ? issueTicket(id, key, 8) : code;
      res.cookie("sn_session", ticket, {
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: "/",
        maxAge: 8 * 3600000,
      });
      res.json({ ok: true });
      return;
    }
    if (req.path === "/logout" && req.method === "POST") {
      res.clearCookie("sn_session", { path: "/" });
      res.json({ ok: true });
      return;
    }
    const cookie =
      (req.headers.cookie ?? "")
        .split(";")
        .map((x) => x.trim())
        .find((x) => x.startsWith("sn_session="))
        ?.slice(11) ?? "";
    const id = identify(cookie, key);
    if (!id) {
      res.status(401).json({ error: "กรุณาเข้าสู่ระบบ" });
      return;
    }
    res.locals.identity = id;
    if (id === "admin") {
      next();
      return;
    }
    const allowed =
      (req.method === "GET" && ["/bootstrap", "/health"].includes(req.path)) ||
      (req.method === "POST" && ["/self/leaves", "/self/attendance"].includes(req.path)) ||
      (req.method === "PATCH" &&
        (req.path === "/self/profile" ||
          /^\/self\/leaves\/[\w-]+$/.test(req.path)));
    if (
      !allowed ||
      !(await snapshot()).employees.some(
        (e) => e.id === id && e.status === "Active",
      )
    ) {
      res.status(403).json({ error: "ไม่มีสิทธิ์" });
      return;
    }
    req.headers["x-employee-id"] = id;
    next();
  };
}
