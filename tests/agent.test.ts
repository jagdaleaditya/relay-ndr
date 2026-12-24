import { expect, it } from "vitest";
import { decide, stop } from "../src/server/agent/engine";
import { classify, safeWords } from "../src/server/agent/model";
import { failure } from "../src/server/tms/client";
const f = failure.parse({
  ndr_id: "N",
  awb: "A",
  brand: "B",
  customer: { phone: "test" },
  address: { city: "Delhi" },
  reason_code: "ADDRESS_ISSUE",
  attempted_at: new Date().toISOString(),
});
const now = Date.parse("2026-12-21T04:00:00Z");
const send = (text: string) =>
  decide(f, { lang: "en" }, text, async () => true, now);
it.each(["kal shaam", "कल शाम", "நாளை மாலை", "tomorrow evening"])(
  "confirms %s before writing",
  async (text) => {
    const d = await send(text);
    expect(d.execute).toBeUndefined();
    expect(d.context.pending).toEqual({
      kind: "reattempt",
      date: "2026-12-22",
      slot: "evening",
    });
    expect(
      (await decide(f, d.context, "yes", async () => true, now)).execute,
    ).toEqual(d.context.pending);
    expect(
      (await decide(f, d.context, "no", async () => true, now)).context.pending,
    ).toBeUndefined();
  },
);
it("retains the house and landmark across correction", async () => {
  const d = await send("Flat 18, Park Road, near Metro, pin 11001");
  expect(d.outcome).toBe("invalid_pin");
  const next = await decide(f, d.context, "110001", async () => true);
  expect(next.context.pending).toMatchObject({
    line1: "Flat 18, Park Road",
    landmark: "Metro",
    pincode: "110001",
  });
  expect(
    (await decide(f, d.context, "999999", async () => false)).outcome,
  ).toBe("invalid_pin");
});
it("separates consent and abusive text", async () => {
  expect(stop("STOP")).toBe(true);
  expect(stop("stop bhejna band karo")).toBe(true);
  expect((await send("You idiots, stop wasting my time")).outcome).toBe(
    "close_politely",
  );
  expect((await send("STOP")).text).toBe("");
  expect((await send("yes")).execute).toBeUndefined();
});
it("avoids promises and unrelated requests", async () => {
  expect((await send("give me a refund")).outcome).toBe("no_promise");
  expect((await send("weather tomorrow?")).outcome).toBe("redirect");
});
it("limits local model vocabulary", () => {
  expect(safeWords("Raj 9876543210 at 10 Connaught Place payment link")).toBe(
    "payment link",
  );
  expect(classify("online payment")).toBe("pay");
});
it("rejects known cross-city updates even with a serviceable PIN", async () => {
  const d = await send("Flat 24, Park Street, landmark School, PIN 560038");
  expect(d.outcome).toBe("invalid_pin");
  expect(d.context.pending).toBeUndefined();
  const corrected = await decide(f, d.context, "110001", async () => true);
  expect(corrected.context.pending).toMatchObject({
    city: "Delhi",
    line1: "Flat 24, Park Street",
    pincode: "110001",
  });
});
it("keeps the selected customer language on neutral and English form inputs", async () => {
  const d = await decide(
    f,
    { lang: "en" },
    "2026-12-22 evening",
    async () => true,
    now,
    { selectedLanguage: "ta" },
  );
  expect(d.context.lang).toBe("ta");
  expect(d.text).toContain("மாலை");
  expect(d.execute).toBeUndefined();
  const reset = await decide(f, d.context, "இல்லை", async () => true, now, {
    selectedLanguage: "ta",
  });
  expect(reset.context.pending).toBeUndefined();
  expect(reset.execute).toBeUndefined();
});
it("hands off a quick action without authorizing shipment changes", async () => {
  for (const text of ["Talk to team", "Team se baat", "टीम से बात", "உதவி"]) {
    const d = await send(text);
    expect(d.outcome).toBe("ops");
    expect(d.execute).toBeUndefined();
  }
});
