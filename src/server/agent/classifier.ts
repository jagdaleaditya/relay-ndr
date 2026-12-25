// SPDX-License-Identifier: MIT
// Free local character n-gram nearest-neighbor model. No customer corpus or external calls.
export const training = {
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
