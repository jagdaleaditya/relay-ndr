// SPDX-License-Identifier: MIT
// Free local character n-gram nearest-neighbor model. No customer corpus or external calls.
const training = {
  pay: [
    "online payment",
    "upi se paise",
    "pay digitally",
    "card payment",
    "prepay instead",
    "ऑनलाइन भुगतान",
    "ஆன்லைனில் செலுத்த",
  ],
  retry: [
    "try delivery again",
    "come back later",
    "reschedule shipment",
    "another delivery time",
    "phir se bhejo",
    "दोबारा भेजें",
    "மீண்டும் அனுப்பவும்",
  ],
  address: [
    "change my location",
    "update shipping address",
    "wrong postal code",
    "pata badalna",
    "पता बदलना",
    "முகவரி மாற்றம்",
  ],
  return: [
    "return to sender",
    "cancel my parcel",
    "did not order",
    "sent by mistake",
    "wapas bhej do",
    "नहीं चाहिए",
    "வேண்டாம்",
  ],
};
function vector(s: string) {
  const t =
    " " +
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{M} ]/gu, " ")
      .replace(/ +/g, " ")
      .trim() +
    " ";
  const v = new Set<string>();
  for (let i = 0; i < t.length - 2; i++) v.add(t.slice(i, i + 3));
  return v;
}
const samples = Object.entries(training).flatMap(([intent, texts]) =>
  texts.map((text) => ({ intent, v: vector(text) })),
);
export function classify(text: string) {
  const v = vector(text);
  let best = 0.47,
    label = "unknown";
  for (const sample of samples) {
    let hits = 0;
    for (const g of sample.v) if (v.has(g)) hits++;
    const score = hits / Math.sqrt(v.size * sample.v.size);
    if (score > best) {
      best = score;
      label = sample.intent;
    }
  }
  return label;
}

// Optional on-device Qwen. Only allowlisted logistics vocabulary goes to the local runtime.
const vocabulary = new Set(
  "unavailable instead move shift another postpone drop later different time away out not after lunch send again need digital cashless refuse refused reject back sender ordered did mistake update modify correct wrong route deliver doorstep bhejo bhejna phir dobara baad dopahar subah nahi kar dunga aur nahi bhejna mujhe abhi nahi chahiye नहीं चाहिए भेजें दोबारा शाम सुबह बदलें रद्द दोपहर परसों फिर மீண்டும் அனுப்பவும் மாலை காலை வேண்டும் வேண்டாம் மாற்றம் ரத்து செலுத்த change address street location house gate building delivery resend send bring deliver receive later early new slot today tomorrow morning evening afternoon home cash money online pay link payment card digital upi prepaid want cancel return parcel order try again reschedule retry can please do not no never yes kal parso aaj shaam ghar pata galat wapas chahiye nahi bhej do paise paisa dena lena ऑनलाइन भुगतान पता बदलना डिलीवरी वापस पैसा कल நாளை முகவரி பணம் ஆன்லைனில் விநியோகம்".split(
    " ",
  ),
);
export function safeWords(text: string) {
  return text
    .normalize("NFKC")
    .replace(
      /(?:https?:\/\/|www\.)\S+|\S+@\S+|\S*\p{N}\S*|\b(?:bearer|password|otp|token|secret)\b\s*[:=]?\s*\S+/giu,
      " ",
    )
    .toLowerCase()
    .split(/[^\p{L}\p{M}]+/u)
    .filter((word) => vocabulary.has(word))
    .slice(0, 32)
    .join(" ");
}
export async function interpret(text: string) {
  const local = classify(text);
  const words = safeWords(text);
  if (process.env.USE_OLLAMA !== "true" || !words || local !== "unknown")
    return local;
  try {
    const r = await fetch("http://127.0.0.1:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      body: JSON.stringify({
        model: "qwen2.5:0.5b",
        stream: false,
        options: { temperature: 0, num_predict: 20 },
        format: {
          type: "object",
          properties: {
            intent: {
              type: "string",
              enum: ["pay", "retry", "address", "return", "unknown"],
            },
          },
          required: ["intent"],
        },
        prompt:
          "Classify a delivery request. pay means paying digitally, retry means redelivery, address means editing location, return means explicit refusal. Otherwise unknown. Keywords: " +
          words,
      }),
    });
    if (!r.ok) return local;
    const label = JSON.parse((await r.json()).response).intent;
    return Object.hasOwn(training, label) ? String(label) : local;
  } catch {
    return local;
  }
}
