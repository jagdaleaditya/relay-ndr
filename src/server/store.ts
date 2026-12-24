import { pgOptions } from "./cloud";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHmac,
} from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { z } from "zod";
const shared = globalThis as typeof globalThis & { relayStore?: Pool };
export function db() {
  if (!shared.relayStore) {
    const connectionString = z
      .url({ protocol: /^postgres(ql)?$/ })
      .parse(process.env.DATABASE_URL);
    shared.relayStore = new Pool({
      ...pgOptions(connectionString),
      max: process.env.VERCEL ? 6 : 16,
      idleTimeoutMillis: 3000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 20000,
    });
    shared.relayStore.on("error", () =>
      console.error("database connection lost"),
    );
  }
  return shared.relayStore;
}
function secret(value = process.env.RELAY_SECRET) {
  if (!value || !/^[a-f0-9]{64}$/i.test(value))
    throw Error("Missing RELAY_SECRET");
  return Buffer.from(value, "hex");
}
export function fingerprint(value: string, key?: string) {
  return createHmac("sha256", secret(key)).update(value).digest("hex");
}
export function seal(value: unknown, key?: string) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", secret(key), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}
export function open<T>(value: string, key?: string): T {
  const raw = Buffer.from(value, "base64"),
    c = createDecipheriv("aes-256-gcm", secret(key), raw.subarray(0, 12));
  c.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([c.update(raw.subarray(28)), c.final()]).toString(),
  );
}
export async function transaction<T>(work: (c: PoolClient) => Promise<T>) {
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    const value = await work(c);
    await c.query("COMMIT");
    return value;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export async function locked<T>(key: string, work: () => Promise<T>) {
  const c = await db().connect();
  try {
    await c.query("SELECT pg_advisory_lock(hashtextextended($1,0))", [key]);
    return await work();
  } finally {
    try {
      await c.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", [key]);
      c.release();
    } catch {
      c.release(true);
    }
  }
}
export async function record(tenant: string, ndr: string, event: string) {
  await db().query("INSERT INTO timeline(tenant,ndr,event) VALUES($1,$2,$3)", [
    tenant,
    ndr,
    event,
  ]);
}
