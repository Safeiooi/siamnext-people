import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { createApp } from "../server/app.ts";
import { SqliteWorkspaceDb } from "../server/db.ts";
import { issueTicket } from "../server/access.ts";

test("only HR can email a scoped attendance workbook to a registered recipient", async (t) => {
  const db = new SqliteWorkspaceDb(":memory:");
  const env = {
    HR_ACCESS_KEY: "test-report-access",
    HR_REPORT_OWNER: "owner@example.org",
    AGENTMAIL_API_KEY: "test-provider",
    AGENTMAIL_INBOX: "reports@example.org",
  };
  const previous = Object.fromEntries(
    Object.keys(env).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, env);
  const realFetch = globalThis.fetch;
  const delivered: {
    to: string[];
    subject: string;
    text: string;
    attachments: { filename: string; content_type: string; content: string }[];
  }[] = [];
  t.mock.method(
    globalThis,
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).startsWith("https://api.agentmail.to/"))
        return realFetch(input, init);
      assert.equal(init?.method, "POST");
      delivered.push(JSON.parse(String(init?.body)));
      return Response.json({ message_id: "test-id" });
    },
  );
  const server = createApp(db, { cloud: true }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const person = db.readSnapshot().employees[0];
    const filter = {
      period: "day",
      date: "2026-12-01",
      scope: "person",
      target: person.id,
    };
    const post = (
      id: string,
      body: unknown,
      path = "/api/reports/attendance/email",
    ) =>
      fetch(base + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(id
            ? { Cookie: "sn_session=" + issueTicket(id, env.HR_ACCESS_KEY, 1) }
            : {}),
        },
        body: JSON.stringify(body),
      });
    const valid = { filter, recipient: "owner" };
    assert.equal((await post("", valid)).status, 401);
    assert.equal((await post(person.id, valid)).status, 403);
    assert.equal(
      (await post("admin", { ...valid, recipient: "outside@example.org" }))
        .status,
      400,
    );
    assert.equal(
      (
        await post("admin", {
          ...valid,
          filter: { ...filter, target: "missing" },
        })
      ).status,
      400,
    );
    assert.equal(delivered.length, 0);
    const response = await post("admin", valid);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { messageId: "test-id" });
    const message = delivered[0];
    assert.deepEqual(message.to, [env.HR_REPORT_OWNER]);
    assert(message.subject.includes(person.full_name_th));
    assert(message.text.includes("ออกงาน"));
    assert.equal(message.attachments.length, 1);
    const attachment = message.attachments[0];
    assert(attachment.filename.endsWith(".xlsx"));
    assert.match(attachment.content_type, /spreadsheetml/);
    assert.equal(
      Buffer.from(attachment.content, "base64").readUInt32LE(),
      0x04034b50,
    );
    assert.equal(
      (
        await post(
          "admin",
          { month: "2026-12", recipient: person.id },
          "/api/reports/email",
        )
      ).status,
      200,
    );
    assert.deepEqual(delivered[1].to, [person.email]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
