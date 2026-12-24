import { setTimeout as sleep } from "node:timers/promises";
import { db, fingerprint, seal } from "../store";
import { z } from "zod";
export const base = "https://d2fx6o52qv8n2b.cloudfront.net/v1";
export const identifier = z.string().regex(/^[\w-]{1,100}$/);
export const failure = z.looseObject({
  ndr_id: identifier,
  awb: identifier,
  brand: z.string(),
  reason_code: z.enum([
    "CUSTOMER_NOT_REACHABLE",
    "FUTURE_DELIVERY_REQUESTED",
    "CUSTOMER_REFUSED",
    "ADDRESS_ISSUE",
    "COD_NOT_READY",
  ]),
  attempted_at: z.iso.datetime({ offset: true }),
  customer: z.looseObject({
    phone: z.string(),
    preferred_language: z.string().nullish(),
  }),
  address: z.looseObject({ city: z.string() }),
  courier_remark: z.string().optional(),
});
export type Failure = z.infer<typeof failure>;
export class RemoteError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("TMS " + status);
    this.status = status;
  }
}
export function retryDelay(header: string | null, attempt: number) {
  const seconds = Number(header);
  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(header ?? "") - Date.now();
  return Math.max(delay || 0, 300 * 2 ** attempt + Math.random() * 250);
}
async function reserve(id: string) {
  for (;;) {
    const result = await db().query(
      "INSERT INTO tms_slots VALUES($1,clock_timestamp()+interval '2100 milliseconds') ON CONFLICT(id) DO UPDATE SET next_call=excluded.next_call WHERE tms_slots.next_call<=clock_timestamp() RETURNING id",
      [id],
    );
    if (result.rowCount) return;
    const r = await db().query(
      "SELECT extract(epoch FROM next_call-clock_timestamp())*1000 AS ms FROM tms_slots WHERE id=$1",
      [id],
    );
    if (!r.rowCount) throw Error("Unknown tenant");
    const ms = Number(r.rows[0].ms);
    if (ms > 15000) throw new RemoteError(429);
    await sleep(Math.max(25, ms));
  }
}
export async function client(key: string, evaluation = false) {
  const id = fingerprint(evaluation ? "evaluation:" + key : key);
  const slot = fingerprint("rate:" + key);
  async function register() {
    await db().query(
      "INSERT INTO tenants(id,credential,evaluation) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET touched=now() WHERE tenants.evaluation AND NOT tenants.archived",
      [id, seal(key), evaluation],
    );
  }
  if (!evaluation) await register();
  else if (
    (
      await db().query("SELECT 1 FROM tenants WHERE id=ANY($1) AND archived", [
        [id, fingerprint(key)],
      ])
    ).rowCount
  )
    throw new RemoteError(403);
  async function request(path: string, body?: unknown, operation?: string) {
    for (let attempt = 0; attempt < 4; attempt++) {
      await reserve(slot);
      let response: Response | undefined;
      try {
        response = await fetch(base + path, {
          method: body ? "POST" : "GET",
          redirect: "error",
          cache: "no-store",
          headers: {
            Authorization: "Bearer " + key,
            "Content-Type": "application/json",
            ...(operation ? { "Idempotency-Key": operation } : {}),
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const result = (await response.json()) as unknown;
          if (evaluation && path.startsWith("/ndr?")) await register();
          return result;
        }
      } catch {
        response = undefined;
      }
      const status = response?.status ?? 0;
      const delay = retryDelay(
        response?.headers.get("retry-after") ?? null,
        attempt,
      );
      if (status === 429)
        await db().query(
          "UPDATE tms_slots SET next_call=greatest(next_call,clock_timestamp()+$2*interval '1 millisecond') WHERE id=$1",
          [slot, delay],
        );
      if (
        body ||
        attempt === 3 ||
        (status > 0 && status < 500 && status !== 429) ||
        delay > 15000
      )
        throw new RemoteError(status);
      await sleep(delay);
    }
    throw new RemoteError(0);
  }
  async function serviceable(pin: string) {
    if (!/^[1-9]\d{5}$/.test(pin)) return false;
    const r = z
      .object({ pincode: z.string(), serviceable: z.boolean() })
      .parse(await request("/pincodes/" + pin));
    return r.pincode === pin && r.serviceable;
  }
  return { id, request, serviceable };
}
export type Client = Awaited<ReturnType<typeof client>>;
