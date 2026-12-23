import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { db } from "../src/server/store";
import { client, failure } from "../src/server/tms/client";
import { save } from "../src/server/tms/feed";
import { start, turn } from "../src/server/agent/service";
async function run() {
  const t = await client("offline-" + randomUUID());
  const f = failure.parse({
    ndr_id: "silent",
    awb: "parcel",
    brand: "test",
    reason_code: "CUSTOMER_NOT_REACHABLE",
    attempted_at: new Date().toISOString(),
    customer: { phone: "test" },
    address: { city: "test" },
  });
  await save(t.id, [f]);
  const { conversation_id: id } = await start(t, f);
  const due = () =>
    db().query("UPDATE chats SET due=now()-interval '1 minute' WHERE id=$1", [
      id,
    ]);
  await due();
  const replies = await Promise.all([turn(id), turn(id)]);
  assert.equal(replies.flatMap((r) => r?.messages).length, 1);
  await due();
  await turn(id);
  const row = (
    await db().query("SELECT state,reminded,due FROM chats WHERE id=$1", [id])
  ).rows[0];
  assert.deepEqual(row, { state: "ops", reminded: true, due: null });
  assert.equal(
    (await db().query("SELECT * FROM messages WHERE chat=$1", [id])).rowCount,
    2,
  );
  console.log(
    "One reminder under concurrent delivery, then handoff to ops verified",
  );
}
run().finally(() => db().end());
