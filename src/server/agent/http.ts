import {
  readJson,
  limit,
  InvalidRequest,
  rejection,
  source,
} from "../security";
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
  try {
    const start = req.url.split("?")[0]!.endsWith("/conversations");
    const name = start ? "eval-start" : "eval-message";
    await limit(name, start ? 120 : 600);
    if (process.env.TRUST_REAL_IP === "true")
      await limit(name + "-ip", start ? 60 : 300, source(req));
    const input = schema.safeParse(await readJson(req));
    if (!input.success) return reply({ error: "invalid_request" }, 400);
    if (!start) await limit("eval-thread", 60, new URL(req.url).pathname);
    const result = await work(input.data);
    return result ? reply(result, 200) : reply({ error: "not_found" }, 404);
  } catch (e) {
    if (e instanceof InvalidRequest) return rejection(e);
    if (e instanceof RemoteError && [401, 403].includes(e.status))
      return reply({ error: "invalid_tenant" }, 401);
    return reply({ error: "temporarily_unavailable" }, 503);
  }
}
