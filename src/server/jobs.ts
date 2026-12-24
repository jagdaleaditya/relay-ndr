import { db } from "./store";
import { client } from "./tms/client";
import { sync } from "./tms/feed";
import { openQueue } from "./outreach";
import { tick } from "./agent/service";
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
    let opened = await openQueue(t.id, now + 25000);
    const scan = await c.query(
      "SELECT 1 FROM tenants WHERE id=$1 AND NOT archived AND (page>1 OR wake_at IS NOT NULL OR last_scan IS NULL OR last_scan<now()-interval '6 minutes')",
      [t.id],
    );
    if (scan.rowCount) {
      await sync(t, 8, now + 55000);
      opened += await openQueue(t.id, now + 70000);
    }
    await c.query("UPDATE relay_jobs SET last_success=now()");
    await c.query("SELECT pg_advisory_unlock(70602)");
    discard = false;
    return { busy: false, opened };
  } finally {
    c.release(discard);
  }
}
