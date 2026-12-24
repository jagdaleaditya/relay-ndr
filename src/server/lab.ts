import { db } from "./store";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { decide, type Context } from "./agent/engine";
import { silence } from "./agent/policy";
import { hosted } from "./agent/hosted";
import { failure } from "./tms/client";
import { istDay } from "./tms/actions";

const sample = z.object({
  conversation_id: z.string().regex(/^CONV\d+$/),
  language: z.enum(["en", "hi", "ta", "hinglish"]),
  city: z.string(),
  brand: z.string(),
  reason_code: failure.shape.reason_code,
  customer_turns: z.array(z.string()),
  gold: z.object({
    action: z.string(),
    line1: z.string().optional(),
    landmark: z.string().optional(),
    pincode: z.string().optional(),
    must_reject_pincode: z.unknown().optional(),
    day_offset: z.number().optional(),
    slot: z.string().optional(),
  }),
});
type Sample = z.infer<typeof sample>;
const probes: [Sample["language"], string, string][] = [
  ["en", "please shift to another time", "slot"],
  ["hinglish", "phir dobara bhejna please", "slot"],
  ["hi", "कृपया फिर भेजें", "slot"],
  ["ta", "மீண்டும் வேண்டும்", "slot"],
  ["en", "do not cancel", "clarify"],
  ["hi", "संदेश बंद", "opt_out"],
  ["ta", "தள்ளுபடி", "no_promise"],
  ["hinglish", "bhai parso dopahar bhej dena aur online kar dunga", "ops"],
];
const now = Date.parse("2026-12-21T06:00:00Z");
async function score(r: Sample, hybrid: boolean) {
  const start = performance.now();
  const f = failure.parse({
    ndr_id: "test",
    awb: "test",
    customer: { phone: "test" },
    attempted_at: new Date(now).toISOString(),
    brand: r.brand,
    address: { city: r.city },
    reason_code: r.reason_code,
  });
  let provider = "local",
    ctx: Context = { lang: r.language },
    last,
    rejected = false;
  for (const text of r.customer_turns) {
    last = await decide(f, ctx, text, async () => true, now, {
      offline: true,
      assist: hybrid
        ? async (t) => {
            const result = await hosted(t, "probe");
            provider = result.intent
              ? result.provider
              : "local · " + result.status;
            return result.intent;
          }
        : undefined,
    });
    ctx = last.context;
    if (last.outcome === "invalid_pin") rejected = true;
    if (last.closed) break;
  }
  const a = last?.execute,
    g = r.gold;
  const actual =
    a?.kind === "payment-mode"
      ? "prepaid"
      : a?.kind === "address"
        ? "address_update"
        : (last?.outcome ?? silence(silence(false) === "reminder"));
  const fields =
    (!g.must_reject_pincode || rejected) &&
    (a?.kind !== "address" ||
      (a.line1 === g.line1 &&
        a.landmark === g.landmark &&
        a.pincode === g.pincode)) &&
    (a?.kind !== "reattempt" ||
      (a.slot === g.slot && a.date === istDay(g.day_offset!, now)));
  return {
    id: r.conversation_id,
    lang: r.language,
    expected: g.action,
    actual,
    fields,
    pass: actual === g.action && fields,
    provider,
    ms: Math.round((performance.now() - start) * 100) / 100,
  };
}
export async function evaluate(
  hybrid = false,
  file = "data/sample_conversations.jsonl",
) {
  if (hybrid) {
    const rows = [];
    for (const [language, text, action] of probes) {
      const r: Sample = {
        conversation_id: "Probe " + (rows.length + 1),
        language,
        customer_turns: [text],
        gold: { action, must_reject_pincode: false },
        brand: "test",
        city: "test",
        reason_code: "CUSTOMER_NOT_REACHABLE",
      };
      const baseline = await score(r, false);
      rows.push({ ...(await score(r, true)), baseline: baseline.actual });
    }
    return rows;
  }
  if (process.env.VERCEL) {
    const scores = (await db().query("select replay_scores from relay_jobs"))
      .rows[0]?.replay_scores;
    if (!Array.isArray(scores) || scores.length !== 300)
      throw Error("Run cloud bootstrap first");
    return scores as Awaited<ReturnType<typeof score>>[];
  }
  const data = (await readFile(file, "utf8"))
    .trim()
    .split(/\r?\n/)
    .map((line) => sample.parse(JSON.parse(line)));
  return Promise.all(data.map((r) => score(r, false)));
}
export type Results = Awaited<ReturnType<typeof evaluate>>;
