import {
  decide as evaluate,
  type Context,
  type Options,
  type Decision,
} from "./conversation";
import { interpret } from "./model";
import type { Failure } from "../tms/client";
export {
  greeting,
  stop,
  details,
  type Context,
  type Decision,
} from "./conversation";
export function decide(
  f: Failure,
  prior: Context,
  raw: string,
  check: (pin: string) => Promise<boolean>,
  now = Date.now(),
  options: Omit<Options, "interpret"> = {},
): Promise<Decision> {
  return evaluate(f, prior, raw, check, now, { ...options, interpret });
}
