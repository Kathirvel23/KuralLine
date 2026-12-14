import type {
  IndustryType,
  LanguageCode,
  TaskType,
  VoiceName,
} from '../types';

export const LANGUAGE_OPTIONS: Array<{
  code: LanguageCode;
  label: string;
  nativeLabel: string;
}> = [
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { code: 'ta-en', label: 'Tanglish', nativeLabel: 'தமிழ் + English' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളம்' },
  { code: 'en-IN', label: 'Indian English', nativeLabel: 'English (IN)' },
];

export const INDUSTRY_OPTIONS: Array<{
  value: IndustryType;
  label: string;
  defaultTask: TaskType;
}> = [
  { value: 'supermarket', label: 'Supermarket & Grocery', defaultTask: 'order' },
  { value: 'restaurant', label: 'Restaurant & Takeaway', defaultTask: 'order' },
  { value: 'hospital', label: 'Hospital & Clinic', defaultTask: 'appointment' },
  { value: 'automobile', label: 'Automobile Service Centre', defaultTask: 'service_booking' },
  { value: 'realestate', label: 'Real Estate Agency', defaultTask: 'enquiry' },
  { value: 'general', label: 'Customer Support Desk', defaultTask: 'enquiry' },
];

export const VOICE_OPTIONS: Array<{
  value: VoiceName;
  label: string;
  tone: string;
}> = [
  { value: 'Kore', label: 'Kore', tone: 'Warm, clear female voice' },
  { value: 'Zephyr', label: 'Zephyr', tone: 'Polite, expressive female voice' },
  { value: 'Puck', label: 'Puck', tone: 'Friendly, energetic male voice' },
  { value: 'Charon', label: 'Charon', tone: 'Calm, authoritative male voice' },
  { value: 'Fenrir', label: 'Fenrir', tone: 'Deep, reassuring male voice' },
];

export const TASK_LABELS: Record<TaskType, string> = {
  order: 'Order Collection',
  appointment: 'Appointment Booking',
  service_booking: 'Service Slot Booking',
  enquiry: 'Customer Enquiry',
};

export interface StarterAgentTemplate {
  businessName: string;
  industry: IndustryType;
  phoneNumber: string;
  primaryLanguage: LanguageCode;
  voiceName: VoiceName;
  greetingText: string;
  instructions: string;
  catalogText: string;
  taskType: TaskType;
  sampleCallerPhrases: Array<{ label: string; text: string }>;
}

export const STARTER_TEMPLATES: StarterAgentTemplate[] = [
  {
    businessName: 'Annapoorna Super Market',
    industry: 'supermarket',
    phoneNumber: '+91 44 4812 9041',
    primaryLanguage: 'ta-IN',
    voiceName: 'Kore',
    greetingText: 'வணக்கம் அண்ணா! அன்னபூர்ணா சூப்பர் மார்க்கெட் பேசுறேன். உங்களுக்கு என்ன வேண்டும்?',
    instructions:
      'Speak in warm, everyday spoken Tamil (addressing callers respectfully as அண்ணா/அக்கா). When a customer asks for rice or groceries, always clarify the variety/brand and quantity, ask if they want anything else, collect their name and delivery street/landmark, and read back the complete order with estimated total before confirming. Same-day home delivery within 45 minutes in Adyar, Velachery, and Thiruvanmiyur. Store open 7 AM to 10 PM.',
    catalogText:
      'Ponni Raw Rice (பொன்னி பச்சரிசி) - ₹68/kg\nPonni Boiled Rice (பொன்னி புழுங்கல் அரிசி) - ₹64/kg\nSona Masoori Rice (சோனா மசூரி) - ₹74/kg\nIdli Rice (இட்லி அரிசி) - ₹58/kg\nToor Dal (துவரம் பருப்பு) - ₹168/kg\nUrad Dal (உளுத்தம் பருப்பு) - ₹152/kg\nCold-Pressed Gingelly Oil (செக்கு நல்லெண்ணெய்) - ₹420/litre\nGroundnut Oil (கடலை எண்ணெய்) - ₹240/litre\nAavin Full Cream Milk (500ml) - ₹30/pack\nNattu Sakkarai (நாட்டு சர்க்கரை) - ₹95/kg',
    taskType: 'order',
    sampleCallerPhrases: [
      { label: '10 kg Rice', text: 'எனக்கு பத்து கிலோ அரிசி வேண்டும்.' },
      { label: 'Ponni Rice', text: 'பொன்னி புழுங்கல் அரிசி வேண்டும்.' },
      { label: 'Add Oil & Dal', text: 'அப்புறம் ஒரு லிட்டர் செக்கு நல்லெண்ணெய், ரெண்டு கிலோ துவரம் பருப்பு சேர்த்துக்கோங்க.' },
      { label: 'Confirm Delivery', text: 'என் பெயர் கார்த்திக். வேளச்சேரி 100 அடி சாலை, பிளாக் பி, வீடு 14. இப்போவே அனுப்பி விடுங்க, உறுதி.' },
    ],
  },
  {
    businessName: 'Kaveri Family Clinic',
    industry: 'hospital',
    phoneNumber: '+91 422 4910 332',
    primaryLanguage: 'ta-IN',
    voiceName: 'Zephyr',
    greetingText: 'வணக்கம்! காவேரி ஃபேமிலி கிளினிக் பேசுறேன். டாக்டர் அப்பாயிண்ட்மெண்ட் புக் பண்ணனுமா?',
    instructions:
      'Speak calmly and empathetically in Tamil or Tanglish. Ask for patient name, symptoms or preferred specialist, preferred date and morning/evening slot, and confirm the appointment clearly. Remind patients to arrive 10 minutes early. Do not give medical prescriptions over the phone.',
    catalogText:
      'Dr. Meenakshi Sundaram (General Medicine) — 9:00 AM to 1:00 PM & 5:00 PM to 8:30 PM | Consultation ₹400\nDr. Aravind Raj (Pediatrics) — 10:00 AM to 2:00 PM & 6:00 PM to 8:30 PM | Consultation ₹500\nDr. Priya Karthikeyan (Dental Care) — 10:00 AM to 7:00 PM | Consultation ₹350\nMaster Health Checkup Blood Panel — ₹1,450 (Fasting morning slots 7:00 AM - 10:00 AM)',
    taskType: 'appointment',
    sampleCallerPhrases: [
      { label: 'Book Fever Visit', text: 'என் பையனுக்கு ரெண்டு நாளா காய்ச்சல். இன்னைக்கு சாயங்காலம் குழந்தை டாக்டர் அப்பாயிண்ட்மெண்ட் கிடைக்குமா?' },
      { label: 'Choose 6:30 PM', text: 'ஆறு முப்பது மணி ஸ்லாட் போடுங்க. பையன் பெயர் கவின், வயசு ஆறு.' },
      { label: 'Confirm Slot', text: 'சரி மேடம், ஆறு இருபதுக்கே வந்துடுறோம். புக் பண்ணிடுங்க.' },
    ],
  },
  {
    businessName: 'Madurai Muniyandi Mess',
    industry: 'restaurant',
    phoneNumber: '+91 452 4018 712',
    primaryLanguage: 'ta-IN',
    voiceName: 'Puck',
    greetingText: 'வணக்கம் சார்! மதுரை முனியாண்டி மெஸ் பேசுறேன். பார்சல் ஆர்டரா இல்ல டேபிள் புக்கிங்கா?',
    instructions:
      'Be energetic and hospitable in authentic Madurai Tamil. Collect food items, quantity, spice preference, and whether it is takeaway pickup or doorstep delivery. Confirm total bill and pickup/delivery time (25 mins average).',
    catalogText:
      'Mutton Biryani (மட்டன் பிரியாணி) - ₹320\nChicken Kari Dosa (சிக்கன் கறி தோசை) - ₹210\nBun Parotta Set (2 pcs + Salna) - ₹90\nNattu Kozhi Pepper Fry (நாட்டுக்கோழி மிளகு வறுவல்) - ₹260\nVeg Meals Parcel (சைவ சாப்பாடு) - ₹140\nJigarthanda Special (ஜிகர்தண்டா) - ₹110',
    taskType: 'order',
    sampleCallerPhrases: [
      { label: 'Order Biryani', text: 'ரெண்டு மட்டன் பிரியாணி, நாலு பன் பரோட்டா பார்சல் வேணும் அண்ணா.' },
      { label: 'Add Jigarthanda', text: 'கூடவே ரெண்டு ஸ்பெஷல் ஜிகர்தண்டா போடுங்க. காரம் மீடியமா இருக்கட்டும்.' },
      { label: 'Pickup Confirm', text: 'என் பெயர் செந்தில், இருபது நிமிஷத்துல நானே கடைக்கு வந்து வாங்கிக்கிறேன்.' },
    ],
  },
  {
    businessName: 'Chola Motors Service Hub',
    industry: 'automobile',
    phoneNumber: '+91 44 4620 8814',
    primaryLanguage: 'ta-en',
    voiceName: 'Charon',
    greetingText: 'வணக்கம் சார்! Chola Motors Service Hub பேசுறேன். Car service booking-ஆ இல்ல breakdown support-ஆ?',
    instructions:
      'Speak naturally in crisp Tamil-English (Tanglish) suited for urban Chennai drivers. Collect vehicle model, registration number, service type (periodic service, AC check, brake inspection, water wash), whether they need doorstep pickup/drop, preferred date/time, and customer name.',
    catalogText:
      'Periodic Full Service (Oil + Filter + 40-pt Inspection) — ₹4,499\nAC Cooling & Gas Top-Up — ₹1,850\nBrake Pad Replacement & Wheel Alignment — ₹2,600\nFoam Wash + Interior Deep Clean — ₹899\nFree Doorstep Pickup & Drop within 10 km (Slots: 9:00 AM, 11:00 AM, 2:00 PM)',
    taskType: 'service_booking',
    sampleCallerPhrases: [
      { label: 'Book Periodic Service', text: 'என்னோட Hyundai Creta car-க்கு periodic service book பண்ணனும்.' },
      { label: 'Pickup Slot', text: 'நாளைக்கு காலை 9 மணிக்கு Guindy-ல இருந்து pickup பண்ணிக்க முடியுமா? TN 09 CX 4412.' },
      { label: 'Confirm Booking', text: 'பெயர் விக்னேஷ். AC cooling-உம் கொஞ்சம் check பண்ணிடுங்க. Confirm பண்ணிடுங்க.' },
    ],
  },
  {
    businessName: 'Dakshin Homes Realty',
    industry: 'realestate',
    phoneNumber: '+91 80 4719 2210',
    primaryLanguage: 'hi-IN',
    voiceName: 'Fenrir',
    greetingText: 'नमस्ते! दक्षिण होम्स रियल्टी में आपका स्वागत है। आप किस लोकेशन में फ्लैट या विला देख रहे हैं?',
    instructions:
      'Speak warmly in conversational Hindi (or switch seamlessly to Tamil/English/Kannada if caller prefers). Understand budget, preferred BHK configuration, locality, move-in timeline, and schedule a weekend site visit with our senior advisor.',
    catalogText:
      'Dakshin Palms — 2 BHK (1180 sq.ft) Sarjapur Road — ₹86 Lakhs | Ready to Move\nDakshin Palms — 3 BHK (1620 sq.ft) Sarjapur Road — ₹1.24 Cr | Ready to Move\nGreenview Villas — 4 BHK Independent Villa, Whitefield — ₹2.45 Cr | Possession Dec 2026\nSite Visits: Daily 10:00 AM to 6:30 PM with complimentary cab pickup',
    taskType: 'enquiry',
    sampleCallerPhrases: [
      { label: '3 BHK Inquiry', text: 'मुझे सरजापुर रोड में 3 BHK फ्लैट के बारे में जानकारी चाहिए।' },
      { label: 'Site Visit', text: 'मेरा बजट एक करोड़ तीस लाख तक है। क्या इस शनिवार सुबह 11 बजे साइट विजिट हो सकती है?' },
      { label: 'Confirm Visit', text: 'मेरा नाम राहुल शर्मा है। शनिवार 11 बजे कन्फर्म कर दीजिए।' },
    ],
  },
];

export function getSamplePhrasesForAgent(industry: IndustryType, language: LanguageCode): Array<{ label: string; text: string }> {
  const match = STARTER_TEMPLATES.find((t) => t.industry === industry);
  if (match && match.primaryLanguage === language) {
    return match.sampleCallerPhrases;
  }
  if (language === 'ta-IN' || language === 'ta-en') {
    return STARTER_TEMPLATES[0].sampleCallerPhrases;
  }
  if (language === 'hi-IN') {
    return [
      { label: 'Ask Availability', text: 'नमस्ते, मुझे आपके यहाँ से ऑर्डर बुक करना है।' },
      { label: 'Confirm Details', text: 'मेरा नाम अमित है, कृपया शाम 5 बजे तक कन्फर्म कर दीजिए।' },
    ];
  }
  return [
    { label: 'Start Request', text: 'Hello, I would like to place a request and check availability.' },
    { label: 'Confirm Details', text: 'My name is Karthik, please confirm this for today evening.' },
  ];
}
