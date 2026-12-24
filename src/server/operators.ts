import { z } from "zod";
import { matches } from "./security";
const list = z
  .array(
    z.strictObject({
      name: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
      role: z.enum(["admin", "operator"]),
      password: z
        .string()
        .min(16)
        .max(128)
        .refine((v) => v === v.trim()),
    }),
  )
  .min(1)
  .max(32);
export function accounts() {
  const value = process.env.OPS_USERS_JSON;
  const pwd = process.env.OPS_PASSWORD;
  const users = list.parse(
    value
      ? JSON.parse(value)
      : [{ name: "admin", role: "admin", password: pwd }],
  );
  if (
    !users.some((u) => u.role === "admin") ||
    new Set(users.map((u) => u.name)).size !== users.length ||
    new Set(users.map((u) => u.password)).size !== users.length
  )
    throw Error("Invalid accounts");
  return users;
}
export function authenticate(
  users: ReturnType<typeof accounts>,
  input: string,
) {
  return users.filter((u) => matches(input, u.password))[0];
}
