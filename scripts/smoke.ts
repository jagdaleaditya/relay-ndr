import assert from "node:assert/strict";
import { db, fingerprint } from "../src/server/store";
import { istDay } from "../src/server/tms/actions";
async function run() {
  const key = process.env.TMS_API_KEY;
  if (!key) throw Error("Run npm run setup:tms");
  const q = await db().query(
    "SELECT awb FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1 AND f.reason='CUSTOMER_NOT_REACHABLE' AND (c.id IS NULL OR (c.state='waiting' AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.chat=c.id AND m.sender='customer'))) LIMIT 1",
    [fingerprint(key)],
  );
  if (!q.rowCount) throw Error("Run npm run tms:sync");
  async function post(path: string, body: unknown) {
    const response = await fetch(
      "http://localhost:3000/api/eval/conversations" + path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        redirect: "error",
        body: JSON.stringify(body),
      },
    );
    if (!response.ok)
      throw Error(
        "Check ENABLE_EVAL and local server. HTTP " + response.status,
      );
    const data = await response.json();
    assert(Array.isArray(data.messages));
    console.log(data.messages);
    return data;
  }
  const start = await post("", { awb: q.rows[0].awb, tms_api_key: key });
  assert(start.conversation_id);
  const path = "/" + start.conversation_id + "/messages";
  const sunday = new Date(istDay(1)).getUTCDay() === 0;
  const result = await post(path, {
    text: sunday ? "parso shaam" : "kal shaam",
  });
  assert(result.messages[0].text.includes(istDay(sunday ? 2 : 1)));
  await post(path, { text: "no" });
  console.log("Conversation contract verified. No delivery booked.");
}
run().finally(() => db().end());
