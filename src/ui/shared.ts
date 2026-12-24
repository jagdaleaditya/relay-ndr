export const reasons: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: "Customer unreachable",
  ADDRESS_ISSUE: "Address issue",
  FUTURE_DELIVERY_REQUESTED: "Future delivery",
  CUSTOMER_REFUSED: "Customer refused",
  COD_NOT_READY: "COD not ready",
};
export const states: Record<string, string> = {
  new: "Not contacted",
  waiting: "Waiting for reply",
  executing: "Verifying",
  ops: "Needs attention",
  manual: "Human takeover",
  resolved: "Resolved",
  closed: "Closed",
  opt_out: "Opted out",
};
export const languages: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  ta: "Tamil",
  hinglish: "Hinglish",
  unknown: "Unspecified",
};
export type Message = { seq: string; sender: string; at: string; text: string };
export type Thread = {
  brand: string;
  awb: string;
  state: string;
  city: string;
  lang: string;
  pending: boolean;
  actions?: string[];
  languages?: string[];
  review?: import("../server/tms/actions").Action;
  reason: string;
  messages: Message[];
  days: string[];
};
export function clock(at: string) {
  return new Date(at).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  });
}
export function stamp(at: string) {
  return new Date(at).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });
}
export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request<T>(endpoint: string, data?: unknown): Promise<T> {
  const res = await fetch("/api/" + endpoint, {
    cache: "no-store",
    method: data ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(90000),
  });
  const body = await res.json();
  if (!res.ok)
    throw new RequestError(body.error || "Please retry.", res.status);
  return body;
}
