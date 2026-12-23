import { it, expect } from "vitest";
import { metrics, type Case } from "../src/desk/types";
import { forbidden } from "../src/server/desk";
it("distinguishes confirmed returns and uncontacted cases from recoveries", () => {
  const row = {
    created: "2026-01-01T12:00:00Z",
    updated: "2026-01-01T12:05:00Z",
    state: "resolved",
    action: "reattempt",
  } as Case;
  expect(
    metrics([
      row,
      { ...row, action: "rto", updated: "2026-01-01T12:09:00Z" },
      { ...row, state: "waiting" },
      { ...row, created: null, state: "new" },
    ]),
  ).toMatchObject({ contacted: 3, resolved: 2, saved: 1, median: 420000 });
  expect(metrics([]).rate).toBeNull();
});
it.each([
  "free delivery",
  "Refund",
  "10% off",
  "छूट",
  "தள்ளுபடி",
  "https://example.com",
])("blocks operator offers or links: %s", (text) =>
  expect(forbidden(text)).toBe(true),
);
