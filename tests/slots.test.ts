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

it("replays the five Hindi turns without executing before final consent", async () => {
  let ctx: Context = { lang: "hi" };
  const steps = [
    [
      "कल सुबह मैं ऑफिस में रहूँगा और दोपहर में भी घर पर नहीं रहूँगा। आप शाम को ही डिलीवरी करना।",
      "2026-12-25",
      "evening",
    ],
    ["नहीं रुको, कल नहीं हो पाएगा। परसों सुबह आ जाना।", "2026-12-26", "morning"],
    ["हाँ लेकिन अगर मैं घर पर नहीं मिला तो क्या होगा?", "2026-12-26", "morning"],
    ["जी हाँ, परसों सुबह की डिलीवरी पक्की कर दीजिए।", "2026-12-26", "morning"],
  ] as const;
  for (const [text, date, slot] of steps) {
    const d = await send(text, ctx);
    expect(d.execute).toBeUndefined();
    expect(d.context.pending).toEqual({ kind: "reattempt", date, slot });
    if (text.includes("क्या होगा")) expect(d.text).toContain("टीम से बात");
    ctx = d.context;
  }
  expect((await send("हाँ", ctx)).execute).toEqual({
    kind: "reattempt",
    date: "2026-12-26",
    slot: "morning",
  });
});
it("handles a reversed Hindi date correction", async () => {
  expect((await send("परसों नहीं, कल शाम आना।")).context.pending).toMatchObject({
    date: "2026-12-25",
    slot: "evening",
  });
});
it("does not infer absence from an office delivery address", async () => {
  expect(
    (await send("कल सुबह ऑफिस में डिलीवरी करना।")).context.pending,
  ).toMatchObject({ slot: "morning" });
});
it.each([
  "कल नहीं हो पाएगा।",
  "कल सुबह और शाम नहीं आना।",
  "कल सुबह या परसों शाम आना।",
  "अगर कल बारिश नहीं हुई तो शाम को आना, वरना परसों सुबह।",
  "कल नहीं, कल सुबह आना।",
])("does not reuse a pending time for %s", async (text) => {
  const d = await send(text, (await send("कल दोपहर")).context);
  expect(d.context.pending).toBeUndefined();
  expect(d.execute).toBeUndefined();
});

