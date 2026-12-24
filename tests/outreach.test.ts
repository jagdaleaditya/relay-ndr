import { it, expect } from "vitest";
import { outreach, type Case } from "../src/desk/types";
const now = Date.parse("2026-12-24T12:00Z");
const ago = (n: number) => new Date(now - n * 60000).toISOString();
function row(age: number, delay?: number, backlog = false) {
  return {
    at: ago(age),
    backlog,
    received: ago(age - 1),
    state: delay === undefined ? "new" : "waiting",
    greeted: delay === undefined ? null : ago(age - delay),
  } as Case;
}
it("keeps historical misses in the total and separates import latency", () => {
  expect(
    outreach([row(300, 180, true), row(40, 30), row(40, 31)], now),
  ).toMatchObject({
    backlog: 1,
    recent: 2,
    recentFast: 1,
    fast: 1,
    median: 30 * 60000,
  });
});
it("shows no post-launch sample rather than a perfect score", () => {
  expect(outreach([row(400, 200, true)], now).recent).toBe(0);
});
it("alerts only on unopened queues at the correct boundaries", () => {
  expect(
    outreach(
      [
        row(19),
        row(20),
        row(30),
        row(31),
        { ...row(40), state: "opt_out" },
        { ...row(31), state: "ops" },
      ],
      now,
    ),
  ).toMatchObject({ urgent: 2, overdue: 1, median: null });
});
it("rejects negative time and takes both middle delays", () => {
  expect(outreach([row(10, -1), row(10, 3), row(10, 5)], now)).toMatchObject({
    fast: 2,
    median: 180000,
  });
});
