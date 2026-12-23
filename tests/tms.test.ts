import { expect, it } from "vitest";
import { allowed, istDay, applied } from "../src/server/tms/actions";
import { retryDelay } from "../src/server/tms/client";
import { seal, open } from "../src/server/store";
import { vi } from "vitest";
it("uses IST across midnight and rejects Sundays", () => {
  const now = Date.parse("2026-12-24T18:31:00Z");
  expect(istDay(0, now)).toBe("2026-12-25");
  expect([0, 1, 2, 3, 4].map((n) => allowed(istDay(n, now), now))).toEqual([
    true,
    true,
    false,
    true,
    false,
  ]);
});
it("honors Retry-After", () => expect(retryDelay("60", 1)).toBe(60000));
it("checks exact shipment and outcome", () => {
  const raw = {
    awb: "A",
    status: "NDR",
    address: {},
    payment_mode: "PREPAID_PENDING",
    opted_out: false,
  };
  expect(applied(raw, "A", { kind: "payment-mode", mode: "prepaid" })).toBe(
    true,
  );
  expect(applied(raw, "B", { kind: "payment-mode", mode: "prepaid" })).toBe(
    false,
  );
  expect(applied(raw, "A", { kind: "opt-out" })).toBe(false);
});
it("encrypts private data and rejects tampering", () => {
  vi.stubEnv("RELAY_SECRET", "11".repeat(32));
  try {
    const token = seal("private");
    expect(open(token)).toBe("private");
    expect(() =>
      open((token[0] === "A" ? "B" : "A") + token.slice(1)),
    ).toThrow();
  } finally {
    vi.unstubAllEnvs();
  }
});
