import React, { useEffect, useState } from "react";
import { toggleTheme, useInterfacePreferences } from '../services/interfacePreferences.ts';
import { CalendarDays, ShieldCheck, Sun, Moon } from "lucide-react";

export type Session = { identity: string; secured: boolean };
export function AccessGate({
  children,
}: {
  children: (session: Session) => React.ReactNode;
}) {
  const {theme} = useInterfacePreferences();
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<"loading" | "login" | "error">("loading");
  const [code, setCode] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function check() {
    try {
      if (new URLSearchParams(location.search).get("mode") === "demo") {
        setSession({ identity: "admin", secured: false });
        return;
      }
      const response = await fetch("/api/health", { cache: "no-store" });
      if (response.status === 401) {
        setPhase("login");
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result.ok) throw new Error();
      setSession({
        identity: result.identity ?? "admin",
        secured: !!result.secured,
      });
    } catch {
      setPhase("error");
    }
  }
  useEffect(() => {
    void check();
  }, []);
  if (session) return <>{children(session)}</>;
  return (
    <main className="entry-screen">
      <section className="entry-card">
        <div className="entry-brand">
          <img src="/brand-mark.svg" alt="" width="38" height="38" /> SiamNext People
        </div>
        <button className="icon-btn entry-theme" aria-label="โหมดมืด" aria-pressed={theme==='dark'} onClick={toggleTheme}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
        <h1>
          {phase === "loading"
            ? "กำลังเปิดพื้นที่ทำงาน"
            : phase === "error"
              ? "เชื่อมต่อระบบไม่ได้"
              : "เข้าสู่ระบบบุคลากร"}
        </h1>
        {phase === "login" && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const res = await fetch("/api/login", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ code: code.trim() }),
                });
                if (!res.ok) throw new Error("รหัสไม่ถูกต้องหรือหมดอายุ");
                setCode("");
                await check();
              } catch (err) {
                setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่ได้");
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              รหัสเข้าใช้งานจากฝ่ายบุคคล
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="btn btn-primary" disabled={busy}>
              <ShieldCheck size={17} /> {busy ? "กำลังตรวจรหัส" : "เข้าสู่ระบบ"}
            </button>
          </form>
        )}
        {phase === "error" && (
          <button className="btn" onClick={check}>
            ลองเชื่อมต่ออีกครั้ง
          </button>
        )}
        {phase !== "loading" && (
          <a className="entry-demo" href="?mode=demo#/planner">
            <CalendarDays size={16} /> ทดลองใช้ด้วยข้อมูลตัวอย่าง
          </a>
        )}
      </section>
    </main>
  );
}
