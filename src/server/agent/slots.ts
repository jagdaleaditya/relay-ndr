import { z } from "zod";
import type { Lang } from "./copy";
import { istDay } from "../tms/actions";

const slotEnum = z.enum(["morning", "afternoon", "evening"]);
type Slot = z.infer<typeof slotEnum>;
const labels: Record<Slot, RegExp> = {
  morning:
    /\b(?:morning|mornings|suba+h?|savera|savere|kaalai(?:yil|la)?|kalaila|kaalaila)\b|सुबह|सवेरे|காலை/i,
  afternoon:
    /\b(?:afternoon|noon|dop[ae]ha?r|dopahar|dopehar|dophr|mathiyam|madhiyam)\b|दोपहर|மதிய/i,
  evening:
    /\b(?:evening|evenings|sha+m|saam|maalai(?:yil|la)?|malai)\b|शाम|सायंकाल|மாலை|சாயங்கால/i,
};
const negative =
  /\b(?:not|no|never|unavailable|busy|away|except|avoid|cannot|won['’]?t|can['’]?t|don['’]?t|nahin?|nhi|nai|mat|nako|illa[i]?|vendam|venam|venaam|mudiyadhu|maten|maaten|vendaam)\b|नहीं|नही|मत(?:\s|$)|के अलावा|बाहर रह|व्यस्त|வேண்டா|மாட்ட|இல்லை|முடியாத|முடியாது|வராத|தவிர|கிடையாது/i;
const dateTokens =
  /\b(?:day after (?:tomorrow|tmrw|tmr)|in (?:3|three) days|tomorrow|tomorow|tmrw|tmr|today|parso+n?|aaj|kal|kl|naalai marunaal|naalaiku|naalikki|naalaikku|naalai|naalaiki|naaliku|nalai|inniku|marunaal)\b|परसों|परसो|कल|आज|நாளை\s*மறுநாள்|நாளை|இன்று|மறுநாள்|\d{4}-\d{2}-\d{2}/gi;
function day(token: string, now: number) {
  if (token.includes("-")) return token;
  const offset = /^in /i.test(token)
    ? 3
    : /after|parso|परसो|மறுநாள்|marunaal/i.test(token)
      ? 2
      : /today|aaj|आज|இன்று|inniku/i.test(token)
        ? 0
        : 1;
  return istDay(offset, now);
}
const clauseSchema = z.strictObject({
  slots: z.array(slotEnum).max(3),
  signals: z
    .array(
      z.enum([
        "negative",
        "only",
        "work",
        "prefer",
        "possible",
        "request",
        "alternative",
        "later",
        "earlier",
      ]),
    )
    .max(9),
  days: z.array(z.number().int().min(0).max(3)).max(4),
});
// The model only sees enum values and relative days. Never send customer text, IDs or addresses.
export const planInput = z.strictObject({
  language: z.enum(["en", "hi", "hinglish", "ta"]),
  priorSlot: slotEnum.nullable(),
  priorDay: z.number().int().min(0).max(3).nullable(),
  clauses: z.array(clauseSchema).max(12),
});
export const planOutput = z.strictObject({
  intent: z.enum(["retry", "clarify"]),
  day_offset: z.number().int().min(0).max(3).nullable(),
  preferred_slot: slotEnum.nullable(),
  excluded_slots: z.array(slotEnum).max(3),
  requires_clarification: z.boolean(),
});
export type PlanInput = z.infer<typeof planInput>;
export type Adviser = (input: PlanInput) => Promise<unknown>;
type Memory = { lang: Lang; day?: string; slot?: Slot };
type Schedule = {
  date?: string;
  slot?: Slot;
  ambiguous?: boolean;
  excluded?: Slot[];
  reason?: "choice" | "conditional" | "precision" | "day";
};
const unique = <T>(a: T[]) => [...new Set(a)];

export async function schedule(
  text: string,
  prior: Memory,
  now: number,
  advise?: Adviser,
): Promise<Schedule | undefined> {
  const calendar = [0, 1, 2, 3].map((n) => istDay(n, now));
  const dates = (s: string) =>
    unique((s.match(dateTokens) ?? []).map((t) => day(t, now)));
  const fragments = text.split(
    /[,;.!?।\n]+|\b(?:but|instead|lekin|magar|aanaal)\b|लेकिन|परंतु|ஆனால்|(?<=रहूँगा|रहूँगी|हूँगा)\s+और\s+|(?<=office|at work|rahoonga|rahunga|rahungi)\s+(?:and|aur)\s+|(?<=nahi|nahin|nhi|नहीं|இல்லை|வேண்டாம்|vendam|venam)\s+(?=parso|kal\b|परसो|कल|நாளை|naalai|subah|shaam|sham|सुबह|शाम|மாலை|காலை|maalai|kaalai)/i,
  );
  // A past explanation is not a new request. Never reinterpret its "kal" as tomorrow.
  const past =
    /\b(?:yesterday|tha|thi|last night|was|were)\b|(?:था|थी|थे)(?:\s|[।,.]|$)|நேற்று|நேத்தி/i;
  const clauses = fragments
    .filter((s) => s.trim() && !past.test(s))
    .map((s) => {
      const slots = slotEnum.options.filter((k) => labels[k].test(s));
      const datesHere = dates(s);
      const signals: z.infer<typeof clauseSchema>["signals"] = [];
      if (negative.test(s)) signals.push("negative");
      if (/\bonly\b|\bsirf\b|\bhi (?:delivery|bhej)| ही |மட்டும்|mattum/i.test(s))
        signals.push("only");
      if (/office|at work|ऑफिस|दफ़?्तर|அலுவலக|ஆபீஸ்/i.test(s)) signals.push("work");
      if (
        /\b(?:prefer|better|best|rather|pasand|behtar|suits?)\b|बेहतर|पसंद|விருப்ப|சிறந்த/i.test(
          s,
        )
      )
        signals.push("prefer");
      if (
        /\b(?:possible|could|works|sakta|saktha|maybe)\b|हो सकता|முடியும்/i.test(
          s,
        )
      )
        signals.push("possible");
      if (
        /deliver|bring|come|bhej|aana|डिलीवरी|भेज|आना|வாருங்கள்|அனுப்ப|டெலிவரி|விநியோக/i.test(
          s,
        )
      )
        signals.push("request");
      if (/\bor\b|\bya\b| या |அல்லது/i.test(s)) signals.push("alternative");
      if (/\b(?:later|late)\b|बाद में|பிறகு/i.test(s)) signals.push("later");
      if (/\b(?:earlier|early)\b|पहले|முன்பு/i.test(s)) signals.push("earlier");
      return { slots, signals, datesHere, s };
    });
  const allSlots = unique(clauses.flatMap((c) => c.slots));
  const allDays = unique(clauses.flatMap((c) => c.datesHere));

  const ask = (reason: Schedule["reason"] = "choice"): Schedule => ({
    ambiguous: true,
    reason,
  });
  const weekday =
    /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|रविवार|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|ஞாயிறு|திங்கள்|செவ்வாய்|புதன்|வியாழன்|வெள்ளி|சனி/i;
  if (weekday.test(text)) return ask("day");
  const precise =
    /\b\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?\b|baje|bje|bajey|बजे|மணி)|\d{1,2}:\d\d|\b(?:before|after|at) \d{1,2}\b|(?:छह|छः|सात|आठ|नौ|दस|पाँच|पांच) बजे|(?:ஐந்து|ஆறு|ஏழு|எட்டு) மணி|\b(?:at|after|before) (?:six|seven|eight|nine|ten)\b/i;
  if (precise.test(text)) return ask("precision");
  if (!allSlots.length && !allDays.length) {
    if (
      fragments.some(
        (s) =>
          past.test(s) &&
          (dates(s).length || Object.values(labels).some((r) => r.test(s))),
      )
    )
      return ask();
    return;
  }
  if (
    /\b(?:if|unless|otherwise|agar|warna|varna|maybe|shayad|provided)\b|अगर|वरना|शायद|यदि|இல்லையென்றால்|என்றால்|ஒருவேளை|முடிந்தால்/i.test(
      text,
    )
  )
    return ask("conditional");
  const negativeDays = new Set<string>(),
    excluded = new Set<Slot>(),
    possible = new Set<Slot>();
  let unclear = false;
  const emphatic = clauses.some(
    (c) =>
      c.slots.length === 1 &&
      c.signals.includes("only") &&
      !c.signals.includes("negative"),
  );
  for (const { slots, datesHere, signals, s } of clauses) {
    const neg = signals.includes("negative");
    if (!slots.length) {
      if (neg && datesHere.length)
        datesHere.forEach((d) => negativeDays.add(d));
      else if (
        neg &&
        !/\b(?:nahi[n]? (?:tha|thi|the)|was not home|wasn['’]?t home|no wait|nahi ruko|illa wait|no actually)\b|नहीं रुको|இல்லை பொறு/i.test(
          s,
        )
      )
        unclear = true;
      continue;
    }
    if (slots.length > 1) return ask();
    const k = slots[0]!;
    if (neg) {
      excluded.add(k);
      continue;
    }
    if (
      !emphatic &&
      signals.includes("work") &&
      !signals.includes("request") &&
      !signals.includes("prefer") &&
      !signals.includes("only")
    )
      return ask();
    if (
      emphatic &&
      signals.includes("work") &&
      !signals.includes("request") &&
      !signals.includes("only")
    )
      continue;
    possible.add(k);
  }
  const days = allDays.filter((d) => !negativeDays.has(d));
  if (
    negativeDays.size &&
    (!days.length ||
      !clauses.some(
        (c) =>
          c.slots.length &&
          c.datesHere.includes(days[0]!) &&
          !c.signals.includes("negative"),
      ))
  )
    return ask("day");
  if (days.length > 1 || unclear || [...possible].some((k) => excluded.has(k)))
    return ask();
  const date = days[0];
  if (!allSlots.length) return { date };
  if (!possible.size) return { ...ask(), date, excluded: [...excluded] };
  if (possible.size === 1)
    return { date, slot: [...possible][0], excluded: [...excluded] };
  // An explicit choice or a tie is never resolved by guessing. For soft preferences
  // let an adviser arbitrate only within the positive, grounded candidates.
  const preferences = clauses.filter(
    (c) =>
      c.slots.length === 1 &&
      c.signals.includes("prefer") &&
      !c.signals.includes("negative"),
  );
  if (
    !advise ||
    preferences.length !== 1 ||
    clauses.some((c) => c.signals.includes("alternative")) ||
    clauses.length > 12
  )
    return { ...ask(), date };
  const target = date ?? prior.day;
  if (!target || !calendar.includes(target)) return ask();
  const input: PlanInput = {
    language: prior.lang,
    priorDay:
      prior.day && calendar.includes(prior.day)
        ? calendar.indexOf(prior.day)
        : null,
    priorSlot: prior.slot ?? null,
    clauses: clauses.map(({ slots, signals, datesHere }) => ({
      slots,
      signals,
      days: datesHere.map((d) => calendar.indexOf(d)).filter((n) => n >= 0),
    })),
  };
  const parsed = planOutput.safeParse(
    await advise(input).catch(() => undefined),
  );
  if (!parsed.success) return { ...ask(), date };
  const p = parsed.data,
    k = p.preferred_slot;
  if (
    p.intent !== "retry" ||
    p.requires_clarification ||
    !k ||
    !possible.has(k) ||
    k !== preferences[0]!.slots[0] ||
    p.excluded_slots.includes(k) ||
    [...excluded].some((s) => !p.excluded_slots.includes(s)) ||
    p.day_offset !== calendar.indexOf(target)
  )
    return { ...ask(), date };
  return { date: target, slot: k, excluded: [...excluded] };
}
