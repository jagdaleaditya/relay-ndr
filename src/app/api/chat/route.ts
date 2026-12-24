import {
  readJson,
  limit,
  InvalidRequest,
  rejection,
} from "../../../server/security";
import { z } from "zod";
import { chatAccess, valid, thread, json } from "../../../server/thread";
import { turn } from "../../../server/agent/service";
import { stop } from "../../../server/agent/engine";
export async function POST(req: Request) {
  try {
    await limit("chat", 2400);
    const data = z
      .object({
        token: z.string().max(180),
        text: z.string().trim().min(1).max(1500).optional(),
        language: z.enum(["en", "hi", "hinglish", "ta"]).optional(),
        last: z.string().regex(/^\d+$/).optional(),
      })
      .safeParse(await readJson(req));
    const access = data.success && valid(data.data.token, "chat");
    const id = access ? await chatAccess(access) : undefined;
    if (!access || !id || !data.success)
      return json(
        {
          error: "This link is missing or expired. Ask for a fresh chat link.",
        },
        403,
      );
    await limit(
      data.data.text ? "chat-write" : "chat-read",
      data.data.text ? 30 : 120,
      id,
    );
    const before = await thread(id);
    if (!before) return json({ error: "Chat unavailable." }, 404);
    const { text, last } = data.data;
    if (!text) return json(before);
    if (
      !stop(text) &&
      (before.messages.at(-1)?.seq !== last ||
        !["manual", "waiting", "ops"].includes(before.state))
    )
      return json(
        { error: "The conversation changed. Check the latest reply." },
        409,
      );
    if (!(await turn(id, text, last, data.data.language, access)))
      return json(
        { error: "Conversation changed. Refresh before sending." },
        409,
      );
    return json(await thread(id));
  } catch (e) {
    if (e instanceof InvalidRequest) return rejection(e);
    return json(
      {
        error: "Unable to verify your message. Check the chat before retrying.",
      },
      503,
    );
  }
}
