/**
 * Grounded In-App Guide Knowledge Base for জোনা (Xona).
 * Strictly derived from Shromik Sathi's own features and help copy ONLY.
 * NEVER invents salary numbers, wage rates, or unverified legal figures.
 * Safe for both client and server imports.
 */
import type { MoreSubView, NavTab } from '../types';

export type XonaVoiceProfileId =
  | 'soft_female_bn'
  | 'clear_female_bn'
  | 'warm_female_en'
  | 'browser_default';

export type XonaRichBlock =
  | {
      type: 'table';
      title?: string;
      headers: string[];
      rows: Array<Array<string | number>>;
      highlightLastRow?: boolean;
    }
  | {
      type: 'progress';
      label: string;
      valueLabel: string;
      percent: number;
      tone?: 'emerald' | 'amber' | 'rose';
      subtext?: string;
    }
  | {
      type: 'mini_chart';
      title: string;
      items: Array<{
        label: string;
        value: number;
        valueLabel: string;
        percent: number;
        tone?: 'emerald' | 'teal' | 'amber' | 'sky' | 'rose';
      }>;
    };

export interface XonaVoiceOption {
  id: XonaVoiceProfileId;
  labelBn: string;
  labelEn: string;
  langPref: string;
  rate: number;
  pitch: number;
}

export const XONA_VOICE_OPTIONS: XonaVoiceOption[] = [
  {
    id: 'soft_female_bn',
    labelBn: 'কোমল ও ভদ্র বাংলা নারী কণ্ঠ (bn-BD, ডিফল্ট)',
    labelEn: 'Soft Polite Bangla Female (bn-BD, Default)',
    langPref: 'bn-BD',
    rate: 0.95,
    pitch: 1.05,
  },
  {
    id: 'clear_female_bn',
    labelBn: 'স্পষ্ট বাংলা নারী কণ্ঠ (bn-IN)',
    labelEn: 'Clear Bangla Female (bn-IN)',
    langPref: 'bn-IN',
    rate: 0.95,
    pitch: 1.05,
  },
  {
    id: 'warm_female_en',
    labelBn: 'ইংরেজি নারী কণ্ঠ (উষ্ণ)',
    labelEn: 'Warm English Female',
    langPref: 'en-US',
    rate: 0.94,
    pitch: 1.06,
  },
  {
    id: 'browser_default',
    labelBn: 'ব্রাউজার ডিফল্ট কণ্ঠ',
    labelEn: 'Browser Default Voice',
    langPref: 'bn-BD',
    rate: 0.95,
    pitch: 1.0,
  },
];

export const XONA_ASSISTANT_NAME_BN = 'জোনা';
export const XONA_DEFAULT_VOICE: XonaVoiceProfileId = 'soft_female_bn';
export const XONA_DEFAULT_WORKER_URL = 'https://shromik-sathi.sadikulislam45974.workers.dev';
export const XONA_DAILY_WORKER_LIMIT = 25;

export const XONA_WORKER_DOWN_REPLY_BN =
  'দুঃখিত, এই মুহূর্তে জোনার সার্ভার সাড়া দিচ্ছে না। আপনার মেসেজটি সেভ রাখা হয়েছে — সংযোগ ফিরলে আবার পাঠানো হবে, অথবা চাইলে নিচে "আবার চেষ্টা করুন" চাপুন। তবে অ্যাপের গাইড, হাজিরা, বেতন ও হিসাব অফলাইনেও কাজ করে!';
export const XONA_WORKER_DOWN_REPLY_EN =
  'Sorry, the Xona server is not responding right now. Your message is safely saved — it will be retried when back online, or tap "Retry" below. App guides, attendance, salary, and expenses still work offline!';

export const XONA_RETRYING_BN = 'একটু অপেক্ষা করুন, আবার চেষ্টা করছি…';
export const XONA_RETRYING_EN = 'Please wait a moment, trying again…';
export const XONA_OFFLINE_QUEUED_BN =
  'এখন ইন্টারনেট সংযোগ নেই। আপনার মেসেজটি সেভ রাখা হয়েছে — নেট ফিরলেই আবার পাঠিয়ে দেবো, অথবা নিচে "আবার চেষ্টা করুন" চাপুন। অ্যাপের গাইড, হাজিরা, বেতন ও হিসাব অফলাইনেও চালু আছে।';
export const XONA_OFFLINE_QUEUED_EN =
  'You appear to be offline. Your message is safely queued and will be sent automatically once connected, or tap "Retry" below. App guides, attendance, salary, and expenses still work offline.';
export const XONA_RETRY_BUTTON_BN = 'আবার চেষ্টা করুন';
export const XONA_RETRY_BUTTON_EN = 'Retry';

export const XONA_PRIMARY_MODEL = 'gemini-2.5-flash';
export const XONA_FALLBACK_MODEL = 'gemini-2.5-flash-lite';
export const XONA_WORKER_MODELS = [XONA_PRIMARY_MODEL, XONA_FALLBACK_MODEL] as const;
export const XONA_DEFAULT_MAX_RETRIES = 2;
export const XONA_DEFAULT_RETRY_DELAYS_MS = [450, 900] as const;

export const XONA_DAILY_LIMIT_REPLY_BN =
  'আজকের জন্য আপনার জোনা প্রশ্ন সীমা (২৫টি) শেষ হয়েছে। আগামীকাল আবার নতুন প্রশ্ন করতে পারবেন। তবে অ্যাপের কুইক গাইড ও হিসাব-সংরক্ষণের কমান্ড এখনো ব্যবহার করতে পারবেন!';
export const XONA_DAILY_LIMIT_REPLY_EN =
  'You have reached today’s Xona question limit (25). You can ask new questions again tomorrow — quick tab guides and action commands still work anytime!';

export interface XonaPublicConfig {
  enabled: boolean;
  assistantNameBn: string;
  voiceProfile: XonaVoiceProfileId;
  hasExternalAi: boolean;
  workerUrl?: string;
  updatedAt: string | null;
}

export interface XonaAdminStatus {
  enabled: boolean;
  assistantNameBn: string;
  voiceProfile: XonaVoiceProfileId;
  apiBaseUrl: string;
  hasConnectionKey: boolean;
  connectionKeyMasked: string;
  lastTestStatus: 'untested' | 'ok' | 'failed';
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  persistenceMode: 'env_and_runtime' | 'runtime_memory' | 'firestore';
}

export interface XonaTabGuide {
  id: string;
  labelBn: string;
  labelEn: string;
  keywords: string[];
  whatIsBn: string;
  whatIsEn: string;
  stepsBn: string[];
  stepsEn: string[];
  exampleBn: string;
  exampleEn: string;
  quickChipsBn: string[];
  quickChipsEn: string[];
}

export const XONA_UNKNOWN_REPLY_BN =
  'দুঃখিত, এই তথ্যটি অ্যাপের গাইডে নেই। আমি অনুমান করে কোনো বেতন বা আইনের সংখ্যা বলি না। সঠিক ও অফিসিয়াল তথ্যের জন্য অ্যাপের "সাপোর্ট ও ফিডব্যাক" ট্যাব দেখুন অথবা সরকারি শ্রমিক হেল্পলাইন ১৬৩৫৭ (জরুরি ক্ষেত্রে ৯৯৯) নম্বরে যোগাযোগ করুন।';

export const XONA_UNKNOWN_REPLY_EN =
  'Sorry, that detail is not in the app guide. I never guess salary or legal numbers. For official information, please check the Support tab or call the govt worker helpline 16357 (emergency 999).';

/** Verified real helplines referenced inside Shromik Sathi UI. */
export const XONA_VERIFIED_HELPLINES = [
  { labelBn: 'সরকারি শ্রমিক হেল্পলাইন', labelEn: 'Worker Helpline', number: '16357' },
  { labelBn: 'জরুরি সেবা', labelEn: 'National Emergency', number: '999' },
];

