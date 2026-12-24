import { db, open } from "./store";
import { client, type Failure } from "./tms/client";
import { sync } from "./tms/feed";
import { start, tick } from "./agent/service";
import { cleanup } from "./security";

export async function cycle() {
  const key = process.env.TMS_API_KEY;
  if (!key) throw Error("Missing sandbox");
  const c = await db().connect();
  let discard = true;
  try {
    if (
      !(await c.query("SELECT pg_try_advisory_lock(70602) AS ok")).rows[0].ok
    ) {
      discard = false;
      return { busy: true };
    }
    const now = Date.now();
    const t = await client(key);
    if (
      (
        await c.query(
          "SELECT 1 FROM relay_jobs WHERE cleaned_at IS NULL OR cleaned_at<now()-interval '1 hour'",
        )
      ).rowCount
    ) {
      await cleanup();
      await c.query("UPDATE relay_jobs SET cleaned_at=now()");
    }
    await tick(now + 15000);
    let opened = 0;
    const batch = await c.query(
      "SELECT f.payload FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1 AND c.id IS NULL ORDER BY f.attempted DESC LIMIT 100",
      [t.id],
    );
    for (const row of batch.rows) {
      if (Date.now() >= now + 30000) break;
      await start(t, open<Failure>(row.payload));
      opened++;
    }
    const scan = await c.query(
      "SELECT 1 FROM tenants WHERE id=$1 AND NOT archived AND (page>1 OR wake_at IS NOT NULL OR last_scan IS NULL OR last_scan<now()-interval '2 hours')",
      [t.id],
    );
    if (scan.rowCount) await sync(t, 4, now + 45000);
    await c.query("UPDATE relay_jobs SET last_success=now()");
    await c.query("SELECT pg_advisory_unlock(70602)");
    discard = false;
    return { busy: false, opened };
  } finally {
    c.release(discard);
  }
}
