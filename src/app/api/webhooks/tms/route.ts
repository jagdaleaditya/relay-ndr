import {
  matches,
  limit,
  InvalidRequest,
  rejection,
} from "../../../../server/security";
import { db, fingerprint } from "../../../../server/store";
export async function POST(req: Request) {
  const key = process.env.TMS_API_KEY;
  if (!key) return new Response(null, { status: 404 });
  const id = fingerprint(key);
  if (
    !matches(
      new URL(req.url).searchParams.get("token") ?? "",
      fingerprint("hook:" + id),
    )
  )
    return new Response(null, { status: 403 });
  try {
    await limit("webhook", 60);
  } catch (e) {
    if (e instanceof InvalidRequest) return rejection(e);
    return new Response(null, { status: 503 });
  }
  // Treat notifications only as hints. Re-read authenticated TMS data.
  await db().query(
    "UPDATE tenants SET wake_at=now() WHERE id=$1 AND wake_at IS NULL",
    [id],
  );
  return new Response(null, { status: 202 });
}
