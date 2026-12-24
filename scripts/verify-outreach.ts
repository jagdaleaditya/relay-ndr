import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { db, open, fingerprint, transaction } from "../src/server/store";
import { client, failure } from "../src/server/tms/client";
import { save, sync } from "../src/server/tms/feed";
import { openQueue } from "../src/server/outreach";
import { overview } from "../src/server/desk";
import { defaults } from "../src/server/agent/policy";
async function run() {
  const url = new URL(process.env.DATABASE_URL!);
  assert(
    ["localhost", "127.0.0.1"].includes(url.hostname),
    "Local PostgreSQL only",
  );
  const key = "offline-" + randomUUID();
  process.env.TMS_API_KEY = key;
  const t = await client(key);
  try {
    const now = Date.now();
    const rows = Array.from({ length: 2002 }, (_, i) =>
      failure.parse({
        ndr_id: "TEST" + i,
        awb: "A" + i,
        brand: i === 2001 ? "Manual" : "Demo",
        reason_code: "CUSTOMER_NOT_REACHABLE",
        attempted_at: new Date(now - (i === 0 ? 18000000 : 1000)).toISOString(),
        customer: { phone: "fake" + i, preferred_language: "hi" },
        address: { city: "Delhi" },
      }),
    );
    await save(t.id, rows);
    await db().query("INSERT INTO suppressed(tenant,contact) VALUES($1,$2)", [
      t.id,
      fingerprint(t.id + ":fake2000"),
    ]);
    await db().query(
      "INSERT INTO brand_rules(tenant,brand,policy) VALUES($1,'Manual',$2)",
      [t.id, { ...defaults(), languages: ["en"] }],
    );
    const c = await db().connect();
    const k = fingerprint(t.id + ":fake1");
    const start = Date.now();
    try {
      await c.query("SELECT pg_advisory_lock(hashtextextended($1,0))", [k]);
      await Promise.all([openQueue(t.id, Infinity), openQueue(t.id, Infinity)]);
      assert.equal(
        (
          await c.query("SELECT 1 FROM chats WHERE tenant=$1 AND ndr='TEST1'", [
            t.id,
          ])
        ).rowCount,
        0,
      );
    } finally {
      await c.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", [k]);
      c.release();
    }
    for (let i = 0; i < 5; i++) await openQueue(t.id, Infinity);
    assert.equal(await openQueue(t.id, Infinity), 0);
    const elapsed = Date.now() - start;
    const q = await db().query(
      "SELECT c.ndr,c.state,c.due,m.body FROM chats c LEFT JOIN messages m ON m.chat=c.id WHERE tenant=$1",
      [t.id],
    );
    assert.equal(q.rows.length, 2002);
    assert.equal(
      q.rows.filter(
        (r) =>
          r.state === "waiting" &&
          r.due &&
          r.body &&
          open<string>(r.body).includes("डिलीवरी"),
      ).length,
      2000,
    );
    for (const [ndr, state] of [
      ["TEST2000", "opt_out"],
      ["TEST2001", "ops"],
    ]) {
      const row = q.rows.find((r) => r.ndr === ndr);
      assert.equal(row.state, state);
      assert.equal(row.body, null);
      assert.equal(row.due, null);
    }
    const view = await overview(null);
    assert.equal(view.items?.filter((r) => r.greeted).length, 2000);
    assert.equal(view.items?.filter((r) => r.backlog).length, 2002);
    assert.equal(
      (
        await db().query(
          "SELECT 1 FROM timeline WHERE tenant=$1 AND event='contacted'",
          [t.id],
        )
      ).rowCount,
      2000,
    );
    // Advance the saved cursor across two cycles, including a repeated event and a new one.
    const newer = {
      ...rows[1]!,
      ndr_id: "NEW",
      awb: "NEW",
      attempted_at: new Date().toISOString(),
    };
    const seen: string[] = [];
    const fake = {
      ...t,
      request: async (path: string) => {
        seen.push(path);
        return path.endsWith("page=1")
          ? { data: [rows[0]], next_page: 2 }
          : { data: [newer], next_page: null };
      },
    };
    await sync(fake, 1);
    await db().query("UPDATE tenants SET wake_at=now() WHERE id=$1", [t.id]);
    await sync(fake, 1);
    assert.equal(seen.length, 2);
    assert.ok(seen[1]?.endsWith("page=2"));
    const cursor = (
      await db().query("SELECT page,wake_at FROM tenants WHERE id=$1", [t.id])
    ).rows[0];
    assert.equal(cursor.page, 1);
    assert.ok(cursor.wake_at);
    assert.equal(await openQueue(t.id, Infinity), 1);
    assert.equal(
      (await overview(null)).items?.filter(
        (x) => x.backlog === false && x.greeted,
      ).length,
      1,
    );
    console.log(
      "Verified 2,000 single Hindi greetings, opt-out, brand restriction, busy contact, concurrent replay and dashboard. Local queue time in ms",
      elapsed,
    );
  } finally {
    // Only clean the randomly generated fixture tenant, never the operator tenant.
    await transaction(async (c) => {
      await c.query(
        "DELETE FROM messages WHERE chat IN (SELECT id FROM chats WHERE tenant=$1)",
        [t.id],
      );
      for (const table of [
        "timeline",
        "chats",
        "suppressed",
        "brand_rules",
        "failures",
        "shipments",
      ])
        await c.query("DELETE FROM " + table + " WHERE tenant=$1", [t.id]);
      await c.query("DELETE FROM tenants WHERE id=$1", [t.id]);
    });
  }
}
run().finally(() => db().end());
