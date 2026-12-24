import { transaction, open, seal, fingerprint } from "./store";
import type { Failure } from "./tms/client";
export async function rotate(next: string, retire?: string) {
  const marker = fingerprint("rotation-check", next);
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(593145)");
    await c.query(
      "LOCK TABLE tenants,shipments,failures,operations,timeline,chats,messages,suppressed,brand_rules,eval_sessions,desk_sessions IN ACCESS EXCLUSIVE MODE NOWAIT",
    );
    const state = (await c.query("SELECT marker FROM rotation_state")).rows[0]
      ?.marker;
    if (state === marker) return "resumed";
    if (state && state !== fingerprint("rotation-check"))
      throw Error("Wrong current key");
    if (next === process.env.RELAY_SECRET) throw Error("New key required");
    await c.query("SET CONSTRAINTS ALL DEFERRED");
    const rotateValue = (value: string) => {
      const data = open(value);
      const result = seal(data, next);
      if (JSON.stringify(open(result, next)) !== JSON.stringify(data))
        throw Error("Verification failed");
      return result;
    };
    const tenants = (
      await c.query("SELECT id,credential,evaluation FROM tenants")
    ).rows;
    for (const t of tenants) {
      const key = open<string>(t.credential);
      const source = t.evaluation ? "evaluation:" + key : key;
      if (fingerprint(source) !== t.id) throw Error("Tenant mismatch");
      const id = fingerprint(source, next);
      const archive = key === retire;
      if (
        archive &&
        (
          await c.query(
            "SELECT 1 FROM operations WHERE tenant=$1 AND state='pending' UNION ALL SELECT 1 FROM chats WHERE tenant=$1 AND state='executing' LIMIT 1",
            [t.id],
          )
        ).rowCount
      )
        throw Error("Unfinished work");
      const contacts = new Map<string, string>();
      for (const r of (
        await c.query("SELECT ndr,payload FROM failures WHERE tenant=$1", [
          t.id,
        ])
      ).rows) {
        const f = open<Failure>(r.payload);
        contacts.set(
          fingerprint(t.id + ":" + f.customer.phone),
          fingerprint(id + ":" + f.customer.phone, next),
        );
        await c.query(
          "UPDATE failures SET payload=$3 WHERE tenant=$1 AND ndr=$2",
          [t.id, r.ndr, rotateValue(r.payload)],
        );
      }
      for (const table of ["chats", "suppressed"]) {
        for (const r of (
          await c.query(
            "SELECT DISTINCT contact FROM " + table + " WHERE tenant=$1",
            [t.id],
          )
        ).rows) {
          const updated = contacts.get(r.contact);
          if (!updated) throw Error("Missing contact mapping");
          await c.query(
            "UPDATE " +
              table +
              " SET contact=$3 WHERE tenant=$1 AND contact=$2",
            [t.id, r.contact, updated],
          );
        }
      }
      for (const r of (
        await c.query("SELECT id,context FROM chats WHERE tenant=$1", [t.id])
      ).rows)
        await c.query(
          "UPDATE chats SET context=$2,access_id=gen_random_uuid(),owner=NULL,lease_until=NULL,state=CASE WHEN state='manual' THEN 'ops' ELSE state END WHERE id=$1",
          [r.id, rotateValue(r.context)],
        );
      for (const r of (
        await c.query("SELECT id,payload FROM operations WHERE tenant=$1", [
          t.id,
        ])
      ).rows)
        await c.query("UPDATE operations SET payload=$2 WHERE id=$1", [
          r.id,
          rotateValue(r.payload),
        ]);
      for (const table of [
        "shipments",
        "failures",
        "operations",
        "timeline",
        "chats",
        "suppressed",
        "brand_rules",
      ])
        await c.query("UPDATE " + table + " SET tenant=$2 WHERE tenant=$1", [
          t.id,
          id,
        ]);
      await c.query(
        "UPDATE tenants SET id=$2,credential=$3,archived=archived OR $4 WHERE id=$1",
        [t.id, id, rotateValue(t.credential), archive],
      );
    }
    let cursor = "0";
    for (;;) {
      const chunk = await c.query(
        "SELECT seq,body FROM messages WHERE seq>$1 ORDER BY seq LIMIT 500",
        [cursor],
      );
      if (!chunk.rowCount) break;
      for (const r of chunk.rows) {
        await c.query("UPDATE messages SET body=$2 WHERE seq=$1", [
          r.seq,
          rotateValue(r.body),
        ]);
        cursor = r.seq;
      }
    }
    await c.query(
      "DELETE FROM desk_sessions; DELETE FROM eval_sessions; SET CONSTRAINTS ALL IMMEDIATE",
    );
    await c.query(
      "INSERT INTO rotation_state(marker) VALUES($1) ON CONFLICT(singleton) DO UPDATE SET marker=excluded.marker",
      [marker],
    );
    await c.query(
      "INSERT INTO security_events(actor,event) VALUES('maintenance','rotation.completed')",
    );
    return "rotated";
  });
}