it.each([
  [
    "kal subah office mein rahunga aur dopahar mein ghar par nahi rahunga. shaam ko hi delivery karna",
    "nahi ruko, kal nahi ho payega. parso subah aana",
    "haan lekin agar main ghar pe nahi mila to kya hoga?",
    "haan",
  ],
  [
    "நாளை காலையில் அலுவலகத்தில் இருப்பேன். மதியம் வீட்டில் இருக்க மாட்டேன். மாலை மட்டும் வாருங்கள்",
    "இல்லை பொறுங்கள், நாளை வேண்டாம். நாளை மறுநாள் காலை வாருங்கள்",
    "ஆம் ஆனால் வீட்டில் இல்லாவிட்டால் என்ன ஆகும்?",
    "ஆம்",
  ],
  [
    "naalaiku kaalaila vendam, maalai mattum varunga",
    "naalai venam, naalai marunaal kaalai varunga",
    "aama veetla illa na enna aagum?",
    "aama",
  ],
  [
    "tomorrow morning is busy, afternoon won't work. evening only",
    "no wait, not tomorrow. day after tomorrow morning",
    "yes, but what if I'm not home?",
    "yes",
  ],
])(
  "revises without acting and answers a conditional question: %s",
  async (first, revision, question, yes) => {
    const a = await send(first);
    expect(a.context.pending).toMatchObject({
      slot: "evening",
      date: "2026-12-25",
    });
    const b = await send(revision, a.context);
    const expected = { kind: "reattempt", date: "2026-12-26", slot: "morning" };
    expect(b.context.pending).toEqual(expected);
    const c = await send(question, b.context);
    expect(c.context.pending).toEqual(expected);
    expect(c.text).not.toEqual(b.text);
    for (const d of [a, b, c]) expect(d.execute).toBeUndefined();
    expect((await send(yes, c.context)).execute).toEqual(expected);
  },
);
it.each([
  "tomorrow morning and afternoon unavailable",
  "நாளை காலை அல்லது மாலை",
  "kal subah aur dopahar nahi",
  "कल सुबह नहीं, सुबह आना",
  "अगर कल शाम खाली हुआ तो आना",
  "naalai kaalai or maalai",
  "kal shaam 6 baje",
  "शाम ६ बजे",
  "நாளை மாலை ௬ மணி",
  "tomorrow evening at 6",
  "5pm",
  "कल सुबह घर पर था",
  "yesterday evening",
  "நேற்று காலை",
  "2026-12-27 morning",
  "2027-01-01 evening",
  "हाँ लेकिन रुको",
  "yes, but wait",
  "இல்லை.",
  "नहीं।",
  "nhi",
  "cancel?",
  "कल सुबह ऑफिस में रहूँगा",
])("avoids stale confirmation or an invented booking: %s", async (text) => {
  const d = await send(text, (await send("tomorrow morning")).context);
  expect(d.execute).toBeUndefined();
  expect(d.context.pending).toBeUndefined();
  expect((await send("yes", d.context)).execute).toBeUndefined();
});
it.each([
  "कल सुबह नहीं शाम को आना",
  "kal subah nahi shaam",
  "naalai kaalai vendam maalai",
  "நாளை காலை வேண்டாம் மாலை",
  "cancel mat karna, kal shaam",
  "ऑर्डर रद्द मत करना, कल शाम",
  "ரத்து செய்ய வேண்டாம், நாளை மாலை",
  "don't cancel, tomorrow evening",
  "कल evening को आना",
  "tmrw eveNing",
])("recognizes a safe positive option: %s", async (text) => {
  expect((await send(text)).context.pending).toMatchObject({
    kind: "reattempt",
    date: "2026-12-25",
    slot: "evening",
  });
});
it.each(["संदेश मत भेजो।", "msg mat bhejo!", "செய்திகளை நிறுத்தவும்.", "STOP!"])(
  "honors opt-out %s",
  async (text) => {
    expect((await send(text)).execute).toEqual({ kind: "opt-out" });
  },
);
it("resolves dates across midnight in India", async () => {
  const d = await decide(
    f,
    { lang: "en" },
    "tomorrow morning",
    async () => true,
    Date.parse("2026-12-24T18:31Z"),
  );
  expect(d.context.pending).toMatchObject({ date: "2026-12-26" });
});
it.each(["४०००६९", "௪௦௦௦௬௯"])(
  "normalizes native digits in the address form: %s",
  async (pin) => {
    const d = await send("Flat 402, landmark Mall, PIN " + pin);
    expect(d.context.pending).toMatchObject({
      kind: "address",
      pincode: "400069",
    });
    expect(d.execute).toBeUndefined();
  },
);
it.each([
  "कल सुबह बाहर था। कल शाम आना।",
  "kal subah ghar pe nahi tha, kal shaam aana",
  "நேற்று காலை வீட்டில் இல்லை. நாளை மாலை வாருங்கள்",
  "I was travelling yesterday morning. Tomorrow evening please",
])("separates past explanations from future requests: %s", async (text) => {
  expect((await send(text)).context.pending).toMatchObject({
    date: "2026-12-25",
    slot: "evening",
  });
});
it.each([
  "cancel nahi karna",
  "कैंसल नहीं करना",
  "ரத்து செய்யக்கூடாது",
  "do not return",
])("never proposes a return for %s", async (text) => {
  const d = await send(text);
  expect(d.context.pending).toBeUndefined();
  expect(d.execute).toBeUndefined();
});
it("keeps the requested day through a rejected slot and asks again", async () => {
  const a = await send("tomorrow morning");
  const b = await send("morning nahi", a.context);
  expect(b.context.pending).toBeUndefined();
  expect((await send("shaam", b.context)).context.pending).toMatchObject({
    date: "2026-12-25",
    slot: "evening",
  });
});
it("explains format, city and serviceability independently", async () => {
  const query = (pin: string) =>
    decide(
      f,
      { lang: "en" },
      "Flat 402, landmark Mall, PIN " + pin,
      async () => false,
    );
  const results = await Promise.all(["12345", "800012", "400069"].map(query));
  expect(new Set(results.map((d) => d.text)).size).toBe(3);
  for (const d of results) expect(d.outcome).toBe("invalid_pin");
});
