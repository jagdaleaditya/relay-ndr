import assert from "node:assert/strict";
async function check() {
  const site = new URL(process.argv[2]!);
  assert(site.protocol === "https:" || site.hostname === "localhost");
  for (const [path, status, method] of [
    ["/", 200, "GET"],
    ["/chat", 200, "GET"],
    ["/demo", 200, "GET"],
    ["/api/health", 200, "GET"],
    ["/api/internal/work", 401, "POST"],
    ["/api/eval/conversations", 400, "POST"],
    [
      "/api/eval/conversations/00000000-0000-0000-0000-000000000000/messages",
      400,
      "POST",
    ],
  ] as const) {
    const res = await fetch(site.origin + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(25000),
      ...(method === "POST"
        ? { headers: { "Content-Type": "application/json" }, body: "{}" }
        : {}),
    });
    console.log(path, res.status);
    assert.equal(res.status, status);
    if (path === "/demo") {
      const html = await res.text();
      assert.match(html, /Synthetic shipments/);
      assert.match(html, /Free chat/);
    }
    if (path === "/api/health")
      assert.equal((await res.json()).database, "connected");
  }
}
check().catch(() => {
  console.error(
    "Public checks failed. Check URL, access, logs and environment.",
  );
  process.exitCode = 1;
});
