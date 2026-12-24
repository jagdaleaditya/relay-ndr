import { timingSafeEqual } from "node:crypto";
import { db, fingerprint, transaction } from "./store";
import { json } from "./thread";
export class InvalidRequest extends Error {
  constructor(public status: number) {
    super("Request rejected");
  }
}
export function rejection(e: InvalidRequest) {
  return json(
    {
      error:
        e.status === 413
          ? "too_large"
          : e.status === 429
            ? "Too many requests. Try again shortly."
            : "invalid_request",
    },
    e.status,
  );
}
export function matches(a: string, b: string) {
  const digest = (v: string) => Buffer.from(fingerprint("auth:" + v), "hex");
  return timingSafeEqual(digest(a), digest(b));
}
export async function readJson(req: Request) {
  const cap = 8192;
  if (Number(req.headers.get("content-length")) > cap)
    throw new InvalidRequest(413);
  if (!req.body) throw new InvalidRequest(400);
  const reader = req.body.getReader();
  const bytes = Buffer.alloc(cap);
  let n = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 10000);
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (timedOut) throw new InvalidRequest(408);
      if (done) break;
      if (n + value.length > cap) {
        void reader.cancel().catch(() => {});
        throw new InvalidRequest(413);
      }
      bytes.set(value, n);
      n += value.length;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, n)),
    ) as unknown;
  } catch (e) {
    if (e instanceof InvalidRequest) throw e;
    throw new InvalidRequest(400);
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
export async function limit(group: string, max: number, subject = "all") {
  const r = await db().query(
    `INSERT INTO request_limits AS l VALUES($1,1,now()+interval '60 seconds')
 ON CONFLICT(bucket) DO UPDATE SET used=CASE WHEN l.expires<=now() THEN 1 ELSE l.used+1 END,
 expires=CASE WHEN l.expires<=now() THEN excluded.expires ELSE l.expires END
 WHERE l.expires<=now() OR l.used<$2 RETURNING used`,
    [group + ":" + fingerprint(subject), max],
  );
  if (!r.rowCount) throw new InvalidRequest(429);
}
export function source(req: Request) {
  // Only enable behind an ingress that overwrites this header.
  return process.env.TRUST_REAL_IP === "true"
    ? req.headers.get("x-real-ip")?.slice(0, 80) || "shared"
    : "shared";
}
export async function audit(event: string, actor = "anonymous") {
  await db().query("INSERT INTO security_events(event,actor) VALUES($1,$2)", [
    event,
    fingerprint("actor:" + actor).slice(0, 24),
  ]);
}
export async function cleanup() {
  await transaction(async (c) => {
    if (
      !(await c.query("SELECT pg_try_advisory_xact_lock(63221) AS ok")).rows[0]
        .ok
    )
      return;
    await c.query(`DELETE FROM request_limits WHERE expires<now();
 DELETE FROM tms_slots WHERE next_call<now()-interval '1 day';
 DELETE FROM desk_sessions WHERE expires<=now() OR touched<now()-interval '1 hour';
 DELETE FROM eval_sessions WHERE expires<=now();
 DELETE FROM security_events WHERE at<now()-interval '30 days';
 DELETE FROM ai_calls WHERE at<now()-interval '30 days';`);
    const stale =
      await c.query(`SELECT id FROM tenants t WHERE evaluation AND touched<now()-interval '7 days'
 AND NOT EXISTS(SELECT 1 FROM chats WHERE tenant=t.id AND state='executing')
 AND NOT EXISTS(SELECT 1 FROM operations WHERE tenant=t.id AND state='pending')
 ORDER BY touched LIMIT 30 FOR UPDATE SKIP LOCKED`);
    const ids = stale.rows.map((x) => x.id);
    if (!ids.length) return;
    await c.query(
      "DELETE FROM messages WHERE chat IN (SELECT id FROM chats WHERE tenant=ANY($1))",
      [ids],
    );
    for (const table of [
      "timeline",
      "operations",
      "chats",
      "suppressed",
      "brand_rules",
      "failures",
      "shipments",
    ])
      await c.query("DELETE FROM " + table + " WHERE tenant=ANY($1)", [ids]);
    await c.query("DELETE FROM tenants WHERE evaluation AND id=ANY($1)", [ids]);
  });
}
