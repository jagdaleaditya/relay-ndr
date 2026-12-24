import { hosted } from "./hosted";
import { policy, silence } from "./policy";
import { db, transaction, locked, open, seal, fingerprint } from "../store";
import { client, type Client, type Failure } from "../tms/client";
import { lookup } from "../tms/feed";
import { execute, type Action } from "../tms/actions";
import { decide, greeting, details, stop, type Context } from "./engine";
import { say, retryText, type Lang } from "./copy";
import type { PoolClient } from "pg";
type Row = {
  id: string;
  tenant: string;
  ndr: string;
  context: string;
  contact: string;
  credential: string;
  evaluation: boolean;
  access_id: string;
  payload: string;
  state: string;
  reminded: boolean;
  due: Date | null;
};
const messages = (text: string) => ({ messages: text ? [{ text }] : [] });
const delay = () => Math.max(1, Number(process.env.REMINDER_MINUTES) || 30);
async function log(
  c: PoolClient,
  row: Row,
  event: string,
  text: string,
  sender = "agent",
) {
  await c.query("INSERT INTO timeline(tenant,ndr,event) VALUES($1,$2,$3)", [
    row.tenant,
    row.ndr,
    event,
  ]);
  if (text)
    await c.query("INSERT INTO messages(chat,sender,body) VALUES($1,$2,$3)", [
      row.id,
      sender,
      seal(text),
    ]);
}
export async function start(t: Client, f: Failure) {
  const rules = await policy(t.id, f.brand);

  const contact = fingerprint(t.id + ":" + f.customer.phone);
  const pref = f.customer.preferred_language;
  const lang: Lang =
    pref === "hi" || pref === "ta" || pref === "hinglish" ? pref : "en";
  const unsupported = !rules.languages.includes(lang);
  return locked(contact, () =>
    transaction(async (c) => {
      const blocked = await c.query(
        "SELECT 1 FROM suppressed WHERE tenant=$1 AND contact=$2",
        [t.id, contact],
      );
      const muted = !!blocked.rowCount;
      const r = await c.query<Row>(
        "INSERT INTO chats(tenant,ndr,contact,state,context,due) VALUES($1,$2,$3,$4,$5,CASE WHEN $4::text='waiting' THEN now()+$6*interval '1 minute' END) ON CONFLICT DO NOTHING RETURNING *",
        [
          t.id,
          f.ndr_id,
          contact,
          muted ? "opt_out" : unsupported ? "ops" : "waiting",
          seal({ lang }),
          rules.minutes,
        ],
      );
      let row = r.rows[0];
      if (!row) {
        row = (
          await c.query<Row>("SELECT * FROM chats WHERE tenant=$1 AND ndr=$2", [
            t.id,
            f.ndr_id,
          ])
        ).rows[0]!;
        const last = await c.query(
          "SELECT body FROM messages WHERE chat=$1 AND sender='agent' ORDER BY seq DESC LIMIT 1",
          [row.id],
        );
        return {
          conversation_id: row.id,
          ...messages(
            !muted && row.state === "waiting" && last.rowCount
              ? open<string>(last.rows[0].body)
              : "",
          ),
        };
      }
      const text = muted || unsupported ? "" : greeting(f, lang, rules);
      await log(
        c,
        row,
        muted ? "suppressed" : unsupported ? "ops" : "contacted",
        text,
      );
      return { conversation_id: row.id, ...messages(text) };
    }),
  );
}
export async function begin(key: string, awb: string) {
  const t = await client(key, true);
  const f = await lookup(t, awb);
  if (!f) return null;
  const started = await start(t, f);
  const access = await db().query(
    `INSERT INTO eval_sessions AS e(chat) VALUES($1)
 ON CONFLICT(chat) DO UPDATE SET id=CASE WHEN e.expires<=now() THEN gen_random_uuid() ELSE e.id END,
 expires=CASE WHEN e.expires<=now() THEN excluded.expires ELSE e.expires END RETURNING id`,
    [started.conversation_id],
  );
  return { ...started, conversation_id: access.rows[0].id };
}
export async function evaluationTurn(id: string, text: string) {
  const result = await db().query(
    "SELECT e.chat FROM eval_sessions e JOIN chats c ON e.chat=c.id JOIN tenants t ON c.tenant=t.id WHERE e.id=$1 AND e.expires>now() AND t.evaluation AND NOT t.archived",
    [id],
  );
  return result.rowCount ? turn(result.rows[0].chat, text) : null;
}
async function change(
  c: PoolClient,
  row: Row,
  state: string,
  ctx: Context,
  event: string,
  text: string,
  reminder = false,
) {
  await c.query(
    "UPDATE chats SET state=$2,context=$3,updated=now(),reminded=reminded OR $4,due=CASE WHEN $2::text='waiting' THEN now()+$5*interval '1 minute' WHEN $2='executing' THEN now()+interval '1 minute' END WHERE id=$1",
    [row.id, state, seal(ctx), reminder, ctx.minutes ?? delay()],
  );
  await log(c, row, event, text);
  return messages(text);
}
async function perform(
  row: Row,
  t: Client,
  f: Failure,
  ctx: Context,
  a: Action,
) {
  const l = ctx.lang;
  const status = await execute(t, f, a).catch(() => "review");
  const success = status === "verified";
  const text =
    a.kind === "opt-out"
      ? ""
      : !success
        ? say(l, "ops")
        : a.kind === "rto"
          ? say(l, "returned")
          : a.kind === "payment-mode"
            ? say(l, "paid")
            : a.kind === "reattempt"
              ? retryText(l, a.date, a.slot, true)
              : say(l, "done") + " " + details(a, l).replace(/\?$/, "");
  return transaction((c) =>
    change(
      c,
      row,
      a.kind === "opt-out" ? "opt_out" : success ? "resolved" : "ops",
      { lang: l },
      a.kind + "." + status + ".closed",
      text,
    ),
  );
}
export async function turn(
  id: string,
  raw?: string,
  last?: string,
  selectedLanguage?: Lang,
  access?: string,
) {
  const contact = (
    await db().query("SELECT contact FROM chats WHERE id=$1", [id])
  ).rows[0]?.contact;
  if (!contact) return null;
  return locked(contact, async () => {
    const row = (
      await db().query<Row>(
        "SELECT c.*,f.payload,t.credential,t.evaluation FROM chats c JOIN failures f USING(tenant,ndr) JOIN tenants t ON t.id=c.tenant WHERE c.id=$1 AND NOT t.archived",
        [id],
      )
    ).rows[0]!;
    if (!row || (access && row.access_id !== access)) return null;
    if (raw && !stop(raw) && last !== undefined) {
      const latest = await db().query(
        "SELECT seq FROM messages WHERE chat=$1 ORDER BY seq DESC LIMIT 1",
        [id],
      );
      if (
        latest.rows[0]?.seq !== last ||
        !["waiting", "manual", "ops"].includes(row.state)
      )
        return null;
    }
    const ctx = open<Context>(row.context),
      f = open<Failure>(row.payload);
    const t = await client(open<string>(row.credential), row.evaluation);
    if (row.state === "executing" && ctx.pending && (!raw || !stop(raw)))
      return perform(row, t, f, ctx, ctx.pending);
    if (
      (
        await db().query(
          "SELECT 1 FROM suppressed WHERE tenant=$1 AND contact=$2",
          [row.tenant, contact],
        )
      ).rowCount
    )
      return messages("");
    const rules = await policy(row.tenant, f.brand);
    ctx.minutes = rules.minutes;
    if (raw === undefined) {
      if (row.state !== "waiting" || !row.due || row.due.getTime() > Date.now())
        return messages("");
      if (
        !rules.languages.includes(ctx.lang) ||
        (ctx.pending &&
          ctx.pending.kind !== "opt-out" &&
          !rules.actions.includes(ctx.pending.kind))
      )
        return transaction((c) =>
          change(c, row, "ops", { lang: ctx.lang }, "ops", ""),
        );
      return transaction((c) =>
        silence(row.reminded) === "no_reply"
          ? change(c, row, "ops", ctx, "no_reply", "")
          : change(
              c,
              row,
              "waiting",
              ctx,
              "reminder",
              say(ctx.lang, "reminder") +
                " " +
                (ctx.pending
                  ? details(ctx.pending, ctx.lang) +
                    " " +
                    say(ctx.lang, "confirm")
                  : greeting(f, ctx.lang, rules)),
              true,
            ),
      );
    }
    if (["manual", "ops"].includes(row.state) && !stop(raw)) {
      return transaction(async (c) => {
        await log(c, row, "customer_message", raw, "customer");
        await c.query("UPDATE chats SET updated=now() WHERE id=$1", [id]);
        return messages("");
      });
    }
    if (row.state !== "waiting" && !stop(raw)) return messages("");
    const d = await decide(f, ctx, raw, t.serviceable, Date.now(), {
      policy: rules,
      selectedLanguage,
      advise: async (input) => (await hosted(input, "schedule")).plan,
      assist: async (text) => (await hosted(text, "intent")).intent,
    }).catch(() => ({
      context: ctx,
      outcome: "ops",
      text: say(ctx.lang, "ops"),
      closed: true,
      execute: undefined,
    }));
    const a = d.execute;
    const response = await transaction(async (c) => {
      await log(c, row, "customer_message", raw, "customer");
      if (a?.kind === "opt-out") {
        await c.query(
          "INSERT INTO suppressed(tenant,contact) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [row.tenant, contact],
        );
        await c.query(
          "UPDATE chats SET state='opt_out',due=NULL WHERE tenant=$1 AND contact=$2",
          [row.tenant, contact],
        );
      }
      return change(
        c,
        row,
        a
          ? "executing"
          : d.closed
            ? d.outcome === "ops"
              ? "ops"
              : "closed"
            : "waiting",
        { ...d.context, pending: a ?? d.context.pending },
        d.outcome,
        d.text,
      );
    });
    if (a) return perform(row, t, f, d.context, a);
    return response;
  });
}
export async function tick(until = Infinity) {
  const due = await db().query(
    "SELECT c.id FROM chats c JOIN tenants t ON c.tenant=t.id WHERE NOT t.archived AND (t.evaluation OR t.id=$1) AND due<=now() ORDER BY t.evaluation DESC, (c.state='executing') DESC,due LIMIT 100",
    [process.env.TMS_API_KEY ? fingerprint(process.env.TMS_API_KEY) : null],
  );
  for (const r of due.rows) {
    if (Date.now() >= until) break;
    await turn(r.id);
  }
}
