import { requestedSlot } from "./slots";
import { matchesPilotCity } from "./city";
import { say, language, type Lang } from "./copy";
import { classify, interpret } from "./model";
import { allowed, istDay, type Action } from "../tms/actions";
import type { Failure } from "../tms/client";
export type Context = {
  lang: Lang;
  misses?: number;
  minutes?: number;
  pending?: Action;
  day?: string;
  slot?: "morning" | "afternoon" | "evening";
  line1?: string;
  landmark?: string;
  pin?: string;
  collect?: boolean;
};
import { defaults, type Policy } from "./policy";
export function greeting(f: Failure, l: Lang, policy = defaults()) {
  const intro =
    policy.tone === "warm"
      ? { en: "Hi! ", hi: "नमस्ते! ", hinglish: "Hi! ", ta: "வணக்கம்! " }[l]
      : policy.tone === "formal"
        ? {
            en: "Dear customer, ",
            hi: "प्रिय ग्राहक, ",
            hinglish: "Namaste, ",
            ta: "அன்புள்ள வாடிக்கையாளரே, ",
          }[l]
        : "";

  const key = (
    {
      CUSTOMER_NOT_REACHABLE: "missed",
      FUTURE_DELIVERY_REQUESTED: "slot",
      ADDRESS_ISSUE: "address",
      CUSTOMER_REFUSED: "refused",
      COD_NOT_READY: "cash",
    } as const
  )[f.reason_code];
  const action =
    key === "address" ? "address" : key === "refused" ? "rto" : "reattempt";
  const restricted =
    !policy.actions.includes(action) ||
    (key === "cash" && !policy.actions.includes("payment-mode"));
  return (
    intro +
    "Dellivery · " +
    f.brand +
    " — " +
    (restricted
      ? {
          en: "How can we help with this delivery?",
          hi: "डिलीवरी में हम कैसे मदद करें?",
          ta: "விநியோகத்திற்கு எப்படி உதவலாம்?",
          hinglish: "Delivery mein kaise madad karein?",
        }[l]
      : say(l, key))
  );
}
export function stop(text: string) {
  return /^(?:please\s+)?stop(?:$|[.! ,]*(?:please|now|all|messag|text|contact|sending|calling|bhejna|sms|notifications)|[.! ]*$)|\b(?:unsubscribe|opt[ -]?out|do not contact|don['’]?t message|no more messages|message[s]? (?:mat bhej|band karo))|संदेश बंद|मैसेज मत|செய்தி அனுப்ப வேண்டாம்/i.test(
    text.trim(),
  );
}
export function details(a: Action, l: Lang) {
  switch (a.kind) {
    case "address":
      return [say(l, "change"), a.line1, a.landmark, a.city, a.pincode].join(
        ", ",
      );
    case "reattempt":
      return [say(l, "reattempt"), a.date, say(l, a.slot)].join(" · ");
    case "payment-mode":
      return say(l, "prepaid");
    case "rto":
      return say(l, "rto");
    case "opt-out":
      return "";
  }
}
export type Decision = {
  context: Context;
  text: string;
  outcome: string;
  execute?: Action;
  closed?: boolean;
};
type Options = {
  policy?: Policy;
  assist?: (text: string) => Promise<string | undefined>;
  offline?: boolean;
  selectedLanguage?: Lang;
};
export async function decide(
  f: Failure,
  prior: Context,
  raw: string,
  check: (pin: string) => Promise<boolean>,
  now = Date.now(),
  options: Options = {},
): Promise<Decision> {
  const rules = options.policy ?? defaults();
  const l = options.selectedLanguage ?? language(raw, prior.lang);
  const handoff: Decision = {
    context: { lang: l },
    outcome: "ops",
    closed: true,
    text: say(l, "ops"),
  };
  if (!stop(raw) && !rules.languages.includes(l)) return handoff;
  const result = await propose(f, prior, raw, check, now, options, rules);
  const action =
    result.execute?.kind ??
    result.context.pending?.kind ??
    (result.outcome === "slot"
      ? "reattempt"
      : ["address", "invalid_pin"].includes(result.outcome)
        ? "address"
        : undefined);
  if (action && action !== "opt-out" && !rules.actions.includes(action))
    return handoff;
  const misses = ["redirect", "clarify"].includes(result.outcome)
    ? (prior.misses ?? 0) + 1
    : 0;
  if (misses >= rules.misses) return handoff;
  result.context = { ...result.context, misses, minutes: rules.minutes };
  return result;
}
async function propose(
  f: Failure,
  prior: Context,
  raw: string,
  check: (pin: string) => Promise<boolean>,
  now: number,
  options: Options,
  rules: Policy,
): Promise<Decision> {
  const text = raw.trim(),
    l = options.selectedLanguage ?? language(text, prior.lang);
  const c = { ...prior, lang: l };
  delete c.pending;
  const reply = (outcome: string, message: string): Decision => ({
    context: c,
    text: message,
    outcome,
  });
  function confirm(a: Action) {
    c.pending = a;
    return reply("confirmation", details(a, l) + " — " + say(l, "confirm"));
  }
  if (stop(text))
    return {
      ...reply("opt_out", ""),
      execute: { kind: "opt-out" },
      closed: true,
    };
  if (
    /idiot|stupid|useless|fuck|go to hell|pagal|bakwaas|bekaar|bewakoof|बेवकूफ|बेकार|பயனற்ற|முட்டாள்/i.test(
      text,
    )
  )
    return { ...reply("close_politely", say(l, "close")), closed: true };
  if (
    /refund|discount|free (delivery|shipping)|cashback|छूट|रिफंड|मुफ्त|தள்ளுபடி|பணம் திரும்ப/i.test(
      text,
    )
  )
    return reply("no_promise", say(l, "noPromise"));
  if (
    /\b(human|operator|talk to (?:an? )?agent|talk to team|team se baat)\b|इंसान|टीम से बात|உதவி|மனிதர்/i.test(
      text,
    )
  )
    return { ...reply("ops", say(l, "handoff")), closed: true };
  if (
    prior.pending &&
    /^(?:yes|yep|ok(?:ay)?|confirm(?:ed)?|correct|sure|go ahead|haan?|ji|sahi hai|हाँ|हां|जी|ஆம்|சரி)(?:[ ,]+(?:please|correct|confirm|do it|ji|sahi hai|सही है|पक्का कर दीजिए|உறுதிப்படுத்துங்கள்|சரி))?[.!। ]*$/i.test(
      text,
    )
  ) {
    const a = prior.pending;
    if (a.kind === "reattempt" && !allowed(a.date, now))
      return reply("slot", say(l, "slot"));
    return { ...reply(a.kind, ""), execute: a, closed: true };
  }
  if (/^(no|nope|nahin?|नहीं|இல்லை)[.! ]*$/i.test(text))
    return {
      context: { lang: l },
      outcome: "reset",
      text: greeting(f, l, rules),
    };
  if (
    /\b(cricket|match|score|weather|movie|recommend|joke|football|batao)\b|मैच|मौसम|மேட்ச்|வானிலை/i.test(
      text,
    )
  )
    return reply("redirect", say(l, "redirect") + " " + greeting(f, l, rules));
  if (
    /don['’]?t (?:cancel|return)|do not (?:cancel|return)|cancel mat|no online|not online|don['’]?t want to pay/i.test(
      text,
    )
  )
    return reply("clarify", say(l, "redirect") + " " + greeting(f, l, rules));
  const form = text.match(
    /^(.{1,180}), landmark (.{1,100}), PIN ([1-9]\d{5})$/,
  );
  if (form && /\d/.test(form[1]!) && form[2]!.trim()) {
    const line1 = form[1]!.trim(),
      landmark = form[2]!.trim(),
      pincode = form[3]!;
    Object.assign(c, { line1, landmark, collect: true });
    if (!matchesPilotCity(f.address.city, pincode) || !(await check(pincode))) {
      delete c.pin;
      return reply("invalid_pin", say(l, "pin"));
    }
    c.pin = pincode;
    return confirm({
      kind: "address",
      city: f.address.city,
      line1,
      landmark,
      pincode,
    });
  }
  const pay =
    /\b(upi|prepaid|online|pay now|payment link)\b|ऑनलाइन|ஆன்லைனில்/i.test(text);
  const slot = requestedSlot(text);
  const dateHint =
    slot !== undefined ||
    /tomorrow|today|morning|evening|afternoon|reschedule|\b(kal|parso|aaj|shaam|subah)\b|कल|परसों|நாளை|காலை|மாலை|\d{4}-\d{2}-\d{2}/i.test(
      text,
    );
  const refusal =
    /never ordered|did(?:n['’]?t| not) order|cancel|return|wapas|रद्द|वापस|ரத்து|திருப்பி/i.test(
      text,
    ) ||
    (slot === undefined && /வேண்டாம்/.test(text));
  const addressHint = /address|landmark|pincode|\bpin\b|पता|முகவரி/i.test(text);
  if (
    Number(pay) + Number(dateHint) + Number(refusal) + Number(addressHint) >
      1 &&
    (pay || refusal)
  )
    return { ...reply("ops", say(l, "handoff")), closed: true };
  if (slot === null) {
    delete c.slot;
    delete c.day;
    return reply("slot", say(l, "slot"));
  }
  let intent = options.offline ? classify(text) : await interpret(text);
  if (
    intent === "unknown" &&
    !pay &&
    !dateHint &&
    !refusal &&
    !addressHint &&
    !c.collect &&
    !/[\d@]|https?:|near|street|road|flat|house|building|landmark|name|phone|mobile|नंबर|எண்/iu.test(
      text,
    )
  ) {
    intent = (await options.assist?.(text)) ?? intent;
    if (intent === "multiple")
      return { ...reply("ops", say(l, "handoff")), closed: true };
  }

  if (
    slot === undefined &&
    (/never ordered|did(?:n['’]?t| not) order|don['’]?t want|cancel|return (it|this|my|to)|^return$|^rto$|wapas|nahi chahiye|नहीं चाहिए|रद्द|वापस|ரத்து|வேண்டாம்|திருப்பி/i.test(
      text,
    ) ||
      intent === "return")
  )
    return confirm({ kind: "rto", reason: "Customer confirmed refusal" });
  if (
    /\b(upi|prepaid|online|pay now|payment link)\b|ऑनलाइन|ஆன்லைனில்/i.test(
      text,
    ) ||
    intent === "pay"
  )
    return confirm({ kind: "payment-mode", mode: "prepaid" });
  const date = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  const offset = /day after tomorrow|parso|परसों|மறுநாள்/i.test(text)
    ? 2
    : /tomorrow|\bkal\b|कल|நாளை/i.test(text)
      ? 1
      : /today|aaj|आज|இன்று/i.test(text)
        ? 0
        : /in (3|three) days/i.test(text)
          ? 3
          : undefined;
  if (
    date ||
    offset !== undefined ||
    slot ||
    intent === "retry" ||
    /sunday|रविवार|ஞாயிறு/i.test(text)
  ) {
    if (date || offset !== undefined) c.day = date ?? istDay(offset, now);
    if (slot) c.slot = slot;
    if (/sunday|रविवार|ஞாயிறு/i.test(text) || !c.day || !allowed(c.day, now)) {
      delete c.day;
      return reply("slot", say(l, "slot"));
    }
    if (!c.slot) return reply("slot", say(l, "slot"));
    return confirm({ kind: "reattempt", date: c.day, slot: c.slot });
  }
  if (
    c.collect ||
    intent === "address" ||
    /address|landmark|pincode|\bpin\b|\d{5,}|पता|पिन|முகவரி|பின்கோடு|\b(?:flat|house|plot)\s*\d/i.test(
      text,
    )
  ) {
    c.collect = true;
    const pin = text.match(/\b\d{4,}\b/g)?.at(-1);
    if (pin) c.pin = pin;
    const landmark =
      text.match(
        /(?:\bnear(?:by)?|landmark|opposite|beside)\s*[:\-]?\s*([^,.;]+?)(?=,|\.|;|\s+(?:pin|\d{5})|$)/i,
      )?.[1] ??
      text.match(/(?:^|,)\s*([^,]+?)\s+(?:ke paas|के पास|அருகில்)/i)?.[1];
    if (landmark) c.landmark = landmark.trim();
    const line =
      text.split(
        /(?:^|,?\s+)(?:near\b|landmark|opposite|beside|pin(?:code)?\b|पिनकोड|பின்கோடு)/i,
      )[0] ?? "";
    const house = line.match(
      /(?:^|\s|:)((?:(?:flat|house|plot|unit|door|apt|building|no\.?)\s*(?:no\.?\s*)?|[A-Z]-)\d[\s\S]*|\d{1,3}[A-Za-z/-]*[, ]+\p{L}.*)/iu,
    )?.[1];
    if (house) {
      const clean = house
        .split(landmark ?? "\0")[0]
        ?.replace(/[, ]+$/, "")
        .trim();
      if (clean && clean.length <= 250) c.line1 = clean;
    }
    if (
      c.pin &&
      (!/^[1-9]\d{5}$/.test(c.pin) ||
        !matchesPilotCity(f.address.city, c.pin) ||
        !(await check(c.pin)))
    ) {
      delete c.pin;
      return reply("invalid_pin", say(l, "pin"));
    }
    if (!c.line1 || !c.landmark || !c.pin)
      return reply("address", say(l, "address"));
    return confirm({
      kind: "address",
      line1: c.line1,
      landmark: c.landmark,
      pincode: c.pin,
      city: f.address.city,
    });
  }
  return reply("redirect", say(l, "redirect") + " " + greeting(f, l, rules));
}
