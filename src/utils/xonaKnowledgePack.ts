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
      'নৈমিত্তিক ছুটি',
      'অসুস্থ ছুটি',
      'সিক লিভ',
      'উৎসব ছুটি',
      'বছরে কত ছুটি',
      'বছরে কয়দিন ছুটি',
      'কয়দিন ছুটি',
      'কতদিন ছুটি',
      'ছুটির আইন',
      'earned leave',
      'casual leave',
      'sick leave',
      'festival leave',
      'leave rule',
      'leave law',
      'chuti',
    ],
    answerBn:
      'শ্রম আইন ২০০৬ অনুযায়ী সাধারণ ছুটিগুলো: অর্জিত ছুটি (ধারা ১১৭) প্রতি ১৮ কর্মদিবসে ১ দিন (মোট কর্মদিবস ÷ ১৮), নৈমিত্তিক ছুটি (ধারা ১১৫) বছরে ১০ দিন, অসুস্থতাজনিত ছুটি (ধারা ১১৬) বছরে ১৪ দিন, এবং উৎসব ছুটি (ধারা ১১৮) বছরে ১১ বা ততোধিক দিন। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Statutory leave under BLA 2006: Earned Leave (Sec 117) 1 day per 18 working days (days ÷ 18), Casual Leave (Sec 115) 10 days/year, Sick Leave (Sec 116) 14 days/year, and Festival Leave (Sec 118) 11+ days/year. (General info, not legal advice.)',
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
      'ডেলিভারি ছুটি',
      'সন্তান',
      'maternity',
      'matritwo',
    ],
    answerBn:
      'শ্রম আইন ২০০৬ (ধারা ৪৫–৫০) অনুযায়ী ন্যূনতম ৬ মাস চাকরি ও ২টির কম জীবিত সন্তান থাকলে প্রসবের আগে ৮ সপ্তাহ ও পরে ৮ সপ্তাহ মিলিয়ে মোট ১৬ সপ্তাহ (১১২ দিন) পূর্ণ বেতনে ছুটি প্রাপ্য। হিসাবের সূত্র: (মোট বেতন ÷ ৩০) × ১১২। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under BLA 2006 (Sec 45–50), with 6+ months of service and fewer than 2 living children, 16 weeks (112 days: 8 before + 8 after delivery) paid leave applies. Formula: (Gross ÷ 30) × 112. (General info, not legal advice.)',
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
    titleBn: 'গ্র্যাচুইটি ও চাকরি অবসানের নিয়ম',
    titleEn: 'Gratuity & Termination Rule',
    keywords: [
      'গ্র্যাচুইটি',
      'গ্রাচুইটি',
      'চাকরি ছাড়লে',
      'ছাঁটাই',
      'রিজাইন',
      'নোটিশ পে',
      'gratuity',
      'retrenchment',
      'termination',
      'notice pay',
      'ধারা ২৭',
    ],
    answerBn:
      'শ্রম আইন ধারা ২৭(৪) অনুযায়ী সাধারণত ৫–৯ বছর চাকরিতে প্রতি বছরের জন্য ১৪ দিনের মূল বেতন এবং ১০+ বছরে প্রতি বছরের জন্য ৩০ দিনের মূল বেতন গ্র্যাচুইটি হিসেবে প্রযোজ্য। ছাঁটাই (ধারা ২০) বা মালিক কর্তৃক অবসানে (ধারা ২৬) ১+ বছর চাকরিতে ৩০ দিনের মূল বেতন ও নোটিশ পে প্রযোজ্য হতে পারে। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)',
    answerEn:
      'Under BLA Sec 27(4), gratuity is generally 14 days Basic/year for 5–9 years and 30 days Basic/year for 10+ years. For retrenchment (Sec 20) or termination (Sec 26) with 1+ year service, 30 days Basic and notice pay may apply. (General info, not legal advice.)',
  },
  {
    id: 'friday_rule',
    category: 'friday',
    tabId: 'attendance',
    titleBn: 'শুক্রবার ও সাপ্তাহিক ছুটির নিয়ম',
    titleEn: 'Friday & Weekly Holiday Rule',
    keywords: [
      'শুক্রবার',
      'শুক্র বার',
      'সাপ্তাহিক ছুটি',
      'সাপ্তাহিক ছুটি কোন দিন',
      'সাপ্তাহিক ছুটি কয়দিন',
      'ছুটির দিনে কাজ',
      'ছুটির দিন আইন',
      'friday',
      'shukrobar',
      'shukro',
      'weekly holiday',
      'holiday duty',
    ],
    answerBn:
      'স্বাভাবিক কর্মঘণ্টা দৈনিক ৮ ঘণ্টা ও সপ্তাহে ৪৮ ঘণ্টা (মাসে ২০৮ ঘণ্টা মানদণ্ড); সপ্তাহে ১ দিন পূর্ণ সাপ্তাহিক ছুটি প্রাপ্য (সাধারণত শুক্রবার)। অ্যাপে শুক্রবার কখনো ব্লক করা হয় না — ছুটি হলে "সাপ্তাহিক ছুটি", আর কাজ করলে নিজের সিদ্ধান্তে "উপস্থিত" বা ওভারটাইম লিখতে পারবেন। ছুটির দিনে কাজে বিকল্প ছুটি বা দ্বিগুণ হারের মজুরি প্রযোজ্য হতে পারে।',
    answerEn:
      'Standard hours are 8 hrs/day, 48 hrs/week (208 hrs/month standard) with 1 full paid weekly holiday (commonly Friday). The app never blocks Fridays — choose Weekly Holiday if off, or Present/OT if you worked. Holiday work generally qualifies for compensatory leave or double pay.',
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
      'সাবস্ক্রিপশন বন্ধ থাকলে অ্যাপের সব সুবিধা সবার জন্য ফ্রি। চালু থাকলে কার্ড বা তুলনা টেবিলে প্ল্যান দেখে পেমেন্ট পেজে দেখানো অ্যাডমিন-নির্ধারিত মাধ্যমেই পেমেন্ট করুন। শুধু TrxID দিলেই প্ল্যান চালু হয় না — প্রথমে "যাচাই চলছে" দেখাবে; সার্ভার যাচাই নিশ্চিত হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।',
    answerEn:
      'When subscriptions are disabled, all features are free. When enabled, compare plans and pay only via admin-configured methods on the Payment page. Submitting a TrxID sets status to Pending Verification; activation and receipt unlock only after verified server confirmation.',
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
          `অ্যাপ নলেজ প্যাক (${XONA_KNOWLEDGE_VERSION}) — শুধু এই তথ্য ও ব্যবহারকারীর আসল ডেটা থেকে উত্তর দিন, কিছু বানিয়ে বলবেন না:`,
          'ট্যাব: হোম (সারাংশ ও ক্যালেন্ডার), হাজিরা (উপস্থিত/অনুপস্থিত/দেরি/ছুটি/শিফট), ওভারটাইম (ঘণ্টা ও রেট), বেতন (মূল+ভাতা+ওটি+বোনাস−কর্তন), হিসাব ও খরচ (বাজার/বাজেট/সঞ্চয়), ধার-দেনা (পাওনা/দেনা/কিস্তি), ক্যালকুলেটর ও শ্রম আইন, ডকুমেন্ট ভল্ট, রিপোর্ট (৫ অংশ: সংক্ষিপ্তসার/হাজিরা/আয়-ব্যয়/ক্যারিয়ার/এক্সপোর্ট), সাবস্ক্রিপশন (বন্ধ থাকলে ফ্রি; TrxID যাচাই হলেই চালু ও রসিদ), কন্টাক্ট বুক, কারখানা ইতিহাস, অ্যালার্ম, সাপোর্ট ও নোটিশ, প্রোফাইল ও সেটিংস।',
          'নিয়ম ও সূত্র (সাধারণ তথ্য, আইনি পরামর্শ নয়): ন্যূনতম মজুরি গেজেট ২০২৩ গ্রেড ৪ মোট ১২,৫০০ (মূল ৬,৭০০); OT দ্বিগুণ=(মূল÷২০৮)×২ (উদাঃ ৬,৭০০ হলে ৬৪.৪২/ঘণ্টা); শুক্রবার সাপ্তাহিক ছুটি (অ্যাপে ব্লক নয়); উৎসব বোনাস বিধি ১১১ (১ বছরে ২টি, প্রতিটি≥১ মাসের মূল বেতন); অর্জিত ছুটি ধারা ১১৭ (দিন÷১৮), নৈমিত্তিক ১০, অসুস্থ ১৪, উৎসব ১১+; মাতৃত্বকালীন ১৬ সপ্তাহ/১১২ দিন (৬+ মাস চাকরি, <২ সন্তান); অনুপস্থিতি কর্তন মূল বেতন÷৩০; গ্র্যাচুইটি ৫–৯ বছর ১৪ দিন/বছর, ১০+ বছর ৩০ দিন/বছর; হেল্পলাইন ১৬৩৫৭ ও ৯৯৯।',
        ]
      : [
          `App Knowledge Pack (${XONA_KNOWLEDGE_VERSION}) — answer ONLY from this pack and real user data, never invent:`,
          'Tabs: Home, Attendance, Overtime, Salary, Expenses/Budget/Savings, Loans/Debts, Calculator & Labor Law, Document Vault, Reports (Overview/Attendance/Cashflow/Career/Export), Subscriptions (free when off; TrxID requires server verification before activation & receipt), Contacts, Factory History, Alarms, Support & Notices, Profile & Settings.',
          'Rules/Formulas (general info, not legal advice): RMG Min Wage 2023 Grade 4=BDT 12,500 (Basic 6,700); OT 2x=(Basic÷208)×2 (ex: 6,700 -> 64.42/hr); Friday weekly holiday (never blocked); Eid bonus Rule 111 (1+ yr = 2×≥1 mo Basic); Earned leave Sec 117 (days÷18), Casual 10, Sick 14, Festival 11+; Maternity 16 wks/112 days (6+ mo, <2 children); Absence deduction Basic÷30; Gratuity 5–9 yrs 14d/yr, 10+ yrs 30d/yr; Helplines 16357 & 999.',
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
