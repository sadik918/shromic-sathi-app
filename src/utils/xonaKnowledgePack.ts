/**
 * Complete grounded app knowledge pack for জোনা (Xona).
 * Strictly derived from Shromik Sathi's real features, calculators, and verified
 * Bangladesh Labour Law 2006 / Rules 2015 copy already used inside this app.
 * NEVER invents salary numbers, wage rates, legal sections, or unverified promises.
 * Zero runtime imports — safe for browser bundles and Node.js v22 native ESM.
 */

export const XONA_KNOWLEDGE_VERSION = '2026.12.26-v3';

export const XONA_OT_RATE_HARDCODED_ANSWER_BN =
  'আইনে ওভারটাইম দ্বিগুণ (2×) হারে হিসাব হয়।\nমূল ঘণ্টা হার × ২ = (মূল বেতন ÷ ২০৮) × ২ (বাংলাদেশ শ্রম আইন, ধারা ১০৮)।\nউদাহরণ: মূল বেতন ৳ ৬,৭০০ → সাধারণ ঘণ্টা হার = ৬,৭০০ ÷ ২০৮ = ৳ ৩২.২১ → ওভারটাইম হার = ৳ ৩২.২১ × ২ = ৳ ৬৪.৪২/ঘণ্টা (২ ঘণ্টায় আনুমানিক ৳ ১২৮.৮৫)।\n(এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)';

export const XONA_OT_RATE_HARDCODED_ANSWER_EN =
  'By law, overtime is paid at DOUBLE (2×) the regular basic hourly rate.\nFormula: Basic hourly × 2 = (Basic ÷ 208) × 2 (Bangladesh Labor Act, Sec 108).\nExample: Basic BDT 6,700 → regular hourly = 6,700 ÷ 208 = BDT 32.21 → OT rate = BDT 32.21 × 2 = BDT 64.42/hr (2 hrs ≈ BDT 128.85).\n(General info, not legal advice.)';

/** Normalizes NFC, zero-width chars, and decomposed Bangla nukta characters (য়/ড়/ঢ়). */
export function normalizeBanglaTextForLawMatch(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u09AF\u09BC/g, 'য়')
    .replace(/\u09A1\u09BC/g, 'ড়')
    .replace(/\u09A2\u09BC/g, 'ঢ়')
    .trim()
    .toLowerCase();
}

/**
 * Hard-override detector for direct OT legal rate / multiplier questions
 * (message contains ওভারটাইম/ওটি/overtime/ot + হার/গুণ/আইন/rate/রেট/সূত্র/দ্বিগুণ/double/2x/law/rule/formula).
 * Must run BEFORE follow-up, guide-tab matching, and local cache lookups so a generic
 * Calculator/Overtime guide card can NEVER override the law answer.
 */
export function isOvertimeDoubleRateLawQuestion(question: string): boolean {
  const q = normalizeBanglaTextForLawMatch(question);
  if (!q) return false;
  // Weather/sports/etc. stay out of scope
  if (/(আবহাওয়া|weather|ক্রিকেট|cricket|রাজনীতি)/.test(q)) return false;
  // Pure navigation commands without any question/rate keyword ("ওভারটাইম ট্যাব খোলো")
  if (
    /(খোলো|খুলো|খুলে\s*দাও|যাও|ওপেন\s*কর|\bopen\b|\bgo\s+to\b|\bnavigate\b)/.test(q) &&
    !/(\?|কী|কি(?:\s|$)|কত|গুণ|হার|রেট|rate|law|আইন)/.test(q)
  ) {
    return false;
  }
  // How-to app UI tutorial ("ওভারটাইম ট্যাবে কীভাবে হার লিখব?")
  if (/(ট্যাবে?|tab-?এ?)\s*(?:কীভাবে|কিভাবে|কেমনে|কী\s*করে|কি\s*করে)/.test(q)) {
    return false;
  }

  // Multi-part questions must NEVER be hijacked by a single-topic OT shortcut.
  // Each sub-part is evaluated individually by the multi-part router so part 1 still gets the 2x OT law answer.
  const numberedMarkers = q.match(/(?:^|\s)[০-৯\d]+[).:\-]\s+/g);
  if (numberedMarkers && numberedMarkers.length >= 2) return false;
  const questionMarks = q.match(/[?？]/g);
  if (questionMarks && questionMarks.length >= 2) {
    const qParts = q.split(/[?？]+/).map((p) => p.trim()).filter((p) => p.length >= 4);
    if (qParts.length >= 2) return false;
  }
  const hasMultipleClausesWithOtherTopics =
    /(\n|;|।|,\s*|\s+(?:এবং|আরও|আরো|এছাড়া|এছাড়া|পাশাপাশি|and\s+also)\s+)/i.test(q) &&
    /(বোনাস|ঈদ|ছুটি|সাবস্ক্রিপশন|প্ল্যান|ফি|দাম|মূল্য|হেল্পলাইন|রসিদ|মাতৃত্ব|গ্র্যাচুইটি|ব্যাজ|অফলাইন|bonus|eid|leave|subscription|fee|price|helpline|receipt|maternity|gratuity|badge|offline)/i.test(
      q
    );
  if (hasMultipleClausesWithOtherTopics) return false;

  const mentionsOt = /(ওভারটাইম(?:ের)?|অভারটাইম(?:ের)?|ওটি(?:র)?|overtime|\bot\b)/.test(q);
  if (!mentionsOt) return false;

  // Exclude clear personal log/entry statements only when NOT asking about হার/গুণ/আইন/rate/রেট/দ্বিগুণ/সূত্র/ধারা
  const hasExplicitLawRateWord =
    /(হার|রেট|গুণ|দ্বিগুণ|আইন|আইনে|নিয়ম|সূত্র|ধারা|ফর্মুলা|rate|double|2x|law|rule|formula|multiplier|koto\s*gun|gun|har\b)/.test(
      q
    );
  const asksOwnMonthlyTotal =
    /(এই\s*মাসে|গত\s*মাসে|চলতি\s*মাসে|আজকের?|আজ)\s*(?:আমার\s*)?(?:ওভারটাইম|ওটি|overtime|\bot\b)\s*(?:কত|দেখাও)/.test(
      q
    );
  if (asksOwnMonthlyTotal && !/(হার|রেট|গুণ|আইন|আইনে|দ্বিগুণ|rate|law|double|2x)/.test(q)) {
    return false;
  }
  if (
    !hasExplicitLawRateWord &&
    /(করেছি|করলাম|হয়েছে|হইছে|দিলাম|দিছি|লিখ|সেভ|যোগ\s*কর|মুছ|ডিলিট|i\s+worked|log\s+|add\s+)/.test(q)
  ) {
    return false;
  }
  if (
    hasExplicitLawRateWord &&
    /(?:লিখব|লিখবো|যোগ\s*করব|যোগ\s*করবো|সেভ\s*করব|সেভ\s*করবো)/.test(q) &&
    !/(কত|কী|কি(?:\s|$|\?)|দ্বিগুণ|গুণ|আইন|আইনে|law|double|2x)/.test(q)
  ) {
    return false;
  }

  const asksLawAndHowMuch =
    /(আইন|নিয়ম|ধারা|শ্রম\s*আইন|law|rule)/.test(q) && /(কত|কী|কি(?:\s|$|\?)|what|how)/.test(q);
  const asksHowCalculated = /হিসাব\s*(?:কীভাবে|কিভাবে|কী|কি)/.test(q) || /how\s+(?:is|much).*calculated/.test(q);
  return hasExplicitLawRateWord || asksLawAndHowMuch || asksHowCalculated;
}

