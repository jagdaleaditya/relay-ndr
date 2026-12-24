import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { parseEnv } from "node:util";
import { randomBytes } from "node:crypto";
import { db } from "../src/server/store";
import { rotate } from "../src/server/rotate";
import { base } from "../src/server/tms/client";
import { z } from "zod";
async function main() {
  const path = ".env.rotation";
  const original = readFileSync(".env", "utf8");
  const env = parseEnv(original);
  if (
    !env.DATABASE_URL ||
    !env.RELAY_SECRET ||
    !env.TMS_API_KEY ||
    ["DATABASE_URL", "RELAY_SECRET", "TMS_API_KEY"].some(
      (k) =>
        env[k] !== process.env[k] ||
        original.split(/\r?\n/).filter((line) => line.startsWith(k + "="))
          .length !== 1,
    )
  )
    throw Error();
  const fresh = process.argv.includes("--fresh-sandbox");
  if (!existsSync(path)) {
    if (!process.argv.includes("--backup-ready")) throw Error();
    await db().query("SELECT marker FROM rotation_state");
    let updated = original.replace(
      /^RELAY_SECRET=.*$/m,
      "RELAY_SECRET=" + randomBytes(32).toString("hex"),
    );
    if (fresh) {
      const response = await fetch(base + "/sandbox/tenants", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Relay recovery" }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw Error();
      const key = z
        .string()
        .regex(/^[a-zA-Z0-9_-]{12,512}$/)
        .parse((await response.json()).api_key);
      if (key === env.TMS_API_KEY) throw Error();
      updated = updated.replace(/^TMS_API_KEY=.*$/m, "TMS_API_KEY=" + key);
    }
    writeFileSync(path, updated, { mode: 0o600, flag: "wx", flush: true });
  }
  const staged = parseEnv(readFileSync(path, "utf8"));
  if (
    staged.DATABASE_URL !== env.DATABASE_URL ||
    !staged.RELAY_SECRET ||
    !staged.TMS_API_KEY ||
    fresh !== (staged.TMS_API_KEY !== env.TMS_API_KEY)
  )
    throw Error();
  const result = await rotate(
    staged.RELAY_SECRET,
    fresh ? env.TMS_API_KEY : undefined,
  );
  renameSync(path, ".env");
  console.log(
    "Secrets " +
      result +
      ". All previous sessions and customer links invalidated.",
  );
  if (fresh)
    console.log(
      "New sandbox selected. Run npm run tms:sync. Ask the sandbox administrator to revoke the previous key.",
    );
}
main()
  .catch(() => {
    console.error(
      "Rotation stopped. Verify the backup, .env, migrations, stopped workers and pending writes. Preserve .env.rotation if present and rerun the same command for recovery.",
    );
    process.exitCode = 1;
  })
  .finally(() => db().end());
