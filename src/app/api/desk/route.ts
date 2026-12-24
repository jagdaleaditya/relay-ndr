import { insights } from "../../../server/insights";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { signed, valid, json } from "../../../server/thread";
import { identifier } from "../../../server/tms/client";
import { command, detail, overview, forbidden } from "../../../server/desk";
import { accounts, authenticate } from "../../../server/operators";
import {
  audit,
  limit,
  readJson,
  InvalidRequest,
  rejection,
  source,
} from "../../../server/security";
import { db, fingerprint } from "../../../server/store";
const input = z.object({
  action: z.enum([
    "login",
    "logout",
    "take",
    "release",
    "reply",
    "start",
    "revoke",
  ]),
  id: identifier.optional(),
  text: z.string().trim().min(1).max(800).optional(),
});

async function desk(req: NextRequest) {
  try {
    const cookie = await cookies();
    const pwd = process.env.OPS_PASSWORD;
    const local =
      !pwd &&
      !process.env.OPS_USERS_JSON &&
      process.env.NODE_ENV === "development" &&
      ["localhost", "127.0.0.1"].includes(
        req.headers.get("host")?.split(":")[0] ?? "",
      );
    const users = local
      ? [{ name: "local", password: "", role: "admin" as const }]
      : accounts();
    const scope =
      "desk" + fingerprint("desk:" + JSON.stringify(users)).slice(0, 32);
    let user: (typeof users)[number] | undefined;
    let who = valid(cookie.get("relay_session")?.value ?? "", scope);
    const error = (error: string, status = 400) => json({ error }, status);
    const post = req.method === "POST";
    if (
      post &&
      (!req.headers.get("content-type")?.startsWith("application/json") ||
        ["cross-site", "same-site"].includes(
          req.headers.get("sec-fetch-site") ?? "",
        ))
    )
      return error("Invalid request", 403);
    const feature = post && req.nextUrl.searchParams.has("insights");
    const payload = post ? await readJson(req) : null;
    const body = post && !feature ? input.safeParse(payload).data : null;
    if (post && !feature && !body) return error("Invalid request");
    if (who) {
      const result = await db().query(
        "UPDATE desk_sessions SET touched=now() WHERE id=$1 AND expires>now() AND touched>now()-interval '1 hour' RETURNING account",
        [who],
      );
      user = users.find((u) => u.name === result.rows[0]?.account);
      if (!user) who = null;
    }
    if (body?.action === "logout") {
      if (who) {
        await db().query("DELETE FROM desk_sessions WHERE id=$1", [who]);
        await audit("logout", user?.name);
      }
      cookie.delete("relay_session");
      return json({ ok: true });
    }
    if (body?.action === "login" && !local) {
      await limit("login-global", 40);
      await limit("login", 8, source(req));
      user = authenticate(users, body.text ?? "");
      if (!user) {
        await audit("login.denied", source(req));
        return error("Incorrect password.", 401);
      }
    }
    if ((local && !who) || body?.action === "login") {
      if (who) await db().query("DELETE FROM desk_sessions WHERE id=$1", [who]);
      if (local) user = users[0];
      if (!user) return error("Sign in", 401);
      who = randomUUID();
      await db().query(
        "INSERT INTO desk_sessions(id,expires,account) VALUES($1,now()+interval '12 hours',$2)",
        [who, user.name],
      );
      await audit("login", user.name);
      cookie.set(
        "relay_session",
        signed(scope + "." + who + "." + (Date.now() + 43200000)),
        {
          httpOnly: true,
          sameSite: "strict",
          secure:
            process.env.NODE_ENV === "production" ||
            req.nextUrl.protocol === "https:",
          path: "/",
          maxAge: 43200,
        },
      );
    }
    if (!who || !user) return error("Sign in", 401);
    await limit("desk", 240, who);
    if (feature) {
      const task = z
        .object({ task: z.string(), settings: z.unknown().optional() })
        .safeParse(payload).data;
      if (
        task?.task === "rules" &&
        task.settings !== undefined &&
        user.role !== "admin"
      )
        return error("Administrator access required.", 403);
      if (task?.task === "lab") await limit("replay", 6, who);
      const result = await insights(payload);
      if (result.ok && task?.task === "rules" && task.settings !== undefined)
        await audit("rules.saved", user.name);
      return result;
    }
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
    if (body) await audit("desk." + body.action, user.name);
    const result = await detail(id, who);
    return result ? json(result) : error("Shipment unavailable.", 404);
  } catch (e) {
    if (e instanceof InvalidRequest) return rejection(e);
    return json(
      { error: "Desk unavailable. Check PostgreSQL, .env and migrations." },
      503,
    );
  }
}
export { desk as GET, desk as POST };