/** Returns the hardcoded verified OT double-rate law answer when the message asks about OT হার/গুণ/আইন/rate. */
export function getHardcodedOvertimeRateAnswer(
  question: string,
  lang: 'bn' | 'en' = 'bn'
): string | null {
  if (!isOvertimeDoubleRateLawQuestion(question)) return null;
  return lang === 'en' ? XONA_OT_RATE_HARDCODED_ANSWER_EN : XONA_OT_RATE_HARDCODED_ANSWER_BN;
}
export const XONA_KNOWLEDGE_UPDATED_DATE = '2026-12-25';
export const XONA_KNOWLEDGE_MAX_NOTE_LENGTH = 1200;
export const XONA_KNOWLEDGE_NOTE_CACHE_KEY = 'shromik_sathi_xona_admin_knowledge_note_v1';

export type XonaKnowledgeCategory =
  | 'rules'
  | 'friday'
  | 'formulas'
  | 'law_helpline'
  | 'reports'
  | 'subscription'
  | 'profile_security'
  | 'support';

export interface XonaKnowledgeEntry {
  id: string;
  category: XonaKnowledgeCategory;
  tabId: string;
  titleBn: string;
  titleEn: string;
  keywords: string[];
  answerBn: string;
  answerEn: string;
  detailedBn?: string;
  detailedEn?: string;
}

