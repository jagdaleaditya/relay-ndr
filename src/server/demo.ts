import { decide, greeting } from "./agent/engine";
import { failure } from "./tms/client";
import type { Case } from "../desk/types";

const scenarios = [
  ["hi", "कल सुबह नहीं, शाम को आना", "हाँ", "नहीं"],
  ["ta", "நாளை காலை வேண்டாம், மாலை வேண்டும்", "ஆம்", "இல்லை"],
  ["hinglish", "kal subah nahi, shaam ko aana", "haan", "nahi"],
  [
    "en",
    "Tomorrow morning won't work, please deliver in the evening",
    "yes",
    "no",
  ],
] as const;
export async function demoCases() {
  return Promise.all(
    scenarios.map(async ([lang, message, yes, no], i) => {
      const at = "2026-12-24T09:00:00Z",
        created = "2026-12-24T09:05:00Z";
      const awb = "DEMO-10" + i;
      const f = failure.parse({
        ndr_id: "N" + i,
        awb,
        brand: "Sample Store",
        customer: { phone: "sample" },
        address: { city: "Mumbai" },
        reason_code: "CUSTOMER_NOT_REACHABLE",
        attempted_at: at,
      });
      const row: Case = {
        id: awb,
        awb,
        brand: f.brand,
        city: "Mumbai",
        lang,
        reason: f.reason_code,
        state: "waiting",
        attempt: 1,
        at,
        updated: created,
        created,
        action: null,
      };
      const args = [
        async () => false,
        Date.parse(created),
        { offline: true, selectedLanguage: lang },
      ] as const;
      const proposal = await decide(f, { lang }, message, ...args);
      const choices = await Promise.all(
        [yes, no].map(async (reply) => {
          const result = await decide(
            f,
            structuredClone(proposal.context),
            reply,
            ...args,
          );
          return { reply, action: result.execute ?? null, text: result.text };
        }),
      );
      return {
        row,
        message,
        intro: greeting(f, lang),
        prompt: proposal.text,
        choices,
      };
    }),
  );
}
