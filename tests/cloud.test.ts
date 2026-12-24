import { X509Certificate } from "node:crypto";
import { Client } from "pg";
import { it, expect, vi } from "vitest";
import { POST } from "../src/app/api/internal/work/route";
import { pgOptions, sessionUrl } from "../src/server/cloud";
it("requires verified Mumbai session pooling", () => {
  const url =
    "postgresql://postgres.demo:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full";
  expect(sessionUrl(url)).toBe(url);
  for (const bad of [
    url.replace("5432", "6543"),
    url.replace("verify-full", "disable"),
    url + "&ssl=false",
    url.replace("supabase.com", "example.com"),
  ])
    expect(() => sessionUrl(bad)).toThrow();
});
it("rejects anonymous worker calls before database access", async () => {
  try {
    vi.stubEnv("CRON_SECRET", "a".repeat(64));
    for (const authorization of ["", "Bearer " + "b".repeat(64)])
      expect(
        (
          await POST(
            new Request("https://example.org", { headers: { authorization } }),
          )
        ).status,
      ).toBe(401);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("keeps verified TLS and the Supabase CA after pg parses the URL", () => {
  const url =
    "postgresql://postgres.demo:p%40ss@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=verify-full";
  const opts = pgOptions(url);
  const client = new Client(opts);
  expect(client.ssl).toMatchObject({
    rejectUnauthorized: true,
    ca: opts.ssl?.ca,
  });
  expect(new X509Certificate(opts.ssl!.ca.at(-1)!).fingerprint256).toBe(
    "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA",
  );
  expect(() => pgOptions(url.replace("verify-full", "no-verify"))).toThrow();
});
