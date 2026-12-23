import { expect, it, vi } from "vitest";
import { invite, valid, signed } from "../src/server/thread";
it("scopes customer links and enforces expiry", () => {
  vi.stubEnv("RELAY_SECRET", "ab".repeat(32));
  try {
    const token = invite("sample");
    expect(valid(token, "chat")).toBe("sample");
    expect(valid(token + "x", "chat")).toBeNull();
    expect(valid(token, "ops")).toBeNull();
    expect(valid(signed("chat.sample.1"), "chat")).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
