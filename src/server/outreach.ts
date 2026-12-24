import { defaults, rules } from "./agent/policy";
import { greeting } from "./agent/engine";
import { db, fingerprint, open, seal, transaction } from "./store";
import type { Failure } from "./tms/client";

// Prefer the earliest deadline that is still achievable. Reserve capacity for backlog.
export async function openQueue(id: string, until: number) {
  const batch = await db().query(
    `WITH pending AS (
 SELECT f.payload,f.attempted,f.ndr,f.attempted < now()-interval '30 minutes' AS late
 FROM failures f JOIN tenants t ON t.id=f.tenant
 LEFT JOIN chats c USING(tenant,ndr)
 WHERE f.tenant=$1 AND NOT t.archived AND NOT t.evaluation AND c.id IS NULL
), ranked AS (
 SELECT *,row_number() OVER(PARTITION BY late ORDER BY attempted,ndr) AS pos FROM pending
) SELECT payload FROM ranked ORDER BY CASE WHEN late THEN pos>50 ELSE pos>450 END,late,pos LIMIT 500`,
    [id],
  );
  if (!batch.rowCount) return 0;
  const policies = new Map(
    (
      await db().query("SELECT brand,policy FROM brand_rules WHERE tenant=$1", [
        id,
      ])
    ).rows.map((r) => [String(r.brand), rules.parse(r.policy)]),
  );
  let count = 0;
  for (let i = 0; i < batch.rows.length && Date.now() < until; i += 50) {
    const candidates = batch.rows.slice(i, i + 50).map((row) => {
      const f = open<Failure>(row.payload),
        pref = f.customer.preferred_language;
      const lang =
        pref === "hi" || pref === "ta" || pref === "hinglish" ? pref : "en";
      const policy = policies.get(f.brand) ?? defaults();
      return {
        ndr: f.ndr_id,
        contact: fingerprint(id + ":" + f.customer.phone),
        ctx: seal({ lang }),
        body: seal(greeting(f, lang, policy)),
        supported: policy.languages.includes(lang),
        minutes: policy.minutes,
      };
    });
    count += await transaction(async (c) => {
      // Share the contact lock with STOP and manual opens. Skip busy contacts until the next cycle.
      const held = await c.query(
        "SELECT k FROM unnest($1::text[]) AS u(k) WHERE pg_try_advisory_xact_lock(hashtextextended(k,0))",
        [[...new Set(candidates.map((x) => x.contact))]],
      );
      const ready = new Set(held.rows.map((r) => r.k));
      // Read suppression in a new statement after taking locks, so committed STOPs are visible.
      const result = await c.query(
        `WITH input AS (
 SELECT r.*,CASE WHEN s.contact IS NOT NULL THEN 'opt_out' WHEN r.supported THEN 'waiting' ELSE 'ops' END AS state
 FROM jsonb_to_recordset($2::jsonb) AS r(ndr text,contact text,ctx text,body text,supported boolean,minutes int)
 LEFT JOIN suppressed s ON s.tenant=$1 AND s.contact=r.contact
 ), added AS (
 INSERT INTO chats(tenant,ndr,contact,state,context,due)
 SELECT $1,ndr,contact,state,ctx,CASE WHEN state='waiting' THEN now()+minutes*interval '1 minute' END FROM input
 ON CONFLICT(tenant,ndr) DO NOTHING RETURNING id,tenant,ndr,state
 ), events AS (
 INSERT INTO timeline(tenant,ndr,event)
 SELECT tenant,ndr,CASE state WHEN 'waiting' THEN 'contacted' WHEN 'ops' THEN 'ops' ELSE 'suppressed' END FROM added
 )
 INSERT INTO messages(chat,sender,body)
 SELECT a.id,'agent',i.body FROM added a JOIN input i USING(ndr) WHERE a.state='waiting'`,
        [id, JSON.stringify(candidates.filter((x) => ready.has(x.contact)))],
      );
      return result.rowCount ?? 0;
    });
  }
  return count;
}
