import { z } from "zod";
import { json, tenant } from "./thread";
import { detail } from "./desk";
import { db } from "./store";
import { identifier } from "./tms/client";
import { hosted, providers } from "./agent/hosted";
import { rules, policy } from "./agent/policy";
import { classify, safeWords } from "./agent/model";
import { evaluate } from "./lab";
import { states } from "../ui/shared";
const brand = z.string().min(1).max(120);
const schema = z.discriminatedUnion("task", [
  z.object({ task: z.literal("rules"), brand, settings: rules.optional() }),
  z.object({ task: z.literal("lab"), hybrid: z.boolean() }),
  z.object({ task: z.literal("usage") }),
  z.object({ task: z.literal("summary"), id: identifier }),
]);
export async function insights(raw: unknown) {
  const r = schema.safeParse(raw);
  if (!r.success)
    return json({ error: "Check your selections and limits." }, 400);
  const input = r.data;
  switch (input.task) {
    case "usage": {
      const data = await db().query(
        `SELECT provider,count(*)::int AS calls,count(*) FILTER(WHERE status='ok')::int AS ok,round(avg(latency))::int AS ms,sum(tokens)::int AS tokens FROM ai_calls WHERE at>now()-interval '24 hours' GROUP BY provider`,
      );
      return json({ configured: providers(), stats: data.rows });
    }
    case "rules": {
      const { brand, settings } = input;
      if (settings) {
        const found = await db().query(
          "SELECT 1 FROM shipments WHERE tenant=$1 AND brand=$2 LIMIT 1",
          [tenant(), brand],
        );
        if (!found.rowCount) return json({ error: "Unknown brand" }, 400);
        await db().query(
          "INSERT INTO brand_rules VALUES($1,$2,$3) ON CONFLICT(tenant,brand) DO UPDATE SET policy=excluded.policy",
          [tenant(), brand, settings],
        );
      }
      return json(await policy(tenant(), brand));
    }
    case "lab":
      try {
        return json(await evaluate(input.hybrid));
      } catch {
        return json(
          { error: "Check data/sample_conversations.jsonl on the server." },
          422,
        );
      }
    case "summary": {
      const chat = (await detail(input.id, ""))?.chat;
      if (!chat) return json({ error: "Open a conversation first." }, 404);
      const turns = chat.messages.filter((m) => m.sender === "customer");
      const words = safeWords(
        turns
          .slice(-3)
          .map((m) => m.text)
          .join(" "),
      );
      const result =
        chat.state === "opt_out" || !words
          ? undefined
          : await hosted(words, "summary");
      const labels: Record<string, string> = {
        retry: "another delivery",
        address: "an address change",
        pay: "digital payment",
        return: "a return",
        multiple: "multiple changes",
        unknown: "unclear",
      };
      const subject = labels[result?.intent ?? classify(words)] ?? "unclear";
      const summary =
        chat.state === "opt_out"
          ? "Opted out. Do not contact."
          : !turns.length
            ? "No customer reply yet."
            : turns.length +
              " customer message(s). Possible request: " +
              subject +
              ". " +
              (chat.pending
                ? "Check the pending confirmation."
                : states[chat.state] + ".");
      return json({ summary, provider: result?.provider ?? "local" });
    }
  }
}
