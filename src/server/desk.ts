import { policy } from "./agent/policy";
import { db, transaction, open, locked, seal } from "./store";
import { tenant, thread, invite } from "./thread";
import { client, type Failure } from "./tms/client";
import { start } from "./agent/service";
import type { Case, Detail } from "../desk/types";
import type { Context } from "./agent/engine";
export async function overview(version: string | null) {
  const id = tenant();
  const stamp = (
    await db().query(
      "SELECT count(*) AS n,max(c.updated)::text AS latest,(SELECT last_scan FROM tenants WHERE id=$1) AS scan FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1",
      [id],
    )
  ).rows[0];
  const revision = [id.slice(0, 10), stamp.n, stamp.latest, stamp.scan].join(
    "/",
  );
  if (version === revision) return { revision };
  const result = await db().query(
    `WITH timing AS (
 SELECT ndr,min(at) FILTER(WHERE event='NDR_RECEIVED') AS received,min(at) FILTER(WHERE event='contacted') AS greeted
 FROM timeline WHERE tenant=$1 AND event IN ('NDR_RECEIVED','contacted') GROUP BY ndr
 ) SELECT f.attempted<min(timing.received) OVER () AS backlog,timing.received,timing.greeted,f.ndr as id,f.awb,f.reason,f.attempted as at,f.payload,c.state,c.context,(SELECT min(at) FROM messages WHERE chat=c.id AND sender IN ('agent','operator')) AS created,
 coalesce(c.updated,f.attempted) as updated,(SELECT kind FROM operations WHERE tenant=f.tenant AND ndr=f.ndr AND state='verified' AND kind<>'opt-out' ORDER BY updated DESC LIMIT 1) as action
 FROM failures f LEFT JOIN chats c USING(tenant,ndr) LEFT JOIN timing ON timing.ndr=f.ndr WHERE f.tenant=$1 ORDER BY updated DESC,f.ndr`,
    [id],
  );
  const items: Case[] = result.rows.map((row) => {
    const f = open<Failure>(row.payload);
    const lang = row.context
      ? open<Context>(row.context).lang
      : f.customer.preferred_language;
    return {
      id: row.id,
      awb: row.awb,
      at: row.at,
      updated: row.updated,
      created: row.created,
      backlog: row.backlog,
      received: row.received,
      greeted: row.greeted,
      brand: f.brand,
      reason: row.reason,
      state: row.state ?? "new",
      city: f.address.city,
      lang: lang ?? "unknown",
      attempt: Number(f.attempt_no) || 1,
      action: row.action,
    };
  });
  return { revision, items, scan: stamp.scan };
}
async function find(ndr: string) {
  return (
    await db().query(
      "SELECT f.payload,c.id,c.access_id,c.contact,c.owner,c.state,c.lease_until FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1 AND f.ndr=$2",
      [tenant(), ndr],
    )
  ).rows[0];
}
export async function detail(
  ndr: string,
  operator: string,
): Promise<Detail | null> {
  const row = await find(ndr);
  if (!row) return null;
  const f = open<Failure>(row.payload);
  const events = (
    await db().query(
      "SELECT at,event FROM timeline WHERE tenant=$1 AND ndr=$2 ORDER BY seq DESC",
      [tenant(), ndr],
    )
  ).rows;
  return {
    chat: row.id ? await thread(row.id) : null,
    events,
    mine: row.owner === operator,
    available: !row.owner || row.lease_until <= new Date(),
    link: row.id ? "/chat#" + invite(row.access_id) : "",
    remark: f.courier_remark ?? "",
    amount: Number(f.cod_amount) || 0,
  };
}
export const forbidden = (text: string) =>
  /refund|discount|cashback|free\s*(delivery|shipping)|coupon|\d\s*%|छूट|मुफ़?्त|रिफंड|தள்ளுபடி|இலவச|பணம் திரும்ப|https?:|www\./iu.test(
    text.normalize("NFKC"),
  );
export async function command(
  ndr: string,
  operator: string,
  action: string,
  text?: string,
) {
  const row = await find(ndr);
  if (!row) return false;
  if (action === "start") {
    await start(
      await client(process.env.TMS_API_KEY!),
      open<Failure>(row.payload),
    );
    return true;
  }
  if (!row.id) return false;
  return locked(row.contact, () =>
    transaction(async (c) => {
      const r = (
        await c.query(
          "SELECT * FROM chats WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM suppressed s WHERE s.tenant=chats.tenant AND s.contact=chats.contact) FOR UPDATE",
          [row.id],
        )
      ).rows[0];
      if (!r) return false;
      if (action === "revoke") {
        await c.query(
          "UPDATE chats SET access_id=gen_random_uuid(),updated=now() WHERE id=$1",
          [row.id],
        );
        await c.query(
          "INSERT INTO timeline(tenant,ndr,event) VALUES($1,$2,'operator.revoke')",
          [tenant(), ndr],
        );
        return true;
      }
      const mine = r.owner === operator;
      if (action === "take") {
        if (
          !["waiting", "ops", "manual"].includes(r.state) ||
          (r.owner && !mine && r.lease_until > new Date())
        )
          return false;
        await c.query(
          "UPDATE chats SET owner=$2,state='manual',lease_until=now()+interval '15 minutes',due=NULL,updated=now() WHERE id=$1",
          [row.id, operator],
        );
      } else {
        if (!mine || r.state !== "manual") return false;
        if (action === "reply" && text && !forbidden(text)) {
          await c.query(
            "INSERT INTO messages(chat,sender,body) VALUES($1,'operator',$2)",
            [row.id, seal(text)],
          );
          await c.query(
            "UPDATE chats SET updated=now(),lease_until=now()+interval '15 minutes' WHERE id=$1",
            [row.id],
          );
        } else if (action === "release") {
          const context = { lang: open<Context>(r.context).lang };
          await c.query(
            "UPDATE chats SET state='waiting',context=$2,owner=NULL,lease_until=NULL,updated=now(),due=now()+$3*interval '1 minute' WHERE id=$1",
            [
              row.id,
              seal(context),
              (await policy(tenant(), open<Failure>(row.payload).brand))
                .minutes,
            ],
          );
        } else return false;
      }
      await c.query("INSERT INTO timeline(tenant,ndr,event) VALUES($1,$2,$3)", [
        tenant(),
        ndr,
        "operator." + action,
      ]);
      return true;
    }),
  );
}