export const XONA_KNOWLEDGE_ENTRIES: XonaKnowledgeEntry[] = [
  {
    id: 'salary_structure',
    category: 'rules',
    tabId: 'salary',
    titleBn: 'বেতনের কাঠামো ও হিসাবের নিয়ম',
    titleEn: 'Salary Structure & Rules',
    keywords: [
      'বেতনের নিয়ম',
      'বেতন নিয়ম',
      'বেতন কীভাবে হিসাব',
      'মূল বেতন',
      'ভাতা',
      'গ্রস',
      'salary rule',
      'basic salary',
      'gross salary',
      'allowances',
    ],
    answerBn:
      'বেতন ট্যাবে আপনার প্রোফাইলের মূল বেতন (Basic), বাড়িভাড়া, চিকিৎসা, যাতায়াত ও খাদ্য ভাতা, ওভারটাইম, বোনাস এবং অগ্রিম/কর্তন মিলে আনুমানিক মোট ও হাতে পাওয়া বেতন দেখা যায়। সঠিক হিসাবের জন্য প্রোফাইলে আপনার কারখানার পে-স্লিপ অনুযায়ী মূল বেতন ও ভাতা বসান। এটি ব্যক্তিগত আনুমানিক হিসাব, অফিসিয়াল পে-স্লিপ নয়।',
    answerEn:
      'The Salary tab estimates net pay from your Profile Basic salary, allowances (house rent, medical, transport, food), overtime, bonuses, and advances/deductions. Keep Profile values matched to your factory payslip. Estimates are personal only, not an official payslip.',
    detailedBn:
      'বেতন ট্যাবের মূল অংশ:\n• আয়: মূল বেতন + ভাতাসমূহ + ওভারটাইম + হাজিরা/উৎসব বোনাস।\n• কর্তন: অগ্রিম, অনুপস্থিতি কর্তন (মূল বেতন ÷ ৩০) ও অন্যান্য বাদ।\n• প্রাপ্ত বেতন লগ: বেতন পেলে "পেমেন্ট যোগ করুন" দিয়ে তারিখ, টাকা ও মাধ্যম (নগদ/ব্যাংক/বিকাশ) লিখে রাখুন।\n• পে-স্লিপ মিলানো: কারখানার পে-স্লিপের সাথে নিজের হিসাব সহজে তুলনা করতে পারবেন।',
    detailedEn:
      'Salary tab breakdown:\n• Earnings: Basic + allowances + overtime + attendance/festival bonuses.\n• Deductions: Advances, absence deductions (Basic ÷ 30), and other deductions.\n• Payment log: Record received date, amount, and method (cash/bank/wallet).\n• Payslip check: Compare your personal estimate directly against your factory payslip.',
  },
  {
    id: 'overtime_rules',
    category: 'rules',
    tabId: 'overtime',
    titleBn: 'ওভারটাইম নিয়ম ও সূত্র',
    titleEn: 'Overtime Rule & Formula',
    keywords: [
      'ওভারটাইমের হার',
      'ওভারটাইম হার',
      'ওটি হার',
      'ওটির হার',
      'ওভারটাইমের হার কত',
      'ওভারটাইমের হার কত গুণ',
      'ওভারটাইম কত গুণ',
      'ওভারটাইমের নিয়ম',
      'ওভারটাইম নিয়ম',
      'ওভারটাইমের আইন',
      'ওভারটাইম আইন',
      'ওটি নিয়ম',
      'ওটি আইন',
      'ওভারটাইম সূত্র',
      'ওটি সূত্র',
      'ওভারটাইম কত টাকা',
      'ওভারটাইম হিসাব',
      'ওভারটাইম রেট',
      'ওভারটাইম রেট কত',
      'ওটি রেট কত',
      'ঘণ্টায় কত ওটি',
      'দ্বিগুণ',
      'double rate',
      '2x',
      '208',
      '২০৮',
      'ধারা ১০৮',
      'sec 108',
      'overtime formula',
      'overtime rule',
      'overtime law',
      'overtime rate',
      'ot formula',
      'ot rate',
      'ot law',
      'ot koto',
      'overtime koto',
      'koto gun',
    ],
    answerBn: XONA_OT_RATE_HARDCODED_ANSWER_BN,
    answerEn: XONA_OT_RATE_HARDCODED_ANSWER_EN,
  },
  {
    id: 'minimum_wage_rule',
    category: 'law_helpline',
    tabId: 'calculator',
    titleBn: 'গার্মেন্টস ন্যূনতম মজুরি কাঠামো (গেজেট ২০২৩)',
    titleEn: 'Garment Minimum Wage Structure (Gazette 2023)',
    keywords: [
      'ন্যূনতম মজুরি',
      'সর্বনিম্ন মজুরি',
      'সর্বনিম্ন বেতন',
      'ন্যূনতম বেতন',
      'মজুরি গেজেট',
      'গ্রেড ৪',
      'গ্রেড ৩',
      'গ্রেড ২',
      'গ্রেড ১',
      'minimum wage',
      'min wage',
      '12500',
      '১২৫০০',
      '১২,৫০০',
    ],
    answerBn:
      'বাংলাদেশ গার্মেন্টস ন্যূনতম মজুরি গেজেট ২০২৩ অনুযায়ী:\n• গ্রেড ৪ (মেশিন অপারেটর — ন্যূনতম): মোট ৳ ১২,৫০০ (মূল ৳ ৬,৭০০ + বাড়ি ভাড়া ৳ ৩,৩৫০ + চিকিৎসা ৳ ৭৫০ + যাতায়াত ৳ ৪৫০ + খাদ্য ৳ ১,২৫০)।\n• গ্রেড ৩: মোট ৳ ১৩,০২৫ (মূল ৳ ৭,০৫০) | গ্রেড ২: মোট ৳ ১৪,১৫০ (মূল ৳ ৭,৮০০) | গ্রেড ১: মোট ৳ ১৪,৭৫০ (মূল ৳ ৮,২০০)।\n(এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Per Bangladesh RMG Minimum Wage Gazette 2023:\n• Grade 4 (minimum operator): Total BDT 12,500 (Basic 6,700 + House Rent 3,350 + Medical 750 + Transport 450 + Food 1,250).\n• Grade 3: Total BDT 13,025 (Basic 7,050) | Grade 2: Total BDT 14,150 (Basic 7,800) | Grade 1: Total BDT 14,750 (Basic 8,200).\n(General info, not legal advice.)',
  },
  {
    id: 'festival_bonus_rule',
    category: 'rules',
    tabId: 'salary',
    titleBn: 'উৎসব ও ঈদ বোনাসের নিয়ম',
    titleEn: 'Festival / Eid Bonus Rule',
    keywords: [
      'ঈদ বোনাস',
      'উৎসব বোনাস',
      'বোনাসের নিয়ম',
      'বোনাস নিয়ম',
      'বোনাস আইন',
      'কয়টি বোনাস',
      'ঈদ বোনাস কত',
      'উৎসব বোনাস কত',
      'ঈদে কত বোনাস',
      'বোনাস কীভাবে',
      'festival bonus',
      'eid bonus',
      'bonus rule',
      'rule 111',
      'বিধি ১১১',
    ],
    answerBn:
      'বাংলাদেশ শ্রম বিধিমালা (বিধি ১১১) অনুযায়ী একটানা ১ বছর চাকরি পূর্ণ হলে বছরে ২টি উৎসব বোনাস প্রাপ্য। প্রতিটি বোনাস কমপক্ষে ১ মাসের মূল বেতনের (Basic) সমান হতে হবে। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under Bangladesh Labour Rules (Rule 111), after 1 year of continuous service workers are entitled to 2 festival bonuses per year. Each bonus must be at least 1 full month of Basic Salary. (General info, not legal advice.)',
  },
  {
    id: 'attendance_bonus_rule',
    category: 'rules',
    tabId: 'attendance',
    titleBn: 'হাজিরা বোনাসের নিয়ম',
    titleEn: 'Attendance Bonus Rule',
    keywords: [
      'হাজিরা বোনাস',
      'হাজিরা বোনাস কত',
      'অ্যাটেনডেন্স বোনাস',
      'attendance bonus',
      'হাজিরা বোনাস নিয়ম',
      'বোনাস কাটে',
    ],
    answerBn:
      'হাজিরা বোনাসের পরিমাণ ও শর্ত (যেমন অনুপস্থিতি বা দেরির সীমা) কারখানাভেদে আলাদা হয়। অ্যাপ কোনো অঙ্ক অনুমান করে না — প্রোফাইল ও সেটিংসে আপনার নিজের কারখানার হাজিরা বোনাসের নিয়ম ও পরিমাণ বসিয়ে নিন, তাহলে বেতন ট্যাবে হিসাব দেখাবে।',
    answerEn:
      'Attendance bonus rules and amounts vary by factory. The app never guesses a number — configure your own factory rule and amount in Profile & Settings so the Salary tab can track it.',
  },
  {
    id: 'leave_rules',
    category: 'rules',
    tabId: 'attendance',
    titleBn: 'ছুটির নিয়ম (অর্জিত, নৈমিত্তিক, অসুস্থতা ও উৎসব)',
    titleEn: 'Leave Rules (Earned, Casual, Sick, Festival)',
    keywords: [
      'ছুটির নিয়ম',
      'ছুটি নিয়ম',
      'অর্জিত ছুটি',
      'অর্জিত ছুটির নিয়ম',
      'অর্জিত ছুটি কত',
      'বার্ষিক ছুটি',
      'নৈমিত্তিক ছুটি',
      'অসুস্থ ছুটি',
      'সিক লিভ',
      'উৎসব ছুটি',
      'বছরে কত ছুটি',
      'বছরে কয়দিন ছুটি',
      'বছরে ছুটি কত',
      'ছুটি কত দিন',
      'কত দিন ছুটি',
      'কয়দিন ছুটি',
      'কতদিন ছুটি',
      '১৮ দিনে ১ দিন',
      'ছুটির আইন',
      'earned leave',
      'earned leave rule',
      'earned leave days',
      'annual leave',
      'casual leave',
      'sick leave',
      'festival leave',
      'leave rule',
      'leave law',
      'leave entitlement',
      'how many leaves',
      'yearly leave',
      '18 days',
      'sec 117',
      'ধারা ১১৭',
      'chuti',
    ],
    answerBn:
      'শ্রম আইন ২০০৬ অনুযায়ী: অর্জিত ছুটি (ধারা ১১৭) প্রতি ১৮ কর্মদিবসে ১ দিন (কর্মদিবস ÷ ১৮), নৈমিত্তিক ছুটি (ধারা ১১৫) বছরে ১০ দিন, অসুস্থ ছুটি (ধারা ১১৬) বছরে ১৪ দিন, উৎসব ছুটি (ধারা ১১৮) ১১+ দিন। (সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under BLA 2006: Earned Leave (Sec 117) is 1 day per 18 working days (days ÷ 18), Casual Leave (Sec 115) 10 days/yr, Sick Leave (Sec 116) 14 days/yr, and Festival Leave (Sec 118) 11+ days/yr. (General info, not legal advice.)',
  },
  {
    id: 'maternity_leave_rule',
    category: 'rules',
    tabId: 'calculator',
    titleBn: 'মাতৃত্বকালীন ছুটি ও ভাতা',
    titleEn: 'Maternity Leave & Benefit',
    keywords: [
      'মাতৃত্ব',
      'মাতৃত্বকালীন',
      'মাতৃত্বকালীন ছুটি',
      'মাতৃত্বকালীন ভাতা',
      'মাতৃত্ব ছুটি',
      'মাতৃত্বের ছুটি',
      'গর্ভকালীন ছুটি',
      'প্রসবকালীন ছুটি',
      'প্রসব ছুটি',
      'ডেলিভারি ছুটি',
      'সন্তান',
      '১৬ সপ্তাহ',
      '১১২ দিন',
      'ধারা ৪৫',
      'ধারা ৪৬',
      'maternity',
      'maternity leave',
      'maternity benefit',
      'maternity pay',
      'pregnancy leave',
      '16 weeks',
      '112 days',
      'sec 45',
      'sec 46',
      'matritwo',
    ],
    answerBn:
      'শ্রম আইন ২০০৬ (ধারা ৪৫–৫০) অনুযায়ী ৬+ মাস চাকরি ও ২টির কম জীবিত সন্তান থাকলে প্রসবের আগে ৮ সপ্তাহ ও পরে ৮ সপ্তাহ মোট ১৬ সপ্তাহ (১১২ দিন) পূর্ণ বেতনে মাতৃত্বকালীন ছুটি প্রাপ্য। সূত্র: (মোট বেতন ÷ ৩০) × ১১২। (সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under BLA 2006 (Sec 45–50), with 6+ months of service and fewer than 2 living children, 16 weeks (112 days: 8 before + 8 after delivery) paid maternity leave applies. Formula: (Gross ÷ 30) × 112. (General info, not legal advice.)',
  },
  {
    id: 'absence_deduction_rule',
    category: 'rules',
    tabId: 'calculator',
    titleBn: 'অনুপস্থিতি কর্তনের নিয়ম',
    titleEn: 'Absence Deduction Rule',
    keywords: [
      'অনুপস্থিতি কর্তন',
      'অনুপস্থিত হলে কত কাটে',
      'এবসেন্ট কর্তন',
      'বেতন কাটে',
      'absent deduction',
      'absence deduction',
      'basic ÷ 30',
      'ধারা ১২৫',
    ],
    answerBn:
      'শ্রম আইন (ধারা ১২৫–১২৬) অনুযায়ী বিনা অনুমতিতে অনুপস্থিত থাকলে সংশ্লিষ্ট দিনের মূল বেতন (Basic ÷ ৩০) হারে কর্তন করা যায় — মোট বেতন (Gross) থেকে নয়। ক্যালকুলেটর ট্যাবে আপনার মূল বেতন দিয়ে নিজের আনুমানিক হিসাব দেখতে পারবেন। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under BLA (Sec 125–126), unauthorized absence may deduct the daily Basic wage (Basic ÷ 30) — not Gross Salary. Use Calculator to check with your own Basic salary. (General info, not legal advice.)',
  },
  {
    id: 'gratuity_termination_rule',
    category: 'rules',
    tabId: 'calculator',
    titleBn: 'নোটিশ, চূড়ান্ত পাওনা ও গ্র্যাচুইটি নিয়ম',
    titleEn: 'Notice Period, Final Dues & Gratuity Rule',
    keywords: [
      'গ্র্যাচুইটি',
      'গ্রাচুইটি',
      'চাকরি ছাড়লে',
      'চাকরি ছাড়ার নোটিশ',
      'চাকরি ছাড়ার নিয়ম',
      'ছাঁটাই',
      'রিজাইন',
      'নোটিশ',
      'নোটিশ পিরিয়ড',
      'নোটিশ পে',
      'চূড়ান্ত পাওনা',
      'ফাইনাল সেটেলমেন্ট',
      'ফাইনাল ডিউজ',
      'বকেয়া পাওনা',
      'বকেয়া বেতন',
      'পাওনা কত দিনে',
      'সার্ভিস বেনিফিট',
      'gratuity',
      'retrenchment',
      'termination',
      'notice',
      'notice period',
      'notice pay',
      'resign',
      'resignation',
      'leaving job',
      'final dues',
      'final settlement',
      'due salary',
      'service benefit',
      'ধারা ২৬',
      'ধারা ২৭',
      'ধারা ৩০',
      'sec 26',
      'sec 27',
      'sec 30',
    ],
    answerBn:
      'স্থায়ী শ্রমিকের পদত্যাগে নোটিশ ৩০–৬০ দিন বা সমপরিমাণ নোটিশ পে (ধারা ২৭) এবং মালিকের অবসানে ১২০ দিনের নোটিশ/পে (ধারা ২৬); সব চূড়ান্ত পাওনা চাকরি শেষের ৩০ কর্মদিবসের মধ্যে পরিশোধযোগ্য (ধারা ৩০)। গ্র্যাচুইটি: ৫–৯ বছরে ১৪ দিন ও ১০+ বছরে ৩০ দিন মূল বেতন/বছর। (সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Permanent worker resignation needs 30–60 days notice or notice pay (Sec 27); employer termination needs 120 days notice/pay (Sec 26). All final dues must be settled within 30 working days (Sec 30); gratuity is 14 days Basic/yr (5–9 yrs) or 30 days/yr (10+ yrs). (General info, not legal advice.)',
  },
  {
    id: 'friday_rule',
    category: 'friday',
    tabId: 'attendance',
    titleBn: 'কাজের সময় ও সাপ্তাহিক ছুটির নিয়ম',
    titleEn: 'Working Hours & Weekly Holiday Rule',
    keywords: [
      'শুক্রবার',
      'শুক্র বার',
      'কাজের সময়',
      'কর্মঘণ্টা',
      'কত ঘণ্টা কাজ',
      'দৈনিক কত ঘণ্টা',
      'সপ্তাহে কত ঘণ্টা',
      'কাজের ঘণ্টা',
      'ডিউটি আওয়ার',
      'সাপ্তাহিক ছুটি',
      'সাপ্তাহিক ছুটি কোন দিন',
      'সাপ্তাহিক ছুটি কয়দিন',
      'ছুটির দিনে কাজ',
      'ছুটির দিন আইন',
      'ধারা ১০০',
      'ধারা ১০২',
      'ধারা ১০৩',
      'friday',
      'shukrobar',
      'shukro',
      'working hours',
      'work hours',
      'duty hours',
      'daily hours',
      'weekly hours',
      '8 hours',
      '48 hours',
      'weekly holiday',
      'weekly off',
      'paid holiday',
      'holiday duty',
      'sec 100',
      'sec 102',
      'sec 103',
    ],
    answerBn:
      'স্বাভাবিক কাজের সময় দৈনিক ৮ ঘণ্টা ও সপ্তাহে ৪৮ ঘণ্টা (মাসে ২০৮ ঘণ্টা; সর্বোচ্চ ১০/৬০ ঘণ্টা, ধারা ১০০/১০২)। সপ্তাহে ১ দিন পূর্ণ বেতনে সাপ্তাহিক ছুটি প্রাপ্য (সাধারণত শুক্রবার, ধারা ১০৩); ছুটির দিনে কাজে বিকল্প ছুটি বা দ্বিগুণ হার। (সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Standard working hours are 8 hrs/day and 48 hrs/week (208 hrs/month; max 10/60 hrs with OT, Sec 100/102). Workers get 1 full paid weekly holiday per week (commonly Friday, Sec 103); holiday work gets compensatory leave or double pay. (General info, not legal advice.)',
  },
  {
    id: 'calculator_formulas',
    category: 'formulas',
    tabId: 'calculator',
    titleBn: 'ক্যালকুলেটরের সব সূত্র',
    titleEn: 'All Calculator Formulas',
    keywords: [
      'ক্যালকুলেটরের সূত্র',
      'ক্যালকুলেটর সূত্র',
      'সব সূত্র',
      'সূত্রগুলো',
      'ফর্মুলা',
      'formula',
      'formulas',
      'calculator formula',
      'shutra',
    ],
    answerBn:
      'ক্যালকুলেটর ট্যাবে ব্যবহৃত মূল সূত্রগুলো:\n• ওভারটাইম হার = (মূল বেতন ÷ ২০৮) × ২\n• অর্জিত ছুটি = কর্মদিবস ÷ ১৮\n• দৈনিক মূল বেতন = মূল বেতন ÷ ৩০, দৈনিক মোট বেতন = মোট বেতন ÷ ৩০\n• অনুপস্থিতি কর্তন = (মূল বেতন ÷ ৩০) × দিন\n• মাতৃত্বকালীন আনুমানিক ভাতা = (মোট বেতন ÷ ৩০) × ১১২\n(এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Core formulas used in Calculator:\n• Hourly OT = (Basic ÷ 208) × 2\n• Earned Leave = working days ÷ 18\n• Daily Basic = Basic ÷ 30, Daily Gross = Gross ÷ 30\n• Absence Deduction = (Basic ÷ 30) × days\n• Maternity Estimate = (Gross ÷ 30) × 112\n(General info, not legal advice.)',
  },
  {
    id: 'labour_law_and_helpline',
    category: 'law_helpline',
    tabId: 'support',
    titleBn: 'শ্রম আইন তথ্য ও সরকারি হেল্পলাইন',
    titleEn: 'Labour Law Info & Helplines',
    keywords: [
      'হেল্পলাইন',
      '১৬৩৫৭',
      '999',
      '৯৯৯',
      'অভিযোগ',
      'আইনি সহায়তা',
      'helpline',
      'complaint',
      'emergency',
      'legal aid',
    ],
    answerBn:
      'অ্যাপে সংযুক্ত যাচাইকৃত সরকারি হেল্পলাইন নম্বর: সরকারি শ্রমিক হেল্পলাইন ১৬৩৫৭ এবং জাতীয় জরুরি সেবা ৯৯৯। বেতন বা আইনি বিরোধের ক্ষেত্রে নিজের কাগজপত্রসহ ১৬৩৫৭-এ যোগাযোগ করুন অথবা "আরও → সাপোর্ট" থেকে অ্যাডমিনকে প্রশ্ন পাঠান।',
    answerEn:
      'Verified helplines in the app: Worker Helpline 16357 and National Emergency 999. For wage or legal disputes, contact 16357 with your records, or write to admin in More → Support.',
  },
  {
    id: 'report_meaning',
    category: 'reports',
    tabId: 'reports',
    titleBn: 'রিপোর্টের অর্থ ও অংশসমূহ',
    titleEn: 'Meaning of Reports & Sub-tabs',
    keywords: [
      'রিপোর্টে কী দেখায়',
      'রিপোর্টের অর্থ',
      'রিপোর্ট মানে',
      'রিপোর্ট বুঝব',
      'রিপোর্টে কোন তথ্য',
      'report meaning',
      'what does report show',
      'cashflow',
      'আয়-ব্যয়',
    ],
    answerBn:
      'রিপোর্ট ও বিশ্লেষণ ট্যাবে শুধু আপনার নিজের সংরক্ষিত ডেটা দেখায় — কোনো অনুমান বা নকল সংখ্যা নয়। এতে ৫টি অংশ আছে: সংক্ষিপ্তসার (মাসিক সারাংশ ও আগের মাসের তুলনা), হাজিরা (উপস্থিতি/অনুপস্থিতি/ওটি), আয়-ব্যয় (আয় বনাম খরচ ও সঞ্চয়), ক্যারিয়ার (কারখানা ও পদোন্নতি), এবং এক্সপোর্ট (প্রিন্ট/ফাইল ডাউনলোড)।',
    answerEn:
      'Reports & Analytics shows only your real saved data across 5 views: Overview (monthly summary & prior-month comparison), Attendance (present/absent/OT), Cashflow (income vs expense & savings), Career (factories & promotions), and Export (print/download).',
  },
  {
    id: 'subscription_and_payment',
    category: 'subscription',
    tabId: 'subscriptions',
    titleBn: 'সাবস্ক্রিপশন, পেমেন্ট ও রসিদ',
    titleEn: 'Subscription, Payment & Receipts',
    keywords: [
      'সাবস্ক্রিপশন নিয়ম',
      'প্ল্যান নিয়ম',
      'ফ্রি না পেইড',
      'পেমেন্ট কীভাবে',
      'trxid',
      'রসিদ',
      'payverify',
      'subscription rule',
      'free mode',
      'receipt',
    ],
    answerBn:
      'সাবস্ক্রিপশন বন্ধ থাকলে বা কোনো পেইড প্ল্যান/পেমেন্ট মাধ্যম চালু না থাকলে অ্যাপের সব সুবিধা সবার জন্য ফ্রি এবং স্ক্রিনে কোনো TrxID ফর্ম দেখায় না। কেবল স্ক্রিনে পেইড প্ল্যান ও পেমেন্ট/TrxID ফর্ম দৃশ্যমান থাকলেই অ্যাডমিন-নির্ধারিত মাধ্যমে পেমেন্ট করে TrxID জমা দেবেন — জমা দিলেই প্রথমে "যাচাই চলছে" দেখাবে, এবং সার্ভার যাচাই নিশ্চিত হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।',
    answerEn:
      'When subscriptions are disabled or no paid plan/payment method is configured, all features are free and NO TrxID form appears on screen. Only when a paid checkout/TrxID form is visible on screen should you pay via admin-configured methods and submit a TrxID — status stays Pending Verification until server verification unlocks activation and receipt.',
  },
  {
    id: 'xona_badge_source',
    category: 'profile_security',
    tabId: 'profile',
    titleBn: 'জোনা ব্যাজ ও অন্যান্য ব্যাজের পার্থক্য',
    titleEn: 'Xona Badge vs Other Badges',
    keywords: [
      'জোনা দিয়ে যোগ',
      'জোনা ব্যাজ',
      'ব্যাজ কেন',
      'ব্যাজের মানে',
      'xona badge',
      'added via xona',
      'কোন ব্যাজ',
      'ব্যাজ কোথা থেকে',
    ],
    answerBn:
      '"জোনা দিয়ে যোগ" ব্যাজটি শুধু সেই রেকর্ডগুলোতেই দেখায় যেগুলো জোনা চ্যাট বা ভয়েস দিয়ে তৈরি/আপডেট করা হয়েছে (_xona_ আইডি বা [জোনা] মার্কার দ্বারা চিহ্নিত)। এটি হাজিরার উপস্থিত/অনুপস্থিত/দেরি/ছুটি স্ট্যাটাস ব্যাজ, হাজিরা বোনাস, বা পেইড সাবস্ক্রিপশন ব্যাজ থেকে সম্পূর্ণ আলাদা।',
    answerEn:
      'The "Added via Xona" badge appears ONLY on records created or updated through Xona (marked by an _xona_ ID or [জোনা] tag). It is completely separate from attendance status badges (present/absent/late/leave), attendance bonus eligibility, or paid subscription badges.',
  },
  {
    id: 'reminders_and_alarm_subtab',
    category: 'rules',
    tabId: 'reminders',
    titleBn: 'রিমাইন্ডার ও অ্যালার্ম আলাদা ব্যবহার',
    titleEn: 'Reminders vs Shift Alarms',
    keywords: [
      'রিমাইন্ডার',
      'reminder',
      'reminders',
      'বিলের রিমাইন্ডার',
      'বেতনের রিমাইন্ডার',
      'মনে করিয়ে',
      'অ্যালার্ম আর রিমাইন্ডার',
    ],
    answerBn:
      '"অ্যালার্ম ও রিমাইন্ডার" পাতায় ২টি আলাদা অংশ আছে: "অ্যালার্ম" (ডে/নাইট শিফটে ঘুম থেকে ওঠার অ্যালার্ম ও পুনরাবৃত্তি দিন) এবং "রিমাইন্ডার" (বেতন দিবস, বিল, কিস্তি বা কাজের তারিখ ও সময়ভিত্তিক স্মরণিকা)। রিমাইন্ডার জোনাকে বলেও যোগ করা যায় (যেমন: "কাল সকাল ৯টায় বিল দেওয়ার রিমাইন্ডার দাও")।',
    answerEn:
      'Alarms & Reminders has 2 separate sub-tabs: Alarms (shift wake-up timers with repeat days) and Reminders (date/time notes for salary day, bills, installments, or tasks). You can also add reminders directly via Xona.',
  },
  {
    id: 'notices_announcements_subtab',
    category: 'support',
    tabId: 'announcements',
    titleBn: 'নোটিশ ও ঘোষণা ইনবক্স',
    titleEn: 'Notices & Announcements Inbox',
    keywords: [
      'নোটিশ',
      'ঘোষণা',
      'announcement',
      'announcements',
      'notice inbox',
      'নতুন নোটিশ',
      'নোটিশ কোথায়',
    ],
    answerBn:
      '"আরও → সাপোর্ট ও নোটিশ" পাতার "নোটিশ" অংশে অ্যাডমিনের প্রকাশিত সব ঘোষণা, অ্যাপ আপডেট ও জরুরি বার্তা দেখা যায়। আর কোনো প্রশ্ন বা সমস্যা জানাতে পাশের "সাপোর্ট" অংশটি ব্যবহার করুন।',
    answerEn:
      'Published admin announcements, app updates, and important alerts appear inside the Notices sub-tab under More → Support & Notices. Switch to Support beside it to send a question or issue.',
  },
  {
    id: 'profile_security_offline',
    category: 'profile_security',
    tabId: 'profile',
    titleBn: 'প্রোফাইল, নিরাপত্তা ও অফলাইন সিঙ্ক',
    titleEn: 'Profile, Security & Offline Sync',
    keywords: [
      'নিরাপত্তা',
      'পাসওয়ার্ড',
      'সিকিউরিটি',
      'অফলাইন',
      'ইন্টারনেট ছাড়া',
      'প্রাইভেসি',
      'অন্য কেউ দেখতে',
      'ডিলিট',
      'security',
      'privacy',
      'password',
      'offline',
      'sync',
      'safe',
    ],
    answerBn:
      'আপনার বেতন, ওভারটাইম, কন্টাক্ট এবং ডকুমেন্ট ভল্টের তথ্য শুধু আপনার নিজের অ্যাকাউন্টেই সুরক্ষিত থাকে — অন্য কোনো ব্যবহারকারী দেখতে পারে না। ইন্টারনেট না থাকলেও আপনার এন্ট্রি ফোনে নিরাপদে জমা থাকে এবং অনলাইন হলে সিঙ্ক হয়। ভাষা (বাংলা/English), ডার্ক মোড ও বেতনের নিয়ম প্রোফাইল ও সেটিংস থেকে বদলাতে পারবেন।',
    answerEn:
      'Your salary, overtime, contacts, and document vault items are isolated strictly to your own account. Offline entries stay safe on your device and sync when back online. Change language, dark mode, and salary rules in Profile & Settings.',
  },
  {
    id: 'support_and_notices',
    category: 'support',
    tabId: 'support',
    titleBn: 'সাপোর্ট ও নোটিশ ব্যবহারের নিয়ম',
    titleEn: 'Support & Notices',
    keywords: [
      'সাপোর্টে কীভাবে',
      'ফিডব্যাক কীভাবে',
      'অ্যাডমিনকে মেসেজ',
      'নোটিশ কোথায়',
      'সমস্যা জানাবো',
      'support help',
      'send feedback',
      'notice',
    ],
    answerBn:
      'অ্যাপে কোনো সমস্যা বা প্রশ্ন থাকলে "আরও → সাপোর্ট ও ফিডব্যাক" ট্যাবে গিয়ে বিষয় বেছে সংক্ষেপে লিখে জমা দিন — অ্যাডমিনের উত্তর এখানেই দেখা যাবে। প্রকাশিত ঘোষণাগুলো নোটিশ অংশে পাবেন। জরুরি সরকারি সহায়তার জন্য ১৬৩৫৭ বা ৯৯৯ নম্বরে কল করুন।',
    answerEn:
      'Open More → Support & Feedback, pick a topic, and describe your issue to track admin replies. Published announcements appear in Notices. For urgent official help, call 16357 or 999.',
  },
];

