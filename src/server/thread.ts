import { policy } from "./agent/policy";
import { timingSafeEqual } from "node:crypto";
import { db, fingerprint, open } from "./store";
import { allowed, istDay } from "./tms/actions";
import type { Failure } from "./tms/client";
import type { Context } from "./agent/engine";
import type { Thread } from "../ui/shared";
export function tenant() {
  if (!process.env.TMS_API_KEY) throw Error("Missing TMS key");
  return fingerprint(process.env.TMS_API_KEY);
}
export function signed(value: string) {
  return value + "." + fingerprint(value);
}
export function valid(token: string, purpose: string) {
  const [scope, id, expiry] = token.split(".");
  if (scope !== purpose || !id || !expiry || !(Number(expiry) > Date.now()))
    return null;
  const expected = Buffer.from(signed([scope, id, expiry].join("."))),
    actual = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(expected, actual)
    ? id
    : null;
}
export async function chatAccess(access: string) {
  const r = await db().query(
    "SELECT id FROM chats WHERE access_id=$1 AND tenant=$2",
    [access, tenant()],
  );
  return r.rows[0]?.id as string | undefined;
}
export function invite(id: string) {
  return signed("chat." + id + "." + (Date.now() + 86400000));
}
export async function thread(id: string): Promise<Thread | null> {
  const row = (
    await db().query(
      "SELECT c.tenant,c.state,c.context,f.payload FROM chats c JOIN failures f USING(tenant,ndr) WHERE c.id=$1 AND c.tenant=$2",
      [id, tenant()],
    )
  ).rows[0];
  if (!row) return null;
  const f = open<Failure>(row.payload),
    ctx = open<Context>(row.context);
  const rules = await policy(row.tenant, f.brand);
  const msgs = await db().query(
    "SELECT * FROM (SELECT seq,at,sender,body FROM messages WHERE chat=$1 ORDER BY seq DESC LIMIT 200) recent ORDER BY seq",
    [id],
  );
  return {
    brand: f.brand,
    awb: f.awb,
    state: row.state,
    city: f.address.city,
    reason: f.reason_code,
    lang: ctx.lang,
    pending: !!ctx.pending,
    review: row.state === "waiting" ? ctx.pending : undefined,
    actions: rules.actions,
    languages: rules.languages,
    days: [0, 1, 2, 3].map((i) => istDay(i)).filter((d) => allowed(d)),
    messages: msgs.rows.map((m) => ({
      seq: m.seq,
      at: m.at.toISOString(),
      sender: m.sender,
      text: open<string>(m.body),
    })),
  };
}
export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
