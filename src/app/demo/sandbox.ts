import {
  decide,
  type Context,
  type Decision,
} from "../../server/agent/conversation";
import type { Failure } from "../../server/tms/client";
const shipment: Failure = {
  awb: "DEMO",
  ndr_id: "SAMPLE",
  brand: "Sample Store",
  reason_code: "CUSTOMER_NOT_REACHABLE",
  attempted_at: "2026-12-24T09:00:00Z",
  customer: { phone: "sample" },
  address: { city: "Mumbai" },
};
export const clock = Date.parse("2026-12-24T09:05:00Z");
export function sandboxTurn(previous: Context, text: string) {
  if (!text.trim() || text.length > 400) throw Error("Enter 1–400 characters.");
  return decide(
    shipment,
    previous,
    text.trim(),
    async (pin) => pin === "400069",
    clock,
    { offline: true, selectedLanguage: previous.lang },
  );
}
const labels: Record<string, string> = {
  "payment-mode": "Switch to prepaid",
  address: "Correct address",
  reattempt: "Reschedule delivery",
  rto: "Return to origin",
  "opt-out": "Stop messages",
  ops: "Human handoff",
  slot: "Select delivery time",
  invalid_pin: "Check delivery PIN",
  no_promise: "Unsupported request",
  reset: "Proposal declined",
  clarify: "Clarification needed",
  redirect: "Outside delivery support",
  close_politely: "Conversation closed",
};
export function trace(d: Decision) {
  const action = d.execute ?? d.context.pending;
  const intent = labels[action?.kind ?? d.outcome] ?? "Clarification needed";
  const status = d.execute
    ? "Preview only · no changes sent"
    : d.context.pending
      ? "Awaiting confirmation"
      : d.outcome === "ops"
        ? "Handoff simulated"
        : d.closed
          ? "Session ended"
          : "No action taken";
  const detail =
    action?.kind === "reattempt"
      ? action.date + " · " + action.slot
      : action?.kind === "address"
        ? "Mumbai · sample PIN accepted"
        : d.outcome === "invalid_pin"
          ? "Use the sample Mumbai PIN 400069."
          : d.outcome === "slot"
            ? "Choose a single available day and time."
            : d.outcome === "ops"
              ? "Automation paused. No operator contacted."
              : d.execute
                ? "Simulation complete. No external request."
                : d.context.pending
                  ? "A clear yes is required."
                  : "";
  return { intent, status, detail };
}
