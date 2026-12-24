import type { Lang } from "../../server/agent/copy";
export const names: Record<Lang, string> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "हिन्दी",
  ta: "தமிழ்",
};
const copy = {
  support: [
    "Delivery support",
    "Delivery support",
    "डिलीवरी सहायता",
    "விநியோக உதவி",
  ],
  desk: ["Delivery team", "Delivery team", "डिलीवरी टीम", "விநியோகக் குழு"],
  bot: [
    "Delivery assistant",
    "Delivery assistant",
    "डिलीवरी सहायक",
    "விநியோக உதவியாளர்",
  ],
  shipment: ["Your shipment", "Aapka parcel", "आपका पार्सल", "உங்கள் பார்சல்"],
  waiting: [
    "Delivery attempted",
    "Delivery ki koshish hui",
    "डिलीवरी की कोशिश हुई",
    "விநியோக முயற்சி",
  ],
  review: [
    "Review your request",
    "Request check karein",
    "अनुरोध जाँचें",
    "கோரிக்கையைச் சரிபார்க்கவும்",
  ],
  confirm: ["Confirm", "Pakka karein", "पुष्टि करें", "உறுதி செய்"],
  cancel: ["Go back", "Wapas", "वापस जाएँ", "பின்செல்"],
  privacy: [
    "Keep your OTP, bank PIN and card details private. Type STOP to opt out.",
    "OTP, bank PIN aur card details share na karein. Messages rokne ke liye STOP likhein.",
    "OTP, बैंक पिन और कार्ड की जानकारी साझा न करें। संदेश रोकने के लिए STOP लिखें।",
    "OTP, வங்கி PIN, அட்டை விவரங்களைப் பகிர வேண்டாம். செய்திகளை நிறுத்த STOP என அனுப்பவும்.",
  ],
  safety: ["Stay safe", "Surakshit rahein", "सुरक्षित रहें", "பாதுகாப்பு"],
  resolved: [
    "Request confirmed",
    "Request confirm ho gayi",
    "अनुरोध की पुष्टि हुई",
    "கோரிக்கை உறுதியானது",
  ],
  executing: [
    "Verifying your request…",
    "Request check ho rahi hai…",
    "अनुरोध जाँच रहे हैं…",
    "சரிபார்க்கிறோம்…",
  ],
  closed: ["Chat closed", "Chat band hai", "चैट बंद है", "உரையாடல் முடிந்தது"],
  opt_out: [
    "You opted out of messages",
    "Messages band hain",
    "संदेश बंद हैं",
    "செய்திகள் நிறுத்தப்பட்டன",
  ],
  ops: [
    "Sent to the delivery team",
    "Team ko bheja gaya",
    "टीम को भेजा गया",
    "குழுவுக்கு அனுப்பப்பட்டது",
  ],
  manual: ["Team support", "Team se baat", "टीम से बात", "குழு உதவி"],
  sending: ["Sending…", "Bhej rahe hain…", "भेज रहे हैं…", "அனுப்புகிறோம்…"],
  reconnect: [
    "Reconnecting…",
    "Phir connect kar rahe hain…",
    "फिर जुड़ रहे हैं…",
    "மீண்டும் இணைக்கிறோம்…",
  ],
  actions: [
    "How can we help?",
    "Kaise madad karein?",
    "हम कैसे मदद करें?",
    "எப்படி உதவலாம்?",
  ],
  preview: [
    "Review details",
    "Details dekhein",
    "विवरण देखें",
    "விவரங்களைப் பார்க்கவும்",
  ],
  addressHelp: [
    "Include a house number and a six-digit postal code.",
    "House number aur 6 digit PIN daalein.",
    "मकान नंबर और 6 अंकों का पिनकोड दें।",
    "வீட்டு எண், 6 இலக்க அஞ்சல் குறியீடு தேவை.",
  ],
  slotHelp: [
    "Choose a day and time of day. No Sunday deliveries.",
    "Din aur samay chunein. Sunday ko delivery nahi.",
    "दिन और समय चुनें। रविवार को डिलीवरी नहीं होती।",
    "தேதியும் நேரமும் தேர்வு செய்யவும். ஞாயிறு விநியோகம் இல்லை.",
  ],
  close: ["Close", "Band karein", "बंद करें", "மூடு"],
  failed: [
    "Check the latest messages before trying again.",
    "Dobara bhejne se pehle latest message check karein.",
    "दोबारा भेजने से पहले आखिरी संदेश देखें।",
    "மீண்டும் அனுப்பும் முன் கடைசி செய்தியைப் பாருங்கள்.",
  ],
} as const;
export function words(l: Lang) {
  const index = ({ en: 0, hinglish: 1, hi: 2, ta: 3 } as const)[l];
  return (key: keyof typeof copy) => copy[key][index];
}
