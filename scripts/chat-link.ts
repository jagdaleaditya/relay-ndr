import { invite, tenant } from "../src/server/thread";
import { db, open } from "../src/server/store";
import { client, type Failure } from "../src/server/tms/client";
import { start } from "../src/server/agent/service";
async function run() {
  const f = (
    await db().query(
      "SELECT f.payload FROM failures f LEFT JOIN chats c USING(tenant,ndr) WHERE f.tenant=$1 AND (c.state='waiting' OR c.id IS NULL) AND ($2::text IS NULL OR f.awb=$2) ORDER BY f.attempted DESC LIMIT 1",
      [tenant(), process.argv[2] ?? null],
    )
  ).rows[0];
  if (!f) throw Error("No matching shipment. Run npm run tms:sync.");
  const chat = await start(
    await client(process.env.TMS_API_KEY!),
    open<Failure>(f.payload),
  );
  console.log(
    "Private customer link, valid for 24 hours\nhttp://localhost:3000/chat#" +
      invite(
        (
          await db().query("SELECT access_id FROM chats WHERE id=$1", [
            chat.conversation_id,
          ])
        ).rows[0].access_id,
      ),
  );
}
run().finally(() => db().end());
