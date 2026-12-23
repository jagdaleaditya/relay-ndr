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
      "UPDATE tenants SET next_call=clock_timestamp()+interval '2100 milliseconds' WHERE id=$1 AND next_call<=clock_timestamp() RETURNING id",
      [id],
    );
    if (result.rowCount) return;
    const r = await db().query(
      "SELECT extract(epoch FROM next_call-clock_timestamp())*1000 AS ms FROM tenants WHERE id=$1",
      [id],
    );
    if (!r.rowCount) throw Error("Unknown tenant");
    const ms = Number(r.rows[0].ms);
    if (ms > 15000) throw new RemoteError(429);
    await sleep(Math.max(25, ms));
  }
}
export async function client(key: string) {
  const id = fingerprint(key);
  await db().query(
    "INSERT INTO tenants(id,credential) VALUES($1,$2) ON CONFLICT DO NOTHING",
    [id, seal(key)],
  );
  async function request(path: string, body?: unknown, operation?: string) {
    for (let attempt = 0; attempt < 4; attempt++) {
      await reserve(id);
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
        if (response.ok) return (await response.json()) as unknown;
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
          "UPDATE tenants SET next_call=greatest(next_call,clock_timestamp()+$2*interval '1 millisecond') WHERE id=$1",
          [id, delay],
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
