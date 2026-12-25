import { afterEach, expect, it, vi } from "vitest";
import { demoCases } from "../src/server/demo";
import { action } from "../src/server/tms/actions";
import { failure } from "../src/server/tms/client";
import { decide } from "../src/server/agent/engine";
import { POST as start } from "../src/app/api/eval/conversations/route";
import { POST as turn } from "../src/app/api/eval/conversations/[id]/messages/route";
import { begin, evaluationTurn } from "../src/server/agent/service";
vi.mock("../src/server/agent/service", () => ({
  begin: vi.fn(),
  evaluationTurn: vi.fn(),
}));
vi.mock("../src/server/security", async (original) => ({
  ...(await original<typeof import("../src/server/security")>()),
  limit: vi.fn(),
}));
afterEach(() => vi.unstubAllEnvs());
it("preserves evaluator request names and passes service responses through", async () => {
  vi.stubEnv("ENABLE_EVAL", "true");
  const id = "10101010-1234-4321-8234-123456789012";
  const path = "https://example.org/api/eval/conversations";
  const req = (suffix: string, data: object) =>
    new Request(path + suffix, { method: "POST", body: JSON.stringify(data) });
  const greeting = { conversation_id: id, messages: [{ text: "Hello" }] };
  vi.mocked(begin).mockResolvedValue(greeting);
  const res = await start(req("", { awb: "AWB1", tms_api_key: "sandbox" }));
  expect(await res.json()).toEqual(greeting);
  expect(begin).toHaveBeenCalledWith("sandbox", "AWB1");
  const reply = { messages: [{ text: "Confirm?" }] };
  vi.mocked(evaluationTurn).mockResolvedValue(reply);
  const r = await turn(req("/" + id + "/messages", { text: "कल शाम" }), {
    params: Promise.resolve({ id }),
  });
  expect(await r.json()).toEqual(reply);
  expect(evaluationTurn).toHaveBeenCalledWith(id, "कल शाम");
});
it("keeps the five documented shipment write names", () => {
  expect(action.options.map((s) => s.shape.kind.value).sort()).toEqual([
    "address",
    "opt-out",
    "payment-mode",
    "reattempt",
    "rto",
  ]);
});
it("previews only confirmed evening changes in all four demo languages", async () => {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Unexpected request"));
  try {
    const cases = await demoCases();
    expect(cases.map((c) => c.row.lang)).toEqual([
      "hi",
      "ta",
      "hinglish",
      "en",
    ]);
    for (const c of cases) {
      expect(c.choices.map((x) => x.action)).toEqual([
        { kind: "reattempt", date: "2026-12-25", slot: "evening" },
        null,
      ]);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
  }
});
const f = failure.parse({
  ndr_id: "N",
  awb: "A",
  brand: "Example",
  customer: { phone: "sample" },
  address: { city: "Delhi" },
  reason_code: "CUSTOMER_NOT_REACHABLE",
  attempted_at: "2026-12-24T09:00:00Z",
});
it.each([
  "Tomorrow evening please, I can't be home in the morning",
  "कल सुबह मत आना, शाम को ही आना",
  "kal morning nahi, evening mein deliver karna",
  "நாளை காலை வேண்டாம், மாலையில் வரவும்",
])(
  "replaces an earlier morning proposal without executing for %s",
  async (text) => {
    const args = [
      async () => false,
      Date.parse(f.attempted_at),
      { offline: true },
    ] as const;
    const first = await decide(f, { lang: "en" }, "tomorrow morning", ...args);
    expect(first.context.pending).toMatchObject({ slot: "morning" });
    const next = await decide(f, first.context, text, ...args);
    expect(next.execute).toBeUndefined();
    expect(next.context.pending).toMatchObject({ slot: "evening" });
  },
);
