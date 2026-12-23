import { randomUUID } from "node:crypto";
import { client, failure, RemoteError } from "../src/server/tms/client";
import { execute } from "../src/server/tms/actions";
import { save } from "../src/server/tms/feed";
import { db } from "../src/server/store";
import assert from "node:assert/strict";
async function run() {
  const t = await client("offline-" + randomUUID());
  const f = failure.parse({
    ndr_id: "case",
    awb: "parcel",
    brand: "test",
    reason_code: "COD_NOT_READY",
    attempted_at: new Date().toISOString(),
    customer: { phone: "test" },
    address: { city: "test" },
  });
  await save(t.id, [f, f]);
  const writes = new Set<string>();
  let calls = 0;
  t.request = async (_path, body, id) => {
    if (body) {
      calls++;
      assert(id);
      writes.add(id);
      throw new RemoteError(0);
    }
    if (calls === 1) throw new RemoteError(500);
    return {
      awb: f.awb,
      status: "NDR",
      address: {},
      payment_mode: "PREPAID_PENDING",
      opted_out: false,
    };
  };
  const apply = () => execute(t, f, { kind: "payment-mode", mode: "prepaid" });
  assert.deepEqual(await Promise.all([apply(), apply()]), [
    "verified",
    "verified",
  ]);
  assert.equal(writes.size, 1);
  assert.equal(calls, 2);
  console.log("Lost response, read failure and concurrent replay verified");
}
run().finally(() => db().end());
