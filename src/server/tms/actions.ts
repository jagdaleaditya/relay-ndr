import { z } from "zod";
import { db, locked, open, record, seal } from "../store";
import { RemoteError, type Client, type Failure } from "./client";
const field = z.string().trim().min(1).max(250);
export const action = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("reattempt"),
    date: z.iso.date(),
    slot: z.enum(["morning", "afternoon", "evening"]),
  }),
  z.object({
    kind: z.literal("address"),
    line1: field,
    landmark: field,
    city: field,
    pincode: z.string().regex(/^[1-9]\d{5}$/),
  }),
  z.object({ kind: z.literal("payment-mode"), mode: z.literal("prepaid") }),
  z.object({ kind: z.literal("rto"), reason: field }),
  z.object({ kind: z.literal("opt-out") }),
]);
export type Action = z.infer<typeof action>;
export function istDay(offset = 0, now = Date.now()) {
  return new Date(now + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function allowed(date: string, now = Date.now()) {
  return (
    z.iso.date().safeParse(date).success &&
    date >= istDay(0, now) &&
    date <= istDay(3, now) &&
    new Date(date).getUTCDay() !== 0
  );
}
const result = z.object({
  awb: z.string(),
  status: z.string(),
  payment_mode: z.string(),
  opted_out: z.boolean(),
  address: z.record(z.string(), z.unknown()),
  next_attempt: z.object({ date: z.string(), slot: z.string() }).nullish(),
});
export function applied(raw: unknown, awb: string, a: Action) {
  const check = result.safeParse(raw);
  if (!check.success || check.data.awb !== awb) return false;
  const s = check.data;
  switch (a.kind) {
    case "opt-out":
      return s.opted_out;
    case "rto":
      return s.status === "RTO_CONFIRMED";
    case "payment-mode":
      return ["PREPAID", "PREPAID_PENDING"].includes(s.payment_mode);
    case "reattempt":
      return (
        s.status === "REATTEMPT_SCHEDULED" &&
        s.next_attempt?.date === a.date &&
        s.next_attempt.slot === a.slot
      );
    case "address":
      return (["line1", "landmark", "pincode", "city"] as const).every(
        (k) => s.address[k] === a[k],
      );
  }
}
export async function execute(t: Client, f: Failure, input: Action) {
  const a = action.parse(input),
    ids = [t.id, f.ndr_id, a.kind];
  return locked("write:" + t.id + ":" + f.ndr_id, async () => {
    const q = await db().query(
      "INSERT INTO operations(tenant,ndr,kind,payload) VALUES($1,$2,$3,$4) ON CONFLICT(tenant,ndr,kind) DO UPDATE SET updated=now() RETURNING *",
      [...ids, seal(a)],
    );
    const op = q.rows[0];
    if (JSON.stringify(open(op.payload)) !== JSON.stringify(a)) return "review";
    if (op.state !== "pending") return String(op.state);
    const path = "/shipments/" + f.awb;
    const finish = async (state: string) => {
      await db().query(
        "UPDATE operations SET state=$2,updated=now() WHERE id=$1",
        [op.id, state],
      );
      await record(t.id, f.ndr_id, a.kind + "." + state);
      return state;
    };
    const body: Partial<Action> = { ...a };
    delete body.kind;
    for (let i = op.attempts; i < 4; i++) {
      if (i > 0) {
        try {
          if (applied(await t.request(path), f.awb, a))
            return finish("verified");
        } catch {
          /* retry only with original id */
        }
      }
      if (a.kind === "reattempt" && !allowed(a.date)) return finish("review");
      if (a.kind === "address" && !(await t.serviceable(a.pincode)))
        return finish("review");
      await db().query(
        "UPDATE operations SET attempts=attempts+1,updated=now() WHERE id=$1",
        [op.id],
      );
      await record(t.id, f.ndr_id, a.kind + ".attempt");
      try {
        const r = await t.request(path + "/" + a.kind, body, op.id);
        if (applied(r, f.awb, a)) return finish("verified");
      } catch (e) {
        if (e instanceof RemoteError && [400, 404, 422].includes(e.status))
          return finish("rejected");
      }
    }
    try {
      if (applied(await t.request(path), f.awb, a)) return finish("verified");
    } catch {}
    return finish("review");
  });
}
