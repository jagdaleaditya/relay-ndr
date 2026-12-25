import type { Policy } from "./policy";
export function defaults(): Policy {
  return {
    tone: "direct",
    actions: ["reattempt", "payment-mode", "address", "rto"],
    languages: ["en", "hinglish", "hi", "ta"],
    minutes: Math.min(
      1440,
      Math.max(1, Math.floor(Number(process.env.REMINDER_MINUTES) || 30)),
    ),
    misses: 3,
  };
}
