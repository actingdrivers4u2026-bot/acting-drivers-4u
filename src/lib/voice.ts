// Which recorded message to try first when a driver starts a trip.
const CODE: Record<string, string> = { Tamil: "ta", Hindi: "hi", Malayalam: "ml", Telugu: "te", Kannada: "kn", English: "en" };

/** The app's language if the driver chose one other than English; else the local languages from registration; else English. */
export function voiceOrder(appLang: string, spoken: string[]): string[] {
  const local = spoken.map((x) => CODE[x]).filter((x): x is string => !!x && x !== "en");
  return [...new Set([...(appLang === "en" ? [] : [appLang]), ...local, "en"])];
}

/** The same message in writing, shown during the trip. It is there even when a language has no recording yet. */
export const SAFETY_TEXT: Record<string, string> = {
  ta: "வணக்கம்! உங்கள் பயணம் தொடங்குகிறது. வாடிக்கையாளரைப் புன்னகையுடன் வரவேற்று, சீட் பெல்ட் அணிந்து, நிதானமான வேகத்தில் ஓட்டுங்கள். ஓட்டும்போது மொபைல் பார்க்க வேண்டாம். உங்களை நம்பி ஒருவர் பயணிக்கிறார். பாதுகாப்பாகக் கொண்டு சேருங்கள். இனிய பயணம்!",
  hi: "नमस्ते! आपकी यात्रा शुरू हो रही है। कृपया सीट बेल्ट लगाइए, ध्यान से और धीरे गाड़ी चलाइए, और गाड़ी चलाते समय फ़ोन का इस्तेमाल मत कीजिए। ग्राहक के साथ विनम्र रहिए। आपकी यात्रा शुभ और सुरक्षित हो!",
  te: "నమస్కారం! మీ ప్రయాణం మొదలవుతోంది. సీట్ బెల్ట్ పెట్టుకుని, నిదానంగా, జాగ్రత్తగా నడపండి. నడిపేటప్పుడు ఫోన్ వాడకండి. కస్టమర్‌తో మర్యాదగా ఉండండి. మీ ప్రయాణం సంతోషంగా, సురక్షితంగా సాగాలి!",
  ml: "നമസ്കാരം! നിങ്ങളുടെ യാത്ര തുടങ്ങുകയാണ്. സീറ്റ് ബെൽറ്റ് ധരിച്ച്, സാവധാനത്തിലും ശ്രദ്ധയോടെയും വണ്ടി ഓടിക്കുക. ഓടിക്കുമ്പോൾ ഫോൺ ഉപയോഗിക്കരുത്. കസ്റ്റമറോട് മര്യാദയോടെ പെരുമാറുക. നിങ്ങളുടെ യാത്ര സന്തോഷകരവും സുരക്ഷിതവുമാകട്ടെ!",
  kn: "ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಪ್ರಯಾಣ ಶುರುವಾಗುತ್ತಿದೆ. ಸೀಟ್ ಬೆಲ್ಟ್ ಧರಿಸಿ, ನಿಧಾನವಾಗಿ ಮತ್ತು ಎಚ್ಚರಿಕೆಯಿಂದ ಚಾಲನೆ ಮಾಡಿ. ಚಾಲನೆ ಮಾಡುವಾಗ ಫೋನ್ ಬಳಸಬೇಡಿ. ಗ್ರಾಹಕರೊಂದಿಗೆ ಸೌಜನ್ಯದಿಂದ ಇರಿ. ನಿಮ್ಮ ಪ್ರಯಾಣ ಸುಖಕರ ಮತ್ತು ಸುರಕ್ಷಿತವಾಗಿರಲಿ!",
  en: "Hello! Your trip is starting. Greet your customer with a smile, wear your seat belt, and drive at a calm, steady speed. Please don't use your phone while driving. Someone is trusting you with their safety. Take them there safely. Have a great trip!",
};
