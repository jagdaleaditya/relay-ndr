import { it, expect, vi, afterEach } from "vitest";
import { infer, providers, hosted } from "../src/server/agent/hosted";
import { defaults } from "../src/server/agent/policy";
import { decide, greeting } from "../src/server/agent/engine";
import { failure } from "../src/server/tms/client";
import { evaluate } from "../src/server/lab";
vi.mock("../src/server/store", () => ({
  transaction: async (fn: (client: unknown) => Promise<string>) =>
    fn({ query: async () => ({ rows: [{ id: "1" }] }) }),
  db: () => ({ query: async () => ({}) }),
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const f = failure.parse({
  ndr_id: "test",
  awb: "test",
  brand: "Brand",
  customer: { phone: "test" },
  address: { city: "Delhi" },
  reason_code: "COD_NOT_READY",
  attempted_at: new Date().toISOString(),
});
function enable() {
  vi.stubEnv("AI_ENABLED", "true");
  vi.stubEnv("AI_ALLOW_PAID", "false");
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a".repeat(32));
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "fake");
  vi.stubEnv("GROQ_API_KEY", "fake");
}
it("requires explicit free mode", () => {
  enable();
  expect(providers()).toEqual(["cloudflare", "groq"]);
  vi.stubEnv("AI_ALLOW_PAID", "true");
  expect(providers()).toEqual([]);
});
it("sends only logistics vocabulary and parses a Workers AI object", async () => {
  let body = "";
  const r = await infer(
    "cloudflare",
    "Send Asha 9876543210 near 45 MG Road 110001 tomorrow",
    "intent",
    async (_, o) => {
      body = String(o?.body);
      return Response.json({ result: { response: { intent: "retry" } } });
    },
  );
  expect(JSON.parse(body).messages[1].content).toBe("send tomorrow");
  expect(r.intent).toBe("retry");
});
it("rejects generated instructions and extra fields", async () => {
  const r = await infer("groq", "send later", "intent", async () =>
    Response.json({
      choices: [{ message: { content: '{"intent":"retry","write":true}' } }],
    }),
  );
  expect(r.status).toBe("invalid");
});
it("falls through a 429 to Groq", async () => {
  enable();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({
        choices: [{ message: { content: '{"intent":"retry"}' } }],
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  expect(await hosted("shift later", "intent")).toMatchObject({
    provider: "groq",
    intent: "retry",
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("times out safely on both providers", async () => {
  enable();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new DOMException("", "TimeoutError")),
  );
  expect(await hosted("shift later", "intent")).toMatchObject({
    provider: "local",
    status: "timeout",
  });
});
it("never writes a model suggestion and rechecks disabled actions on yes", async () => {
  const opts = { offline: true, assist: async () => "pay" };
  const first = await decide(
    f,
    { lang: "en" },
    "please shift to another time",
    async () => true,
    undefined,
    opts,
  );
  expect(first.execute).toBeUndefined();
  expect(first.context.pending?.kind).toBe("payment-mode");
  const next = await decide(
    f,
    first.context,
    "yes",
    async () => true,
    undefined,
    { policy: { ...defaults(), actions: [] } },
  );
  expect(next.outcome).toBe("ops");
  expect(next.execute).toBeUndefined();
});
it("enforces language, tone, escalation and STOP precedence", async () => {
  const policy = {
    ...defaults(),
    languages: ["en" as const],
    tone: "warm" as const,
    misses: 1,
  };
  expect(greeting(f, "en", policy)).toContain("Hi!");
  const send = (s: string) =>
    decide(f, { lang: "ta" }, s, async () => true, undefined, { policy });
  expect((await send("நாளை")).outcome).toBe("ops");
  expect((await send("STOP")).execute?.kind).toBe("opt-out");
  expect((await send("please tell a joke")).outcome).toBe("ops");
});
it("keeps mixed requests and safety probes out of inference", async () => {
  vi.stubEnv("AI_ENABLED", "false");
  const rows = await evaluate(true);
  expect(rows.slice(-4).every((x) => x.pass && x.provider === "local")).toBe(
    true,
  );
});
it("keeps the reschedule probe intact without prescribing a fixed answer", async () => {
  const text = "please reschedule delivery tomorrow morning";
  let body = "";
  const result = await infer("groq", text, "probe", async (_, init) => {
    body = String(init?.body);
    return Response.json({
      choices: [{ message: { content: '{"intent":"unknown"}' } }],
    });
  });
  const [system, user] = JSON.parse(body).messages;
  expect(user.content).toBe(text);
  expect(system.content).toMatch(/retry.*reschedule/);
  expect(system.content).not.toContain('{"intent":"unknown"}');
  expect(result.intent).toBe("unknown");
});

const proposal = {
  intent: "retry",
  day_offset: 1,
  preferred_slot: "evening",
  excluded_slots: [],
  requires_clarification: false,
};
const prefer = (answer: unknown) =>
  decide(
    f,
    { lang: "en" },
    "Asha 9876543210, tomorrow morning works, I prefer evening",
    async () => true,
    Date.parse("2026-12-24T12:00Z"),
    { advise: async () => answer },
  );
it.each([
  undefined,
  { ...proposal, preferred_slot: "morning" },
  { ...proposal, preferred_slot: "afternoon" },
  { ...proposal, day_offset: 2 },
  { ...proposal, write: true },
  { ...proposal, excluded_slots: ["evening"] },
  { ...proposal, requires_clarification: true },
])("rejects ungrounded or uncertain scheduling advice %j", async (answer) => {
  const d = await prefer(answer);
  expect(d.context.pending).toBeUndefined();
  expect(d.execute).toBeUndefined();
});
it("uses only abstract evidence on both providers and asks for consent", async () => {
  enable();
  const bodies: string[] = [];
  vi.stubGlobal("fetch", async (_: unknown, opts: RequestInit) => {
    bodies.push(String(opts.body));
    return bodies.length === 1
      ? new Response("", { status: 429 })
      : Response.json({
          choices: [{ message: { content: JSON.stringify(proposal) } }],
        });
  });
  const d = await decide(
    f,
    { lang: "en" },
    "Asha 9876543210, tomorrow morning works, I prefer evening",
    async () => true,
    Date.parse("2026-12-24T12:00Z"),
    { advise: async (input) => (await hosted(input, "schedule")).plan },
  );
  expect(bodies).toHaveLength(2);
  expect(bodies.join(" ")).not.toMatch(/Asha|9876543210|I prefer evening/);
  expect(d.context.pending).toEqual({
    kind: "reattempt",
    date: "2026-12-25",
    slot: "evening",
  });
  expect(d.execute).toBeUndefined();
});
