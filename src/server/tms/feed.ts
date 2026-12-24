import { transaction, db, locked, seal } from "../store";
import { failure, identifier, type Client, type Failure } from "./client";
import { z } from "zod";
const page = z.object({
  data: z.array(failure),
  next_page: z.number().int().positive().nullable(),
});
export async function save(
  tenant: string,
  batch: Failure[],
  next?: number | null,
) {
  await transaction(async (c) => {
    if (batch.length) {
      // Keep raw customer fields inside the encrypted payload.
      const rows = JSON.stringify(
        batch.map((item) => ({
          awb: item.awb,
          brand: item.brand,
          ndr: item.ndr_id,
          reason: item.reason_code,
          attempted: item.attempted_at,
          payload: seal(item),
        })),
      );
      await c.query(
        `INSERT INTO shipments (tenant,awb,brand)
         SELECT $1,awb,brand FROM jsonb_to_recordset($2::jsonb) AS r(awb text, brand text)
         ON CONFLICT DO NOTHING`,
        [tenant, rows],
      );
      await c.query(
        `WITH added AS (
           INSERT INTO failures (tenant,ndr,awb,reason,attempted,payload)
           SELECT $1,ndr,awb,reason,attempted,payload
           FROM jsonb_to_recordset($2::jsonb) AS r(
             ndr text,awb text,reason text,attempted timestamptz,payload text)
           ON CONFLICT DO NOTHING RETURNING tenant,ndr
         )
         INSERT INTO timeline(tenant,ndr,event)
         SELECT tenant,ndr,'NDR_RECEIVED' FROM added`,
        [tenant, rows],
      );
    }
    if (next !== undefined)
      await c.query(
        "UPDATE tenants SET page=coalesce($2::int,1),last_scan=CASE WHEN $2 IS NULL THEN now() ELSE last_scan END WHERE id=$1",
        [tenant, next],
      );
  });
}
export async function lookup(t: Client, awb: string) {
  const r = page.parse(await t.request("/ndr?awb=" + identifier.parse(awb)));
  const item = r.data
    .filter((x) => x.awb === awb)
    .sort((a, b) => Date.parse(b.attempted_at) - Date.parse(a.attempted_at))[0];
  if (item) await save(t.id, [item]);
  return item;
}
export async function sync(t: Client, limit = Infinity, until = Infinity) {
  await locked("feed" + t.id, async () => {
    let n: number = (
      await db().query("SELECT page FROM tenants WHERE id=$1", [t.id])
    ).rows[0].page;
    // Keep hints arriving during a multi-cycle scan for the next pass.
    if (n === 1 && limit > 0 && Date.now() < until)
      await db().query("UPDATE tenants SET wake_at=NULL WHERE id=$1", [t.id]);
    while (n && limit-- > 0 && Date.now() < until) {
      const r = page.parse(
        await t.request("/ndr?status=open&per_page=50&page=" + n),
      );
      if (r.next_page && r.next_page <= n) throw Error("Invalid cursor");
      // Existing failures are immutable. Avoid re-encrypting and uploading every known payload.
      const known = new Set(
        (
          await db().query(
            "SELECT ndr FROM failures WHERE tenant=$1 AND ndr=ANY($2::text[])",
            [t.id, r.data.map((item) => item.ndr_id)],
          )
        ).rows.map((x) => x.ndr),
      );
      await save(
        t.id,
        r.data.filter((item) => !known.has(item.ndr_id)),
        r.next_page,
      );
      console.log("Synced page", n, r.data.length);
      n = r.next_page ?? 0;
    }
  });
}
