import { z } from "zod";
import { RemoteError } from "../tms/client";
export async function endpoint<T>(
  req: Request,
  schema: z.ZodType<T>,
  work: (data: T) => Promise<unknown>,
) {
  const reply = (body: unknown, status: number) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  if (process.env.ENABLE_EVAL !== "true")
    return reply({ error: "disabled" }, 404);
  if (Number(req.headers.get("content-length")) > 8192)
    return reply({ error: "too_large" }, 413);
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success) return reply({ error: "invalid_request" }, 400);
  try {
    const result = await work(input.data);
    return result ? reply(result, 200) : reply({ error: "not_found" }, 404);
  } catch (e) {
    if (e instanceof RemoteError && [401, 403].includes(e.status))
      return reply({ error: "invalid_tenant" }, 401);
    return reply({ error: "temporarily_unavailable" }, 503);
  }
}