export const XONA_TAB_GUIDES: XonaTabGuide[] = [
  {
    id: 'dashboard',
    labelBn: 'হোম',
    labelEn: 'Home',
    keywords: ['হোম', 'ড্যাশবোর্ড', 'home', 'dashboard', 'শুরু', 'ওভারভিউ', 'overview', 'ক্যালেন্ডার'],
    whatIsBn:
      'হোম হলো আপনার দৈনন্দিন সারাংশের পাতা। এখানে চলতি মাসের হাজিরা, ওভারটাইম, বেতনের হিসাব, খরচ, হোম ক্যালেন্ডার ও দ্রুত এন্ট্রি বাটন এক নজরে দেখা যায়।',
    whatIsEn:
      'Home shows your monthly summary at a glance: attendance, overtime, salary estimate, expenses, calendar, and quick-entry actions.',
    stepsBn: [
      'উপরের কার্ডগুলোতে আপনার মাসের মোট উপস্থিতি, ওভারটাইম ঘণ্টা ও খরচের অবস্থা দেখুন।',
      'হোম ক্যালেন্ডারে যেকোনো তারিখে ট্যাপ করে ওই দিনের হাজিরা বা ওটি দ্রুত যোগ করুন।',
      'নিচের মাঝের "+" বাটন চেপে এক ট্যাপে হাজিরা, ওভারটাইম বা খরচ এন্ট্রি দিন।',
    ],
    stepsEn: [
      'Check monthly totals in the top summary cards.',
      'Tap any date on the home calendar to jump to that day.',
      'Use the center "+" button to add attendance, overtime, or an expense quickly.',
    ],
    exampleBn: 'উদাহরণ: কাজ শেষে বাড়িতে এসে হোম থেকে "+" চেপে আজকের ওভারটাইম ঘণ্টা লিখে সংরক্ষণ করুন।',
    exampleEn: 'Example: After your shift, open Home and tap "+" to log today’s overtime hours.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'হোম ক্যালেন্ডার কীভাবে ব্যবহার করবো?', 'দ্রুত এন্ট্রি কীভাবে দেবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I use the home calendar?', 'How do I add a quick entry?'],
  },
  {
    id: 'attendance',
    labelBn: 'হাজিরা',
    labelEn: 'Attendance',
    keywords: ['হাজিরা', 'attendance', 'উপস্থিত', 'অনুপস্থিত', 'ছুটি', 'দেরি', 'শিফট', 'shift', 'বোনাস'],
    whatIsBn:
      'হাজিরা ট্যাবে আপনার প্রতিদিনের উপস্থিতি, অনুপস্থিতি, দেরি, সরকারি বা সাপ্তাহিক ছুটি, শিফট (ডে/নাইট/জেনারেল) এবং একই পাতার ওভারটাইম সাব-ট্যাবে অতিরিক্ত কাজের ঘণ্টা সংরক্ষণ করা হয়।',
    whatIsEn:
      'Attendance tracks your daily present, absent, late, holiday, approved leave, shift status, and extra hours in the Overtime sub-tab.',
    stepsBn: [
      'ক্যালেন্ডার বা তালিকা থেকে নির্দিষ্ট তারিখ বাছাই করুন।',
      'উপস্থিত, অনুপস্থিত, দেরি বা ছুটির সঠিক অবস্থা নির্বাচন করুন।',
      'অতিরিক্ত কাজ করলে উপরের "ওভারটাইম" সাব-ট্যাবে গিয়ে ওটি ঘণ্টা লিখুন।',
      'শেষে "সংরক্ষণ করুন" বাটনে চাপ দিন — কোনো দিনের তথ্য বদলাতে সেই তারিখে আবার ট্যাপ করে এডিট ও সেভ করুন।',
      'শুক্রবার নিয়ম: শুক্রবার সাধারণত সাপ্তাহিক ছুটি; সেদিন ডিউটি করলে "উপস্থিত" বা ওভারটাইম হিসেবে নিজের সিদ্ধান্তে লিখুন (অ্যাপ কখনো ব্লক করে না)।',
    ],
    stepsEn: [
      'Pick a date from the calendar or list.',
      'Select present, absent, late, holiday, or approved leave.',
      'If you worked extra hours, open the Overtime sub-tab and enter your OT hours.',
      'Tap Save — to edit a day later, tap that date again, update, and save.',
      'Friday rule: Fridays are usually Weekly Holiday, or you can mark Present/OT if you worked (never blocked).',
    ],
    exampleBn: 'উদাহরণ: সাধারণ দিনে "উপস্থিত" দিয়ে সেভ করুন; আর শুক্রবার ছুটি থাকলে "সাপ্তাহিক ছুটি", কাজ করলে "উপস্থিত" বা ওভারটাইম সাব-ট্যাবে ঘণ্টা লিখুন।',
    exampleEn: 'Example: Mark regular workdays Present and save; on Friday mark Weekly Holiday if off, or Present/OT if you worked.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'ছুটি কীভাবে যোগ করবো?', 'হাজিরা বোনাস কীভাবে দেখবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I mark leave?', 'How does attendance bonus work?'],
  },
  {
    id: 'overtime',
    labelBn: 'ওভারটাইম',
    labelEn: 'Overtime',
    keywords: ['ওভারটাইম', 'ওটি', 'overtime', 'ot', 'ঘণ্টা', 'রেট', 'দ্বিগুণ', '208'],
    whatIsBn:
      'ওভারটাইম ট্যাবে আপনি প্রতিদিনের অতিরিক্ত কাজের ঘণ্টা লিখে রাখতে পারেন এবং আপনার সংরক্ষিত মূল বেতনের ভিত্তিতে আনুমানিক ওটি টাকা দেখতে পারেন।',
    whatIsEn:
      'Overtime logs your extra working hours each day and estimates OT pay from your saved basic salary.',
    stepsBn: [
      'তারিখ বেছে নিয়ে সেদিন কত ঘণ্টা ওভারটাইম করেছেন তা লিখুন।',
      'অ্যাপটি আপনার প্রোফাইলের মূল বেতন অনুযায়ী শ্রম আইনের সূত্র (মূল বেতন ÷ ২০৮) × ২ ব্যবহার করে হিসাব করে; চাইলে কাস্টম রেটও দিতে পারবেন।',
      'সংরক্ষণ করুন—ইন্টারনেট না থাকলেও ফোনে জমা থাকবে এবং পরে সিঙ্ক হবে।',
    ],
    stepsEn: [
      'Choose a date and enter your extra overtime hours.',
      'The app estimates OT using (Basic ÷ 208) × 2 from your profile, or your custom rate.',
      'Save it — offline entries stay safe on your device and sync when back online.',
    ],
    exampleBn: 'উদাহরণ: আজ কাজ শেষে অতিরিক্ত ঘণ্টা লিখে নোট হিসেবে লাইন বা কাজের বিবরণ যোগ করে রাখুন।',
    exampleEn: 'Example: Enter extra hours after your shift and add a short note if needed.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'ওভারটাইম রেট কীভাবে হিসাব হয়?', 'কাস্টম ওটি রেট কীভাবে দেবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How is OT rate calculated?', 'How do I set a custom rate?'],
  },
  {
    id: 'salary',
    labelBn: 'বেতন',
    labelEn: 'Salary',
    keywords: ['বেতন', 'পে-স্লিপ', 'পেস্লিপ', 'salary', 'payslip', 'ভাতা', 'অগ্রিম', 'কর্তন', 'payment', 'পেমেন্ট'],
    whatIsBn:
      'বেতন ট্যাবে আপনার মাসিক মূল বেতন, ভাতা, বোনাস, ওভারটাইম, অগ্রিম কর্তন এবং হাতে পাওয়া টাকার আনুমানিক হিসাব ও প্রাপ্ত বেতনের রেকর্ড রাখা যায়।',
    whatIsEn:
      'Salary helps track your basic pay, allowances, bonuses, overtime, deductions, estimated net pay, and received salary payments.',
    stepsBn: [
      'প্রোফাইল থেকে আপনার কারখানার মূল বেতন ও ভাতাগুলো একবার সঠিকভাবে বসান।',
      'বেতন পাওয়ার পর "পেমেন্ট যোগ করুন" দিয়ে তারিখ, পরিমাণ ও মাধ্যম লিখে রাখুন।',
      'চাইলে পে-স্লিপের সাথে নিজের হিসাব মিলিয়ে দেখতে পারেন; মনে রাখবেন এটি ব্যক্তিগত আনুমানিক হিসাব।',
    ],
    stepsEn: [
      'Enter your factory basic salary and allowances in your Profile.',
      'Log each salary payment with date, amount, and method.',
      'Compare the estimate against your factory payslip (personal estimate only).',
    ],
    exampleBn: 'উদাহরণ: বেতন পাওয়ার দিন বিকাশ/ব্যাংক বা নগদ মাধ্যম বেছে নিয়ে প্রাপ্ত পরিমাণ সংরক্ষণ করুন।',
    exampleEn: 'Example: On payday, record the amount received and whether it was cash, bank, or mobile wallet.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'বেতন পাওয়ার রেকর্ড কীভাবে রাখবো?', 'পে-স্লিপের সাথে কীভাবে মেলাবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I log received salary?', 'How do I match my payslip?'],
  },
  {
    id: 'expenses',
    labelBn: 'হিসাব ও খরচ',
    labelEn: 'Expenses & Finance',
    keywords: ['হিসাব', 'খরচ', 'সঞ্চয়', 'expense', 'expenses', 'budget', 'saving', 'savings', 'বাজার', 'ভাড়া', 'finance'],
    whatIsBn:
      'হিসাব ট্যাবে প্রতিদিনের বাজার, ঘরভাড়া, খাবার, চিকিৎসা বা পারিবারিক খরচ এবং মাসিক সঞ্চয়ের লক্ষ্য ট্র্যাক করা যায়।',
    whatIsEn:
      'Expenses & Finance tracks daily spending (food, rent, medical, family) and your monthly savings goals.',
    stepsBn: [
      '"খরচ যোগ করুন" বাটনে ট্যাপ করে পরিমাণ, ক্যাটাগরি (যেমন: বাজার/ভাড়া) ও তারিখ দিন।',
      'মাসিক বাজেট লক্ষ্যমাত্রা সেট করলে আয়ের তুলনায় খরচ কত হলো তা সহজে দেখা যায়।',
      'সঞ্চয় অংশে লক্ষ্য তৈরি করে প্রতি মাসে জমানো টাকা আপডেট করুন।',
    ],
    stepsEn: [
      'Tap Add Expense to log amount, category, and date.',
      'Set a monthly budget target to compare spending against earnings.',
      'Use Savings to track deposits toward your personal goals.',
    ],
    exampleBn: 'উদাহরণ: প্রতিদিনের বাজার বা রিকশা ভাড়া সাথে সাথে লিখে রাখলে মাস শেষে টাকা কোথায় গেল তা পরিষ্কার থাকে।',
    exampleEn: 'Example: Log groceries or rent right away so you know where your money went each month.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'সঞ্চয়ের লক্ষ্য কীভাবে বানাবো?', 'মাসিক বাজেট কীভাবে দেখবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I create a savings goal?', 'How do I check my budget?'],
  },
  {
    id: 'more',
    labelBn: 'আরও',
    labelEn: 'More Hub',
    keywords: ['আরও', 'more', 'মেনু', 'menu', 'অন্যান্য'],
    whatIsBn:
      'আরও ট্যাবে অ্যাপের সব সহায়ক টুল একসাথে সাজানো আছে—যেমন রিপোর্ট, ডকুমেন্ট ভল্ট, ধার-দেনা, ক্যালকুলেটর ও শ্রম আইন, কারখানা ও যোগাযোগ, অ্যালার্ম, সাপোর্ট এবং সাবস্ক্রিপশন।',
    whatIsEn:
      'More collects all extra tools: Reports, Document Vault, Loans, Calculator & Labor Law, Factory & Contacts, Alarms, Support, and Subscriptions.',
    stepsBn: [
      'যে সুবিধাটি দরকার তার কার্ডে ট্যাপ করুন।',
      'প্রতিটি পাতা থেকে উপরের তীর (←) চেপে আবার আরও মেনুতে ফিরে আসা যায়।',
    ],
    stepsEn: [
      'Tap any tool card to open it.',
      'Use the back arrow to return to the More menu.',
    ],
    exampleBn: 'উদাহরণ: কাগজপত্রের ছবি রাখতে "ডকুমেন্ট ভল্ট" এবং মাসিক বিবরণী দেখতে "রিপোর্ট" খুলুন।',
    exampleEn: 'Example: Open Document Vault for ID photos or Reports for monthly summaries.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'কোন টুল কোথায় আছে?', 'সাবস্ক্রিপশন কোথায়?'],
    quickChipsEn: ['What can I do on this tab?', 'Which tools are in More?', 'Where is Subscription?'],
  },
  {
    id: 'personal_loans',
    labelBn: 'ধার-দেনা ও ঋণ',
    labelEn: 'Loans & Debts',
    keywords: ['ধার', 'দেনা', 'ঋণ', 'পাওনা', 'কিস্তি', 'loan', 'loans', 'debt'],
    whatIsBn:
      'ধার-দেনা অংশে আপনি কাকে টাকা ধার দিয়েছেন (পাওনা) বা কার কাছ থেকে নিয়েছেন (দেনা) এবং কিস্তি পরিশোধের হিসাব আলাদাভাবে রাখতে পারেন।',
    whatIsEn:
      'Loans & Debts keeps track of money you lent or borrowed, along with partial repayments.',
    stepsBn: [
      '"নতুন ধার/দেনা" যোগ করে ব্যক্তির নাম, ধরন (পাওনা/দেনা), পরিমাণ ও তারিখ লিখুন।',
      'টাকা ফেরত দিলে বা পেলে কিস্তি এন্ট্রি দিন—বাকি টাকা স্বয়ংক্রিয়ভাবে আপডেট হবে।',
      'পরিশোধ শেষ হলে রেকর্ডটি আর্কাইভ করে রাখতে পারেন।',
    ],
    stepsEn: [
      'Add a loan with person name, lent/borrowed type, amount, and date.',
      'Record repayments as they happen so the remaining balance updates automatically.',
      'Archive settled loans to keep your active list clean.',
    ],
    exampleBn: 'উদাহরণ: কোনো সহকর্মীকে টাকা ধার দিলে "পাওনা" হিসেবে লিখে রাখুন এবং ফেরত পেলে কিস্তি হিসেবে আপডেট করুন।',
    exampleEn: 'Example: Record money lent to a coworker under Lent and log each repayment received.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'কিস্তি পরিশোধ কীভাবে লিখবো?', 'পাওনা ও দেনার পার্থক্য কী?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I record a repayment?', 'How do Lent and Borrowed differ?'],
  },
  {
    id: 'calculator',
    labelBn: 'ক্যালকুলেটর ও শ্রম আইন',
    labelEn: 'Calculator & Labor Law',
    keywords: ['ক্যালকুলেটর', 'আইন', 'শ্রম আইন', 'calculator', 'law', 'labour', 'labor', 'gratuity', 'মাতৃত্ব', 'ছুটি', 'নোটিশ'],
    whatIsBn:
      'এখানে বাংলাদেশ শ্রম আইন ভিত্তিক সাধারণ হিসাব ক্যালকুলেটর ও তথ্য আছে। মনে রাখবেন: এটা সাধারণ তথ্য, অফিসিয়াল আইনি পরামর্শ নয়।',
    whatIsEn:
      'This section provides general calculation tools and Bangladesh Labor Act information. Note: general info only, not official legal advice.',
    stepsBn: [
      'প্রয়োজনীয় ক্যালকুলেটর ট্যাবটি নির্বাচন করুন।',
      'আপনার নিজের মূল বেতন ও চাকরির সময়কাল বসান—আমি নিজে কোনো আইনি সংখ্যা বানিয়ে দিই না।',
      'বিস্তারিত বা বিরোধের ক্ষেত্রে সরকারি হেল্পলাইন ১৬৩৫৭ অথবা আইনি সহায়তার সাথে কথা বলুন।',
    ],
    stepsEn: [
      'Select the calculator section you need.',
      'Enter your own real basic salary and service duration.',
      'For official disputes or advice, contact helpline 16357 or legal aid.',
    ],
    exampleBn: 'উদাহরণ: নিজের বর্তমান চাকরির তথ্য বসিয়ে শুধু আনুমানিক ধারণা নিন এবং অফিসিয়াল কাগজের সাথে মিলিয়ে দেখুন।',
    exampleEn: 'Example: Enter your real employment details to view a personal estimate only.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'এটা কি অফিসিয়াল আইনি পরামর্শ?', 'কোনো আইনি সহায়তার নম্বর আছে?'],
    quickChipsEn: ['What can I do on this tab?', 'Is this official legal advice?', 'Where can I get legal help?'],
  },
  {
    id: 'documents',
    labelBn: 'ডকুমেন্ট ভল্ট',
    labelEn: 'Document Vault',
    keywords: ['ভল্ট', 'ডকুমেন্ট', 'কাগজ', 'ফাইল', 'ছবি', 'আইডি', 'vault', 'document', 'documents', 'nid', 'passport'],
    whatIsBn:
      'ডকুমেন্ট ভল্ট হলো আপনার গুরুত্বপূর্ণ কাগজপত্র (যেমন ফ্যাক্টরি আইডি কার্ড, নিয়োগপত্র, পে-স্লিপের ছবি) নিরাপদে রাখার ব্যক্তিগত জায়গা।',
    whatIsEn:
      'Document Vault is your private folder for factory ID cards, appointment letters, and payslip photos.',
    stepsBn: [
      '"নতুন ডকুমেন্ট" চেপে ফাইলের ধরন ও নাম লিখুন।',
      'পরিষ্কার ছবি বা ফাইল আপলোড করুন (অ্যাপে দেখানো সর্বোচ্চ সাইজ সীমা মেনে)।',
      'প্রয়োজনে মেয়াদোত্তীর্ণ হওয়ার তারিখ লিখে রাখলে সময়মতো সতর্কবার্তা পাবেন।',
    ],
    stepsEn: [
      'Tap Add Document and enter a title and category.',
      'Upload a clear photo or file within the app size limit shown.',
      'Add an expiry date if you want timely reminders.',
    ],
    exampleBn: 'উদাহরণ: ফ্যাক্টরি আইডি কার্ডের ছবি তুলে ভল্টে রাখলে দরকারের সময় সহজেই দেখাতে পারবেন।',
    exampleEn: 'Example: Save a clear photo of your factory ID card so it is handy when needed.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'আমার কাগজ কি অন্য কেউ দেখবে?', 'মেয়াদ রিমাইন্ডার কীভাবে কাজ করে?'],
    quickChipsEn: ['What can I do on this tab?', 'Are my documents private?', 'How do expiry reminders work?'],
  },
  {
    id: 'reports',
    labelBn: 'রিপোর্ট ও বিশ্লেষণ',
    labelEn: 'Reports & Analytics',
    keywords: ['রিপোর্ট', 'বিশ্লেষণ', 'এক্সপোর্ট', 'পিডিএফ', 'এক্সেল', 'চার্ট', 'report', 'reports', 'pdf', 'excel', 'csv', 'export'],
    whatIsBn:
      'রিপোর্ট ও বিশ্লেষণ ট্যাবে আপনার সংরক্ষিত হাজিরা, ওভারটাইম, বেতন, খরচ ও ধার-দেনার মাসিক/বার্ষিক চার্ট এবং ডাউনলোডযোগ্য রিপোর্ট পাওয়া যায়।',
    whatIsEn:
      'Reports & Analytics turns your saved records into monthly/yearly charts and downloadable summaries.',
    stepsBn: [
      'উপরের ট্যাবগুলো (সংক্ষিপ্তসার, হাজিরা, আয়-ব্যয়, ক্যারিয়ার, এক্সপোর্ট) বদলে দেখুন।',
      'সময়কাল বেছে নিলে সেই সময়ের প্রকৃত ডেটা দিয়ে চার্ট আপডেট হবে।',
      'এক্সপোর্ট অংশ থেকে প্রিন্ট বা ফাইল ডাউনলোড করুন (যদি আপনার প্ল্যানে অনুমোদিত থাকে)।',
    ],
    stepsEn: [
      'Switch between Overview, Attendance, Cashflow, Career, and Export sub-tabs.',
      'Pick a period to refresh charts with your saved data.',
      'Use Export to print or download reports if enabled in your plan.',
    ],
    exampleBn: 'উদাহরণ: মাস শেষে "এক্সপোর্ট" ট্যাব থেকে আপনার হাজিরা ও ওভারটাইমের সারাংশ সংরক্ষণ করুন।',
    exampleEn: 'Example: At month end, open Export to save your attendance and overtime summary.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'রিপোর্ট কীভাবে ডাউনলোড করবো?', 'চার্টে কোন তথ্য দেখায়?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I download a report?', 'What data do charts show?'],
  },
  {
    id: 'subscriptions',
    labelBn: 'সাবস্ক্রিপশন ও প্ল্যান',
    labelEn: 'Subscription & Plans',
    keywords: ['সাবস্ক্রিপশন', 'প্ল্যান', 'পেমেন্ট', 'বিকাশ', 'নগদ', 'রকেট', 'উপায়', 'subscription', 'plan', 'payverify', 'trxid', 'রসিদ'],
    whatIsBn:
      'এখানে আপনার বর্তমান প্ল্যান, ফ্রি বনাম পেইড সুবিধার তুলনা এবং পেমেন্ট ইতিহাস দেখা যায়। সাবস্ক্রিপশন বন্ধ থাকলে সব সুবিধা সবার জন্য ফ্রি থাকে।',
    whatIsEn:
      'View your current plan, compare features, and see real payment history. When subscriptions are turned off, everything is free for all users.',
    stepsBn: [
      'সাবস্ক্রিপশন চালু থাকলে "কার্ড ভিউ" বা "তুলনা টেবিল" দিয়ে প্ল্যানগুলো দেখুন।',
      'কোনো পেইড প্ল্যান নিতে চাইলে বেছে নিয়ে পেমেন্ট পেজে যান এবং সেখানে দেখানো অ্যাডমিন-নির্ধারিত মাধ্যমেই পেমেন্ট করুন।',
      'TrxID জমা দিলে প্রথমে "যাচাই চলছে" দেখাবে; সার্ভার যাচাই নিশ্চিত হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।',
    ],
    stepsEn: [
      'Compare plans in Cards or Table view when subscriptions are enabled.',
      'Choose a paid plan to open the payment page with admin-configured methods only.',
      'Submitting TrxID shows Pending Verification; activation and receipt unlock only after verified webhook confirmation.',
    ],
    exampleBn: 'উদাহরণ: কোনো প্ল্যান চালু না থাকলে কোনো পেমেন্ট দিতে হবে না—সব ফিচার বিনামূল্যে ব্যবহার করুন।',
    exampleEn: 'Example: When free mode is active, no payment is required.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'TrxID দিলেই কি প্ল্যান চালু হবে?', 'পেমেন্ট রসিদ কোথায় পাবো?'],
    quickChipsEn: ['What can I do on this tab?', 'Does TrxID alone activate my plan?', 'Where is my receipt?'],
  },
  {
    id: 'contacts',
    labelBn: 'কন্টাক্ট বুক ও গুগল সিঙ্ক',
    labelEn: 'Contacts & Google Sync',
    keywords: ['কন্টাক্ট', 'নম্বর', 'ফোনবুক', 'হোয়াটসঅ্যাপ', 'গুগল', 'contact', 'contacts', 'whatsapp', 'google'],
    whatIsBn:
      'এখানে সুপারভাইজার, সহকর্মী, এইচআর ও জরুরি নম্বর সংরক্ষণ করে এক ট্যাপে কল বা হোয়াটসঅ্যাপ করা যায় এবং চাইলে গুগল কন্টাক্টসে ব্যাকআপ রাখা যায়।',
    whatIsEn:
      'Save supervisor, coworker, HR, and emergency numbers with one-tap call, WhatsApp, and optional Google Contacts sync.',
    stepsBn: [
      '"নতুন কন্টাক্ট" দিয়ে নাম, পদবি ও ফোন নম্বর সংরক্ষণ করুন।',
      'তালিকা থেকে সরাসরি কল বা হোয়াটসঅ্যাপ আইকনে ট্যাপ করে যোগাযোগ করুন।',
      'গুগল সিঙ্ক ব্যবহার করে নম্বরগুলো ব্যাকআপ রাখতে পারবেন।',
    ],
    stepsEn: [
      'Add name, role, and phone number.',
      'Tap Call or WhatsApp directly from any saved contact.',
      'Use Google Sync to back up your contact directory.',
    ],
    exampleBn: 'উদাহরণ: আপনার লাইন চিফ বা সুপারভাইজারের নম্বর সেভ রাখলে জরুরি ছুটির সময় দ্রুত কল করা যাবে।',
    exampleEn: 'Example: Keep your supervisor’s number saved for quick calls when requesting leave.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'হোয়াটসঅ্যাপে কীভাবে মেসেজ দেবো?', 'গুগল সিঙ্ক কীভাবে কাজ করে?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I message on WhatsApp?', 'How does Google Sync work?'],
  },
  {
    id: 'factory',
    labelBn: 'কারখানা ও চাকরি ইতিহাস',
    labelEn: 'Factory & Job History',
    keywords: ['কারখানা', 'ফ্যাক্টরি', 'চাকরি', 'পদোন্নতি', 'factory', 'workplace', 'promotion', 'job history'],
    whatIsBn:
      'এখানে আপনার বর্তমান ও পূর্ববর্তী কারখানার তথ্য, ফ্লোর/লাইন, পদোন্নতির ইতিহাস এবং বেতন তুলনার চার্ট সংরক্ষণ করা যায়।',
    whatIsEn:
      'Track your current and previous workplaces, floor/line details, job promotion timeline, and salary comparison.',
    stepsBn: [
      'বর্তমান কারখানার নাম, যোগদানের তারিখ ও পদবি সংরক্ষণ করুন।',
      'আগের কারখানা বা পদোন্নতির তথ্য জব হিস্ট্রিতে যোগ করুন।',
      'তুলনা চার্ট থেকে আপনার সংরক্ষিত কারখানাগুলোর তথ্য পাশাপাশি দেখুন।',
    ],
    stepsEn: [
      'Save your current factory, join date, and designation.',
      'Add past factories or promotions to your Job History timeline.',
      'View the comparison chart generated from your saved records.',
    ],
    exampleBn: 'উদাহরণ: পদোন্নতি পেলে নতুন পদবি ও তারিখ যোগ করলে ভবিষ্যতে নিজের অগ্রগতি একসাথে দেখা যাবে।',
    exampleEn: 'Example: Record promotions with date and title to keep your career history organized.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'পদোন্নতি কীভাবে যোগ করবো?', 'কারখানা তুলনা চার্ট কী দেখায়?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I add a promotion?', 'What does factory comparison show?'],
  },
  {
    id: 'alarm',
    labelBn: 'অ্যালার্ম ও রিমাইন্ডার',
    labelEn: 'Alarms & Reminders',
    keywords: ['অ্যালার্ম', 'রিমাইন্ডার', 'ঘুম', 'alarm', 'alarms', 'reminder', 'reminders'],
    whatIsBn:
      'সকালে ডিউটিতে ওঠার অ্যালার্ম এবং বিল, বেতন বা জরুরি কাজের রিমাইন্ডার সেট করার জন্য এই অংশটি ব্যবহার করা হয়।',
    whatIsEn:
      'Set shift wake-up alarms and reminders for bills, salary day, or important tasks.',
    stepsBn: [
      'সময়, লেবেল এবং কোন কোন দিনে বাজবে তা নির্বাচন করুন।',
      'চালু/বন্ধ সুইচ দিয়ে সহজে নিয়ন্ত্রণ করুন।',
      'ব্রাউজারে নোটিফিকেশন অনুমতি দিলে সময়মতো সতর্কবার্তা পাবেন।',
    ],
    stepsEn: [
      'Choose time, label, and repeat days.',
      'Toggle alarms or reminders on/off anytime.',
      'Allow browser notifications to receive timely alerts.',
    ],
    exampleBn: 'উদাহরণ: ডে ও নাইট শিফটের জন্য আলাদা নাম দিয়ে অ্যালার্ম তৈরি করে রাখুন।',
    exampleEn: 'Example: Create separate alarms for Day Shift and Night Shift.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'রিমাইন্ডার কীভাবে সেট করবো?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I set a reminder?'],
  },
  {
    id: 'support',
    labelBn: 'সাপোর্ট ও নোটিশ',
    labelEn: 'Support & Notices',
    keywords: ['সাপোর্ট', 'হেল্প', 'সমস্যা', 'ফিডব্যাক', 'নোটিশ', 'হেল্পলাইন', 'support', 'help', 'notice', 'feedback', 'announcement'],
    whatIsBn:
      'অ্যাপে কোনো সমস্যা হলে বা প্রশ্ন থাকলে সাপোর্ট ট্যাব থেকে সরাসরি বার্তা পাঠাতে পারেন এবং প্রকাশিত নোটিশ দেখতে পারেন।',
    whatIsEn:
      'Send feedback or technical questions to the admin team and read published announcements.',
    stepsBn: [
      'বিষয় (যেমন: হিসাব সহায়তা বা কারিগরি সমস্যা) নির্বাচন করুন।',
      'সমস্যাটি সংক্ষেপে লিখে জমা দিন—অ্যাডমিনের উত্তর এখানেই দেখা যাবে।',
      'জরুরি সরকারি সহায়তার জন্য ১৬৩৫৭ বা ৯৯৯ ব্যবহার করুন।',
    ],
    stepsEn: [
      'Select a topic (calculation help, bug report, etc.).',
      'Describe your question briefly and submit to track replies.',
      'For urgent official help, call 16357 or 999.',
    ],
    exampleBn: 'উদাহরণ: কোনো হিসাব নিয়ে সন্দেহ থাকলে "বেতন ও ওভারটাইম হিসাব" বিষয় বেছে বার্তা পাঠান।',
    exampleEn: 'Example: Pick Salary & Overtime Help if a calculation needs clarification.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'হেল্পলাইন নম্বর কী?', 'নোটিশ কোথায় দেখবো?'],
    quickChipsEn: ['What can I do on this tab?', 'What is the helpline number?', 'Where do I see notices?'],
  },
  {
    id: 'profile',
    labelBn: 'প্রোফাইল ও সেটিংস',
    labelEn: 'Profile & Settings',
    keywords: ['প্রোফাইল', 'সেটিংস', 'ভাষা', 'ডার্ক', 'অফলাইন', 'সিঙ্ক', 'profile', 'settings', 'language', 'dark', 'theme', 'sync', 'password'],
    whatIsBn:
      'প্রোফাইল ও সেটিংসে আপনার নাম, মূল বেতন, ভাতা, হাজিরা বোনাসের নিয়ম, ভাষা (বাংলা/English), ডার্ক মোড ও অ্যাকাউন্ট নিরাপত্তা নিয়ন্ত্রণ করা যায়।',
    whatIsEn:
      'Manage your name, basic salary, allowances, bonus rules, language (BN/EN), dark mode, and account security.',
    stepsBn: [
      'সঠিক মূল বেতন ও ভাতা সেভ করলে হোম, ওভারটাইম ও বেতন ট্যাবের হিসাব সঠিক থাকে।',
      'প্রয়োজন অনুযায়ী বাংলা/English ভাষা ও ডার্ক/লাইট মোড পরিবর্তন করুন।',
    ],
    stepsEn: [
      'Keep your basic salary and allowances updated for accurate estimates.',
      'Toggle BN/EN language and dark/light theme anytime.',
    ],
    exampleBn: 'উদাহরণ: নতুন বছরে বেতন বাড়লে প্রোফাইল আপডেট করে নিন।',
    exampleEn: 'Example: Update your basic salary here whenever you receive an increment.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'ইন্টারনেট ছাড়া ডেটা নিরাপদ?', 'ভাষা কীভাবে বদলাবো?'],
    quickChipsEn: ['What can I do on this tab?', 'Is offline data safe?', 'How do I switch language?'],
  },
];

