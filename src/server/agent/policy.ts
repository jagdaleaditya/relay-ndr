import { z } from "zod";
import { db } from "../store";
export const rules = z.strictObject({
  tone: z.enum(["direct", "warm", "formal"]),
  actions: z
    .array(z.enum(["reattempt", "payment-mode", "address", "rto"]))
    .max(4),
  languages: z
    .array(z.enum(["hi", "en", "ta", "hinglish"]))
    .min(1)
    .max(4),
  minutes: z.number().int().min(1).max(1440),
  misses: z.number().int().min(1).max(5),
});
export type Policy = z.infer<typeof rules>;
import { defaults } from "./defaults";
export { defaults };
export async function policy(tenant: string, brand: string) {
  const row = (
    await db().query(
      "SELECT policy FROM brand_rules WHERE tenant=$1 AND brand=$2",
      [tenant, brand],
    )
  ).rows[0];
  return row ? rules.parse(row.policy) : defaults();
}
export function silence(reminded: boolean) {
  return reminded ? "no_reply" : "reminder";
}
