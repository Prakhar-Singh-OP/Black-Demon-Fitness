export interface PrivacyNoticeLangContent {
  code: string;
  label: string;
  nativeLabel: string;
  title: string;
  subtitleSuffix: string;
  sections: { heading: string; body: string }[];
  officerTitle: string;
  officerEmailLabel: string;
  officerPhoneLabel: string;
  officerFallbackEmail: string;
  translationNote?: string;
}

export function buildPrivacyNoticeLanguages(params: {
  gymName: string;
  retentionMonths: number;
  noticeHours: number;
  auditDays: number;
}): PrivacyNoticeLangContent[] {
  const { gymName, retentionMonths, noticeHours, auditDays } = params;

  return [
    {
      code: "en",
      label: "English",
      nativeLabel: "English",
      title: "Privacy Policy",
      subtitleSuffix: "DPDP Act 2023 & Rules 2025 (2027 Readiness)",
      officerTitle: "Grievance Officer / Contact",
      officerEmailLabel: "Email",
      officerPhoneLabel: "Phone",
      officerFallbackEmail: "Available at the gym reception desk (configure in Settings → DPDP Privacy).",
      sections: [
        {
          heading: "1. Personal Data We Collect & Specific Purposes",
          body: `As a Data Fiduciary under India's Digital Personal Data Protection (DPDP) Act, 2023 and DPDP Rules, 2025, ${gymName} collects only the data necessary for: membership enrollment and enquiries (name, phone, optional email, branch, plan), gym entry and safety (check-in timestamps, optional photo, emergency contact), billing and GST/tax receipts (amounts, method, invoice numbers), and optional feedback (4–5 star ratings route directly to Google without storing personal details; 1–3 star private feedback keeps contact fields optional).`,
        },
        {
          heading: "2. Consent, Easy Withdrawal & Consent Managers",
          body: `Public enquiry, join, and non-anonymous feedback forms record explicit consent with timestamp and notice version. Automated or bulk WhatsApp messages are sent only with opt-in consent. You may withdraw consent anytime by replying STOP / UNSUBSCRIBE on WhatsApp or toggling WhatsApp consent off inside Member Portal → Privacy & Data. You may also register or revoke an external DPDP-registered Consent Manager reference from your Member Portal.`,
        },
        {
          heading: "3. Children & Verifiable Parental Consent (Under 18)",
          body: `For members under 18 years of age, verifiable parent or lawful guardian consent is required via guardian email OTP verification (when SMTP is enabled) or confirmed in-person guardian ID verification at reception. We do not conduct behavioral tracking, profiling, or targeted advertising directed at children.`,
        },
        {
          heading: "4. Security Safeguards, 1-Year Audit Logs & Processors",
          body: `Passwords are stored as salted scrypt hashes and passkeys store only WebAuthn public keys (biometrics never leave your device). Role-based access control, CSRF checks, rate limits, and HTTPS/TLS protect workspace data. Security and access audit logs are retained for at least ${auditDays} days (minimum 1 year). Optional processors enabled by the gym may include hosting/database (e.g., Render / PostgreSQL), Google OAuth, Meta WhatsApp Cloud API, SMTP email, and on-site attendance terminals.`,
        },
        {
          heading: "5. Personal Data Breach Notification (72-Hour Rule)",
          body: `If a personal data breach affecting your data occurs, ${gymName} logs the incident immediately, initiates containment and mitigation, prepares a report for the Data Protection Board of India (DPBI) within 72 hours of discovery, and notifies affected individuals without delay with clear mitigation guidance and Grievance Officer contact details.`,
        },
        {
          heading: "6. Retention Period, 48-Hour Pre-Erasure Notice & Erasure",
          body: `Personal data is retained only while your membership is active and for up to ${retentionMonths} months after archiving/inactivity (excluding financial records required by Indian tax/accounting laws). Before automated retention anonymization, affected individuals receive at least ${noticeHours} hours' advance notice (where email/contact is available). Approved erasure requests remove personal identifiers and revoke portal login while keeping accounting totals intact.`,
        },
        {
          heading: "7. Your Rights, Right to Nominate & Grievance Redressal",
          body: `You have the right to access/export your data (JSON download), request correction or erasure, withdraw consent, nominate another individual to exercise your rights in case of death or incapacity (DPDP Section 14, available inside Member Portal → Privacy & Data), and file a grievance. Requests are resolved within 90 days. If unresolved, you may escalate to the Data Protection Board of India (DPBI).`,
        },
      ],
    },
    {
      code: "hi",
      label: "Hindi",
      nativeLabel: "हिन्दी",
      title: "गोपनीयता नीति",
      subtitleSuffix: "DPDP अधिनियम 2023 एवं नियम 2025",
      officerTitle: "शिकायत अधिकारी / संपर्क",
      officerEmailLabel: "ईमेल",
      officerPhoneLabel: "फ़ोन",
      officerFallbackEmail: "जिम रिसेप्शन पर उपलब्ध (Settings → DPDP Privacy में सेट करें)।",
      sections: [
        {
          heading: "1. हम कौन-सा डेटा लेते हैं और क्यों",
          body: `${gymName} केवल सदस्यता, उपस्थिति (QR / बायोमेट्रिक), शुल्क व GST रसीद, सुरक्षा (आपातकालीन संपर्क) और आपकी अनुमति से WhatsApp सूचनाओं के लिए आवश्यक व्यक्तिगत डेटा संग्रहित करता है।`,
        },
        {
          heading: "2. सहमति, वापस लेना और Consent Manager",
          body: `WhatsApp संदेश केवल स्पष्ट सहमति के बाद भेजे जाते हैं। आप कभी भी STOP लिखकर या Member Portal → Privacy & Data में जाकर सहमति वापस ले सकते हैं और अपना Consent Manager संदर्भ जोड़ या हटा सकते हैं।`,
        },
        {
          heading: "3. 18 वर्ष से कम आयु के सदस्य (सत्यापन योग्य अभिभावक सहमति)",
          body: `नाबालिग सदस्यों के लिए माता-पिता या कानूनी अभिभावक का ईमेल OTP सत्यापन अथवा रिसेप्शन पर व्यक्तिगत ID सत्यापन आवश्यक है। नाबालिगों पर कोई ट्रैकिंग या लक्षित विज्ञापन नहीं किया जाता।`,
        },
        {
          heading: "4. सुरक्षा, 1 वर्ष के ऑडिट लॉग और 72-घंटे की उल्लंघन सूचना",
          body: `पासवर्ड सुरक्षित हैश में सहेजे जाते हैं और पासकी बायोमेट्रिक आपके डिवाइस पर रहते हैं। सुरक्षा ऑडिट लॉग कम से कम ${auditDays} दिन (1 वर्ष) तक सुरक्षित रखे जाते हैं। डेटा उल्लंघन की स्थिति में 72 घंटों के भीतर भारत के डेटा संरक्षण बोर्ड (DPBI) को रिपोर्ट और प्रभावित सदस्यों को सूचना दी जाती है।`,
        },
        {
          heading: "5. डेटा संग्रह अवधि और 48-घंटे की पूर्व सूचना",
          body: `सदस्यता समाप्त होने के बाद व्यक्तिगत डेटा अधिकतम ${retentionMonths} महीनों तक (कर कानूनों को छोड़कर) रखा जाता है। स्वचालित रूप से मिटाने या अनाम करने से कम से कम ${noticeHours} घंटे पहले पूर्व सूचना भेजी जाती है।`,
        },
        {
          heading: "6. आपके अधिकार, नामांकन (Nomination) और शिकायत निवारण",
          body: `आप Member Portal → Privacy & Data से अपना डेटा डाउनलोड, सुधार, मिटाने का अनुरोध, शिकायत दर्ज, या मृत्यु/असमर्थता की स्थिति में नामित व्यक्ति (Nominee) जोड़ सकते हैं। अनुरोध 90 दिनों में हल किए जाते हैं; असंतुष्ट होने पर आप DPBI से संपर्क कर सकते हैं।`,
        },
      ],
    },
    {
      code: "mr",
      label: "Marathi",
      nativeLabel: "मराठी",
      title: "गोपनीयता धोरण",
      subtitleSuffix: "DPDP कायदा 2023 व नियम 2025",
      officerTitle: "तक्रार निवारण अधिकारी / संपर्क",
      officerEmailLabel: "ईमेल",
      officerPhoneLabel: "फोन",
      officerFallbackEmail: "जिम रिसेप्शनवर उपलब्ध.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. गोळा केलेला डेटा आणि उद्देश", body: `${gymName} केवळ सदस्यत्व, उपस्थिती, पेमेंट पावत्या, सुरक्षा आणि तुमच्या संमतीने WhatsApp संदेशांसाठी आवश्यक डेटा गोळा करते.` },
        { heading: "2. संमती, माघार आणि Consent Manager", body: `तुम्ही STOP पाठवून किंवा Member Portal → Privacy & Data मधून कधीही संमती मागे घेऊ शकता आणि Consent Manager नोंद करू शकता.` },
        { heading: "3. 18 वर्षांखालील सदस्य", body: `अल्पवयीन सदस्यांसाठी पालकांची OTP किंवा प्रत्यक्ष ओळखपत्र पडताळणीसह संमती आवश्यक आहे. ट्रॅकिंग किंवा जाहिरातींसाठी वापर केला जात नाही.` },
        { heading: "4. सुरक्षा, ऑडिट लॉग व डेटा उल्लंघन सूचना", body: `सुरक्षा लॉग किमान ${auditDays} दिवस जतन केले जातात. डेटा उल्लंघन झाल्यास 72 तासांत DPBI आणि संबंधित सदस्यांना कळवले जाते.` },
        { heading: "5. डेटा साठवणूक, 48-तास पूर्वसूचना व हक्क", body: `डेटा ${retentionMonths} महिने (कर कायदे वगळून) ठेवला जातो; हटवण्यापूर्वी ${noticeHours} तास आधी सूचना दिली जाते. तुम्ही डेटा डाउनलोड, दुरुस्ती, हटवणे, नामनिर्देशन (Nominee) आणि तक्रार (90 दिवसांत निराकरण) करू शकता.` },
      ],
    },
    {
      code: "bn",
      label: "Bengali",
      nativeLabel: "বাংলা",
      title: "গোপনীয়তা নীতি",
      subtitleSuffix: "DPDP আইন ২০২৩ ও বিধি ২০২৫",
      officerTitle: "অভিযোগ কর্মকর্তা / যোগাযোগ",
      officerEmailLabel: "ইমেল",
      officerPhoneLabel: "ফোন",
      officerFallbackEmail: "জিম রিসেপশনে উপলব্ধ।",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. সংগৃহীত তথ্য ও উদ্দেশ্য", body: `${gymName} শুধুমাত্র সদস্যপদ, উপস্থিতি, বিলিং/রসিদ, নিরাপত্তা এবং সম্মতিভিত্তিক WhatsApp বার্তার জন্য প্রয়োজনীয় তথ্য সংগ্রহ করে।` },
        { heading: "2. সম্মতি, প্রত্যাহার ও Consent Manager", body: `আপনি যেকোনো সময় STOP লিখে বা Member Portal → Privacy & Data থেকে সম্মতি প্রত্যাহার এবং Consent Manager সংযোগ পরিচালনা করতে পারেন।` },
        { heading: "3. ১৮ বছরের কম বয়সী সদস্য", body: `অপ্রাপ্তবয়স্কদের জন্য অভিভাবকের OTP বা সরাসরি পরিচয়পত্র যাচাইসহ সম্মতি বাধ্যতামূলক।` },
        { heading: "4. নিরাপত্তা, অডিট লগ ও ডেটা লঙ্ঘন বিজ্ঞপ্তি", body: `নিরাপত্তা লগ অন্তত ${auditDays} দিন সংরক্ষণ করা হয় এবং কোনো ডেটা লঙ্ঘন হলে ৭২ ঘণ্টার মধ্যে DPBI ও সদস্যদের জানানো হয়।` },
        { heading: "5. সংরক্ষণ, ৪৮ ঘণ্টার আগাম বিজ্ঞপ্তি ও অধিকার", body: `ব্যক্তিগত তথ্য ${retentionMonths} মাস পর্যন্ত সংরক্ষিত হয় এবং মুছে ফেলার অন্তত ${noticeHours} ঘণ্টা আগে জানানো হয়। আপনি ডেটা ডাউনলোড, সংশোধন, মুছে ফেলা, নমিনি নির্বাচন ও ৯০ দিনের মধ্যে অভিযোগ নিষ্পত্তির অধিকার রাখেন।` },
      ],
    },
    {
      code: "ta",
      label: "Tamil",
      nativeLabel: "தமிழ்",
      title: "தனியுரிமைக் கொள்கை",
      subtitleSuffix: "DPDP சட்டம் 2023 & விதிகள் 2025",
      officerTitle: "குறைதீர்ப்பு அதிகாரி / தொடர்பு",
      officerEmailLabel: "மின்னஞ்சல்",
      officerPhoneLabel: "தொலைபேசி",
      officerFallbackEmail: "ஜிம் வரவேற்பறையில் கிடைக்கும்.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. சேகரிக்கப்படும் தரவு & நோக்கம்", body: `${gymName} உறுப்பினர் சேர்க்கை, வருகைப்பதிவு, கட்டண ரசீதுகள், பாதுகாப்பு மற்றும் ஒப்புதலுடன் கூடிய WhatsApp தகவல்களுக்குத் தேவையான தரவை மட்டுமே சேகரிக்கிறது.` },
        { heading: "2. ஒப்புதல், விலக்கு & Consent Manager", body: `STOP எனப் பதிலளித்தோ அல்லது Member Portal → Privacy & Data வழியாகவோ எப்போதும் ஒப்புதலை விலக்கவும் Consent Manager குறிப்பை நிர்வகிக்கவும் முடியும்.` },
        { heading: "3. 18 வயதிற்குட்பட்ட உறுப்பினர்கள்", body: `மைனர் உறுப்பினர்களுக்கு பெற்றோர்/பாதுகாவலர் OTP அல்லது நேரில் அடையாள அட்டை சரிபார்ப்புடன் கூடிய ஒப்புதல் கட்டாயம்.` },
        { heading: "4. பாதுகாப்பு, 1 ஆண்டு பதிவுகள் & மீறல் தகவல்", body: `பாதுகாப்பு பதிவுகள் குறைந்தது ${auditDays} நாட்கள் பாதுகாக்கப்படுகின்றன. தரவு மீறல் ஏற்பட்டால் 72 மணி நேரத்திற்குள் DPBI மற்றும் உறுப்பினர்களுக்கு அறிவிக்கப்படும்.` },
        { heading: "5. தரவு காலம், 48 மணி நேர அறிவிப்பு & உரிமைகள்", body: `தரவு ${retentionMonths} மாதங்கள் வரை (வரி விதிகளுக்கு உட்பட்டு) வைத்திருக்கப்படும்; நீக்கும் முன் ${noticeHours} மணி நேரம் முன்பாக அறிவிப்பு வழங்கப்படும். பதிவிறக்கம், திருத்தம், நீக்கம், நியமனம் (Nominee) மற்றும் குறைதீர்ப்பை 90 நாட்களுக்குள் கோரலாம்.` },
      ],
    },
    {
      code: "te",
      label: "Telugu",
      nativeLabel: "తెలుగు",
      title: "గోప్యతా విధానం",
      subtitleSuffix: "DPDP చట్టం 2023 & నియమాలు 2025",
      officerTitle: "ఫిర్యాదు అధికారి / సంప్రదింపు",
      officerEmailLabel: "ఇమెయిల్",
      officerPhoneLabel: "ఫోన్",
      officerFallbackEmail: "జిమ్ రిసెప్షన్‌లో అందుబాటులో ఉంది.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. సేకరించే డేటా & ఉద్దేశ్యం", body: `${gymName} సభ్యత్వం, హాజరు, చెల్లింపు రసీదులు, భద్రత మరియు సమ్మతితో కూడిన WhatsApp సందేశాలకు అవసరమైన డేటాను మాత్రమే సేకరిస్తుంది.` },
        { heading: "2. సమ్మతి, ఉపసంహరణ & Consent Manager", body: `STOP అని పంపి లేదా Member Portal → Privacy & Data లో ఎప్పుడైనా సమ్మతిని ఉపసంహరించుకోవచ్చు మరియు Consent Manager ను నమోదు చేయవచ్చు.` },
        { heading: "3. 18 ఏళ్లలోపు సభ్యులు", body: `మైనర్లకు తల్లిదండ్రులు/సంరక్షకుల OTP లేదా ప్రత్యక్ష ID ధృవీకరణతో సమ్మతి తప్పనిసరి.` },
        { heading: "4. భద్రత, 1 సంవత్సరం లాగ్స్ & 72 గంటల సమాచారం", body: `భద్రతా లాగ్స్ కనీసం ${auditDays} రోజులు భద్రపరచబడతాయి. డేటా ఉల్లంఘన జరిగితే 72 గంటల్లో DPBI మరియు ప్రభావిత సభ్యులకు తెలియజేయబడుతుంది.` },
        { heading: "5. డేటా నిల్వ, 48 గంటల ముందస్తు నోటీసు & హక్కులు", body: `డేటా ${retentionMonths} నెలల వరకు నిల్వ ఉంటుంది మరియు తొలగించడానికి ${noticeHours} గంటల ముందు సమాచారం ఇవ్వబడుతుంది. డేటా డౌన్‌లోడ్, సవరణ, తొలగింపు, నామినీ మరియు ఫిర్యాదు (90 రోజుల్లో పరిష్కారం) హక్కులు మీకు ఉన్నాయి.` },
      ],
    },
    {
      code: "gu",
      label: "Gujarati",
      nativeLabel: "ગુજરાતી",
      title: "ગોપનીયતા નીતિ",
      subtitleSuffix: "DPDP અધિનિયમ 2023 અને નિયમો 2025",
      officerTitle: "ફરિયાદ અધિકારી / સંપર્ક",
      officerEmailLabel: "ઈમેલ",
      officerPhoneLabel: "ફોન",
      officerFallbackEmail: "જીમ રિસેપ્શન પર ઉપલબ્ધ.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. એકત્રિત ડેટા અને હેતુ", body: `${gymName} ફક્ત સભ્યપદ, હાજરી, બિલિંગ/રસીદો, સુરક્ષા અને સંમતિ સાથેના WhatsApp સંદેશાઓ માટે જરૂરી ડેટા એકત્રિત કરે છે.` },
        { heading: "2. સંમતિ, પાછી ખેંચવી અને Consent Manager", body: `STOP લખીને અથવા Member Portal → Privacy & Data માંથી સંમતિ ગમે ત્યારે પાછી ખેંચી શકાય છે.` },
        { heading: "3. 18 વર્ષથી ઓછી વયના સભ્યો", body: `સગીર સભ્યો માટે માતા-પિતા/વાલીની OTP અથવા રૂબરૂ ID ચકાસણી સાથે સંમતિ જરૂરી છે.` },
        { heading: "4. સુરક્ષા, 1 વર્ષના લોગ્સ અને 72 કલાકની જાણ", body: `સુરક્ષા ઓડિટ લોગ્સ ઓછામાં ઓછા ${auditDays} દિવસ સંગ્રહિત થાય છે અને ડેટા ભંગ થાય તો 72 કલાકમાં DPBI અને સભ્યોને જાણ કરવામાં આવે છે.` },
        { heading: "5. સંગ્રહ સમયગાળો, 48 કલાકની પૂર્વ સૂચના અને અધિકારો", body: `ડેટા ${retentionMonths} મહિના રાખવામાં આવે છે અને કાઢતા પહેલા ${noticeHours} કલાક અગાઉ જાણ કરાય છે. તમે ડેટા ડાઉનલોડ, સુધારો, કાઢી નાખવો, નોમિની ઉમેરવો અને ફરિયાદ (90 દિવસમાં ઉકેલ) કરી શકો છો.` },
      ],
    },
    {
      code: "kn",
      label: "Kannada",
      nativeLabel: "ಕನ್ನಡ",
      title: "ಗೌಪ್ಯತಾ ನೀತಿ",
      subtitleSuffix: "DPDP ಕಾಯಿದೆ 2023 & ನಿಯಮಗಳು 2025",
      officerTitle: "ದೂರು ನಿವಾರಣಾ ಅಧಿಕಾರಿ / ಸಂಪರ್ಕ",
      officerEmailLabel: "ಇಮೇಲ್",
      officerPhoneLabel: "ಫೋನ್",
      officerFallbackEmail: "ಜಿಮ್ ರಿಸೆಪ್ಷನ್‌ನಲ್ಲಿ ಲಭ್ಯ.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. ಸಂಗ್ರಹಿಸುವ ಡೇಟಾ ಮತ್ತು ಉದ್ದೇಶ", body: `${gymName} ಸದಸ್ಯತ್ವ, ಹಾಜರಾತಿ, ಪಾವತಿ ರಸೀದಿಗಳು, ಸುರಕ್ಷತೆ ಮತ್ತು ಒಪ್ಪಿಗೆಯೊಂದಿಗೆ WhatsApp ಸಂದೇಶಗಳಿಗಾಗಿ ಮಾತ್ರ ಅಗತ್ಯವಾದ ಡೇಟಾ ಸಂಗ್ರಹಿಸುತ್ತದೆ.` },
        { heading: "2. ಒಪ್ಪಿಗೆ, ಹಿಂತೆಗೆದುಕೊಳ್ಳುವಿಕೆ & Consent Manager", body: `STOP ಎಂದು ಕಳುಹಿಸುವ ಮೂಲಕ ಅಥವಾ Member Portal → Privacy & Data ಮೂಲಕ ಯಾವಾಗ ಬೇಕಾದರೂ ಒಪ್ಪಿಗೆ ಹಿಂತೆಗೆದುಕೊಳ್ಳಬಹುದು.` },
        { heading: "3. 18 ವರ್ಷದೊಳಗಿನ ಸದಸ್ಯರು", body: `ಅಪ್ರಾಪ್ತ ಸದಸ್ಯರಿಗೆ ಪೋಷಕರ OTP ಅಥವಾ ನೇರ ID ಪರಿಶೀಲನೆಯೊಂದಿಗೆ ಒಪ್ಪಿಗೆ ಕಡ್ಡಾಯ.` },
        { heading: "4. ಸುರಕ್ಷತೆ, 1 ವರ್ಷದ ಲಾಗ್‌ಗಳು & 72 ಗಂಟೆ ಮಾಹಿತಿ", body: `ಸುರಕ್ಷತಾ ಲಾಗ್‌ಗಳನ್ನು ಕನಿಷ್ಠ ${auditDays} ದಿನಗಳು ಇರಿಸಲಾಗುತ್ತದೆ. ಡೇಟಾ ಉಲ್ಲಂಘನೆಯಾದರೆ 72 ಗಂಟೆಯೊಳಗೆ DPBI ಮತ್ತು ಸದಸ್ಯರಿಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.` },
        { heading: "5. ಸಂಗ್ರಹ ಅವಧಿ, 48 ಗಂಟೆ ಮುನ್ಸೂಚನೆ & ಹಕ್ಕುಗಳು", body: `ಡೇಟಾವನ್ನು ${retentionMonths} ತಿಂಗಳು ಇರಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಅಳಿಸುವ ${noticeHours} ಗಂಟೆ ಮೊದಲು ತಿಳಿಸಲಾಗುತ್ತದೆ. ನೀವು ಡೇಟಾ ಡೌನ್‌ಲೋಡ್, ತಿದ್ದುಪಡಿ, ಅಳಿಸುವಿಕೆ, ನಾಮನಿರ್ದೇಶನ ಮತ್ತು ದೂರು (90 ದಿನಗಳಲ್ಲಿ ಪರಿಹಾರ) ಹಕ್ಕು ಹೊಂದಿದ್ದೀರಿ.` },
      ],
    },
    {
      code: "ml",
      label: "Malayalam",
      nativeLabel: "മലയാളം",
      title: "സ്വകാര്യതാ നയം",
      subtitleSuffix: "DPDP നിയമം 2023 & ചട്ടങ്ങൾ 2025",
      officerTitle: "പരാതി പരിഹാര ഉദ്യോഗസ്ഥൻ / ബന്ധപ്പെടുക",
      officerEmailLabel: "ഇമെയിൽ",
      officerPhoneLabel: "ഫോൺ",
      officerFallbackEmail: "ജിം റിസപ്ഷനിൽ ലഭ്യമാണ്.",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. ശേഖരിക്കുന്ന ഡാറ്റയും ഉദ്ദേശ്യവും", body: `${gymName} അംഗത്വം, ഹാജർ, ബില്ലിംഗ് രസീതുകൾ, സുരക്ഷ, സമ്മതത്തോടെയുള്ള WhatsApp സന്ദേശങ്ങൾ എന്നിവയ്ക്ക് ആവശ്യമായ ഡാറ്റ മാത്രമേ ശേഖരിക്കുന്നുള്ളൂ.` },
        { heading: "2. സമ്മതം, പിൻവലിക്കൽ & Consent Manager", body: `STOP എന്ന് മറുപടി നൽകിയോ Member Portal → Privacy & Data വഴിയോ എപ്പോൾ വേണമെങ്കിലും സമ്മതം പിൻവലിക്കാം.` },
        { heading: "3. 18 വയസ്സിന് താഴെയുള്ള അംഗങ്ങൾ", body: `പ്രായപൂർത്തിയാകാത്തവർക്ക് മാതാപിതാക്കളുടെ/രക്ഷിതാവിന്റെ OTP അല്ലെങ്കിൽ നേരിട്ടുള്ള ID പരിശോധനയോടു കൂടിയ സമ്മതം നിർബന്ധമാണ്.` },
        { heading: "4. സുരക്ഷ, 1 വർഷത്തെ ലോഗുകൾ & 72 മണിക്കൂർ അറിയിപ്പ്", body: `സുരക്ഷാ ലോഗുകൾ കുറഞ്ഞത് ${auditDays} ദിവസം സൂക്ഷിക്കും. ഡാറ്റാ ചോർച്ചയുണ്ടായാൽ 72 മണിക്കൂറിനകം DPBI യെയും അംഗങ്ങളെയും അറിയിക്കും.` },
        { heading: "5. സംഭരണ കാലാവധി, 48 മണിക്കൂർ അറിയിപ്പ് & അവകാശങ്ങൾ", body: `ഡാറ്റ ${retentionMonths} മാസം സൂക്ഷിക്കുകയും മായ്ക്കുന്നതിന് ${noticeHours} മണിക്കൂർ മുമ്പ് അറിയിക്കുകയും ചെയ്യും. ഡൗൺലോഡ്, തിരുത്തൽ, മായ്ക്കൽ, നോമിനി നിയമനം, 90 ദിവസത്തിനുള്ളിൽ പരാതി പരിഹാരം എന്നിവ നിങ്ങളുടെ അവകാശങ്ങളാണ്.` },
      ],
    },
    {
      code: "pa",
      label: "Punjabi",
      nativeLabel: "ਪੰਜਾਬੀ",
      title: "ਗੋਪਨੀਯਤਾ ਨੀਤੀ",
      subtitleSuffix: "DPDP ਐਕਟ 2023 ਅਤੇ ਨਿਯਮ 2025",
      officerTitle: "ਸ਼ਿਕਾਇਤ ਅਧਿਕਾਰੀ / ਸੰਪਰਕ",
      officerEmailLabel: "ਈਮੇਲ",
      officerPhoneLabel: "ਫ਼ੋਨ",
      officerFallbackEmail: "ਜਿਮ ਰਿਸੈਪਸ਼ਨ 'ਤੇ ਉਪਲਬਧ।",
      translationNote: "Reference translation — English version governs pending legal review.",
      sections: [
        { heading: "1. ਇਕੱਠਾ ਕੀਤਾ ਡੇਟਾ ਅਤੇ ਮਕਸਦ", body: `${gymName} ਸਿਰਫ਼ ਮੈਂਬਰਸ਼ਿਪ, ਹਾਜ਼ਰੀ, ਬਿੱਲ/ਰਸੀਦਾਂ, ਸੁਰੱਖਿਆ ਅਤੇ ਸਹਿਮਤੀ ਵਾਲੇ WhatsApp ਸੁਨੇਹਿਆਂ ਲਈ ਲੋੜੀਂਦਾ ਡੇਟਾ ਇਕੱਠਾ ਕਰਦਾ ਹੈ।` },
        { heading: "2. ਸਹਿਮਤੀ, ਵਾਪਸੀ ਅਤੇ Consent Manager", body: `STOP ਲਿਖ ਕੇ ਜਾਂ Member Portal → Privacy & Data ਵਿੱਚ ਜਾ ਕੇ ਕਿਸੇ ਵੀ ਸਮੇਂ ਸਹਿਮਤੀ ਵਾਪਸ ਲਈ ਜਾ ਸਕਦੀ ਹੈ।` },
        { heading: "3. 18 ਸਾਲ ਤੋਂ ਘੱਟ ਉਮਰ ਦੇ ਮੈਂਬਰ", body: `ਨਾਬਾਲਗ ਮੈਂਬਰਾਂ ਲਈ ਮਾਪਿਆਂ/ਸਰਪ੍ਰਸਤ ਦੀ OTP ਜਾਂ ਨਿੱਜੀ ID ਜਾਂਚ ਨਾਲ ਸਹਿਮਤੀ ਲਾਜ਼ਮੀ ਹੈ।` },
        { heading: "4. ਸੁਰੱਖਿਆ, 1 ਸਾਲ ਦੇ ਲਾਗ ਅਤੇ 72 ਘੰਟੇ ਸੂਚਨਾ", body: `ਸੁਰੱਖਿਆ ਲਾਗ ਘੱਟੋ-ਘੱਟ ${auditDays} ਦਿਨ ਰੱਖੇ ਜਾਂਦੇ ਹਨ ਅਤੇ ਡੇਟਾ ਲੀਕ ਹੋਣ ਦੀ ਸਥਿਤੀ ਵਿੱਚ 72 ਘੰਟਿਆਂ ਅੰਦਰ DPBI ਅਤੇ ਮੈਂਬਰਾਂ ਨੂੰ ਦੱਸਿਆ ਜਾਂਦਾ ਹੈ।` },
        { heading: "5. ਸੰਭਾਲ ਮਿਆਦ, 48 ਘੰਟੇ ਪੂਰਵ ਸੂਚਨਾ ਅਤੇ ਅਧਿਕਾਰ", body: `ਡੇਟਾ ${retentionMonths} ਮਹੀਨੇ ਰੱਖਿਆ ਜਾਂਦਾ ਹੈ ਅਤੇ ਮਿਟਾਉਣ ਤੋਂ ${noticeHours} ਘੰਟੇ ਪਹਿਲਾਂ ਸੂਚਨਾ ਦਿੱਤੀ ਜਾਂਦੀ ਹੈ। ਤੁਸੀਂ ਡੇਟਾ ਡਾਊਨਲੋਡ, ਸੁਧਾਰ, ਮਿਟਾਉਣ, ਨੌਮਿਨੀ ਜੋੜਨ ਅਤੇ 90 ਦਿਨਾਂ ਵਿੱਚ ਸ਼ਿਕਾਇਤ ਹੱਲ ਦਾ ਅਧਿਕਾਰ ਰੱਖਦੇ ਹੋ।` },
      ],
    },
  ];
}
