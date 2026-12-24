import { cycle } from "../src/server/jobs";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { db, open, fingerprint } from "../src/server/store";
import { limit, cleanup } from "../src/server/security";
import { failure, client } from "../src/server/tms/client";
import { save } from "../src/server/tms/feed";
import { begin, evaluationTurn, start } from "../src/server/agent/service";
import { chatAccess } from "../src/server/thread";
import { command } from "../src/server/desk";
import { rotate } from "../src/server/rotate";
async function run() {
  // All writes including the trial rotation run inside a private, disposable schema.
  const { readFileSync, readdirSync } = await import("node:fs");
  const { Pool } = await import("pg");
  const schema = "trial_" + randomBytes(8).toString("hex");
  const control = new Pool({ connectionString: process.env.DATABASE_URL });
  await control.query("CREATE SCHEMA " + schema);
  const sandbox = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: "-c search_path=" + schema,
  });
  const globals = globalThis as typeof globalThis & {
    relayStore?: InstanceType<typeof Pool>;
  };
  globals.relayStore = sandbox;
  const original = globalThis.fetch;
  try {
    assert.equal(
      (await db().query("SELECT current_schema() AS name")).rows[0].name,
      schema,
    );
    for (const f of readdirSync("migrations")
      .filter((x) => x.endsWith(".sql"))
      .sort())
      await db().query(readFileSync("migrations/" + f, "utf8"));
    process.env.TMS_API_KEY = randomUUID();
    process.env.RELAY_SECRET = randomBytes(32).toString("hex");
    process.env.AI_ENABLED = "false";
    const attempts = await Promise.allSettled(
      Array.from({ length: 12 }, () => limit("trial", 4)),
    );
    assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 4);
    const key = process.env.TMS_API_KEY,
      t = await client(key);
    const f = failure.parse({
      ndr_id: "N",
      awb: "A",
      brand: "test",
      reason_code: "CUSTOMER_NOT_REACHABLE",
      customer: { phone: "fixture" },
      address: { city: "Delhi" },
      attempted_at: new Date().toISOString(),
    });
    await save(t.id, [f]);
    globalThis.fetch = async () =>
      Response.json({ data: [f], next_page: null });
    const lock = await db().connect();
    try {
      await lock.query("SELECT pg_advisory_lock(70602)");
      assert.deepEqual(await cycle(), { busy: true });
    } finally {
      lock.release(true);
    }
    assert.equal((await cycle()).opened, 1);
    assert.equal((await cycle()).opened, 0);
    assert.equal(
      (await db().query("SELECT count(*)::int AS n FROM messages")).rows[0].n,
      1,
    );
    const primary = await start(t, f);
    assert.equal(await evaluationTurn(primary.conversation_id, "yes"), null);
    const old = (await db().query("SELECT access_id FROM chats")).rows[0]
      .access_id;
    assert(await chatAccess(old));
    assert(await command("N", randomUUID(), "revoke"));
    assert.equal(await chatAccess(old), undefined);
    globalThis.fetch = async () =>
      Response.json({ data: [f], next_page: null });
    const judge = await begin(key, "A");
    assert(judge);
    assert.notEqual(judge.conversation_id, primary.conversation_id);
    assert.equal(await chatAccess(judge.conversation_id), undefined);
    assert.equal(
      (await evaluationTurn(judge.conversation_id, "talk to team"))?.messages
        .length,
      1,
    );
    assert.equal(
      (await db().query("SELECT state FROM chats WHERE tenant=$1", [t.id]))
        .rows[0].state,
      "waiting",
    );
    await db().query(
      "UPDATE eval_sessions SET expires=now()-interval '1 hour'",
    );
    assert.equal(await evaluationTurn(judge.conversation_id, "yes"), null);
    await db().query(
      "UPDATE tenants SET touched=now()-interval '8 days' WHERE evaluation",
    );
    await cleanup();
    assert.equal((await db().query("SELECT * FROM chats")).rowCount, 1);
    await db().query(
      "INSERT INTO suppressed(tenant,contact) SELECT tenant,contact FROM chats",
    );
    const next = randomBytes(32).toString("hex");
    const saved = (await db().query("SELECT body FROM messages")).rows[0].body;
    await db().query("UPDATE messages SET body='corrupt'");
    await assert.rejects(rotate(next));
    assert.equal((await db().query("SELECT id FROM tenants")).rows[0].id, t.id);
    await db().query("UPDATE messages SET body=$1", [saved]);
    assert.equal(await rotate(next), "rotated");
    assert.equal(await rotate(next), "resumed");
    process.env.RELAY_SECRET = next;
    const r = (
      await db().query(
        "SELECT * FROM chats JOIN suppressed USING(tenant,contact) JOIN tenants ON tenants.id=chats.tenant",
      )
    ).rows[0];
    assert.equal(r.tenant, fingerprint(key));
    assert.equal(r.contact, fingerprint(r.tenant + ":fixture"));
    assert.equal(open(r.credential), key);
    const changed = (await db().query("SELECT body FROM messages")).rows[0]
      .body;
    assert.notEqual(changed, saved);
    assert.equal(open(changed), primary.messages[0]?.text);
    await rotate(randomBytes(32).toString("hex"), key);
    assert((await db().query("SELECT archived FROM tenants")).rows[0].archived);
    console.log(
      "Verified isolation, throttling, link revocation, expiry, retention, rollback, rotation and opt-out preservation.",
    );
  } finally {
    globalThis.fetch = original;
    await sandbox.end();
    await control.query("DROP SCHEMA " + schema + " CASCADE");
    await control.end();
  }
}
run().catch((e) => {
  console.error(
    "Security verification failed",
    e.code ?? e.name,
    String(e.stack)
      .split("\n")
      .find((line) => line.includes("verify-security.ts")),
  );
  process.exitCode = 1;
});