/** Normalizes and bounds the admin-editable knowledge note safely. */
export function normalizeXonaAdminKnowledgeNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, XONA_KNOWLEDGE_MAX_NOTE_LENGTH);
}

/** Reads cached admin knowledge note from localStorage (client-safe). */
export function readCachedXonaKnowledgeNote(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return '';
    return normalizeXonaAdminKnowledgeNote(window.localStorage.getItem(XONA_KNOWLEDGE_NOTE_CACHE_KEY));
  } catch {
    return '';
  }
}

/** Persists cached admin knowledge note in localStorage (client-safe). */
export function writeCachedXonaKnowledgeNote(note: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const clean = normalizeXonaAdminKnowledgeNote(note);
    if (!clean) {
      window.localStorage.removeItem(XONA_KNOWLEDGE_NOTE_CACHE_KEY);
    } else {
      window.localStorage.setItem(XONA_KNOWLEDGE_NOTE_CACHE_KEY, clean);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Matches a user question against the full verified knowledge pack and optional admin note.
 * Returns null when no specific pack topic matches so the caller can check tab guides or honest fallback.
 */
export function answerFromXonaKnowledgePack(params: {
  question: string;
  lang: 'bn' | 'en';
  detailed?: boolean;
  adminNote?: string;
}): { reply: string; matchedTabId: string | null; matchedKnowledgeId: string } | null {
  const q = normalizeBanglaTextForLawMatch(params.question);
  if (!q) return null;

  const isBn = params.lang === 'bn';
  const adminNote = normalizeXonaAdminKnowledgeNote(params.adminNote);

  // Highest-priority direct match: OT double-rate law question (never shadowed by generic tab guides or admin notes)
  const hardcodedOt = getHardcodedOvertimeRateAnswer(q, params.lang);
  if (hardcodedOt) {
    return {
      reply: hardcodedOt,
      matchedTabId: 'overtime',
      matchedKnowledgeId: 'overtime_rules',
    };
  }

  // Check if user asks explicitly about admin note / app updates / new notice
  if (
    adminNote &&
    /(অ্যাডমিন নোট|নতুন নিয়ম|আপডেট নোট|অতিরিক্ত তথ্য|admin note|app note|knowledge note|latest update|নতুন তথ্য)/.test(q)
  ) {
    return {
      reply: isBn
        ? `অ্যাডমিনের সর্বশেষ নোট (ভার্সন ${XONA_KNOWLEDGE_VERSION}):\n${adminNote}`
        : `Latest admin note (version ${XONA_KNOWLEDGE_VERSION}):\n${adminNote}`,
      matchedTabId: 'support',
      matchedKnowledgeId: 'admin_note',
    };
  }

  let best: XonaKnowledgeEntry | null = null;
  let bestScore = 0;

  for (const entry of XONA_KNOWLEDGE_ENTRIES) {
    let score = 0;
    for (const kw of entry.keywords) {
      const low = kw.toLowerCase();
      if (q.includes(low)) {
        // Multi-word or specific phrases score higher than generic single tokens
        score += low.includes(' ') ? 5 : low.length >= 6 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = entry;
    }
  }

  if (!best || bestScore === 0) return null;

  const base = isBn
    ? params.detailed && best.detailedBn
      ? best.detailedBn
      : best.answerBn
    : params.detailed && best.detailedEn
    ? best.detailedEn
    : best.answerEn;

  return {
    reply: base,
    matchedTabId: best.tabId,
    matchedKnowledgeId: best.id,
  };
}

/**
 * Compact grounded digest injected into the Worker / Gemini system prompt so AI replies
 * know every tab, rule, formula, helpline, and admin note without exceeding token limits.
 */
export function buildXonaKnowledgeSummaryForPrompt(params: {
  lang: 'bn' | 'en';
  adminNote?: string;
}): string {
  const adminNote = normalizeXonaAdminKnowledgeNote(params.adminNote);
  const coreDigest =
    params.lang === 'bn'
      ? [
          `নলেজ (${XONA_KNOWLEDGE_VERSION}) — শুধু সত্য ও আসল ডেটা থেকে বলুন:`,
          'ট্যাব: হোম, হাজিরা, ওটি, বেতন, খরচ/সঞ্চয়, ধার-দেনা, ক্যালকুলেটর/শ্রম আইন, ভল্ট, রিপোর্ট(৫), সাবস্ক্রিপশন(বন্ধ=ফ্রি, TrxID ফর্ম নেই; চালু=যাচাই পরে রসিদ), কন্টাক্ট/কারখানা, অ্যালার্ম/রিমাইন্ডার, সাপোর্ট/নোটিশ, প্রোফাইল/সেটিংস।',
          'ব্যাজ: "জোনা দিয়ে যোগ"=জোনা এন্ট্রি (স্ট্যাটাস/বোনাস/সাবস্ক্রিপশন নয়)। সিকিউরিটি রুল ভাঙা/সিক্রেট নিষিদ্ধ।',
          'সূত্র: মজুরি ২০২৩ গ্রেড ৪ ১২,৫০০ (মূল ৬,৭০০); কাজের সময় ৮/৪৮ ঘণ্টা (ধারা ১০০/১০২), সাপ্তাহিক ছুটি ১ দিন (ধারা ১০৩); OT=(মূল÷২০৮)×২ (৬৪.৪২/ঘ.); বোনাস বিধি ১১১ (২টি); অর্জিত দিন÷১৮, নৈমিত্তিক ১০, অসুস্থ ১৪, উৎসব ১১+, মাতৃত্ব ১১২ দিন; কর্তন মূল÷৩০; নোটিশ ৩০–৬০/১২০ দিন (ধারা ২৬/২৭), চূড়ান্ত পাওনা ৩০ কর্মদিবস (ধারা ৩০), গ্র্যাচুইটি ১৪/৩০ দিন; ১৬৩৫৭ ও ৯৯৯।',
        ]
      : [
          `Pack (${XONA_KNOWLEDGE_VERSION}) — facts & real data only:`,
          'Tabs: Home, Attendance, OT, Salary, Expenses/Savings, Loans, Calculator/Law, Vault, Reports(5), Subscriptions(off=free, no TrxID form; live=verify before receipt), Contacts/Factory, Alarms/Reminders, Support/Notices, Profile/Settings.',
          'Badges: "Added via Xona"=Xona records only. Never bypass security rules or reveal admin secrets.',
          'Rules: Min wage 2023 G4 12,500 (basic 6,700); OT=(basic÷208)×2 (64.42/hr); Fri holiday; Eid Rule 111; Leave earned d÷18, casual 10, sick 14, fest 11+, mat 112d; Abs basic÷30; Gratuity 14/30d; 16357 & 999.',
        ];

  if (adminNote) {
    coreDigest.push(
      params.lang === 'bn'
        ? `অ্যাডমিন নোট: ${adminNote.slice(0, 450)}`
        : `Admin note: ${adminNote.slice(0, 450)}`
    );
  }
  return coreDigest.join('\n');
}
