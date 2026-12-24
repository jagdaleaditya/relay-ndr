export type Lang = "en" | "hinglish" | "hi" | "ta";
const lines = {
  missed: [
    "We missed you. When can we try again?",
    "Delivery miss ho gayi. Dobara kab aayein?",
    "डिलीवरी नहीं हो पाई। दोबारा कब आएँ?",
    "விநியோகம் முடியவில்லை. மீண்டும் எப்போது வரலாம்?",
  ],
  slot: [
    "Choose a date within 3 days and a slot (morning, afternoon or evening). No Sundays.",
    "Aaj se 3 din tak ka din aur subah, dopahar ya shaam batayein. Sunday nahi.",
    "आज से तीन दिन के अंदर दिन और सुबह, दोपहर या शाम चुनें। रविवार नहीं।",
    "இன்று முதல் மூன்று நாட்களுக்குள் தேதி மற்றும் காலை, மதியம் அல்லது மாலை சொல்லவும். ஞாயிறு இல்லை.",
  ],
  refused: [
    "Do you still want this parcel or should we return it?",
    "Parcel chahiye ya wapas bhejein?",
    "पार्सल चाहिए या वापस भेजें?",
    "பார்சல் வேண்டுமா அல்லது திருப்பி அனுப்பவா?",
  ],
  cash: [
    "Would you prefer online payment or another delivery time?",
    "Online pay karenge ya doosra delivery time chahiye?",
    "ऑनलाइन भुगतान करेंगे या दूसरा समय चाहिए?",
    "ஆன்லைனில் செலுத்த வேண்டுமா அல்லது வேறு நேரம் வேண்டுமா?",
  ],
  address: [
    "Please send the house number, full street address, nearby landmark and six-digit pincode.",
    "House number, poora address, paas ka landmark aur 6 digit PIN bhejein.",
    "मकान नंबर, पूरा पता, पास की पहचान और छह अंकों का पिनकोड भेजें।",
    "வீட்டு எண், முழு முகவரி, அருகிலுள்ள அடையாளம் மற்றும் ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்பவும்.",
  ],
  pin: [
    "That PIN is invalid or outside our delivery area. Please send another six-digit PIN.",
    "Yeh PIN valid ya serviceable nahi hai. Doosra 6 digit PIN bhejein.",
    "यह पिनकोड गलत है या सेवा क्षेत्र से बाहर है। दूसरा छह अंकों का पिन भेजें।",
    "இந்த அஞ்சல் குறியீடு தவறானது அல்லது சேவை இல்லை. வேறு ஆறு இலக்க குறியீட்டை அனுப்பவும்.",
  ],
  confirm: [
    "Please confirm (yes/no).",
    "Confirm karein (haan/nahin).",
    "पुष्टि करें (हाँ/नहीं)।",
    "உறுதி செய்யவும் (ஆம்/இல்லை).",
  ],
  reattempt: [
    "Retry delivery",
    "Dobara delivery",
    "दोबारा डिलीवरी",
    "மீண்டும் விநியோகம்",
  ],
  change: ["Update address", "Address badlein", "पता बदलें", "முகவரி மாற்றம்"],
  prepaid: [
    "Switch to prepaid and request a payment link?",
    "Prepaid karein aur payment link mangayein?",
    "प्रीपेड करें और भुगतान लिंक मँगाएँ?",
    "முன்பணம் செலுத்தும் இணைப்பைக் கோரவா?",
  ],
  rto: [
    "Return this parcel to the sender?",
    "Parcel wapas bhejein?",
    "पार्सल वापस भेजें?",
    "பார்சலை திருப்பி அனுப்பவா?",
  ],
  returned: [
    "Return to sender confirmed.",
    "Parcel ka return confirm ho gaya.",
    "पार्सल की वापसी की पुष्टि हो गई।",
    "பார்சலை திருப்பி அனுப்புவது உறுதி செய்யப்பட்டது.",
  ],
  done: [
    "Confirmed by the delivery system.",
    "Delivery system ne confirm kar diya.",
    "डिलीवरी सिस्टम ने पुष्टि कर दी।",
    "விநியோக அமைப்பு உறுதி செய்தது.",
  ],
  paid: [
    "Payment link requested. Payment is still pending.",
    "Payment link manga hai. Payment abhi pending hai.",
    "भुगतान लिंक माँगा गया है। भुगतान बाकी है।",
    "பணம் செலுத்த இணைப்பு கோரப்பட்டது. தொகை இன்னும் செலுத்தப்படவில்லை.",
  ],
  redirect: [
    "I can help with this delivery.",
    "Main delivery mein madad kar sakta hoon.",
    "मैं डिलीवरी में मदद कर सकता हूँ।",
    "விநியோகத்திற்கு உதவ முடியும்.",
  ],
  noPromise: [
    "I cannot offer a refund, discount or free delivery. Would you like another attempt or a return?",
    "Refund, discount ya free delivery nahi de sakte. Dobara delivery ya return?",
    "रिफंड, छूट या मुफ़्त डिलीवरी नहीं दे सकते। दोबारा भेजें या वापस करें?",
    "பணம் திரும்ப, தள்ளுபடி அல்லது இலவச விநியோகம் வழங்க முடியாது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?",
  ],
  close: [
    "I’ll close this chat. You can contact delivery support for help.",
    "Chat band kar raha hoon. Delivery support se madad le sakte hain.",
    "चैट बंद कर रहा हूँ। मदद के लिए डिलीवरी टीम से संपर्क करें।",
    "உரையாடலை முடிக்கிறேன். உதவிக்கு விநியோகக் குழுவை அணுகவும்.",
  ],
  handoff: [
    "I’ve passed this to the delivery team. You can leave a message here.",
    "Delivery team ko bata diya hai. Aap yahan message chhod sakte hain.",
    "डिलीवरी टीम को बता दिया है। आप यहाँ संदेश छोड़ सकते हैं।",
    "விநியோகக் குழுவுக்குத் தெரிவித்துள்ளேன். இங்கே செய்தி அனுப்பலாம்.",
  ],
  ops: [
    "I can’t verify this change. Our team will review it.",
    "Change confirm nahi hua. Team check karegi.",
    "बदलाव की पुष्टि नहीं हुई। टीम जाँच करेगी।",
    "மாற்றத்தை உறுதி செய்ய முடியவில்லை. எங்கள் குழு சரிபார்க்கும்.",
  ],
  reminder: [
    "One reminder about your parcel.",
    "Parcel ke liye ek reminder.",
    "पार्सल के लिए एक अनुस्मारक।",
    "பார்சல் குறித்த ஒரு நினைவூட்டல்.",
  ],
  morning: ["morning", "subah", "सुबह", "காலை"],
  afternoon: ["afternoon", "dopahar", "दोपहर", "மதியம்"],
  evening: ["evening", "shaam", "शाम", "மாலை"],
} as const;
export function say(l: Lang, key: keyof typeof lines) {
  return lines[key][({ en: 0, hinglish: 1, hi: 2, ta: 3 } as const)[l]];
}
export function language(text: string, prev: Lang = "en"): Lang {
  if (/[\u0b80-\u0bff]/u.test(text)) return "ta";
  if (/[\u0900-\u097f]/u.test(text)) return "hi";
  if (
    /\b(haan|han|kal|aaj|parso[n]?|nahi|nahin|hai|tha|karo|bhej\w*|chahiye|kya|bhai|sahi|lunga|mujhe|mera|karna|ji|subah|shaam|dopahar|wapas)\b/i.test(
      text,
    )
  )
    return "hinglish";
  return /\b(yes|no|please|tomorrow|the|can|i|my|send|today|you|return|evening|morning|afternoon|want|address|give)\b/i.test(
    text,
  )
    ? "en"
    : prev;
}
