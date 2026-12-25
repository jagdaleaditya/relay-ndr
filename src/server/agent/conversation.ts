import { schedule, type Adviser } from "./slots";
import { matchesPilotCity } from "./city";
import { say, language, retryText, type Lang } from "./copy";
import { classify } from "./classifier";
import { allowed } from "./calendar";
import type { Action } from "../tms/actions";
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
import { defaults } from "./defaults";
import type { Policy } from "./policy";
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
function normalize(text: string) {
  return text
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[०-९௦-௯]/g, (d) =>
      String(d.charCodeAt(0) - (d < "௦" ? 0x966 : 0xbe6)),
    )
    .trim();
}
export function stop(text: string) {
  text = normalize(text).replace(/[.!।,\s]+$/, "");
  if (
    /^(?:stop[।!.,\s]*|बस संदेश बंद करें|मैसेज बंद करो|संदेश मत भेजो|செய்திகளை நிறுத்தவும்|மெசேஜ் அனுப்ப வேண்டாம்|msg mat bhejo|mujhe message mat karo|messages? bandh karo|stop messaging me)$/i.test(
      text,
    )
  )
    return true;
  return /^(?:please\s+)?stop(?:$|[.! ,]*(?:please|now|all|messag|text|contact|sending|calling|bhejna|sms|notifications)|[.! ]*$)|\b(?:unsubscribe|opt[ -]?out|(?:do not|don['’]?t) (?:contact|message|text|send (?:me )?(?:any (?:more )?)?(?:messages|texts))|no more messages|message[s]? (?:mat bhej|band karo))|संदेश बंद|मैसेज मत|செய்தி அனுப்ப வேண்டாம்/i.test(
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
export type Options = {
  interpret?: (text: string) => Promise<string>;
  policy?: Policy;
  assist?: (text: string) => Promise<string | undefined>;
  advise?: Adviser;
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
  raw = normalize(raw);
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
    return reply(
      "confirmation",
      a.kind === "reattempt"
        ? retryText(l, a.date, a.slot)
        : details(a, l) + " — " + say(l, "confirm"),
    );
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
    /refund|डिस्काउंट|मुफ़्त|फ्री कर|இலவச|discount|free (delivery|shipping)|cashback|छूट|रिफंड|मुफ्त|தள்ளுபடி|பணம் திரும்ப/i.test(
      text,
    )
  )
    return reply("no_promise", say(l, "noPromise"));
  if (
    /\b(human|operator|(?:talk|speak) to (?:an? )?(?:agent|person|representative)|talk to team|team se baat)\b|इंसान|टीम से बात|ஆபரேட்டர்|ஊழியர்|குழுவிடம்|மனிதர|உதவி|customer care|support team|team kitta pesa|agent kitta pesa|agent se baat|insaan se baat/i.test(
      text,
    )
  )
    return { ...reply("ops", say(l, "handoff")), closed: true };
  if (
    prior.pending &&
    /^(?:yes|yep|ok(?:ay)?|confirm(?:ed)?|correct|sure|go ahead|haan?|han|ji haan|haan confirm karo|haan pakka|aama|aamam|seri|जी हाँ|ஆமாம்|sahi hai|हाँ|हां|जी|ஆம்|சரி)(?:[ ,]+(?:please|correct|confirm|do it|ji|sahi hai|सही है|पक्का कर दीजिए|உறுதிப்படுத்துங்கள்|சரி))?[.!। ]*$/i.test(
      text,
    )
  ) {
    const a = prior.pending;
    if (a.kind === "reattempt" && !allowed(a.date, now))
      return reply("slot", say(l, "slot"));
    return { ...reply(a.kind, ""), execute: a, closed: true };
  }
  if (/^(no|nope|nahin?|nhi|illa|illai|नहीं|नही|இல்லை)[.!। ]*$/i.test(text))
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
  const protectedOrder =
    /(?:don['’]?t|do not|never|no need to|not interested in)(?: want to)? (?:cancel|return)|(?:cancel|return|wapas) (?:mat|nahin?|nhi)(?: karna)?|(?:कैंसल|कैनसल|रद्द|वापस) (?:करना )?(?:मत|नहीं)(?: करना)?|(?:ரத்து|கேன்சல்) செய்ய(?: வேண்டாம்|ாதீர்கள்|க்கூடாது)|cancel (?:panna vendam|pannathinga)|திருப்பி அனுப்ப வேண்டாம்/gi;
  const timingText = text.replace(protectedOrder, " ");
  const protect = timingText !== text;
  // Declining a payment method does not imply refusing the shipment.
  const declinedPayment =
    /(?:don['’]?t|do not|won['’]?t|no|not|never) (?:want (?:to |a )?|switch to |send (?:a |me )?)?(?:pay\b|online|upi|prepaid|payment link)|(?:online|upi|prepaid|payment link) (?:pay |payment |karna )?(?:nahi[n]?|nhi|mat|vendam|venam)|(?:ऑनलाइन|यूपीआई|प्रीपेड|पेमेंट लिंक) (?:पेमेंट |भुगतान |करना )?(?:नहीं|मत)|(?:ஆன்லைனில்|ஆன்லைன்|யுபிஐ|முன்பணம்)(?: பணம்)?(?: செலுத்த| கட்ட)? வேண்டாம்/i;
  if (declinedPayment.test(text))
    return reply("clarify", say(l, "declinedPayment"));
  async function pinError(pin: string) {
    if (!/^[1-9]\d{5}$/.test(pin)) return say(l, "pinFormat");
    if (!matchesPilotCity(f.address.city, pin)) return say(l, "pinCity");
    if (!(await check(pin))) return say(l, "pinArea");
  }
  const form = text.match(
    /^(.{1,180}), landmark (.{1,100}), PIN ([1-9]\d{5})$/,
  );
  if (form && /\d/.test(form[1]!) && form[2]!.trim()) {
    const line1 = form[1]!.trim(),
      landmark = form[2]!.trim(),
      pincode = form[3]!;
    Object.assign(c, { line1, landmark, collect: true });
    const problem = await pinError(pincode);
    if (problem) {
      delete c.pin;
      return reply("invalid_pin", problem);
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
  const addressHint =
    /address|landmark|pincode|\bpin\b|पता|पिनकोड|முகவரி|அஞ்சல் குறியீடு|பின்கோடு/i.test(
      text,
    );
  const refusal =
    /never ordered|did(?:n['’]?t| not) order|cancel|return (?:it|this|my|to)|^return$|wapas|रद्द|कैंसल|वापस|ரத்து|திருப்பி|ऑर्डर किया ही नहीं|ஆர்டர் செய்யவில்லை/i.test(
      timingText,
    );
  if (
    refusal &&
    /[?？]|\b(?:what if|can i|agar|if|kya)\b|क्या|अगर|என்ன|முடியுமா/i.test(text)
  )
    return reply("clarify", say(l, "redirect") + " " + greeting(f, l, rules));
  const plan = await schedule(
    timingText,
    c,
    now,
    pay || refusal || addressHint || options.offline
      ? undefined
      : options.advise,
  );
  const dateHint =
    !!plan || /reschedule|sunday|रविवार|ஞாயிறு/i.test(timingText);
  if (protect && !plan) return reply("clarify", say(l, "slot"));
  if (
    Number(pay) + Number(dateHint) + Number(refusal) + Number(addressHint) >
      1 &&
    (pay || refusal || addressHint)
  )
    return { ...reply("ops", say(l, "handoff")), closed: true };
  // A delivery question may retain a valid proposal, but it never grants consent.
  if (
    /(?:अगर|यदि).*(?:घर पर नहीं|घर पे नहीं|नहीं मिल|उपलब्ध नहीं).*क्या|(?:what if|what happens if).*(?:not|away|miss|n['’]?t|nobody)|agar.*(?:nahi|nhi|nahin|miss).*kya|(?:வீட்டில்|வீட்ல|வீட்டில).*?(?:இல்லா|இல்லை|முடியா).*என்ன|veetla.*illa.*enna/i.test(
      text,
    )
  ) {
    const explanation = say(l, "absent");
    const proposal = prior.pending;
    if (
      proposal?.kind === "reattempt" &&
      allowed(proposal.date, now) &&
      !dateHint &&
      !pay &&
      !refusal &&
      !addressHint &&
      !/रुको|रुकिए|बदल|रद्द|change|wait|ruko|badal|மாற்ற|வேண்டாம்|நிறுத்த/i.test(text)
    ) {
      const d = confirm(proposal);
      return { ...d, text: explanation + " " + d.text };
    }
    delete c.day;
    delete c.slot;
    return reply("slot", explanation + " " + say(l, "slot"));
  }
  if (plan) {
    if (plan.ambiguous) {
      delete c.slot;
      delete c.day;
      if (plan.date && allowed(plan.date, now)) c.day = plan.date;
      else if (
        plan.reason === "choice" &&
        !plan.date &&
        prior.day &&
        allowed(prior.day, now) &&
        plan.excluded?.length
      )
        c.day = prior.day;
      return reply(
        "slot",
        say(
          l,
          plan.reason === "conditional"
            ? "condition"
            : plan.reason === "precision"
              ? "precision"
              : c.day
                ? "chooseTime"
                : "slot",
        ),
      );
    }
    if (plan.date) {
      if (!allowed(plan.date, now)) {
        delete c.day;
        delete c.slot;
        return reply("slot", say(l, "chooseDay"));
      }
      if (c.day && plan.date !== c.day) delete c.slot;
      c.day = plan.date;
    }
    if (plan.slot) c.slot = plan.slot;
    if (!c.day || !allowed(c.day, now)) {
      delete c.day;
      return reply("slot", say(l, "chooseDay"));
    }
    if (!c.slot) return reply("slot", say(l, "chooseTime"));
    return confirm({ kind: "reattempt", date: c.day, slot: c.slot });
  }
  if (
    prior.pending?.kind === "reattempt" &&
    /^(?:yes|haan|हाँ|ஆம்|जी|ok|aama)[, ]+(?:but|lekin|लेकिन|ஆனா|agar|if)|^(?:wait|ruko|रुको|பொறு)|(?:change|different|badal|बदल|மாற்ற).*(?:slot|time|समय|நேரம்)/i.test(
      text,
    )
  ) {
    delete c.slot;
    delete c.day;
    return reply("slot", say(l, "slot"));
  }
  let intent =
    options.offline || !options.interpret
      ? classify(text)
      : await options.interpret(text);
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
    !protect &&
    (refusal ||
      /never ordered|did(?:n['’]?t| not) order|don['’]?t want|cancel|return (it|this|my|to)|^return$|^rto$|wapas|nahi chahiye|नहीं चाहिए|रद्द|वापस|ரத்து|வேண்டாம்|திருப்பி/i.test(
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
  if (intent === "retry" || dateHint) {
    delete c.slot;
    delete c.day;
    return reply("slot", say(l, "slot"));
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
        /(?:\bnear(?:by)?|landmark|opposite|beside|लैंडमार्क|அடையாளம்)\s*[:\-]?\s*([^,.;]+?)(?=,|\.|;|\s+(?:pin|\d{5})|$)/i,
      )?.[1] ??
      text.match(
        /(?:^|,)\s*([^,]+?)\s+(?:ke paas|के पास|के सामने|அருகில்|பக்கத்தில்)/i,
      )?.[1];
    if (landmark) c.landmark = landmark.trim();
    const line =
      text.split(
        /(?:^|,?\s+)(?:near\b|landmark|opposite|beside|pin(?:code)?\b|पिनकोड|பின்கோடு)/i,
      )[0] ?? "";
    const house = line.match(
      /(?:^|\s|:)((?:(?:flat|house|plot|मकान|फ्लैट|घर|வீடு|வீட்டு எண்|unit|door|apt|building|no\.?)\s*(?:no\.?\s*)?|[A-Z]-)\d[\s\S]*|\d{1,3}[A-Za-z/-]*[, ]+\p{L}.*)/iu,
    )?.[1];
    if (house) {
      const clean = house
        .split(landmark ?? "\0")[0]
        ?.replace(/[, ]+$/, "")
        .trim();
      if (clean && clean.length <= 250) c.line1 = clean;
    }
    const problem = c.pin ? await pinError(c.pin) : undefined;
    if (problem) {
      delete c.pin;
      return reply("invalid_pin", problem);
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
