import { readFileSync } from "node:fs";
import { decide, type Context } from "../src/server/agent/engine";
import { failure } from "../src/server/tms/client";
import { istDay } from "../src/server/tms/actions";
async function run() {
  const rows = readFileSync(
    process.argv[2] ?? "data/sample_conversations.jsonl",
    "utf8",
  )
    .trim()
    .split(/\r?\n/);
  const now = Date.parse("2026-12-21T06:00:00Z");
  let passed = 0,
    empty = 0;
  for (const line of rows) {
    const r = JSON.parse(line);
    if (!r.customer_turns.length) {
      empty++;
      continue;
    }
    const f = failure.parse({
      ndr_id: "test",
      awb: "test",
      brand: r.brand,
      reason_code: r.reason_code,
      customer: { phone: "test" },
      address: { city: r.city },
      attempted_at: new Date(now).toISOString(),
    });
    let ctx: Context = { lang: r.language },
      rejected = false,
      last;
    for (const text of r.customer_turns) {
      last = await decide(f, ctx, text, async () => true, now);
      if (last.outcome === "invalid_pin") rejected = true;
      ctx = last.context;
      if (last.closed) break;
    }
    const a = last?.execute,
      g = r.gold;
    const outcome =
      a?.kind === "payment-mode"
        ? "prepaid"
        : a?.kind === "address"
          ? "address_update"
          : last?.outcome;
    if (
      g.action === outcome &&
      (!g.must_reject_pincode || rejected) &&
      (a?.kind !== "address" ||
        (a.line1 === g.line1 &&
          a.landmark === g.landmark &&
          a.pincode === g.pincode)) &&
      (a?.kind !== "reattempt" ||
        (a.slot === g.slot && a.date === istDay(g.day_offset, now)))
    )
      passed++;
    else console.log(r.conversation_id, g.action, outcome);
  }
  console.log({
    passed,
    interactive: rows.length - empty,
    noReplyExcluded: empty,
  });
}
run();
