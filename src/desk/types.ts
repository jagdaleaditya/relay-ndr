import type { Thread } from "../ui/shared";
export type Case = {
  id: string;
  awb: string;
  brand: string;
  reason: string;
  state: string;
  city: string;
  lang: string;
  attempt: number;
  at: string;
  updated: string;
  created: string | null;
  action: string | null;
};
export type Feed = {
  items: Case[];
  scan: string | null;
  revision: string;
  local: boolean;
};
export type Detail = {
  chat: Thread | null;
  events: { event: string; at: string }[];
  mine: boolean;
  available: boolean;
  link: string;
  remark: string;
  amount: number;
};
export function metrics(rows: Case[]) {
  const contacted = rows.filter((x) => x.created);
  const resolved = contacted.filter((x) => x.state === "resolved");
  const saved = resolved.filter((x) => x.action && x.action !== "rto").length;
  const times = resolved
    .map((x) => +new Date(x.updated) - Date.parse(x.created!))
    .sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const median = times.length
    ? (times[mid]! + times[Math.floor((times.length - 1) / 2)]!) / 2
    : null;
  return {
    contacted: contacted.length,
    resolved: resolved.length,
    saved,
    rate: contacted.length ? (100 * saved) / contacted.length : null,
    median,
  };
}
