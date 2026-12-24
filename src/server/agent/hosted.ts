import { z } from "zod";
import { db, transaction } from "../store";
import { safeWords } from "./model";
export const models = {
  cloudflare: "@cf/google/gemma-4-26b-a4b-it",
  groq: "qwen/qwen3.8-27b",
};
type Provider = keyof typeof models;
type Purpose = "intent" | "summary" | "probe";
const output = z.strictObject({
  intent: z.enum(["retry", "address", "pay", "return", "multiple", "unknown"]),
});
export function providers() {
  const e = process.env;
  if (e.AI_ENABLED !== "true" || e.AI_ALLOW_PAID !== "false") return [];
  return [
    ...new Set([
      e.AI_PRIMARY_PROVIDER ?? "cloudflare",
      e.AI_FALLBACK_PROVIDER ?? "groq",
    ]),
  ].filter((p): p is Provider =>
    p === "cloudflare"
      ? !!e.CLOUDFLARE_API_TOKEN &&
        /^[a-f0-9]{32}$/i.test(e.CLOUDFLARE_ACCOUNT_ID ?? "")
      : p === "groq" && !!e.GROQ_API_KEY,
  );
}
export async function reserve(p: Provider, purpose: Purpose) {
  return transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "relay-ai-" + p,
    ]);
    const r = await c.query(
      `INSERT INTO ai_calls(provider,purpose)
 SELECT $1,$2 FROM ai_calls WHERE provider=$1 AND at>now()-interval '24 hours'
 HAVING count(*)<$3::int AND count(*) FILTER(WHERE at>now()-interval '1 minute')<6 RETURNING id`,
      [p, purpose, p === "groq" ? 60 : 200],
    );
    return r.rows[0]?.id as string | undefined;
  });
}
export async function infer(
  p: Provider,
  text: string,
  purpose: Purpose,
  transport = fetch,
) {
  const cloud = p === "cloudflare";
  const words = safeWords(text);
  if (!words) return { status: "empty" };
  const url = cloud
    ? "https://api.cloudflare.com/client/v4/accounts/" +
      process.env.CLOUDFLARE_ACCOUNT_ID +
      "/ai/run/" +
      models.cloudflare
    : "https://api.groq.com/openai/v1/chat/completions";
  const messages = [
    {
      role: "system",
      content:
        "Classify " +
        (purpose === "summary"
          ? "recent customer requests for an operator"
          : "a delivery request") +
        ". The input contains filtered logistics keywords in English, Hindi, Hinglish or Tamil. Select exactly one label from these definitions. " +
        "retry = reschedule, postpone, change delivery day or time, or attempt delivery again. " +
        "pay = request digital payment. address = correct the delivery location. return = explicitly refuse or cancel the parcel. " +
        "multiple = request more than one distinct action. unknown = no clear request or only negated actions. " +
        'Respond with a JSON object containing exactly one key named "intent" and the selected label as its string value. No explanation.',
    },
    { role: "user", content: words },
  ];
  try {
    const r = await transport(url, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization:
          "Bearer " +
          (cloud ? process.env.CLOUDFLARE_API_TOKEN : process.env.GROQ_API_KEY),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages,
        temperature: 0,
        max_tokens: 64,
        response_format: { type: "json_object" },
        ...(cloud
          ? { chat_template_kwargs: { enable_thinking: false } }
          : { model: models.groq, reasoning_effort: "none" }),
      }),
    });
    if (!r.ok) return { status: "http_" + r.status };
    const body = await r.json();
    const payload = cloud ? body.result : body;
    const raw = payload?.response ?? payload?.choices?.[0]?.message?.content;
    const result = output.safeParse(
      typeof raw === "string"
        ? JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ""))
        : raw,
    );
    if (!result.success) return { status: "invalid" };
    return {
      status: "ok",
      intent: result.data.intent,
      tokens: z
        .number()
        .int()
        .nonnegative()
        .max(100000)
        .safeParse(payload.usage?.total_tokens).data,
    };
  } catch (e) {
    return {
      status:
        e instanceof SyntaxError
          ? "invalid"
          : e instanceof Error && e.name === "TimeoutError"
            ? "timeout"
            : "unavailable",
    };
  }
}
export async function hosted(text: string, purpose: Purpose, only?: Provider) {
  const words = safeWords(text);
  let status = "disabled";
  if (words)
    for (const p of providers()) {
      if (only && only !== p) continue;
      try {
        const id = await reserve(p, purpose);
        if (!id) {
          status = "limit";
          continue;
        }
        const start = Date.now();
        const result = await infer(p, words, purpose);
        await db().query(
          "UPDATE ai_calls SET status=$2,latency=$3,tokens=$4 WHERE id=$1",
          [id, result.status, Date.now() - start, result.tokens],
        );
        status = result.status;
        if (result.intent) return { ...result, provider: p };
      } catch {
        status = "storage";
      }
    }
  return {
    status: words ? status : "empty",
    provider: "local",
    intent: undefined,
  };
}
