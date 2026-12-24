import { pgOptions } from "./cloud";
import { Pool } from "pg";
import { z } from "zod";

const databaseUrl = z.url({ protocol: /^postgres(ql)?$/, hostname: /\S+/ });
const cache = globalThis as typeof globalThis & { relayPool?: Pool };

async function ping(connectionString: string) {
  if (!cache.relayPool) {
    const pool = new Pool({
      ...pgOptions(connectionString),
      max: 1,
      connectionTimeoutMillis: 2500,
      query_timeout: 3000,
      statement_timeout: 2500,
      idleTimeoutMillis: 10000,
    });
    pool.on("error", () =>
      console.error(JSON.stringify({ event: "database_idle_error" })),
    );
    cache.relayPool = pool;
  }
  await cache.relayPool.query("SELECT 1");
}

export async function checkHealth(url: string | undefined, probe = ping) {
  const config = databaseUrl.safeParse(url);
  if (!config.success) return { database: "configuration_error" } as const;
  try {
    await probe(config.data);
    return { database: "connected" } as const;
  } catch {
    return { database: "unavailable" } as const;
  }
}
