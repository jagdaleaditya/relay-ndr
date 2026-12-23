import { expect, it, vi } from "vitest";
import { checkHealth } from "../src/server/health";
import { GET } from "../src/app/api/health/route";
const url = "postgresql://localhost/relay";
it.each([undefined, "", "https://example.com", "broken"])(
  "rejects invalid config %s",
  async (value) => {
    const probe = vi.fn();
    expect(await checkHealth(value, probe)).toEqual({
      database: "configuration_error",
    });
    expect(probe).not.toHaveBeenCalled();
  },
);
it("checks connectivity before reporting ready", async () => {
  const probe = vi.fn().mockResolvedValue(undefined);
  expect(await checkHealth(url, probe)).toEqual({ database: "connected" });
  expect(probe).toHaveBeenCalledWith(url);
});
it("never reflects driver errors", async () => {
  expect(
    await checkHealth(url, async () => {
      throw Error("secret");
    }),
  ).toEqual({ database: "unavailable" });
});
it("reports misconfiguration without caching", async () => {
  vi.stubEnv("DATABASE_URL", "invalid");
  try {
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
  } finally {
    vi.unstubAllEnvs();
  }
});
