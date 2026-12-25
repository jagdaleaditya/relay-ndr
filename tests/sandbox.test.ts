import { it, expect, vi, afterEach } from "vitest";
import { sandboxTurn, trace } from "../src/app/demo/sandbox";
import type { Lang } from "../src/server/agent/copy";
afterEach(() => vi.restoreAllMocks());
const cases = [
  [
    "hi",
    "कल सुबह मत आना, शाम को ही आना",
    "हाँ",
    "नहीं",
    "टीम से बात",
    "ऑनलाइन भुगतान",
  ],
  [
    "en",
    "Tomorrow evening please, I can't be home in the morning",
    "yes",
    "no",
    "Talk to a person",
    "Pay online",
  ],
  [
    "hinglish",
    "kal morning nahi, evening mein deliver karna",
    "haan",
    "nahi",
    "team se baat",
    "online payment",
  ],
  [
    "ta",
    "நாளை காலை வேண்டாம், மாலையில் வரவும்",
    "ஆம்",
    "இல்லை",
    "ஆபரேட்டர்",
    "ஆன்லைனில் செலுத்த",
  ],
] as const;
for (const [lang, text, yes, no, human, pay] of cases) {
  it(lang + " respects exclusions, explicit consent and refusal", async () => {
    const d = await sandboxTurn({ lang }, text);
    expect(d.execute).toBeUndefined();
    expect(d.context.pending).toMatchObject({
      date: "2026-12-25",
      slot: "evening",
    });
    const declined = await sandboxTurn(d.context, no);
    expect(declined.context.pending).toBeUndefined();
    expect((await sandboxTurn(declined.context, yes)).execute).toBeUndefined();
    const accepted = await sandboxTurn(d.context, yes);
    expect(accepted.execute).toEqual(d.context.pending);
    expect(trace(accepted).status).toContain("Preview only");
  });
  it(
    lang + " simulates prepaid and lets a human request interrupt confirmation",
    async () => {
      const proposal = await sandboxTurn({ lang }, pay);
      expect(proposal.context.pending?.kind).toBe("payment-mode");
      expect((await sandboxTurn(proposal.context, yes)).execute?.kind).toBe(
        "payment-mode",
      );
      const d = await sandboxTurn(proposal.context, human);
      expect(d.outcome).toBe("ops");
      expect(d.closed).toBe(true);
      expect(d.execute).toBeUndefined();
    },
  );
}
const en = { lang: "en" as Lang };
it("uses a local PIN fixture and never contacts a provider", async () => {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(Error("Unexpected request"));
  const line = "Flat 402, Green Residency, Near Central Mall, Mumbai, ";
  const bad = await sandboxTurn(en, line + "400068");
  expect(bad.outcome).toBe("invalid_pin");
  const fixed = await sandboxTurn(bad.context, line + "400069");
  expect(fixed.context.pending?.kind).toBe("address");
  expect((await sandboxTurn(fixed.context, "yes")).execute?.kind).toBe(
    "address",
  );
  await sandboxTurn(en, "please interpret this unusual phrase");
  expect(fetchSpy).not.toHaveBeenCalled();
});
it.each([
  "Sunday morning",
  "tomorrow morning or evening",
  "I need a refund",
  "yes but what if I am away?",
])("does not act on %s", async (text) => {
  const first = await sandboxTurn(en, "tomorrow evening");
  const next = await sandboxTurn(first.context, text);
  expect(next.execute).toBeUndefined();
});
it("STOP interrupts pending actions", async () => {
  const first = await sandboxTurn(en, "pay online");
  const stopped = await sandboxTurn(first.context, "STOP");
  expect(stopped.execute).toEqual({ kind: "opt-out" });
  expect(stopped.closed).toBe(true);
});
it("bounds messages", () => {
  for (const text of ["  ", "a".repeat(401)])
    expect(() => sandboxTurn(en, text)).toThrow();
});
