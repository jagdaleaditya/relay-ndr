import { parseEnv } from "node:util";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Pool } from "pg";
import { pgOptions, sessionUrl } from "../src/server/cloud";
import { base } from "../src/server/tms/client";
import { evaluate } from "../src/server/lab";
import { db } from "../src/server/store";
const file = ".env.cloud";
let step = "reading private configuration";
async function run() {
  const task = process.argv[2];
  if (task === "init") {
    step = "checking .env.cloud is ignored and does not exist";
    if (
      existsSync(file) ||
      spawnSync("git", ["check-ignore", "-q", file]).status !== 0
    )
      throw Error();
    step = "validating the original session URI and password";
    const [raw, pwd] = readFileSync(0, "utf8")
      .trim()
      .split("|")
      .map((s) => Buffer.from(s, "base64").toString());
    const uri = raw
      ?.trim()
      .replace("[YOUR-DATABASE-PASSWORD]", "[YOUR-PASSWORD]");
    if (!uri?.includes("[YOUR-PASSWORD]") || !pwd) throw Error();
    const url = new URL(
      uri.replace("[YOUR-PASSWORD]", encodeURIComponent(pwd)),
    );
    url.searchParams.set("sslmode", "verify-full");
    const DATABASE_URL = sessionUrl(url.href);
    step = "checking TLS, database login and empty project";
    const pool = new Pool({
      ...pgOptions(DATABASE_URL),
      connectionTimeoutMillis: 12000,
    });
    try {
      if (
        (await pool.query("SELECT to_regclass('public.tenants') AS existing"))
          .rows[0].existing
      )
        throw Error();
    } finally {
      await pool.end();
    }
    step = "creating a separate production demo sandbox";
    const res = await fetch(base + "/sandbox/tenants", {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Relay hosted pilot" }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw Error();
    const key = (await res.json()).api_key;
    if (typeof key !== "string" || !/^tms_[\w-]+$/.test(key)) throw Error();
    const random = () => randomBytes(32).toString("hex");
    const config: Record<string, string> = {
      DATABASE_URL,
      RELAY_SECRET: random(),
      TMS_API_KEY: key,
      OPS_PASSWORD: random(),
      CRON_SECRET: random(),
      ENABLE_EVAL: "true",
      AI_ALLOW_PAID: "false",
      AI_ENABLED: "false",
    };
    const local = parseEnv(readFileSync(".env", "utf8"));
    if (local.AI_ENABLED === "true" && local.AI_ALLOW_PAID === "false") {
      for (const name of [
        "AI_ENABLED",
        "CLOUDFLARE_ACCOUNT_ID",
        "CLOUDFLARE_API_TOKEN",
        "GROQ_API_KEY",
        "AI_PRIMARY_PROVIDER",
        "AI_FALLBACK_PROVIDER",
      ]) {
        const v = local[name];
        if (v && /^[a-zA-Z0-9_-]+$/.test(v)) config[name] = v;
      }
    }
    step = "saving private file";
    writeFileSync(
      file,
      Object.entries(config)
        .map(([k, v]) => k + "=" + v + "\n")
        .join(""),
      { flag: "wx", mode: 0o600 },
    );
    console.log(
      "Database reachable. Saved private .env.cloud. Keep it out of Git.",
    );
    return;
  }
  if (task !== "prepare") throw Error();
  const env = parseEnv(readFileSync(file, "utf8"));
  process.env.DATABASE_URL = sessionUrl(env.DATABASE_URL!);
  process.env.RELAY_SECRET = env.RELAY_SECRET!;
  step = "checking pilot samples";
  const rows = await evaluate(false);
  if (rows.length !== 300) throw Error();
  for (const cmd of ["migrate", "sync"]) {
    step = cmd;
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "scripts/tms.ts", cmd],
      { env: { ...process.env, ...env }, stdio: "inherit" },
    );
    if (result.status !== 0) throw Error();
    if (cmd === "migrate") {
      await db().query("UPDATE relay_jobs SET replay_scores=$1::jsonb", [
        JSON.stringify(rows),
      ]);
    }
  }
  console.log("Cloud schema, replay scores and initial sync ready.");
}
run()
  .catch((e) => {
    console.error(
      "Stopped during",
      step,
      String(e.code ?? "")
        .replace(/[^A-Z0-9_]/g, "")
        .slice(0, 36),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.argv[2] === "prepare" && process.env.DATABASE_URL)
      await db().end();
  });
