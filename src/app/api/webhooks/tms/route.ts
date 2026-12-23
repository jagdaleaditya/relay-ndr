import { db, fingerprint } from "../../../../server/store";
export async function POST(req: Request) {
  const key = process.env.TMS_API_KEY;
  if (!key) return new Response(null, { status: 404 });
  const id = fingerprint(key);
  if (new URL(req.url).searchParams.get("token") !== fingerprint("hook:" + id))
    return new Response(null, { status: 403 });
  // Treat notifications only as hints. Re-read authenticated TMS data.
  await db().query(
    "UPDATE tenants SET wake_at=now() WHERE id=$1 AND wake_at IS NULL",
    [id],
  );
  return new Response(null, { status: 202 });
}
