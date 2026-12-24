import { timingSafeEqual } from "node:crypto";
import { cycle } from "../../../../server/jobs";
export const maxDuration = 120;
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const token = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    token.length !== expected.length ||
    !timingSafeEqual(token, expected)
  )
    return new Response(null, { status: 401 });
  try {
    return Response.json(await cycle(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: "worker_failed" }, { status: 503 });
  }
}
