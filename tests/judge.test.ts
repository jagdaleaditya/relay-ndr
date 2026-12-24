import { it, expect } from "vitest";
import { decide, type Context } from "../src/server/agent/engine";
import { failure } from "../src/server/tms/client";
const f = failure.parse({
  awb: "DEMO",
  ndr_id: "TEST",
  customer: { phone: "test" },
  address: { city: "Delhi" },
  reason_code: "COD_NOT_READY",
  attempted_at: "2026-12-24T10:00:00Z",
  brand: "Demo",
});
const send = (text: string, prior: Context = { lang: "en" }) =>
  decide(f, prior, text, async () => true, Date.parse(f.attempted_at), {
    offline: true,
  });
it.each([
  "don't switch to prepaid",
  "I don't want a payment link",
  "I don't want to cancel",
  "I don't want to return it",
  "not interested in cancelling",
  "no need to cancel",
  "online pay nahi karna",
  "मुझे ऑनलाइन पेमेंट नहीं करना",
  "ऑर्डर रद्द करना नहीं है",
  "ஆன்லைனில் செலுத்த வேண்டாம்",
  "online vendam",
])(
  "never proposes a rejected action and clears prior approval: %s",
  async (text) => {
    const a = await send("pay online");
    expect(a.context.pending?.kind).toBe("payment-mode");
    const b = await send(text, a.context);
    expect(b.outcome).toBe("clarify");
    expect(b.context.pending).toBeUndefined();
    expect(b.execute).toBeUndefined();
    expect((await send("yes", b.context)).execute).toBeUndefined();
  },
);
it.each([
  "please don't send me any more messages",
  "do not send messages",
  "don't contact me",
])("recognizes opt-out: %s", async (text) => {
  expect((await send(text)).execute?.kind).toBe("opt-out");
});
it("does not opt out when a payment link alone was declined", async () => {
  expect((await send("don't send a payment link")).outcome).toBe("clarify");
});
it("supports human takeover", async () =>
  expect((await send("I want to speak to a person")).outcome).toBe("ops"));
it("asks about exact time slang", async () =>
  expect((await send("kal shaam 5 bje")).context.pending).toBeUndefined());
it("accepts a new request after declining cancellation", async () => {
  expect(
    (await send("I don't want to cancel, tomorrow evening please")).context
      .pending,
  ).toEqual({ kind: "reattempt", date: "2026-12-25", slot: "evening" });
});
