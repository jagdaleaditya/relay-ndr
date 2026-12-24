import { insights } from "../../../server/insights";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { signed, valid, json } from "../../../server/thread";
import { identifier } from "../../../server/tms/client";
import { command, detail, overview, forbidden } from "../../../server/desk";
import { fingerprint } from "../../../server/store";
const input = z.object({
  action: z.enum(["login", "logout", "take", "release", "reply", "start"]),
  id: identifier.optional(),
  text: z.string().trim().min(1).max(800).optional(),
});
const attempts = new Map<string, number[]>();
async function desk(req: NextRequest) {
  try {
    const cookie = await cookies();
    const pwd = process.env.OPS_PASSWORD;
    const local =
      !pwd &&
      process.env.NODE_ENV === "development" &&
      ["localhost", "127.0.0.1"].includes(
        req.headers.get("host")?.split(":")[0] ?? "",
      );
    const scope = "desk" + fingerprint(pwd || "local").slice(0, 12);
    let who = valid(cookie.get("relay_session")?.value ?? "", scope);
    const error = (error: string, status = 400) => json({ error }, status);
    const post = req.method === "POST";
    if (
      post &&
      (!req.headers.get("content-type")?.startsWith("application/json") ||
        req.headers.get("sec-fetch-site") === "cross-site")
    )
      return error("Invalid request", 403);
    const feature = post && req.nextUrl.searchParams.has("insights");
    const body =
      post && !feature
        ? input.safeParse(await req.json().catch(() => null)).data
        : null;
    if (post && !feature && !body) return error("Invalid request");
    if (body?.action === "logout") {
      cookie.delete("relay_session");
      return json({ ok: true });
    }
    if (!local && (!pwd || pwd.length < 16))
      return error(
        "Set OPS_PASSWORD in .env (16+ characters) and restart Relay.",
        503,
      );
    if (body?.action === "login" && !local) {
      const ip = req.headers.get("x-real-ip") || "desk";
      const recent = (attempts.get(ip) || []).filter(
        (x) => x > Date.now() - 60000,
      );
      if (recent.length >= 8) return error("Try again in one minute.", 429);
      if (!pwd || pwd !== body.text) {
        attempts.set(ip, [...recent, Date.now()]);
        return error("Incorrect password.", 401);
      }
    }
    if ((local && !who) || body?.action === "login") {
      who = randomUUID();
      cookie.set(
        "relay_session",
        signed(scope + "." + who + "." + (Date.now() + 43200000)),
        {
          httpOnly: true,
          sameSite: "strict",
          secure: req.nextUrl.protocol === "https:",
          path: "/",
          maxAge: 43200,
        },
      );
    }
    if (!who) return error("Sign in", 401);
    if (feature) return await insights(await req.json().catch(() => null));
    if (body?.action === "login") return json({ ok: true });
    const id = body?.id ?? req.nextUrl.searchParams.get("id");
    if (!id && !post)
      return json({
        ...(await overview(req.nextUrl.searchParams.get("v"))),
        local,
      });
    if (!identifier.safeParse(id).success || !id)
      return error("Missing shipment");
    if (body) {
      if (body.action === "reply" && forbidden(body.text ?? ""))
        return error("Remove payment links, discounts and refund offers.");
      if (!(await command(id, who, body.action, body.text)))
        return error(
          "Ownership or status changed. Refresh the conversation.",
          409,
        );
    }
    const result = await detail(id, who);
    return result ? json(result) : error("Shipment unavailable.", 404);
  } catch {
    return json(
      { error: "Desk unavailable. Check PostgreSQL, .env and migrations." },
      503,
    );
  }
}
export { desk as GET, desk as POST };