/** Resolves the current Xona tab guide from activeTab + moreSubView. */
export function resolveActiveXonaGuide(
  activeTab: NavTab | string,
  moreSubView?: MoreSubView | string
): XonaTabGuide {
  if (activeTab === 'more' && moreSubView) {
    const subMap: Record<string, string> = {
      personal_loans: 'personal_loans',
      calculator: 'calculator',
      documents: 'documents',
      reports: 'reports',
      subscriptions: 'subscriptions',
      contacts: 'contacts',
      factory: 'factory',
      alarm: 'alarm',
      reminders: 'alarm',
      support: 'support',
      announcements: 'support',
      profile: 'profile',
      settings: 'profile',
      finance: 'expenses',
      salary: 'salary',
      menu: 'more',
    };
    const mappedId = subMap[moreSubView];
    const match = XONA_TAB_GUIDES.find((g) => g.id === mappedId);
    if (match) return match;
  }

  const direct = XONA_TAB_GUIDES.find((g) => g.id === activeTab);
  return direct || XONA_TAB_GUIDES[0];
}

function emphasizeStepLead(step: string): string {
  const clean = step.trim();
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 34) {
    return `**${clean.slice(0, colonIdx + 1)}**${clean.slice(colonIdx + 1)}`;
  }
  const dashIdx = clean.indexOf('—');
  if (dashIdx > 0 && dashIdx <= 34) {
    return `**${clean.slice(0, dashIdx).trim()}** — ${clean.slice(dashIdx + 1).trim()}`;
  }
  return clean;
}

