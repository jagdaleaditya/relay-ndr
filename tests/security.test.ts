import { afterEach, it, expect, vi } from "vitest";
import { readJson, source } from "../src/server/security";
import { accounts, authenticate } from "../src/server/operators";
import { safeWords } from "../src/server/agent/model";
import { POST } from "../src/app/api/eval/conversations/route";
afterEach(() => vi.unstubAllEnvs());
const request = (body: string) =>
  new Request("https://example.org/api/eval/conversations", {
    method: "POST",
    body,
  });
it("limits actual UTF-8 bytes even without a declared length", async () => {
  await expect(
    readJson(request(JSON.stringify("क".repeat(3000)))),
  ).rejects.toMatchObject({ status: 413 });
  expect(await readJson(request('{"text":"ठीक"}'))).toEqual({ text: "ठीक" });
});
it("rejects incomplete JSON", async () => {
  await expect(readJson(request("{"))).rejects.toMatchObject({ status: 400 });
});
it("keeps evaluator disabled by default", async () => {
  vi.stubEnv("ENABLE_EVAL", "false");
  expect((await POST(request("{}"))).status).toBe(404);
});
it("ignores untrusted proxy identifiers", () => {
  vi.stubEnv("TRUST_REAL_IP", "false");
  const req = request("{}");
  req.headers.set("x-real-ip", "demo");
  expect(source(req)).toBe("shared");
});
it("requires unique secrets and an administrator", () => {
  vi.stubEnv("RELAY_SECRET", "a".repeat(64));
  const first = { name: "owner", role: "admin", password: "a".repeat(20) };
  const second = { name: "desk", role: "operator", password: "b".repeat(20) };
  vi.stubEnv("OPS_USERS_JSON", JSON.stringify([first, second]));
  expect(authenticate(accounts(), second.password)?.role).toBe("operator");
  expect(authenticate(accounts(), "bad")).toBeUndefined();
  vi.stubEnv("OPS_USERS_JSON", JSON.stringify([second]));
  expect(() => accounts()).toThrow();
  vi.stubEnv(
    "OPS_USERS_JSON",
    JSON.stringify([first, { ...second, password: first.password }]),
  );
  expect(() => accounts()).toThrow();
});
it("removes URLs, numbers, email components and secrets before projecting vocabulary", () => {
  expect(
    safeWords(
      "https://test.invalid/cancel/return pay@home.com card१२३ bearer cash please send tomorrow",
    ),
  ).toBe("please send tomorrow");
});
