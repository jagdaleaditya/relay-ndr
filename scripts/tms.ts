import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";
import { db, transaction, fingerprint } from "../src/server/store";
import { base, client, RemoteError } from "../src/server/tms/client";
import { sync } from "../src/server/tms/feed";
async function main() {
  const task = process.argv[2];
  if (task === "setup") {
    let env = readFileSync(".env", "utf8");
    function add(name: string, value: string) {
      env =
        env.replace(new RegExp("^" + name + "=.*$", "gm"), "") +
        "\n" +
        name +
        "=" +
        value +
        "\n";
    }
    if (!process.env.RELAY_SECRET)
      add("RELAY_SECRET", randomBytes(32).toString("hex"));
    if (!process.env.TMS_API_KEY) {
      const response = await fetch(base + "/sandbox/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Relay NDR" }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new RemoteError(response.status);
      add(
        "TMS_API_KEY",
        z
          .object({ api_key: z.string().regex(/^[\x21-\x7e]+$/) })
          .parse(await response.json()).api_key,
      );
    }
    writeFileSync(".env", env, { mode: 0o600 });
    console.log("Local credentials configured");
    return;
  }
  if (task === "migrate") {
    await transaction(async (c) => {
      await c.query("SELECT pg_advisory_xact_lock(593145)");
      await c.query(
        "CREATE TABLE IF NOT EXISTS migrations(name text PRIMARY KEY)",
      );
      for (const file of readdirSync("migrations")
        .filter((x) => x.endsWith(".sql"))
        .sort()) {
        if (
          (await c.query("SELECT name FROM migrations WHERE name=$1", [file]))
            .rowCount
        )
          continue;
        await c.query(readFileSync("migrations/" + file, "utf8"));
        await c.query("INSERT INTO migrations VALUES($1)", [file]);
        console.log("Applied", file);
      }
    });
    return;
  }
  const t = await client(z.string().min(1).parse(process.env.TMS_API_KEY));
  if (task === "webhook") {
    const url = z.url({ protocol: /^https$/ }).parse(process.env.WEBHOOK_URL);
    await t.request("/webhooks", {
      url: url + "?token=" + fingerprint("hook:" + t.id),
    });
    console.log("Webhook registered");
  } else if (task === "poll") {
    for (;;) {
      try {
        await sync(t);
      } catch {
        console.error("Scan interrupted. Retrying.");
      }
      for (let i = 0; i < 24; i++) {
        await sleep(5000);
        if (
          (
            await db().query(
              "SELECT id FROM tenants WHERE id=$1 AND wake_at IS NOT NULL",
              [t.id],
            )
          ).rowCount
        )
          break;
      }
    }
  } else {
    if (task === "sync") await sync(t);
    console.table(
      (
        await db().query(
          "SELECT reason,count(*) FROM failures WHERE tenant=$1 GROUP BY reason",
          [t.id],
        )
      ).rows,
    );
  }
}
main()
  .catch((e) => {
    console.error(
      e instanceof RemoteError
        ? e.message
        : "Check .env, database, migrations and network",
    );
    process.exitCode = 1;
  })
  .finally(() => db().end());