/** Formats a clear, structured rich guide answer (Headings + Bold steps + Quote example). */
export function formatXonaGuideReply(guide: XonaTabGuide, lang: 'bn' | 'en'): string {
  if (lang === 'en') {
    const steps = guide.stepsEn.map((s, i) => `${i + 1}. ${emphasizeStepLead(s)}`).join('\n');
    return `### ${guide.labelEn} — What is it?\n${guide.whatIsEn}\n\n### Step-by-step guide\n${steps}\n\n> ${guide.exampleEn}`;
  }
  const bnNums = ['১', '২', '৩', '৪', '৫'];
  const steps = guide.stepsBn
    .map((s, i) => `${bnNums[i] || i + 1}. ${emphasizeStepLead(s)}`)
    .join('\n');
  return `### ${guide.labelBn} — এটা কী?\n${guide.whatIsBn}\n\n### ধাপে ধাপে ব্যবহার\n${steps}\n\n> ${guide.exampleBn}`;
}

/**
 * Deterministic grounded answer engine using ONLY the app's own help content.
 * Returns null if the question cannot be safely answered from the in-app guide
 * (so caller returns the honest fallback + helpline, never inventing numbers).
 */
export function answerXonaFromInAppGuide(params: {
  question: string;
  activeTab: NavTab | string;
  moreSubView?: MoreSubView | string;
  lang: 'bn' | 'en';
}): { reply: string; matchedTabId: string | null; isUnknown: boolean } {
  const { question, activeTab, moreSubView, lang } = params;
  const q = normalizeBanglishForIntent(String(question || '').trim()).toLowerCase();
  const activeGuide = resolveActiveXonaGuide(activeTab, moreSubView);

  if (!q) {
    return {
      reply: formatXonaGuideReply(activeGuide, lang),
      matchedTabId: activeGuide.id,
      isUnknown: false,
    };
  }

  // Context-aware quick question ("এই tab-এ কী করবো?" / "what can i do here?")
  if (
    q.includes('এই tab') ||
    q.includes('এই ট্যাব') ||
    q.includes('কী করবো') ||
    q.includes('কি করবো') ||
    q.includes('what can i do') ||
    q.includes('how to use this')
  ) {
    return {
      reply: formatXonaGuideReply(activeGuide, lang),
      matchedTabId: activeGuide.id,
      isUnknown: false,
    };
  }

  // Specific verified FAQ answers
  if (q.includes('trxid') || (q.includes('চালু') && q.includes('প্ল্যান'))) {
    return {
      reply:
        lang === 'bn'
          ? 'না, শুধু TrxID জমা দিলেই প্ল্যান সক্রিয় হয় না। জমা দেওয়ার পর অবস্থা "যাচাই চলছে" দেখাবে। PayVerify ওয়েবহুক থেকে সার্ভার যাচাই সফল হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।'
          : 'No. Submitting a TrxID alone only sets status to Pending Verification. The plan activates only after verified server webhook confirmation.',
      matchedTabId: 'subscriptions',
      isUnknown: false,
    };
  }

  if (q.includes('রসিদ') || q.includes('receipt')) {
    return {
      reply:
        lang === 'bn'
          ? 'পেমেন্ট যাচাইকৃত ও সক্রিয় হওয়ার পর "সাবস্ক্রিপশন ও প্ল্যান" পাতার পেমেন্ট ইতিহাস অথবা পেমেন্ট পেজ থেকে "রসিদ ডাউনলোড করুন" বাটনে ট্যাপ করলেই রসিদ পেয়ে যাবেন।'
          : 'Once a payment is verified, open Subscription & Plans → Payment History to download your receipt slip.',
      matchedTabId: 'subscriptions',
      isUnknown: false,
    };
  }

  if (q.includes('হেল্পলাইন') || q.includes('helpline') || q.includes('কল') || q.includes('আইনি সহায়তা')) {
    return {
      reply:
        lang === 'bn'
          ? 'অ্যাপে সংযুক্ত সরকারি শ্রমিক হেল্পলাইন হলো ১৬৩৫৭ এবং জরুরি সেবা ৯৯৯। এছাড়া "আরও → সাপোর্ট ও ফিডব্যাক" থেকে অ্যাডমিনকে সরাসরি বার্তা পাঠাতে পারবেন।'
          : 'The verified helplines in the app are Worker Helpline 16357 and National Emergency 999. You can also send a message in More → Support.',
      matchedTabId: 'support',
      isUnknown: false,
    };
  }

  if (q.includes('অফলাইন') || q.includes('ইন্টারনেট ছাড়া') || q.includes('offline')) {
    return {
      reply:
        lang === 'bn'
          ? 'হ্যাঁ, ইন্টারনেট না থাকলেও আপনার হাজিরা, ওভারটাইম ও খরচের এন্ট্রি ফোনে নিরাপদে জমা থাকে। ইন্টারনেট চালু হলেই স্বয়ংক্রিয়ভাবে সিঙ্ক হয়ে যাবে।'
          : 'Yes. Offline entries remain safely stored on your device and sync automatically when internet returns.',
      matchedTabId: 'profile',
      isUnknown: false,
    };
  }

  if (q.includes('গোপন') || q.includes('নিরাপদ') || q.includes('অন্য কেউ') || q.includes('private')) {
    return {
      reply:
        lang === 'bn'
          ? 'না, আপনার বেতন, ওভারটাইম, কন্টাক্ট এবং ডকুমেন্ট ভল্টের তথ্য শুধু আপনার নিজের অ্যাকাউন্টেই সুরক্ষিত থাকে।'
          : 'No. Your salary, overtime, contacts, and document vault items are isolated strictly to your own account.',
      matchedTabId: 'documents',
      isUnknown: false,
    };
  }

  if (q.includes('ওভারটাইম রেট') || (q.includes('ওটি') && q.includes('হিসাব')) || q.includes('ot rate')) {
    return {
      reply:
        lang === 'bn'
          ? 'অ্যাপের সাহায্য গাইড অনুযায়ী বাংলাদেশ শ্রম আইন (ধারা ১০৮) অনুসারে ঘণ্টার ওভারটাইম হার = (মূল বেতন ÷ ২০৮) × ২। চাইলে ওভারটাইম ট্যাব থেকে নিজের কাস্টম রেটও বসাতে পারবেন। (এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।)'
          : 'Per the app help guide (Bangladesh Labor Act Sec 108), Hourly OT Rate = (Basic ÷ 208) × 2. You can also set a custom rate inside Overtime. (General info, not legal advice.)',
      matchedTabId: 'overtime',
      isUnknown: false,
    };
  }

  // Never guess numeric wage/legal/medical/political questions outside the app guide
  const outOfScopeHints = [
    'ন্যূনতম মজুরি কত',
    'সরকারি বেতন কত',
    'টাকা কত পাবো',
    'আবহাওয়া',
    'weather',
    'ক্রিকেট',
    'cricket',
    'রাজনীতি',
    'ডাক্তার',
    'ওষুধ',
    'মামলা',
  ];
  if (outOfScopeHints.some((hint) => q.includes(hint))) {
    return {
      reply: lang === 'bn' ? XONA_UNKNOWN_REPLY_BN : XONA_UNKNOWN_REPLY_EN,
      matchedTabId: null,
      isUnknown: true,
    };
  }

  // Match against any tab guide keywords
  let bestGuide: XonaTabGuide | null = null;
  let bestScore = 0;
  for (const guide of XONA_TAB_GUIDES) {
    let score = 0;
    for (const kw of guide.keywords) {
      if (q.includes(kw.toLowerCase())) {
        score += kw.length >= 4 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestGuide = guide;
    }
  }

  if (bestGuide && bestScore > 0) {
    return {
      reply: formatXonaGuideReply(bestGuide, lang),
      matchedTabId: bestGuide.id,
      isUnknown: false,
    };
  }

  // Honest fallback — never hallucinate numbers or features!
  return {
    reply: lang === 'bn' ? XONA_UNKNOWN_REPLY_BN : XONA_UNKNOWN_REPLY_EN,
    matchedTabId: null,
    isUnknown: true,
  };
}

const NEUTRAL_APP_WORDS = new Set([
  'tab',
  'tabs',
  'page',
  'app',
  'id',
  'sms',
  'pdf',
  'ot',
  'trxid',
  'bkash',
  'nagad',
  'rocket',
  'xona',
  'jona',
  'ok',
  'okay',
  'bdt',
  'api',
]);

const BANGLISH_WORDS = new Set([
  'kivabe',
  'kibhabe',
  'kemne',
  'korte',
  'korbo',
  'kore',
  'kori',
  'koro',
  'koren',
  'koto',
  'koydin',
  'koy',
  'ki',
  'kono',
  'keno',
  'kothay',
  'kokhon',
  'hobe',
  'hoy',
  'holo',
  'hoise',
  'hoyeche',
  'hoyni',
  'amar',
  'amader',
  'apnar',
  'apni',
  'tomar',
  'tumi',
  'ami',
  'aj',
  'aaj',
  'ajke',
  'kal',
  'gotokal',
  'gatokal',
  'agamikal',
  'beton',
  'betoner',
  'hajira',
  'uposthit',
  'onuposthit',
  'deri',
  'chuti',
  'chutir',
  'khoroch',
  'bazar',
  'bajar',
  'dhar',
  'dena',
  'paona',
  'hisab',
  'hishab',
  'taka',
  'tk',
  'ghonta',
  'minit',
  'kholo',
  'khulun',
  'jao',
  'jan',
  'dekhao',
  'dekhun',
  'debo',
  'dibo',
  'nibo',
  'pabo',
  'pelam',
  'dilam',
  'nilam',
  'bolo',
  'bolen',
  'bolun',
  'ache',
  'nai',
  'lagbe',
  'dorkar',
  'ekta',
  'dui',
  'tin',
  'char',
  'pach',
  'choy',
  'bhalo',
  'valo',
  'thik',
  'achha',
  'accha',
  'shomoy',
  'tarikh',
  'mash',
  'mashe',
  'masher',
  'bochor',
  'shukrobar',
  'likhbo',
  'likhe',
  'joma',
  'baki',
  'aro',
  'shekhao',
  'shikhao',
  'bujhao',
  'bujhiye',
  'jante',
  'parbo',
  'kaj',
  'kaje',
  'kajer',
  'dao',
  'din',
  'diya',
  'diye',
  'niye',
  'salam',
  'assalamu',
  'alaikum',
  'namaskar',
  'nomoshkar',
  'kemon',
  'achen',
  'acho',
  'chay',
  'chai',
  'tarpor',
  'aaro',
  'rashi',
  'rashid',
  'rosid',
  'poribar',
  'vara',
  'bhara',
  'oshudh',
  'chikitsha',
  'alarm',
  'shokal',
  'bikal',
  'dupoor',
  'shondha',
  'raat',
  'jog',
  'koren',
  'bad',
  'batil',
]);

const BANGLISH_TO_BANGLA_MAP: Record<string, string> = {
  kivabe: 'কীভাবে',
  kibhabe: 'কীভাবে',
  kemne: 'কেমনে',
  korte: 'করতে',
  korbo: 'করবো',
  kore: 'করে',
  kori: 'করি',
  koro: 'করো',
  koren: 'করেন',
  koto: 'কত',
  koydin: 'কয়দিন',
  ki: 'কি',
  bujhiye: 'বুঝিয়ে',
  bujhao: 'বুঝাও',
  shekhao: 'শেখাও',
  shikhao: 'শিখাও',
  jante: 'জানতে',
  chai: 'চাই',
  kaj: 'কাজ',
  kaje: 'কাজে',
  aj: 'আজকে',
  aaj: 'আজকে',
  ajke: 'আজকে',
  gotokal: 'গতকাল',
  gatokal: 'গতকাল',
  agamikal: 'আগামীকাল',
  amar: 'আমার',
  mash: 'মাস',
  mashe: 'মাসে',
  masher: 'মাসের',
  beton: 'বেতন',
  betoner: 'বেতন',
  hajira: 'হাজিরা',
  uposthit: 'উপস্থিত',
  onuposthit: 'অনুপস্থিত',
  deri: 'দেরি',
  chuti: 'ছুটি',
  chutir: 'ছুটি',
  khoroch: 'খরচ',
  bazar: 'বাজার',
  bajar: 'বাজার',
  dhar: 'ধার',
  dena: 'দেনা',
  paona: 'পাওনা',
  hisab: 'হিসাব',
  hishab: 'হিসাব',
  taka: 'টাকা',
  tk: 'টাকা',
  ghonta: 'ঘণ্টা',
  kholo: 'খোলো',
  khulun: 'খুলুন',
  jao: 'যাও',
  dekhao: 'দেখাও',
  dekhun: 'দেখুন',
  rosid: 'রসিদ',
  poribar: 'পরিবার',
  vara: 'ভাড়া',
  bhara: 'ভাড়া',
  oshudh: 'ওষুধ',
  chikitsha: 'চিকিৎসা',
  shokal: 'সকাল',
  bikal: 'বিকাল',
  shondha: 'সন্ধ্যা',
  raat: 'রাত',
  jog: 'যোগ',
  shukrobar: 'শুক্রবার',
  baki: 'বাকি',
  joma: 'জমা',
  aro: 'আরও',
  aaro: 'আরও',
  tarpor: 'তারপর',
};

/**
 * Maps common Roman Bangla (Banglish) words to Bangla equivalents strictly for
 * intent/guide matching. Never alters displayed user text or pure English words.
 */
export function normalizeBanglishForIntent(text: string): string {
  const raw = String(text || '');
  if (!raw || !/[A-Za-z]/.test(raw)) return raw;
  return raw.replace(/[A-Za-z]+/g, (word) => {
    const mapped = BANGLISH_TO_BANGLA_MAP[word.toLowerCase()];
    return mapped || word;
  });
}

/**
 * Detects reply language per user message based on dominant language:
 * - Bangla script or Roman Bangla (Banglish) -> 'bn'
 * - English dominant -> 'en'
 * - Neutral / numbers-only / empty -> fallbackLang (defaults to 'bn', never forced by app UI)
 */
export function detectXonaReplyLanguage(
  question: string,
  fallbackLang: 'bn' | 'en' = 'bn'
): 'bn' | 'en' {
  const text = String(question || '').trim();
  if (!text) return fallbackLang;
  const tokens = text.match(/[\u0980-\u09FF]+|[A-Za-z]+/g) || [];
  let banglaWords = 0;
  let banglishWords = 0;
  let englishWords = 0;

  for (const tok of tokens) {
    if (/[\u0980-\u09FF]/.test(tok)) {
      banglaWords += 1;
      continue;
    }
    const low = tok.toLowerCase();
    if (NEUTRAL_APP_WORDS.has(low)) continue;
    if (BANGLISH_WORDS.has(low)) {
      banglishWords += 1;
    } else {
      englishWords += 1;
    }
  }

  const bnScore = banglaWords + banglishWords;
  const enScore = englishWords;
  if (bnScore === 0 && enScore === 0) return fallbackLang;
  if (enScore > bnScore) return 'en';
  return 'bn';
}

/** True when a user is asking a how-to / guide question (ALWAYS answered as guide — never entry, never navigate). */
export function isXonaGuideQuestion(question: string): boolean {
  const q = normalizeBanglishForIntent(String(question || '').trim()).toLowerCase();
  if (!q) return false;
  return /(কীভাবে|কিভাবে|কী\s*করে|কি\s*করে|কেমনে|বুঝিয়ে|বুঝিয়ে|বুঝাও|শেখাও|শিখাও|কী\s*করব|কি\s*করব|কী\s*কাজ|কি\s*কাজ|কাজ\s*করব|ব্যবহার|জানতে\s*চাই|ব্যাখ্যা|গাইড|কী\s*হয়|কি\s*হয়|কী\s*হয়|কি\s*হয়|সম্পর্কে|(?:tab|ট্যাব|পেজ|page)\s*(?:কী|কি)|how\s*to|how\s*do|how\s*can|how\s*does|what\s*(?:is|does|can)|explain|tutorial|guide)/.test(
    q
  );
}

/** Rejects short navigation stubs such as "Opened Attendance." so they are never treated or cached as guide answers. */
export function isXonaNavStubReply(reply: string): boolean {
  const clean = String(reply || '').trim();
  if (!clean) return true;
  if (clean.length < 48 && /^(opened|navigated|going to|went to)\b/i.test(clean)) return true;
  if (clean.length < 48 && /(ট্যাব খুলে দিলাম|খুলে দিলাম)/.test(clean)) return true;
  return false;
}

/** Maps a guide ID to an optional "খুলুন / Open" button target (never triggers auto-navigation). */
export function resolveGuideNavTarget(
  tabId: string | null | undefined
): {
  tab: NavTab;
  sub?: MoreSubView;
  labelBn: string;
  labelEn: string;
} | undefined {
  if (!tabId) return undefined;
  const guide = XONA_TAB_GUIDES.find((g) => g.id === tabId);
  if (!guide) return undefined;
  switch (tabId) {
    case 'dashboard':
      return { tab: 'dashboard', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'attendance':
      return { tab: 'attendance', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'overtime':
      return { tab: 'overtime', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'salary':
      return { tab: 'salary', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'expenses':
      return { tab: 'expenses', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'more':
      return { tab: 'more', sub: 'menu', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'personal_loans':
      return { tab: 'expenses', sub: 'personal_loans', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'calculator':
      return { tab: 'more', sub: 'calculator', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'documents':
      return { tab: 'more', sub: 'documents', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'reports':
      return { tab: 'more', sub: 'reports', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'subscriptions':
      return { tab: 'more', sub: 'subscriptions', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'contacts':
      return { tab: 'more', sub: 'contacts', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'factory':
      return { tab: 'more', sub: 'factory', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'alarm':
      return { tab: 'more', sub: 'alarm', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'support':
      return { tab: 'more', sub: 'support', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'profile':
      return { tab: 'more', sub: 'profile', labelBn: guide.labelBn, labelEn: guide.labelEn };
    default:
      return undefined;
  }
}

const BN_DIGIT_MAP = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_TO_BN_DIGITS = (s: string) => s.replace(/\d/g, (d) => BN_DIGIT_MAP[Number(d)] ?? d);
const BN_TO_EN_DIGITS = (s: string) =>
  s.replace(/[০-৯]/g, (ch) => String('০১২৩৪৫৬৭৮৯'.indexOf(ch)));

/**
 * Ensures TTS pronounces the assistant name as "জোনা" (NOT "সোনা" or "Xona"),
 * strips all markdown/emoji/symbols, and expands Bangla currency, percentages,
 * dates, and numbers naturally (e.g. "৳১২৮ টাকা" -> "১২৮ টাকা", "৳1,500" -> "১৫০০ টাকা").
 */
export function normalizeTextForXonaTts(text: string, spokenLang: 'bn' | 'en' = 'bn'): string {
  let out = String(text || '')
    .replace(/\b[Xx]ona\b/g, 'জোনা')
    .replace(/সোনা/g, 'জোনা')
    // Remove markdown table separator rows and divider rules
    .replace(/^\s*\|?[\s:|\-]{3,}\|?\s*$/gm, ' ')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    // Strip markdown heading markers, blockquotes, list markers, and URLs
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/https?:\/\/\S+/g, '')
    // Remove symbols/emojis that TTS reads awkwardly aloud
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\|/g, ', ')
    .replace(/[*#_`~]/g, '')
    // Natural pauses for dashes, arrows, dots, and colons
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*(?:→|->)\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/:/g, ', ');

  // Strip commas inside formatted numbers so TTS reads them as one number (e.g. 1,500 -> 1500)
  out = out.replace(/([0-9০-৯]),([0-9০-৯]{2,3})/g, '$1$2');
  out = out.replace(/([0-9০-৯]),([0-9০-৯]{2,3})/g, '$1$2');

  if (spokenLang === 'bn') {
    // Expand ৳128 or ৳১২৮ or ৳128.50 cleanly without duplicating "টাকা টাকা"
    out = out.replace(
      /৳\s*([0-9০-৯]+)(?:[.]([0-9০-৯]+))?(?:\s*(?:টাকা|taka|tk))?/gi,
      (_m, whole: string, frac?: string) => {
        const w = EN_TO_BN_DIGITS(whole);
        const f = frac && Number(BN_TO_EN_DIGITS(frac)) > 0 ? ` দশমিক ${EN_TO_BN_DIGITS(frac)}` : '';
        return `${w}${f} টাকা`;
      }
    );
    // Avoid "টাকা টাকা" when original had extra spacing
    out = out.replace(/টাকা\s+টাকা/g, 'টাকা');
    // Convert "500 tk" / "500 taka" / "128/ঘণ্টা" naturally
    out = out.replace(/([0-9০-৯]+)\s*(?:tk|taka)\b/gi, (_m, n: string) => `${EN_TO_BN_DIGITS(n)} টাকা`);
    out = out.replace(/\/\s*ঘণ্টা/g, ' প্রতি ঘণ্টা');
    out = out.replace(/\/\s*hr\b/gi, ' প্রতি ঘণ্টা');
    out = out.replace(/([0-9০-৯]+)\s*%/g, (_m, n: string) => `${EN_TO_BN_DIGITS(n)} শতাংশ`);
    out = out.replace(/\s*÷\s*/g, ' ভাগ ');
    out = out.replace(/\s*×\s*/g, ' গুণ ');
    // Convert remaining ASCII digits attached to Bangla month/day/time words into Bangla digits
    out = out.replace(
      /(\d+)\s*(জানুয়ারি|জানুয়ারি|ফেব্রুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর|ঘণ্টা|দিন|মাস|বছর|টাকা|মিনিট)/g,
      (_m, n: string, unit: string) => `${EN_TO_BN_DIGITS(n)} ${unit}`
    );
    // Convert decimal points inside Bangla numbers for smooth reading
    out = out.replace(/([০-৯]+)\.([০-৯]+)/g, (_m, w: string, f: string) =>
      Number(BN_TO_EN_DIGITS(f)) === 0 ? w : `${w} দশমিক ${f}`
    );
    // Convert parenthetical remarks into brief spoken pauses
    out = out.replace(/\(\s*/g, ', ').replace(/\s*\)/g, ', ');
  } else {
    out = out.replace(/৳\s*([0-9০-৯]+)(?:\.([0-9০-৯]+))?(?:\s*(?:taka|tk))?/gi, (_m, w: string, f?: string) => {
      const whole = BN_TO_EN_DIGITS(w);
      const frac = f && Number(BN_TO_EN_DIGITS(f)) > 0 ? `.${BN_TO_EN_DIGITS(f)}` : '';
      return `${whole}${frac} taka`;
    });
    out = out.replace(/([0-9]+)\s*%/g, '$1 percent');
    out = out.replace(/\s*÷\s*/g, ' divided by ');
    out = out.replace(/\s*×\s*/g, ' times ');
  }

  return out
    .replace(/,\s*,+/g, ',')
    .replace(/\s*,\s*([।!?])/g, '$1')
    .replace(/^,\s*/, '')
    .replace(/,\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a growing streamed reply into short, natural completed sentences ready to speak aloud
 * immediately while keeping the unfinished trailing fragment buffered.
 */
export function splitReadySentences(
  fullText: string,
  consumedLength: number,
  flushAll = false,
  spokenLang: 'bn' | 'en' = 'bn'
): { ready: string[]; nextConsumed: number } {
  const safeStart = Math.max(0, Math.min(consumedLength, fullText.length));
  const pending = fullText.slice(safeStart);
  if (!pending) return { ready: [], nextConsumed: safeStart };

  const ready: string[] = [];
  let cursor = 0;

  const pushShortChunks = (rawSlice: string) => {
    const cleaned = normalizeTextForXonaTts(rawSlice, spokenLang);
    if (cleaned.length < 2) return;
    // Break overly long sentences at commas/semicolons so TTS breathes naturally
    if (cleaned.length <= 155) {
      ready.push(cleaned);
      return;
    }
    const parts = cleaned.split(/(?<=[,;])\s+/);
    let buf = '';
    for (const part of parts) {
      if (!buf) {
        buf = part;
      } else if ((buf + ' ' + part).length <= 145) {
        buf = `${buf} ${part}`;
      } else {
        ready.push(buf);
        buf = part;
      }
    }
    if (buf) ready.push(buf);
  };

  // Match sentence-ending punctuation (।, ., !, ?) followed by whitespace/newline, or a blank/newline break
  const boundaryRe = /([।!?]|\.(?=\s|\n|$))\s+|\n+/g;
  let match: RegExpExecArray | null;
  while ((match = boundaryRe.exec(pending)) !== null) {
    const endIdx = match.index + match[0].length;
    const rawSlice = pending.slice(cursor, endIdx).trim();
    pushShortChunks(rawSlice);
    cursor = endIdx;
  }

  if (flushAll && cursor < pending.length) {
    pushShortChunks(pending.slice(cursor));
    cursor = pending.length;
  }

  return { ready, nextConsumed: safeStart + cursor };
}

const FEMALE_VOICE_HINT =
  /(female|woman|girl|zira|samantha|nabanita|tanisha|kalpana|heera|nabila|priya|aditi|lekha|veena|shreya|neerja|nisha|mira|rupa|sonia|natural|neural)/i;
const MALE_VOICE_HINT =
  /\b(male|man|boy|pradeep|bashkar|tanmay|david|mark|daniel|rishi|hemanth|alex|fred|george)\b/i;

export interface XonaListedVoice {
  name: string;
  lang: string;
  isBangla: boolean;
  isFemale: boolean;
  isLikelyMale: boolean;
  labelBn: string;
  labelEn: string;
}

export function isBanglaVoice(voice: Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'voiceURI'>): boolean {
  const lang = String(voice?.lang || '').toLowerCase();
  const meta = `${voice?.name || ''} ${voice?.voiceURI || ''}`;
  return lang.startsWith('bn') || /(bangla|bengali|বাংলা)/i.test(meta);
}

/** True when at least one Bangla (bn-BD / bn-IN / bn-*) voice is installed on the device. */
export function isBanglaVoiceAvailable(voices: SpeechSynthesisVoice[]): boolean {
  return Array.isArray(voices) && voices.some((v) => isBanglaVoice(v));
}

/** Returns device voices sorted cleanly with Bangla female voices first for Admin dropdown display. */
export function listAvailableXonaVoices(voices: SpeechSynthesisVoice[]): XonaListedVoice[] {
  if (!Array.isArray(voices) || voices.length === 0) return [];
  const mapped: XonaListedVoice[] = voices.map((v) => {
    const bn = isBanglaVoice(v);
    const meta = `${v.name || ''} ${v.voiceURI || ''}`;
    const likelyMale = MALE_VOICE_HINT.test(meta);
    const female = FEMALE_VOICE_HINT.test(meta) && !likelyMale;
    const region = v.lang.toLowerCase() === 'bn-bd' ? 'bn-BD' : v.lang.toLowerCase() === 'bn-in' ? 'bn-IN' : v.lang;
    return {
      name: v.name,
      lang: v.lang,
      isBangla: bn,
      isFemale: female,
      isLikelyMale: likelyMale,
      labelBn: bn
        ? `${female ? 'বাংলা নারী' : likelyMale ? 'বাংলা পুরুষ' : 'বাংলা'} — ${v.name} (${region})`
        : `${female ? 'নারী' : likelyMale ? 'পুরুষ' : 'ভয়েস'} — ${v.name} (${region})`,
      labelEn: bn
        ? `Bangla ${female ? 'Female' : likelyMale ? 'Male' : ''} — ${v.name} (${region})`.replace(/\s+—/, ' —')
        : `${v.name} (${region})`,
    };
  });

  const rank = (item: XonaListedVoice): number => {
    const l = item.lang.toLowerCase();
    if (item.isBangla && l === 'bn-bd' && item.isFemale) return 0;
    if (item.isBangla && l === 'bn-in' && item.isFemale) return 1;
    if (item.isBangla && item.isFemale) return 2;
    if (item.isBangla && l === 'bn-bd' && !item.isLikelyMale) return 3;
    if (item.isBangla && l === 'bn-in' && !item.isLikelyMale) return 4;
    if (item.isBangla && !item.isLikelyMale) return 5;
    if (item.isBangla) return 6;
    if (item.isFemale) return 7;
    if (!item.isLikelyMale) return 8;
    return 9;
  };

  return mapped.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/**
 * Picks the best available soft female browser SpeechSynthesisVoice:
 * - For Bangla: strictly prefers bn-BD/bn-IN female/non-male Bangla voices and
 *   NEVER falls back to a robotic English voice (returns null so utter.lang='bn-BD' applies cleanly).
 * - Honors preferredVoiceName when it matches a valid voice for the target language.
 */
export function pickXonaFemaleVoice(
  voices: SpeechSynthesisVoice[],
  profileId: XonaVoiceProfileId,
  spokenLang?: 'bn' | 'en',
  preferredVoiceName?: string
): SpeechSynthesisVoice | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const profile = XONA_VOICE_OPTIONS.find((v) => v.id === profileId) || XONA_VOICE_OPTIONS[0];
  const isBanglaTarget =
    spokenLang === 'bn' || (!spokenLang && profile.langPref.toLowerCase().startsWith('bn'));

  const pickBest = (pool: SpeechSynthesisVoice[]) => {
    const femaleNonMale = pool.find((v) => {
      const meta = `${v.name} ${v.voiceURI}`;
      return FEMALE_VOICE_HINT.test(meta) && !MALE_VOICE_HINT.test(meta);
    });
    if (femaleNonMale) return femaleNonMale;
    const nonMale = pool.find((v) => !MALE_VOICE_HINT.test(`${v.name} ${v.voiceURI}`));
    return nonMale || pool[0] || null;
  };

  // Honor explicit admin/device voice selection if compatible with target language
  if (preferredVoiceName) {
    const explicit = voices.find((v) => v.name === preferredVoiceName);
    if (explicit) {
      if (!isBanglaTarget || isBanglaVoice(explicit)) {
        return explicit;
      }
    }
  }

  if (isBanglaTarget) {
    const bnBD = voices.filter((v) => v.lang.toLowerCase() === 'bn-bd');
    const bnIN = voices.filter((v) => v.lang.toLowerCase() === 'bn-in');
    const bnAny = voices.filter((v) => isBanglaVoice(v));
    const preferIN = profile.langPref.toLowerCase() === 'bn-in';
    const firstPool = preferIN ? bnIN : bnBD;
    const secondPool = preferIN ? bnBD : bnIN;
    return pickBest(firstPool) || pickBest(secondPool) || pickBest(bnAny) || null;
  }

  const targetPref = spokenLang === 'en' ? 'en-US' : profile.langPref;
  const langPrefix = targetPref.toLowerCase().split('-')[0];
  const exactLangVoices = voices.filter(
    (v) => v.lang.toLowerCase() === targetPref.toLowerCase()
  );
  const sameLangVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));

  return (
    pickBest(exactLangVoices) ||
    pickBest(sameLangVoices) ||
    pickBest(voices) ||
    null
  );
}

/** True when the given text contains any Bengali characters. */
export function hasBengaliScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(String(text || ''));
}

/** Generates warm, varied Bangla-first greeting copy referencing the current tab and optional worker first name. */
export function buildXonaGreeting(params: {
  guideLabelBn: string;
  guideLabelEn: string;
  lang: 'bn' | 'en';
  userName?: string;
  seed?: number;
}): string {
  const { guideLabelBn, guideLabelEn, lang, userName, seed = 0 } = params;
  const firstName = (userName || '').trim().split(/\s+/)[0] || '';
  const idx = Math.abs(seed) % 3;

  if (lang === 'en') {
    const greetingsEn = [
      `Hello${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}. You're on "${guideLabelEn}" — how can I help right now?`,
      `Hi${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}, ready to help with "${guideLabelEn}". Ask by chat or voice!`,
      `Welcome back${firstName ? ` ${firstName}` : ''}! Ask me anything about "${guideLabelEn}" or tap Talk to speak with me.`,
    ];
    return greetingsEn[idx];
  }

  const namePart = firstName ? ` ${firstName}` : '';
  const greetingsBn = [
    `আসসালামু আলাইকুম${namePart}! আমি ${XONA_ASSISTANT_NAME_BN}। আপনি এখন "${guideLabelBn}" পাতায় আছেন — বলুন, আজ কী সাহায্য করবো?`,
    `নমস্কার ও সালাম${namePart}! আমি ${XONA_ASSISTANT_NAME_BN}। "${guideLabelBn}" নিয়ে কোনো প্রশ্ন থাকলে লিখুন অথবা কথা বলুন বাটনে চাপ দিন।`,
    `কেমন আছেন${namePart}? আমি ${XONA_ASSISTANT_NAME_BN} — এখন "${guideLabelBn}" পাতায় আছি। বলুন, কোন হিসাব বা গাইড দরকার?`,
  ];
  return greetingsBn[idx];
}

/** Warm, varied save completion message with natural follow-up question (Bangla default). */
export function buildXonaSavedReply(summary: string, lang: 'bn' | 'en', seed = 0): string {
  const idx = Math.abs(seed) % 3;
  if (lang === 'en') {
    const variants = [
      `All set! ${summary}. Need anything else?`,
      `Done and saved — ${summary}. You can undo below if anything looks off.`,
      `Saved! ${summary}. Let me know if you want to log more.`,
    ];
    return variants[idx];
  }
  const variants = [
    `হয়ে গেছে! ${summary}। আর কিছু যোগ করবো?`,
    `দারুণ, সেভ করে দিয়েছি — ${summary}। ভুল হলে নিচে থেকে ফেরাতে পারবেন।`,
    `ঠিক আছে, লিখে রেখেছি: ${summary}। এরপর কী করবো বলুন?`,
  ];
  return variants[idx];
}

/** Warm, varied cancel reply (Bangla default). */
export function buildXonaCancelReply(lang: 'bn' | 'en', seed = 0): string {
  const idx = Math.abs(seed) % 2;
  if (lang === 'en') {
    return idx === 0
      ? 'Okay, cancelled — nothing was saved. Let me know if you want to try again.'
      : 'No problem, I left it unsaved. What else can I help with?';
  }
  return idx === 0
    ? 'ঠিক আছে, বাতিল করলাম — কিছুই সেভ হয়নি। অন্য কিছু লাগলে বলুন।'
    : 'কোনো সমস্যা নেই, সেভ করিনি। চাইলে আবার অন্যভাবে বলতে পারেন।';
}

export const XONA_VISIBILITY_EVENT = 'shromik-xona-visibility-updated';

/** Per-user localStorage key for whether the floating জোনা button is minimized to its edge tab. */
export function getXonaHiddenStorageKey(userId?: string | null): string {
  return `shromik_sathi_xona_hidden_${userId || 'guest'}`;
}

/** Reads persisted hidden preference (checks localStorage first, then falls back to legacy sessionStorage). */
export function readXonaHiddenPreference(userId?: string | null): boolean {
  const key = getXonaHiddenStorageKey(userId);
  try {
    const val = localStorage.getItem(key);
    if (val === 'true') return true;
    if (val === 'false') return false;
    return sessionStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

/** Persists hidden preference to localStorage (survives reload) and notifies active listeners immediately. */
export function writeXonaHiddenPreference(userId: string | null | undefined, hidden: boolean): void {
  const key = getXonaHiddenStorageKey(userId);
  try {
    localStorage.setItem(key, hidden ? 'true' : 'false');
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(XONA_VISIBILITY_EVENT, {
        detail: { userId: userId || 'guest', hidden },
      })
    );
  }
}

export const XONA_VOICE_PREFS_EVENT = 'shromik-xona-voice-prefs-updated';
export const XONA_ADMIN_DEVICE_VOICE_KEY = 'shromik_sathi_xona_admin_device_voice_v1';
export const XONA_NO_BN_VOICE_NOTE_BN =
  'এই ডিভাইসে আলাদা বাংলা ভয়েস নেই — সেরা ব্রাউজার ফলব্যাক দিয়ে পড়া হচ্ছে, তবে বাংলা লেখা সবসময় নিচে আছে।';
export const XONA_NO_BN_VOICE_NOTE_EN =
  'No dedicated Bangla voice is installed on this device — using the best browser fallback while keeping text visible below.';

export interface XonaUserVoicePrefs {
  enabled: boolean;
  rate: number;
}

export const XONA_VOICE_SPEED_OPTIONS: Array<{ value: number; labelBn: string; labelEn: string }> = [
  { value: 0.85, labelBn: 'ধীর (০.৮৫×)', labelEn: 'Slow (0.85x)' },
  { value: 0.95, labelBn: 'স্বাভাবিক (০.৯৫×)', labelEn: 'Natural (0.95x)' },
  { value: 1.1, labelBn: 'দ্রুত (১.১×)', labelEn: 'Fast (1.1x)' },
];

export function clampXonaVoiceRate(rate: number): number {
  const num = Number(rate);
  if (!Number.isFinite(num)) return 0.95;
  return Math.max(0.75, Math.min(1.25, Math.round(num * 100) / 100));
}

export function getXonaVoicePrefsStorageKey(userId?: string | null): string {
  return `shromik_sathi_xona_voice_prefs_${userId || 'guest'}`;
}

export function readXonaVoicePrefs(userId?: string | null): XonaUserVoicePrefs {
  try {
    const raw = localStorage.getItem(getXonaVoicePrefsStorageKey(userId));
    if (!raw) return { enabled: true, rate: 0.95 };
    const parsed = JSON.parse(raw) as Partial<XonaUserVoicePrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      rate: clampXonaVoiceRate(typeof parsed.rate === 'number' ? parsed.rate : 0.95),
    };
  } catch {
    return { enabled: true, rate: 0.95 };
  }
}

export function writeXonaVoicePrefs(
  userId: string | null | undefined,
  prefs: XonaUserVoicePrefs
): XonaUserVoicePrefs {
  const clean: XonaUserVoicePrefs = {
    enabled: Boolean(prefs.enabled),
    rate: clampXonaVoiceRate(prefs.rate),
  };
  try {
    localStorage.setItem(getXonaVoicePrefsStorageKey(userId), JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(XONA_VOICE_PREFS_EVENT, {
        detail: { userId: userId || 'guest', prefs: clean },
      })
    );
  }
  return clean;
}

export function readXonaAdminDeviceVoice(): string {
  try {
    return (localStorage.getItem(XONA_ADMIN_DEVICE_VOICE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function writeXonaAdminDeviceVoice(voiceName: string): void {
  try {
    const clean = (voiceName || '').trim();
    if (clean) {
      localStorage.setItem(XONA_ADMIN_DEVICE_VOICE_KEY, clean);
    } else {
      localStorage.removeItem(XONA_ADMIN_DEVICE_VOICE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

// =============================================================================
// Prompt 65: Retry, Model Fallback, Error Sanitization & Offline Message Queue
// =============================================================================

export const XONA_QUEUE_EVENT = 'shromik-xona-queue-updated';
const XONA_MAX_QUEUE_ITEMS = 15;

export interface XonaQueuedMessage {
  id: string;
  text: string;
  inputType: 'voice' | 'chat';
  replyLang: 'bn' | 'en';
  tabId: string;
  createdAt: string;
}

export function isRetryableXonaStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function isRetryableXonaError(err: unknown): boolean {
  if (!err) return true;
  if (typeof err === 'object') {
    const name = String((err as { name?: unknown }).name || '');
    if (name === 'AbortError' || name === 'TimeoutError' || name === 'TypeError') return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /(timeout|timed\s*out|abort|network|failed\s*to\s*fetch|fetch\s*failed|econnreset|etimedout|socket|unavailable|quota|rate\s*limit|429|500|502|503|504)/i.test(
    msg
  );
}

/**
 * Ensures raw English/HTTP/Gemini error strings never reach the user in Bangla mode
 * (and always returns a warm, helpful message instead of technical codes).
 */
export function sanitizeXonaErrorForUser(raw: string | null | undefined, lang: 'bn' | 'en'): string {
  const clean = String(raw || '').trim();
  const isRawTech =
    !clean ||
    /(temporarily unavailable|server unavailable|failed to fetch|network\s*error|internal server error|service unavailable|gemini\s*error|quota\s*exceeded|rate\s*limit|bad\s*gateway|gateway\s*timeout|http\s*(4\d\d|5\d\d)|\b(429|500|502|503|504)\b|abort|timed?\s*out|econnreset|syntaxerror|typeerror)/i.test(
      clean
    );
  if (isRawTech) {
    return lang === 'bn' ? XONA_WORKER_DOWN_REPLY_BN : XONA_WORKER_DOWN_REPLY_EN;
  }
  if (lang === 'bn' && !hasBengaliScript(clean) && /[a-z]{4,}/i.test(clean)) {
    return XONA_WORKER_DOWN_REPLY_BN;
  }
  return clean;
}

export function resolveXonaModelForAttempt(attemptIndex: number): string {
  return attemptIndex <= 0 ? XONA_PRIMARY_MODEL : XONA_FALLBACK_MODEL;
}

function combineAbortSignals(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const inner = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    inner.abort(new DOMException('TimeoutError', 'TimeoutError'));
  }, Math.max(100, timeoutMs));

  const onOuterAbort = () => {
    inner.abort(outerSignal?.reason);
  };
  if (outerSignal) {
    if (outerSignal.aborted) {
      onOuterAbort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
  }

  return {
    signal: inner.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    },
  };
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface FetchXonaRetryOptions {
  url: string;
  init?: Omit<RequestInit, 'signal' | 'body'>;
  getBodyForAttempt?: (attemptIndex: number, model: string) => BodyInit | undefined;
  body?: BodyInit;
  signal?: AbortSignal;
  maxRetries?: number;
  retryDelaysMs?: readonly number[];
  timeoutMs?: number;
  onRetry?: (info: {
    attempt: number; // 1-based retry number (1 or 2)
    maxRetries: number;
    status?: number;
    reason: 'status' | 'timeout' | 'network';
    nextModel: string;
  }) => void;
}

export interface FetchXonaRetryResult {
  response: Response | null;
  attempts: number;
  retriedCount: number;
  usedModel: string;
  lastStatus: number | null;
  lastError: unknown;
  abortedByCaller: boolean;
}

/**
 * Fetches a Xona Worker/proxy endpoint with automatic retries on 429/500/502/503/504/timeout,
 * per-attempt timeout guard, caller abort support, and flash -> flash-lite model fallback.
 */
export async function fetchWithXonaRetry(
  options: FetchXonaRetryOptions
): Promise<FetchXonaRetryResult> {
  const maxRetries = Math.max(0, options.maxRetries ?? XONA_DEFAULT_MAX_RETRIES);
  const delays = options.retryDelaysMs ?? XONA_DEFAULT_RETRY_DELAYS_MS;
  const timeoutMs = options.timeoutMs ?? 10000;
  let lastStatus: number | null = null;
  let lastError: unknown = null;
  let retriedCount = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options.signal?.aborted) {
      return {
        response: null,
        attempts: attempt,
        retriedCount,
        usedModel: resolveXonaModelForAttempt(Math.max(0, attempt - 1)),
        lastStatus,
        lastError,
        abortedByCaller: true,
      };
    }

    const model = resolveXonaModelForAttempt(attempt);
    const { signal, cleanup, didTimeout } = combineAbortSignals(options.signal, timeoutMs);
    try {
      const reqBody = options.getBodyForAttempt
        ? options.getBodyForAttempt(attempt, model)
        : options.body;
      const response = await fetch(options.url, {
        ...options.init,
        body: reqBody,
        signal,
      });
      lastStatus = response.status;

      if (!isRetryableXonaStatus(response.status) || attempt >= maxRetries) {
        return {
          response,
          attempts: attempt + 1,
          retriedCount,
          usedModel: model,
          lastStatus,
          lastError: null,
          abortedByCaller: false,
        };
      }

      // Drain body cleanly before retry to avoid dangling sockets
      await response.text().catch(() => '');
      retriedCount += 1;
      const nextModel = resolveXonaModelForAttempt(attempt + 1);
      options.onRetry?.({
        attempt: retriedCount,
        maxRetries,
        status: response.status,
        reason: 'status',
        nextModel,
      });
      const delayMs = delays[Math.min(attempt, delays.length - 1)] ?? 450;
      await sleepAbortable(delayMs, options.signal);
    } catch (err) {
      if (options.signal?.aborted && !didTimeout()) {
        return {
          response: null,
          attempts: attempt + 1,
          retriedCount,
          usedModel: model,
          lastStatus,
          lastError: err,
          abortedByCaller: true,
        };
      }
      lastError = err;
      const isTimeout = didTimeout();
      if ((!isTimeout && !isRetryableXonaError(err)) || attempt >= maxRetries) {
        return {
          response: null,
          attempts: attempt + 1,
          retriedCount,
          usedModel: model,
          lastStatus,
          lastError: err,
          abortedByCaller: false,
        };
      }
      retriedCount += 1;
      const nextModel = resolveXonaModelForAttempt(attempt + 1);
      options.onRetry?.({
        attempt: retriedCount,
        maxRetries,
        reason: isTimeout ? 'timeout' : 'network',
        nextModel,
      });
      const delayMs = delays[Math.min(attempt, delays.length - 1)] ?? 450;
      await sleepAbortable(delayMs, options.signal);
    } finally {
      cleanup();
    }
  }

  return {
    response: null,
    attempts: maxRetries + 1,
    retriedCount,
    usedModel: resolveXonaModelForAttempt(maxRetries),
    lastStatus,
    lastError,
    abortedByCaller: false,
  };
}

export function getXonaQueueStorageKey(userId?: string | null): string {
  return `shromik_sathi_xona_queue_v1_${userId || 'guest'}`;
}

export function readXonaQueue(userId?: string | null): XonaQueuedMessage[] {
  try {
    const raw = localStorage.getItem(getXonaQueueStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is XonaQueuedMessage =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.text === 'string' &&
          item.text.trim().length > 0
      )
      .slice(0, XONA_MAX_QUEUE_ITEMS);
  } catch {
    return [];
  }
}

function writeXonaQueue(userId: string | null | undefined, items: XonaQueuedMessage[]): void {
  try {
    localStorage.setItem(
      getXonaQueueStorageKey(userId),
      JSON.stringify(items.slice(-XONA_MAX_QUEUE_ITEMS))
    );
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(XONA_QUEUE_EVENT, {
        detail: { userId: userId || 'guest', count: items.length },
      })
    );
  }
}

export function enqueueXonaMessage(
  userId: string | null | undefined,
  entry: Omit<XonaQueuedMessage, 'id' | 'createdAt'>
): XonaQueuedMessage {
  const cleanText = entry.text.trim();
  const current = readXonaQueue(userId);
  const existing = current.find(
    (m) => m.text.trim().toLowerCase() === cleanText.toLowerCase()
  );
  if (existing) return existing;

  const created: XonaQueuedMessage = {
    id: `xq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: cleanText,
    inputType: entry.inputType === 'voice' ? 'voice' : 'chat',
    replyLang: entry.replyLang === 'en' ? 'en' : 'bn',
    tabId: entry.tabId || 'dashboard',
    createdAt: new Date().toISOString(),
  };
  writeXonaQueue(userId, [...current, created]);
  return created;
}

export function removeXonaQueuedMessage(
  userId: string | null | undefined,
  id: string
): XonaQueuedMessage[] {
  const next = readXonaQueue(userId).filter((m) => m.id !== id);
  writeXonaQueue(userId, next);
  return next;
}

export function clearXonaQueue(userId?: string | null): void {
  writeXonaQueue(userId, []);
}

export const XONA_BN_VOICE_NOTE_DISMISSED_KEY =
  'shromik_sathi_xona_bn_voice_note_dismissed_v1';

export function isXonaBnVoiceNoteDismissed(): boolean {
  try {
    return localStorage.getItem(XONA_BN_VOICE_NOTE_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissXonaBnVoiceNote(): void {
  try {
    localStorage.setItem(XONA_BN_VOICE_NOTE_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

