import { it, expect } from "vitest";
import { decide, type Context } from "../src/server/agent/engine";
import { failure } from "../src/server/tms/client";
const f = failure.parse({
  ndr_id: "N",
  awb: "A",
  brand: "Test",
  customer: { phone: "test" },
  address: { city: "Mumbai" },
  reason_code: "CUSTOMER_NOT_REACHABLE",
  attempted_at: "2026-12-24T15:00:00Z",
});
const send = (text: string, context: Context = { lang: "en" }) =>
  decide(
    f,
    context,
    text,
    async () => true,
    Date.parse("2026-12-24T15:51:00Z"),
  );
it.each([
  ["मुझे कल शाम को डिलीवरी चाहिए, सुबह मैं घर पर नहीं रहूँगा।", "हाँ", "evening", "शाम"],
  [
    "நாளை மாலை டெலிவரி செய்ய முடியுமா? காலையில் நான் வீட்டில் இருக்க மாட்டேன்.",
    "ஆம்",
    "evening",
    "மாலை",
  ],
  ["कल सुबह नहीं, शाम को आना", "हाँ, पक्का कर दीजिए।", "evening", "शाम"],
  ["நாளை காலை வேண்டாம், மாலை வேண்டும்", "ஆம், உறுதிப்படுத்துங்கள்.", "evening", "மாலை"],
  [
    "Tomorrow evening won't work, please deliver in the morning",
    "yes",
    "morning",
    "morning",
  ],
  ["kal subah nahi, dopahar mein bhejo", "haan", "afternoon", "dopahar"],
  ["tomorrow afternoon, not evening", "yes", "afternoon", "afternoon"],
])("chooses only the requested slot for %s", async (text, yes, slot, label) => {
  const d = await send(text);
  const expected = { kind: "reattempt", date: "2026-12-25", slot };
  expect(d.context.pending).toEqual(expected);
  expect(d.execute).toBeUndefined();
  expect(d.text).toContain(label);
  expect((await send(yes, d.context)).execute).toEqual(expected);
});
it.each([
  "tomorrow morning or evening",
  "कल सुबह मैं घर पर नहीं रहूँगा।",
  "நாளை காலையில் நான் வீட்டில் இருக்க மாட்டேன்.",
  "not tomorrow morning",
  "kal subah nahi",
  "tomorrow evening, not evening",
  "today morning or tomorrow evening",
  "tomorrow morning and evening both unavailable",
])("clears an earlier slot and asks for clarification for %s", async (text) => {
  const first = await send("tomorrow morning");
  const d = await send(text, first.context);
  expect(d.context.pending).toBeUndefined();
  expect(d.context.slot).toBeUndefined();
  expect(d.outcome).toBe("slot");
  expect((await send("yes", d.context)).execute).toBeUndefined();
});
