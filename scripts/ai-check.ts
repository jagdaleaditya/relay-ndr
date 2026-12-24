import { hosted, models, providers } from "../src/server/agent/hosted";
import { db } from "../src/server/store";
async function run() {
  if (!providers().length) {
    console.error(
      "No active provider. Check AI_ENABLED=true, AI_ALLOW_PAID=false, provider names and server credentials.",
    );
    process.exitCode = 1;
    return;
  }
  for (const p of providers()) {
    const result = await hosted(
      "please reschedule delivery tomorrow morning",
      "probe",
      p,
    );
    console.log(p, models[p], result.status, result.intent ?? "");
    if (result.intent !== "retry") process.exitCode = 1;
  }
}
run().finally(() => db().end());
