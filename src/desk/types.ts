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
  backlog?: boolean | null;
  received?: string | null;
  greeted?: string | null;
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

export function outreach(rows: Case[], now: number) {
  const onTime = (r: Case) =>
    !!r.greeted &&
    Date.parse(r.greeted) >= Date.parse(r.at) &&
    Date.parse(r.greeted) - Date.parse(r.at) <= 1800000;
  const recent = rows.filter((r) => r.backlog === false);
  const queued = rows.filter((r) => r.state === "new" && !r.greeted);
  const delays = rows
    .flatMap((r) =>
      r.greeted && r.received
        ? [Date.parse(r.greeted) - Date.parse(r.received)]
        : [],
    )
    .filter((ms) => ms >= 0)
    .sort((a, b) => a - b);
  const middle = Math.floor(delays.length / 2);
  return {
    fast: rows.filter(onTime).length,
    backlog: rows.filter((r) => r.backlog).length,
    recent: recent.length,
    recentFast: recent.filter(onTime).length,
    urgent: queued.filter(
      (r) =>
        now - Date.parse(r.at) >= 1200000 && now - Date.parse(r.at) <= 1800000,
    ).length,
    overdue: queued.filter((r) => now - Date.parse(r.at) > 1800000).length,
    median: delays.length
      ? (delays[middle]! + delays[Math.floor((delays.length - 1) / 2)]!) / 2
      : null,
  };
}
