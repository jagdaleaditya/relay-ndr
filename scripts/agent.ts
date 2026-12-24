import { cleanup } from "../src/server/security";
import { db, open } from "../src/server/store";
import { client, type Failure } from "../src/server/tms/client";
import { tick, start } from "../src/server/agent/service";
import { setTimeout as sleep } from "node:timers/promises";
async function main() {
  const key = process.env.TMS_API_KEY;
  if (!key) throw Error("Missing sandbox key");
  const t = await client(key);
  let cleanAt = 0;
  for (;;) {
    try {
      if (Date.now() >= cleanAt) {
        cleanAt = Date.now() + 3600000;
        await cleanup();
      }
      await tick();
      const result = await db().query(
        "SELECT f.payload FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1 AND c.id IS NULL ORDER BY f.attempted DESC LIMIT 100",
        [t.id],
      );
      for (const row of result.rows) await start(t, open<Failure>(row.payload));
      if (result.rowCount) console.log("Opened chats:", result.rowCount);
      else await sleep(5000);
    } catch {
      console.error("Worker cycle interrupted");
      await sleep(5000);
    }
  }
}
main().catch(() => {
  console.error("Check configuration");
  process.exitCode = 1;
});
