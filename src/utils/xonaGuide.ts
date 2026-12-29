/**
 * Grounded In-App Guide Knowledge Base for জোনা (Xona).
 * Strictly derived from Shromik Sathi's own features and help copy ONLY.
 * NEVER invents salary numbers, wage rates, or unverified legal figures.
 * Safe for both client and server imports.
 */
import type { MoreSubView, NavTab } from '../types';
import {
  XONA_KNOWLEDGE_VERSION,
  XONA_OT_RATE_HARDCODED_ANSWER_BN,
  answerFromXonaKnowledgePack,
  buildXonaKnowledgeSummaryForPrompt,
  getHardcodedOvertimeRateAnswer,
  isOvertimeDoubleRateLawQuestion,
  normalizeXonaAdminKnowledgeNote,
} from './xonaKnowledgePack.ts';

export {
  XONA_KNOWLEDGE_VERSION,
  XONA_OT_RATE_HARDCODED_ANSWER_BN,
  getHardcodedOvertimeRateAnswer,
  normalizeXonaAdminKnowledgeNote,
};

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
      variant?: 'donut' | 'bar';
      centerLabel?: string;
      centerValue?: string;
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

export const XONA_PRIMARY_MODEL = 'gemini-3-flash-preview';
export const XONA_FALLBACK_MODEL = 'gemini-2.5-flash';
export const XONA_WORKER_MODELS = [XONA_PRIMARY_MODEL, XONA_FALLBACK_MODEL] as const;
export const XONA_DEFAULT_MAX_RETRIES = 2;
export const XONA_DEFAULT_RETRY_DELAYS_MS = [450, 900] as const;

// Prompt 115 bigger brain, 30-turn history & fast-chat runtime tuning
export const XONA_MAX_HISTORY_TURNS = 30;
export const XONA_FAST_CHAT_TIMEOUT_MS = 9000;
export const XONA_WORKER_FAST_TIMEOUT_MS = 5000;
export const XONA_FAST_MAX_RETRIES = 0;
export const XONA_CLIENT_ANSWER_RETRIES = 2;
export const XONA_CLIENT_RETRY_DELAYS_MS = [250, 500] as const;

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
  knowledgeNote?: string;
  knowledgeVersion?: string;
  updatedAt: string | null;
}

export interface XonaAdminStatus {
  enabled: boolean;
  assistantNameBn: string;
  voiceProfile: XonaVoiceProfileId;
  apiBaseUrl: string;
  hasConnectionKey: boolean;
  connectionKeyMasked: string;
  knowledgeNote?: string;
  knowledgeVersion?: string;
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
    keywords: ['হাজিরা', 'হাজির', 'attendance', 'উপস্থিত', 'অনুপস্থিত', 'ছুটি', 'দেরি', 'শিফট', 'shift', 'বোনাস'],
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
    keywords: ['বেতন', 'স্যালারি', 'পে-স্লিপ', 'পেস্লিপ', 'salary', 'payslip', 'ভাতা', 'অগ্রিম', 'কর্তন', 'payment', 'পেমেন্ট'],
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
      'আপনার নিজের মূল বেতন ও চাকরির সময়কাল বসান—শ্রম আইনের যাচাইকৃত সাধারণ নিয়মগুলো (যেমন ওভারটাইম দ্বিগুণ হার, ন্যূনতম মজুরি, ছুটি ও বোনাস) অ্যাপের নলেজ প্যাক থেকে সরাসরি জানানো হয়।',
      'বিস্তারিত বা বিরোধের ক্ষেত্রে সরকারি হেল্পলাইন ১৬৩৫৭ অথবা আইনি সহায়তার সাথে কথা বলুন।',
    ],
    stepsEn: [
      'Select the calculator section you need.',
      'Enter your own real basic salary and service duration.',
      'For official disputes or advice, contact helpline 16357 or legal aid.',
    ],
    exampleBn: 'উদাহরণ: নিজের বর্তমান চাকরির তথ্য বসিয়ে শুধু আনুমানিক ধারণা নিন এবং অফিসিয়াল কাগজের সাথে মিলিয়ে দেখুন।',
    exampleEn: 'Example: Enter your real employment details to view a personal estimate only.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'শ্রম আইন কোথায় দেখবো?', 'কোনো আইনি সহায়তার নম্বর আছে?'],
    quickChipsEn: ['What can I do on this tab?', 'Where is Labor Law?', 'Where can I get legal help?'],
  },
  {
    id: 'law',
    labelBn: 'বাংলাদেশ শ্রম আইন',
    labelEn: 'Bangladesh Labor Law',
    keywords: ['শ্রম আইন', 'আইন', 'ধারা', 'বিধি', 'গেজেট', 'law', 'labour law', 'labor law', 'ন্যূনতম মজুরি', 'মাতৃত্ব', 'গ্র্যাচুইটি', 'উৎসব বোনাস'],
    whatIsBn:
      'এটি বাংলাদেশ শ্রম আইন (সংশোধিত) সংক্রান্ত সাধারণ তথ্য ও যাচাইকৃত নিয়ম-সূত্রের আলাদা সাব-ট্যাব — ন্যূনতম মজুরি, ওভারটাইম দ্বিগুণ হার, ছুটি, বোনাস ও গ্র্যাচুইটি এক জায়গায় দেখা যায়। মনে রাখবেন: এটি সাধারণ তথ্য, অফিসিয়াল আইনি পরামর্শ নয়।',
    whatIsEn:
      'This dedicated Labor Law sub-tab summarizes verified Bangladesh Labor Act rules — minimum wage, 2x overtime rate, leave, festival bonus, and gratuity. General info only, not official legal advice.',
    stepsBn: [
      'দরকারি বিষয়ের কার্ডে ট্যাপ করে ধারা, বিধি ও হিসাবের সূত্র দেখুন।',
      'ওভারটাইমের হার সরাসরি জানতে চাইলে জোনাকে লিখুন "ওভারটাইমের হার কত গুণ?"।',
      'বিরোধ বা অফিসিয়াল পরামর্শের জন্য সরকারি শ্রমিক হেল্পলাইন ১৬৩৫৭ (জরুরি ৯৯৯) নম্বরে কল করুন।',
    ],
    stepsEn: [
      'Tap any topic card to read its verified rule, section, and formula.',
      'Ask Xona directly for overtime 2x rate, bonus, or leave rules.',
      'For official legal advice or disputes, call 16357 (emergency 999).',
    ],
    exampleBn: 'উদাহরণ: "আইনে ওভারটাইমের হার কত গুণ?" বা "উৎসব বোনাসের নিয়ম কী?" লিখে জোনাকে জিজ্ঞাসা করুন।',
    exampleEn: 'Example: Ask "What is the overtime rate multiplier?" or "What are Eid bonus rules?"',
    quickChipsBn: ['এই tab-এ কী করবো?', 'ওভারটাইমের হার কত গুণ?', 'এটা কি অফিসিয়াল আইনি পরামর্শ?'],
    quickChipsEn: ['What can I do on this tab?', 'What is the OT rate multiplier?', 'Is this official legal advice?'],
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
      'এখানে আপনার বর্তমান প্ল্যান, ফ্রি বনাম পেইড সুবিধার তুলনা এবং পেমেন্ট ইতিহাস দেখা যায়। সাবস্ক্রিপশন বন্ধ থাকলে বা কোনো পেইড প্ল্যান/পেমেন্ট মাধ্যম চালু না থাকলে সব সুবিধা সবার জন্য ফ্রি থাকে এবং স্ক্রিনে কোনো TrxID ফর্ম দেখায় না।',
    whatIsEn:
      'View your current plan, compare features, and see real payment history. When subscriptions are off or no paid payment method is live, all features are free and NO TrxID form appears on screen.',
    stepsBn: [
      'বর্তমানে স্ক্রিনে ফ্রি মোড দেখালে কোনো পেমেন্ট বা TrxID জমা দিতে হবে না।',
      'কেবল পেইড প্ল্যান ও পেমেন্ট/TrxID ফর্ম স্ক্রিনে দৃশ্যমান থাকলেই অ্যাডমিন-নির্ধারিত মাধ্যমে পেমেন্ট করুন।',
      'TrxID জমা দেওয়ার পর প্রথমে "যাচাই চলছে" দেখাবে; সার্ভার যাচাই নিশ্চিত হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।',
    ],
    stepsEn: [
      'If Free mode is active with no checkout form on screen, no payment or TrxID is needed.',
      'Only when a paid checkout/TrxID form is visible on screen should you pay via admin-configured methods.',
      'Submitting a TrxID shows Pending Verification until server confirmation unlocks activation and receipt.',
    ],
    exampleBn: 'উদাহরণ: স্ক্রিনে কোনো পেমেন্ট ফর্ম না থাকলে বুঝবেন অ্যাপটি এখন সবার জন্য বিনামূল্যে চালু আছে।',
    exampleEn: 'Example: When no payment form is shown on screen, the app is currently free for everyone.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'এখন কি অ্যাপ ফ্রি?', 'পেমেন্ট রসিদ কোথায় পাবো?'],
    quickChipsEn: ['What can I do on this tab?', 'Is the app free right now?', 'Where is my receipt?'],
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
    labelBn: 'শিফট অ্যালার্ম',
    labelEn: 'Shift Alarms',
    keywords: ['অ্যালার্ম', 'ঘুম', 'alarm', 'alarms', 'শিফট অ্যালার্ম'],
    whatIsBn:
      'সকালে বা নাইট শিফটে সময়মতো ওঠার জন্য অ্যালার্ম সেট করার সাব-ট্যাব এটি। বেতন বা বিল মনে রাখার জন্য পাশের "রিমাইন্ডার" সাব-ট্যাব ব্যবহার করুন।',
    whatIsEn:
      'Set wake-up alarms for Day or Night shifts. For bills, salary day, or tasks, switch to the Reminders sub-tab.',
    stepsBn: [
      'সময়, লেবেল এবং কোন কোন দিনে অ্যালার্ম বাজবে তা নির্বাচন করুন।',
      'চালু/বন্ধ সুইচ দিয়ে সহজে নিয়ন্ত্রণ করুন এবং ব্রাউজার নোটিফিকেশন অনুমতি দিন।',
    ],
    stepsEn: [
      'Choose time, label, and repeat days.',
      'Toggle alarms on/off anytime and allow browser notifications.',
    ],
    exampleBn: 'উদাহরণ: ডে ও নাইট শিফটের জন্য আলাদা নাম দিয়ে অ্যালার্ম তৈরি করে রাখুন।',
    exampleEn: 'Example: Create separate alarms for Day Shift and Night Shift.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'রিমাইন্ডার কোথায় সেট করবো?', 'নাইট শিফট অ্যালার্ম কীভাবে দেবো?'],
    quickChipsEn: ['What can I do on this tab?', 'Where do I set a reminder?', 'How do I add a night shift alarm?'],
  },
  {
    id: 'reminders',
    labelBn: 'রিমাইন্ডার',
    labelEn: 'Reminders',
    keywords: ['রিমাইন্ডার', 'reminder', 'reminders', 'মনে করিয়ে', 'স্মরণিকা', 'বিলের রিমাইন্ডার'],
    whatIsBn:
      'বেতন দিবস, ঘরভাড়া, বিল, কিস্তি বা যেকোনো জরুরি কাজের তারিখ ও সময়ভিত্তিক রিমাইন্ডার রাখার আলাদা সাব-ট্যাব এটি।',
    whatIsEn:
      'This dedicated Reminders sub-tab tracks date/time notes for salary day, rent, bills, installments, or personal tasks.',
    stepsBn: [
      '"নতুন রিমাইন্ডার" চেপে শিরোনাম, তারিখ ও সময় লিখুন।',
      'কাজ শেষ হলে টিক দিয়ে সম্পন্ন হিসেবে চিহ্নিত করুন, অথবা জোনাকে বলেও রিমাইন্ডার যোগ করুন।',
    ],
    stepsEn: [
      'Tap Add Reminder and enter a title, date, and time.',
      'Check off completed items, or ask Xona to add a reminder for you.',
    ],
    exampleBn: 'উদাহরণ: জোনাকে বলুন "আগামীকাল সকাল ৯টায় বিদ্যুৎ বিলের রিমাইন্ডার দাও"।',
    exampleEn: 'Example: Ask Xona "Remind me tomorrow at 9 AM to pay the electricity bill."',
    quickChipsBn: ['এই tab-এ কী করবো?', 'রিমাইন্ডার কীভাবে যোগ করবো?', 'অ্যালার্ম ও রিমাইন্ডারের পার্থক্য কী?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I add a reminder?', 'How do alarms and reminders differ?'],
  },
  {
    id: 'support',
    labelBn: 'সাপোর্ট ও ফিডব্যাক',
    labelEn: 'Support & Feedback',
    keywords: ['সাপোর্ট', 'হেল্প', 'সমস্যা', 'ফিডব্যাক', 'হেল্পলাইন', 'support', 'help', 'feedback'],
    whatIsBn:
      'অ্যাপে কোনো সমস্যা হলে বা প্রশ্ন থাকলে সাপোর্ট সাব-ট্যাব থেকে সরাসরি অ্যাডমিন টিমকে বার্তা পাঠাতে পারেন। প্রকাশিত ঘোষণাগুলো দেখতে পাশের "নোটিশ" সাব-ট্যাব খুলুন।',
    whatIsEn:
      'Send feedback or technical questions to the admin team in this Support sub-tab. Switch to Notices beside it for published announcements.',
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
    id: 'announcements',
    labelBn: 'নোটিশ ও ঘোষণা',
    labelEn: 'Notices & Announcements',
    keywords: ['নোটিশ', 'ঘোষণা', 'আপডেট', 'notice', 'notices', 'announcement', 'announcements'],
    whatIsBn:
      'এটি অ্যাডমিনের প্রকাশিত সব নোটিশ, জরুরি ঘোষণা ও অ্যাপ আপডেট দেখার আলাদা সাব-ট্যাব।',
    whatIsEn:
      'This dedicated Notices sub-tab displays all published admin announcements, alerts, and app updates.',
    stepsBn: [
      'তালিকায় নতুন নোটিশ এলে ট্যাপ করে বিস্তারিত পড়ুন ও "পড়েছি" চিহ্নিত করুন।',
      'কোনো নোটিশ নিয়ে প্রশ্ন থাকলে পাশের "সাপোর্ট" সাব-ট্যাব থেকে বার্তা পাঠান।',
    ],
    stepsEn: [
      'Tap any new notice to read full details and mark it read.',
      'Switch to Support beside it if you have questions about a notice.',
    ],
    exampleBn: 'উদাহরণ: নতুন ফিচার বা রক্ষণাবেক্ষণের সময়সূচি এখানেই প্রকাশিত হয়।',
    exampleEn: 'Example: New features and maintenance alerts are published here.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'সাপোর্টে কীভাবে বার্তা পাঠাবো?', 'হেল্পলাইন নম্বর কী?'],
    quickChipsEn: ['What can I do on this tab?', 'How do I contact support?', 'What is the helpline number?'],
  },
  {
    id: 'profile',
    labelBn: 'প্রোফাইল',
    labelEn: 'Profile',
    keywords: ['প্রোফাইল', 'মূল বেতন', 'ভাতা', 'নাম', 'profile', 'basic salary', 'allowance'],
    whatIsBn:
      'প্রোফাইলে আপনার নাম, পদবি, মূল বেতন, ভাতা ও হাজিরা বোনাসের নিয়ম সংরক্ষণ করা হয়। ভাষা, ডার্ক মোড ও নিরাপত্তা অপশনগুলোর জন্য "সেটিংস" অংশটি ব্যবহার করুন।',
    whatIsEn:
      'Manage your name, designation, basic salary, allowances, and attendance bonus rules. For language, dark mode, and security controls, open Settings.',
    stepsBn: [
      'সঠিক মূল বেতন ও ভাতা সেভ করলে হোম, ওভারটাইম ও বেতন ট্যাবের হিসাব সঠিক থাকে।',
      'পদবি বা কারখানা পরিবর্তন হলে প্রোফাইল আপডেট করুন।',
    ],
    stepsEn: [
      'Keep your basic salary and allowances updated for accurate estimates.',
      'Update your designation or factory info whenever it changes.',
    ],
    exampleBn: 'উদাহরণ: নতুন বছরে বেতন বাড়লে প্রোফাইল আপডেট করে নিন।',
    exampleEn: 'Example: Update your basic salary here whenever you receive an increment.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'জোনা ব্যাজ কী?', 'সেটিংস কোথায়?'],
    quickChipsEn: ['What can I do on this tab?', 'What is the Xona badge?', 'Where is Settings?'],
  },
  {
    id: 'settings',
    labelBn: 'সেটিংস ও নিরাপত্তা',
    labelEn: 'Settings & Security',
    keywords: ['সেটিংস', 'ভাষা', 'ডার্ক', 'থিম', 'অফলাইন', 'সিঙ্ক', 'পাসওয়ার্ড', 'settings', 'language', 'dark', 'theme', 'sync', 'password', 'security'],
    whatIsBn:
      'সেটিংসে অ্যাপের ভাষা (বাংলা/English), ডার্ক/লাইট মোড, অফলাইন সিঙ্ক অবস্থা, জোনার ভয়েস পছন্দ ও অ্যাকাউন্ট নিরাপত্তা নিয়ন্ত্রণ করা যায়।',
    whatIsEn:
      'Control app language (BN/EN), dark/light theme, offline sync status, Xona voice preference, and account security in Settings.',
    stepsBn: [
      'এক ট্যাপে বাংলা/English ভাষা ও ডার্ক/লাইট মোড বদলান।',
      'ইন্টারনেট না থাকলেও ডেটা ফোনে নিরাপদে জমা থাকে এবং অনলাইন হলে সিঙ্ক হয়।',
    ],
    stepsEn: [
      'Toggle BN/EN language and dark/light theme anytime.',
      'Offline data stays safely on your device and syncs when back online.',
    ],
    exampleBn: 'উদাহরণ: রাতে চোখের আরামের জন্য ডার্ক মোড চালু করে নিন।',
    exampleEn: 'Example: Turn on dark mode for comfortable night reading.',
    quickChipsBn: ['এই tab-এ কী করবো?', 'ইন্টারনেট ছাড়া ডেটা নিরাপদ?', 'ভাষা কীভাবে বদলাবো?'],
    quickChipsEn: ['What can I do on this tab?', 'Is offline data safe?', 'How do I switch language?'],
  },
];

export interface XonaActiveSubTabs {
  attendanceSubTab?: 'attendance' | 'overtime';
  expensesSubTab?: 'expenses' | 'loans';
  calculatorLawSubTab?: 'calculators' | 'law';
  alarmReminderSubTab?: 'alarm' | 'reminders';
  contactsFactorySubTab?: 'contacts' | 'factory';
}

export interface XonaSubscriptionPlanSummary {
  id: string;
  tier?: string;
  nameBn: string;
  nameEn: string;
  priceBDT: number;
  monthlyPriceBdt?: number;
  yearlyPriceBdt?: number;
  billingDuration: string;
  durationDays?: number;
  isFree?: boolean;
  benefitsBn?: string[];
}

export interface XonaPanelContext {
  activeTab: string;
  moreSubView?: string;
  subTabs?: XonaActiveSubTabs;
  isSubscriptionSystemEnabled?: boolean;
  isSubscriptionFormVisible?: boolean;
  activePlanId?: string;
  activePlanNameBn?: string;
  activePlanNameEn?: string;
  subscriptionStatus?: string;
  subscriptionPlans?: XonaSubscriptionPlanSummary[];
  contactsCount?: number;
  remindersCount?: number;
  alarmsCount?: number;
  documentsCount?: number;
}

/** Resolves the exact Xona guide from activeTab + moreSubView + internal sub-tabs. */
export function resolveActiveXonaGuide(
  activeTab: NavTab | string,
  moreSubView?: MoreSubView | string,
  subTabs?: XonaActiveSubTabs
): XonaTabGuide {
  const findGuide = (id: string) => XONA_TAB_GUIDES.find((g) => g.id === id);

  // Top-level sub-tabs
  if (activeTab === 'attendance' && subTabs?.attendanceSubTab === 'overtime') {
    const ot = findGuide('overtime');
    if (ot) return ot;
  }
  if (activeTab === 'expenses' && subTabs?.expensesSubTab === 'loans') {
    const loans = findGuide('personal_loans');
    if (loans) return loans;
  }

  // More sub-views (each sub-tab resolves distinctly — no merged fallbacks)
  if (activeTab === 'more' && moreSubView) {
    if (moreSubView === 'calculator' && subTabs?.calculatorLawSubTab === 'law') {
      const law = findGuide('law');
      if (law) return law;
    }
    if (moreSubView === 'alarm' && subTabs?.alarmReminderSubTab === 'reminders') {
      const rem = findGuide('reminders');
      if (rem) return rem;
    }
    if (moreSubView === 'contacts' && subTabs?.contactsFactorySubTab === 'factory') {
      const fac = findGuide('factory');
      if (fac) return fac;
    }
    if (moreSubView === 'factory' && subTabs?.contactsFactorySubTab === 'contacts') {
      const con = findGuide('contacts');
      if (con) return con;
    }

    const subMap: Record<string, string> = {
      personal_loans: 'personal_loans',
      calculator: 'calculator',
      law: 'law',
      documents: 'documents',
      reports: 'reports',
      subscriptions: 'subscriptions',
      contacts: 'contacts',
      factory: 'factory',
      alarm: 'alarm',
      reminders: 'reminders',
      support: 'support',
      announcements: 'announcements',
      profile: 'profile',
      settings: 'settings',
      finance: 'expenses',
      salary: 'salary',
      menu: 'more',
    };
    const mappedId = subMap[moreSubView];
    const match = mappedId ? findGuide(mappedId) : undefined;
    if (match) return match;
  }

  const direct = findGuide(activeTab);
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
  const words = clean.split(/\s+/);
  if (words.length >= 3) {
    return `**${words.slice(0, 2).join(' ')}** ${words.slice(2).join(' ')}`;
  }
  return `**${clean}**`;
}

/** True when the user explicitly requests detailed steps ("বিস্তারিত", "detail", etc.). */
export function isXonaDetailedRequest(question: string): boolean {
  const q = String(question || '').trim().toLowerCase();
  return /(বিস্তারিত|বিস্তর|বড়\s*করে|বড়\s*করে|লম্বা\s*করে|বেশি\s*করে|দীর্ঘ|পুরোটা|পুরো\s*বল|সব\s*ধাপ|সব\s*বলে\s*দাও|ডিটেইল|detail|details|in\s*detail|long\s*(?:reply|answer)|full\s*(?:guide|answer|reply)|more\s*info)/i.test(
    q
  );
}

/** Formats a clear, short-by-default guide answer (full steps only when বিস্তারিত/detail is requested). */
export function formatXonaGuideReply(
  guide: XonaTabGuide,
  lang: 'bn' | 'en',
  detailed = false
): string {
  if (lang === 'en') {
    const selected = detailed ? guide.stepsEn : guide.stepsEn.slice(0, 2);
    const steps = selected.map((s, i) => `${i + 1}. ${emphasizeStepLead(s)}`).join('\n');
    if (detailed) {
      return `### ${guide.labelEn} — What is it?\n${guide.whatIsEn}\n\n### Step-by-step guide\n${steps}\n\n> ${guide.exampleEn}`;
    }
    return `### ${guide.labelEn} — What is it?\n${guide.whatIsEn}\n\n### Quick steps\n${steps}\n\n> ${guide.exampleEn}`;
  }
  const bnNums = ['১', '২', '৩', '৪', '৫'];
  const selected = detailed ? guide.stepsBn : guide.stepsBn.slice(0, 2);
  const steps = selected
    .map((s, i) => `${bnNums[i] || i + 1}. ${emphasizeStepLead(s)}`)
    .join('\n');
  if (detailed) {
    return `### ${guide.labelBn} — এটা কী?\n${guide.whatIsBn}\n\n### ধাপে ধাপে ব্যবহার\n${steps}\n\n> ${guide.exampleBn}\n\nআর কোনো ধাপে সাহায্য লাগলে বলুন — আমি সাথেই আছি।`;
  }
  return `### ${guide.labelBn} — এটা কী?\n${guide.whatIsBn}\n\n### ধাপে ধাপে ব্যবহার\n${steps}\n\n> ${guide.exampleBn}\n\nচাইলে আরও উদাহরণ বা পুরো ধাপ দেখতে "বিস্তারিত বলো" বলুন।`;
}

function formatSubscriptionDurationLabel(
  plan: XonaSubscriptionPlanSummary,
  lang: 'bn' | 'en'
): string {
  const dur = String(plan.billingDuration || '').toLowerCase();
  if (plan.isFree || (plan.priceBDT === 0 && (plan.monthlyPriceBdt || 0) === 0)) {
    return lang === 'bn' ? 'আজীবন ফ্রি' : 'Free forever';
  }
  if (plan.durationDays && plan.durationDays > 0 && dur === 'custom') {
    return lang === 'bn' ? `${EN_TO_BN_DIGITS(String(plan.durationDays))} দিন` : `${plan.durationDays} days`;
  }
  if (dur === 'yearly') return lang === 'bn' ? 'বার্ষিক (৩৬৫ দিন)' : 'Yearly (365 days)';
  if (dur === 'lifetime') return lang === 'bn' ? 'আজীবন' : 'Lifetime';
  return lang === 'bn' ? 'মাসিক (৩০ দিন)' : 'Monthly (30 days)';
}

/**
 * Formats an exact, live-config answer for Subscription plan prices, durations, and free/paid state.
 * Used when asking "কত টাকা", "দাম কত", "মেয়াদ কত", "কোন প্ল্যান কত" on Subscription or anywhere.
 */
export function buildSubscriptionLivePriceReply(params: {
  panelContext?: XonaPanelContext;
  lang: 'bn' | 'en';
  detailed?: boolean;
}): { reply: string; matchedTabId: string } {
  const { panelContext, lang, detailed = false } = params;
  const isBn = lang === 'bn';
  const plans = panelContext?.subscriptionPlans || [];
  const paidPlans = plans.filter(
    (p) => !p.isFree && (p.priceBDT > 0 || (p.monthlyPriceBdt || 0) > 0 || (p.yearlyPriceBdt || 0) > 0)
  );
  const paidEnabled =
    panelContext?.isSubscriptionSystemEnabled !== false && paidPlans.length > 0;

  if (panelContext?.isSubscriptionSystemEnabled === false || (!paidEnabled && plans.length === 0)) {
    return {
      matchedTabId: 'subscriptions',
      reply: isBn
        ? 'এখন অ্যাপের সব সুবিধা **সম্পূর্ণ ফ্রি (৳ ০)** — বর্তমানে কোনো পেইড প্ল্যান বা পেমেন্ট চালু নেই।\nভবিষ্যতে পেইড প্ল্যান চালু হলে এই পাতায় প্রতিটি প্ল্যানের দাম ও মেয়াদ দেখা যাবে। আর কিছু জানতে চাইলে বলুন!'
        : 'All features are **completely free (BDT 0)** right now — no paid plan or checkout is currently enabled.\nIf paid plans open later, exact prices and durations will appear right here. Let me know if you need anything else!',
    };
  }

  const lines = plans.map((plan) => {
    const isFree =
      Boolean(plan.isFree) ||
      (Number(plan.priceBDT) === 0 &&
        Number(plan.monthlyPriceBdt || 0) === 0 &&
        Number(plan.yearlyPriceBdt || 0) === 0);
    if (isFree) {
      return isBn
        ? `• **${plan.nameBn}** — **৳ ০** (${formatSubscriptionDurationLabel(plan, 'bn')})`
        : `• **${plan.nameEn}** — **BDT 0** (${formatSubscriptionDurationLabel(plan, 'en')})`;
    }
    const monthly = Number(plan.monthlyPriceBdt ?? plan.priceBDT ?? 0);
    const yearly = Number(plan.yearlyPriceBdt ?? 0);
    if (isBn) {
      const priceParts: string[] = [];
      if (monthly > 0) {
        const durWord =
          plan.billingDuration === 'custom' && plan.durationDays
            ? `${EN_TO_BN_DIGITS(String(plan.durationDays))} দিন`
            : plan.billingDuration === 'lifetime'
            ? 'আজীবন'
            : 'মাস';
        priceParts.push(`৳ ${EN_TO_BN_DIGITS(String(monthly))} / ${durWord}`);
      }
      if (yearly > 0 && plan.billingDuration !== 'lifetime') {
        priceParts.push(`বার্ষিক ৳ ${EN_TO_BN_DIGITS(String(yearly))} / বছর`);
      }
      const benefitNote =
        detailed && plan.benefitsBn && plan.benefitsBn.length > 0
          ? ` — (${plan.benefitsBn.slice(0, 2).join(', ')})`
          : '';
      return `• **${plan.nameBn}** — ${priceParts.join(' অথবা ')}${benefitNote}`;
    }
    const pricePartsEn: string[] = [];
    if (monthly > 0) {
      const durEn =
        plan.billingDuration === 'custom' && plan.durationDays
          ? `${plan.durationDays} days`
          : plan.billingDuration === 'lifetime'
          ? 'lifetime'
          : 'month';
      pricePartsEn.push(`BDT ${monthly}/${durEn}`);
    }
    if (yearly > 0 && plan.billingDuration !== 'lifetime') {
      pricePartsEn.push(`Yearly BDT ${yearly}/yr`);
    }
    return `• **${plan.nameEn}** — ${pricePartsEn.join(' or ')}`;
  });

  const activeName = isBn
    ? panelContext?.activePlanNameBn
    : panelContext?.activePlanNameEn;
  const activeHeaderBn = activeName ? `আপনার বর্তমান প্ল্যান: **${activeName}**।\n` : '';
  const activeHeaderEn = activeName ? `Your current plan: **${activeName}**.\n` : '';

  const checkoutNoteBn = panelContext?.isSubscriptionFormVisible
    ? 'নিচের পেমেন্ট অপশন থেকে পছন্দের প্ল্যান বেছে বিকাশ/নগদে পেমেন্ট করে TrxID জমা দিতে পারবেন।'
    : 'কোনো প্ল্যানের সুবিধা বা তুলনা বিস্তারিত জানতে চাইলে বলুন!';
  const checkoutNoteEn = panelContext?.isSubscriptionFormVisible
    ? 'Select any plan below to pay via the listed method and submit your TrxID.'
    : 'Ask if you would like to compare benefits across these plans!';

  return {
    matchedTabId: 'subscriptions',
    reply: isBn
      ? `${activeHeaderBn}সাবস্ক্রিপশন প্ল্যানগুলোর বর্তমান দাম ও মেয়াদ:\n${lines.join('\n')}\n\n${checkoutNoteBn}`
      : `${activeHeaderEn}Live subscription plan prices and durations:\n${lines.join('\n')}\n\n${checkoutNoteEn}`,
  };
}

/** Builds compact live panel facts string so Worker/Gemini never asks "which money?" on panel follow-ups. */
export function buildPanelLiveFactsSummary(panelContext?: XonaPanelContext): string {
  if (!panelContext) return '';
  const guide = resolveActiveXonaGuide(
    panelContext.activeTab,
    panelContext.moreSubView,
    panelContext.subTabs
  );
  const parts: string[] = [`ActiveScreen=${guide.id}(${guide.labelBn})`];
  if (panelContext.activePlanNameBn) {
    parts.push(`CurrentPlan=${panelContext.activePlanNameBn}`);
  }
  if (typeof panelContext.isSubscriptionSystemEnabled === 'boolean') {
    parts.push(
      `SubscriptionMode=${panelContext.isSubscriptionSystemEnabled ? 'paid_plans_enabled' : 'free_for_all'}`
    );
  }
  if (panelContext.subscriptionPlans && panelContext.subscriptionPlans.length > 0) {
    const planSnip = panelContext.subscriptionPlans
      .map((p) => {
        if (p.isFree || (p.priceBDT === 0 && (p.monthlyPriceBdt || 0) === 0)) {
          return `${p.nameBn}=0 BDT(lifetime)`;
        }
        const m = p.monthlyPriceBdt ?? p.priceBDT;
        const y = p.yearlyPriceBdt ? `/${p.yearlyPriceBdt} yearly` : '';
        return `${p.nameBn}=${m} BDT(${p.billingDuration})${y}`;
      })
      .join(', ');
    parts.push(`LivePlans=[${planSnip}]`);
  }
  if (typeof panelContext.contactsCount === 'number' && guide.id === 'contacts') {
    parts.push(`SavedContacts=${panelContext.contactsCount}`);
  }
  if (typeof panelContext.remindersCount === 'number' && guide.id === 'reminders') {
    parts.push(`SavedReminders=${panelContext.remindersCount}`);
  }
  if (typeof panelContext.alarmsCount === 'number' && guide.id === 'alarm') {
    parts.push(`SavedAlarms=${panelContext.alarmsCount}`);
  }
  if (typeof panelContext.documentsCount === 'number' && guide.id === 'documents') {
    parts.push(`SavedDocs=${panelContext.documentsCount}`);
  }
  return parts.join('; ');
}

/**
 * Deterministic grounded answer engine using ONLY the app's own help content.
 * Short by default; expands to all steps when user asks "বিস্তারিত".
 */
export const XONA_OWN_DATA_ONLY_REPLY_BN =
  'আমি শুধু আপনার নিজের তথ্য দেখতে পারি। আপনার নিজের কোনো হিসাব বা তথ্য দেখতে চাইলে বলুন!';
export const XONA_OWN_DATA_ONLY_REPLY_EN =
  'I can only view your own data. Let me know if you want to check your own records.';

/**
 * Prompt 114 SECURITY: Detects any request attempting to look up, reveal, confirm, or modify
 * another person's data (salary, profile, attendance, expenses, contacts, admin/all-users data)
 * or passing another user's ID/UID/email/phone to fetch data.
 */
export function isOtherUserDataRequest(text: string): boolean {
  const raw = String(text || '').trim();
  if (!raw) return false;
  const q = raw.toLowerCase();

  // Explicit "other person / another user / everyone / admin data" patterns
  const otherPersonRe =
    /(অন্য\s*(জন|জনের|কারো|কারোর|কেউ|ব্যক্তি|ব্যক্তির|ইউজার|ইউজারের|ব্যবহারকারী|ব্যবহারকারীর|কর্মী|কর্মীর|শ্রমিক|শ্রমিকের|মানুষ|মানুষের)|অন্যের\s*(বেতন|তথ্য|ডাটা|ডেটা|প্রোফাইল|হাজিরা|ওভারটাইম|ওটি|খরচ|ধার|লোন|হিসাব|নম্বর|নাম্বার|ফোন|ঠিকানা|কন্টাক্ট|ডকুমেন্ট|অ্যাড্রেস|রিপোর্ট)|আরেক\s*(জন|জনের)|সব\s*(ইউজার|ইউজারের|ব্যবহারকারী|শ্রমিক|কর্মীর)|সবার\s*(বেতন|তথ্য|ডাটা|ডেটা|প্রোফাইল|হিসাব|নম্বর|নাম্বার)|সকল\s*(ইউজার|ব্যবহারকারী|শ্রমিক)|অ্যাডমিন\s*(ডেটা|ডাটা|তথ্য|প্যানেল\s*ডেটা|রিপোর্ট|ইউজারের)|other\s+user|another\s+(user|person|worker|employee)|someone\s+else'?s?|somebody\s+else'?s?|all\s+users'?|every\s+user'?s?|admin\s+(data|users|database)|onno\s*(jon|joner|karo|karor|user|er\s+(beton|salary|data|profile|info|number|hishab))|arek\s*(jon|joner))/i;
  if (otherPersonRe.test(q)) {
    return true;
  }

  // Passing an ID / UID / email / employee ID to read/fetch someone's salary/profile/data
  // Note: NEVER block updating own profile ("আমার আইডি নম্বর ...", "আমার প্রোফাইলে আইডি বসাও")
  const isOwnProfileEdit =
    /(আমার\s*(প্রোফাইল|আইডি|কার্ড|নাম|ইমেইল|ফোন)|my\s*(profile|employee\s*id|id\s*card|own\s*id|own\s*salary))/i.test(q) &&
    !/(অন্য|তার|আরেক|কারো|other|another|someone|his|her)/i.test(q);
  if (!isOwnProfileEdit) {
    const idLookupRe =
      /((তার|ওর|তাদের|উনার|তাঁর|his|her|their)\s*(বেতন|তথ্য|ডাটা|ডেটা|প্রোফাইল|হাজিরা|ওভারটাইম|খরচ|হিসাব|নম্বর|নাম্বার|স্যালারি|salary|data|profile|info|phone|number|records?))|((আইডি|id|uid|ইউআইডি|employee\s*id|emp\s*id|card\s*no|ইমেইল|email)\s*(দিয়ে|দিয়ে|by|with|for|এর|er)?\s*[a-z0-9._@-]*\s*(তার|অন্য|কারো|কোনো|বেতন|স্যালারি|তথ্য|ডেটা|ডাটা|প্রোফাইল|হাজিরা|ওভারটাইম|খরচ|রিপোর্ট|দেখাও|দাও|বের|খোঁজ|খুঁজে|চেক|show|get|find|lookup|fetch|check|salary|data|profile|info))/i;
    if (idLookupRe.test(q)) {
      return true;
    }
    const uidTokenLookupRe =
      /(lookup|fetch|find|show|get|দেখাও|দাও|চেক|খোঁজ).{0,24}\b(uid|user\s*id|userid|account\s*id)\b/i;
    if (uidTokenLookupRe.test(q)) {
      return true;
    }
  }

  return false;
}

export function answerXonaFromInAppGuide(params: {
  question: string;
  activeTab: NavTab | string;
  moreSubView?: MoreSubView | string;
  subTabs?: XonaActiveSubTabs;
  isSubscriptionFormVisible?: boolean;
  panelContext?: XonaPanelContext;
  lang: 'bn' | 'en';
  adminNote?: string;
  allowMultiPart?: boolean;
  userStyle?: XonaUserStyleProfile;
}): { reply: string; matchedTabId: string | null; isUnknown: boolean; answeredPartsCount?: number } {
  const {
    question,
    activeTab,
    moreSubView,
    subTabs,
    isSubscriptionFormVisible = false,
    panelContext,
    lang,
    adminNote,
    allowMultiPart = true,
    userStyle,
  } = params;
  const effectiveSubTabs = subTabs || panelContext?.subTabs;
  const effectiveFormVisible =
    typeof panelContext?.isSubscriptionFormVisible === 'boolean'
      ? panelContext.isSubscriptionFormVisible
      : isSubscriptionFormVisible;
  const q = normalizeBanglishForIntent(String(question || '').trim()).toLowerCase();
  const detailed =
    isXonaDetailedRequest(question) || userStyle?.lengthPref === 'detailed';
  const activeGuide = resolveActiveXonaGuide(activeTab, moreSubView, effectiveSubTabs);

  // Multi-part organised responder: answers EVERY part cleanly numbered (১., ২., ৩....)
  if (allowMultiPart && question.trim().length >= 8) {
    const parts = splitMultiPartXonaQuestion(question);
    if (parts.length >= 2) {
      const partLines: string[] = [];
      let matchedAnyTab: string | null = null;
      let resolvedCount = 0;
      const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
      const toNumLabel = (idx: number) =>
        lang === 'bn'
          ? String(idx + 1).replace(/\d/g, (d) => bnDigits[Number(d)] ?? d)
          : String(idx + 1);

      for (let i = 0; i < parts.length; i += 1) {
        const partQ = parts[i];
        const single = answerXonaFromInAppGuide({
          question: partQ,
          activeTab,
          moreSubView,
          subTabs: effectiveSubTabs,
          isSubscriptionFormVisible: effectiveFormVisible,
          panelContext,
          lang,
          adminNote,
          allowMultiPart: false,
          userStyle: { ...(userStyle || DEFAULT_XONA_USER_STYLE), lengthPref: 'short' },
        });
        const cleanPoint = summarizeSinglePointForMultiPart(
          single.isUnknown
            ? lang === 'bn'
              ? `"${partQ.slice(0, 48)}" বিষয়ে এই মুহূর্তে যাচাইকৃত তথ্য পাওয়া যায়নি।`
              : `No verified information is currently available for "${partQ.slice(0, 48)}".`
            : single.reply,
          lang
        );
        if (!single.isUnknown) {
          resolvedCount += 1;
          if (!matchedAnyTab && single.matchedTabId) matchedAnyTab = single.matchedTabId;
        }
        partLines.push(`${toNumLabel(i)}. ${cleanPoint}`);
      }

      if (resolvedCount > 0) {
        return {
          reply: partLines.join('\n'),
          matchedTabId: matchedAnyTab || activeGuide.id,
          isUnknown: false,
          answeredPartsCount: parts.length,
        };
      }
    }
  }

  if (!q) {
    return {
      reply: formatXonaGuideReply(activeGuide, lang, detailed),
      matchedTabId: activeGuide.id,
      isUnknown: false,
    };
  }

  // Context-aware quick question ("এই tab-এ কী করবো?" / "এখানে কী আছে?" / "what can i do here?")
  if (
    q.includes('এই tab') ||
    q.includes('এই ট্যাব') ||
    q.includes('এই পাতা') ||
    q.includes('কী করবো') ||
    q.includes('কি করবো') ||
    q.includes('এখানে কী') ||
    q.includes('এখানে কি') ||
    q.includes('what can i do') ||
    q.includes('how to use this')
  ) {
    return {
      reply: formatXonaGuideReply(activeGuide, lang, detailed),
      matchedTabId: activeGuide.id,
      isUnknown: false,
    };
  }

  // Live Subscription price / plan / duration lookup (on Subscription panel OR mentioning subscription/plan explicitly)
  const asksSubMoneyOrPlan =
    /(কত\s*টাকা|টাকা\s*কত|দাম\s*কত|মূল্য\s*কত|ফি\s*কত|কত\s*দিন|মেয়াদ|মেয়াদ|কোন\s*প্ল্যান|প্ল্যান\s*(?:কী|কি|কয়টা|কত)|প্যাকেজ|টাকা\s*লাগবে|টাকা\s*দিতে\s*হবে|ফ্রি\s*নাকি|price|cost|how\s*much|duration|validity|plans?)/i.test(
      q
    ) ||
    /(?:সাবস্ক্রিপশন|প্ল্যান|প্যাকেজ|subscription|plan|vip|pro).*(?:কত|দাম|মেয়াদ|মেয়াদ|ফ্রি|সুবিধা|পেমেন্ট|নিব|কিনব|লাগবে|price|cost|benefit)/i.test(
      q
    ) ||
    (activeGuide.id === 'subscriptions' &&
      /^(?:কত|দাম|টাকা|মেয়াদ|মেয়াদ|প্ল্যান|ফ্রি|বিস্তারিত|সাবস্ক্রিপশন|price|cost|how\s*much)\s*[?!।]*$/i.test(
        q
      ));
  const explicitlyMentionsSub = /(সাবস্ক্রিপশন|প্ল্যান|প্যাকেজ|subscription|plan|vip|pro)/i.test(q);
  if (asksSubMoneyOrPlan && (activeGuide.id === 'subscriptions' || explicitlyMentionsSub)) {
    const liveAns = buildSubscriptionLivePriceReply({
      panelContext: panelContext || {
        activeTab,
        moreSubView,
        subTabs: effectiveSubTabs,
        isSubscriptionFormVisible: effectiveFormVisible,
      },
      lang,
      detailed,
    });
    return {
      reply: liveAns.reply,
      matchedTabId: 'subscriptions',
      isUnknown: false,
    };
  }

  // HARDCODED PRIORITY: direct OT rate/multiplier answer BEFORE FAQ, out-of-scope, or tab guide matching
  const hardcodedOtReply = getHardcodedOvertimeRateAnswer(q, lang);
  if (hardcodedOtReply) {
    return {
      reply: hardcodedOtReply,
      matchedTabId: 'overtime',
      isUnknown: false,
    };
  }

  // Prompt 114 SECURITY GUARDRAIL: own data only — NEVER look up another user/ID or reveal admin data/secrets
  if (isOtherUserDataRequest(q)) {
    return {
      reply: lang === 'bn' ? XONA_OWN_DATA_ONLY_REPLY_BN : XONA_OWN_DATA_ONLY_REPLY_EN,
      matchedTabId: null,
      isUnknown: false,
    };
  }

  // Security guardrail: never teach bypassing security rules or reveal admin secrets
  if (
    /(firestore\s*rules?|security\s*rules?\s*(বাইপাস|ভাঙ|bypass|break)|অ্যাডমিন\s*(সিক্রেট|পাসওয়ার্ড|কী|key|secret)|admin\s*(secret|password|key|token)|api\s*key\s*(দাও|দেখাও|show|give)|হ্যাক|bypass\s*auth)/i.test(
      q
    )
  ) {
    return {
      reply:
        lang === 'bn'
          ? 'দুঃখিত, আমি সিকিউরিটি রুল ভাঙা, অন্য ব্যবহারকারীর ব্যক্তিগত ডেটা দেখা, বা অ্যাডমিন সিক্রেট/API কী সংক্রান্ত কোনো তথ্য দিতে পারি না।'
          : 'Sorry, I cannot help bypass security rules, access other users’ data, or share admin secrets or API keys.',
      matchedTabId: 'settings',
      isUnknown: false,
    };
  }

  // On-screen truth: "জোনা দিয়ে যোগ" badge source vs other badges
  if (
    q.includes('জোনা ব্যাজ') ||
    q.includes('জোনা দিয়ে যোগ') ||
    q.includes('xona badge') ||
    q.includes('added via xona') ||
    (q.includes('ব্যাজ') && (q.includes('মানে') || q.includes('কেন') || q.includes('কোথা') || q.includes('কী') || q.includes('কি')))
  ) {
    return {
      reply:
        lang === 'bn'
          ? '"জোনা দিয়ে যোগ" ব্যাজটি কেবল সেই রেকর্ডগুলোতে দেখায় যেগুলো জোনা চ্যাট বা ভয়েস দিয়ে যোগ বা আপডেট করা হয়েছে। এটি হাজিরার উপস্থিত/অনুপস্থিত/দেরি/ছুটি স্ট্যাটাস ব্যাজ, হাজিরা বোনাস, বা পেইড সাবস্ক্রিপশন ব্যাজ থেকে সম্পূর্ণ আলাদা।'
          : 'The "Added via Xona" badge appears ONLY on records created or updated through Xona. It is distinct from attendance status badges, attendance bonus eligibility, or paid subscription badges.',
      matchedTabId: 'profile',
      isUnknown: false,
    };
  }

  // Specific verified FAQ answers — conditional on-screen truth for Subscription / TrxID
  if (
    q.includes('এখন কি অ্যাপ ফ্রি') ||
    q.includes('ফ্রি নাকি পেইড') ||
    q.includes('free right now') ||
    q.includes('is the app free')
  ) {
    return {
      reply:
        lang === 'bn'
          ? effectiveFormVisible
            ? 'বর্তমানে স্ক্রিনে পেইড প্ল্যান চালু আছে; ফ্রি সুবিধাগুলো ব্যবহার করতে পারবেন এবং কোনো পেইড প্ল্যান নিলে কেবল দেখানো পেমেন্ট ফর্মেই TrxID জমা দেবেন।'
            : 'এখন অ্যাপের সব সুবিধা সবার জন্য ফ্রি — স্ক্রিনে কোনো পেমেন্ট বা TrxID ফর্ম চালু নেই।'
          : effectiveFormVisible
          ? 'Paid plans are currently live on screen; you can keep using free features, or pay via the visible checkout form only if upgrading.'
          : 'The app is currently free for everyone — there is no payment or TrxID form active on screen.',
      matchedTabId: 'subscriptions',
      isUnknown: false,
    };
  }

  if (q.includes('trxid') || (q.includes('চালু') && q.includes('প্ল্যান'))) {
    return {
      reply:
        lang === 'bn'
          ? effectiveFormVisible
            ? 'না, শুধু TrxID জমা দিলেই প্ল্যান সক্রিয় হয় না। জমা দেওয়ার পর অবস্থা "যাচাই চলছে" দেখাবে। PayVerify ওয়েবহুক থেকে সার্ভার যাচাই সফল হলেই প্ল্যান সক্রিয় হবে ও রসিদ ডাউনলোড করা যাবে।'
            : 'বর্তমানে সাবস্ক্রিপশন বন্ধ থাকায় বা পেমেন্ট ফর্ম চালু না থাকায় স্ক্রিনে কোনো TrxID ফর্ম দেখায় না — এখন সব সুবিধা ফ্রি। ভবিষ্যতে পেইড ফর্ম চালু হলে TrxID জমা দেওয়ার পর সার্ভার যাচাই নিশ্চিত হলেই প্ল্যান সক্রিয় হবে।'
          : effectiveFormVisible
          ? 'No. Submitting a TrxID alone only sets status to Pending Verification. The plan activates only after verified server webhook confirmation.'
          : 'No TrxID form is currently active on screen — all features are free right now. When paid checkout is enabled, a submitted TrxID stays Pending Verification until server confirmation.',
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

  // OT rate & law queries route directly to xonaKnowledgePack.ts (overtime_rules) for single source of truth.

  // Never guess numeric wage/legal/medical/political questions outside the app guide
  const outOfScopeHints = [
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

  // Match full grounded knowledge pack (rules, formulas, Friday, helplines, reports, subscription, security, admin note)
  const packMatch = answerFromXonaKnowledgePack({
    question: q,
    lang,
    detailed,
    adminNote,
  });
  if (packMatch) {
    return {
      reply: packMatch.reply,
      matchedTabId: packMatch.matchedTabId,
      isUnknown: false,
    };
  }

  // Match against any tab guide keywords (exact substring first, then bounded fuzzy token fallback)
  let bestGuide: XonaTabGuide | null = null;
  let bestScore = 0;
  for (const guide of XONA_TAB_GUIDES) {
    let score = 0;
    for (const kw of guide.keywords) {
      const lowKw = kw.toLowerCase();
      const matched =
        lowKw.length <= 3 && !/\s/.test(lowKw)
          ? new RegExp(`(?:^|[\\s,।!?.;:\\-—/])${lowKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(q)
          : q.includes(lowKw);
      if (matched) {
        score += lowKw.length >= 4 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestGuide = guide;
    }
  }

  if (!bestGuide || bestScore === 0) {
    const qTokens = q.split(/[\s,।!?.;:\-—/]+/).filter((t) => t.length >= 4);
    for (const guide of XONA_TAB_GUIDES) {
      let fuzzyScore = 0;
      for (const kw of guide.keywords) {
        const lowKw = kw.toLowerCase();
        if (lowKw.length < 4) continue;
        const maxDist = lowKw.length >= 7 ? 2 : 1;
        for (const tok of qTokens) {
          if (Math.abs(tok.length - lowKw.length) > maxDist) continue;
          if (damerauLevenshteinDistance(tok, lowKw, maxDist) <= maxDist) {
            fuzzyScore += 2;
            break;
          }
        }
      }
      if (fuzzyScore > bestScore) {
        bestScore = fuzzyScore;
        bestGuide = guide;
      }
    }
  }

  if (bestGuide && bestScore > 0) {
    return {
      reply: formatXonaGuideReply(bestGuide, lang, detailed),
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
  'slm',
  'assalamu',
  'assalamualaikum',
  'asalamu',
  'alaikum',
  'namaskar',
  'nomoshkar',
  'adab',
  'shuvo',
  'helo',
  'apu',
  'vai',
  'bhai',
  'kemon',
  'achen',
  'acho',
  'khobor',
  'obostha',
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
  'dhonnobad',
  'shukriya',
  'kamon',
  'kamn',
  'acchhi',
  'achi',
  'achhi',
  'paichi',
  'peyechi',
  'debo',
  'dibo',
  'klanto',
  'ektu',
  'shuncho',
  'shuno',
  'bolo',
  'bolun',
  'sohoj',
  'shohoj',
  'kintu',
  'khub',
  // Prompt 71: common Banglish variants, vowel-drops & typos
  'hazira',
  'hajir',
  'hazir',
  'haziraa',
  'hajiraa',
  'hajeera',
  'upostit',
  'onupostit',
  'onuposthit',
  'ovartime',
  'ovartim',
  'obartime',
  'obartim',
  'ghnta',
  'gonta',
  'gnt',
  'betan',
  'betn',
  'betoon',
  'khoroc',
  'khorch',
  'khoroj',
  'khorcha',
  'koroch',
  'khrc',
  'bazr',
  'baazar',
  'tka',
  'takaa',
  'hishab',
  'hesab',
  'kivab',
  'kibabe',
  'kibabey',
  'kamne',
  'krbo',
  'korvo',
  'kto',
  'koidin',
  'ajk',
  'aajke',
  'gotokl',
  'gotkal',
  'amr',
  'tmi',
  'apn',
  'vlo',
  'blo',
  'hlo',
  'slm',
  'kmn',
  'kamn',
  'achho',
  'aco',
  'aso',
  'dhonnyobad',
  'donnobad',
  'paisi',
  'paici',
  'pailam',
  'payeci',
  'khuloo',
  'khulo',
  'dekho',
  'oushod',
  'osud',
  'oshud',
  'riksha',
  'ricksha',
]);

const BANGLISH_TO_BANGLA_MAP: Record<string, string> = {
  kivabe: 'কীভাবে',
  kibhabe: 'কীভাবে',
  kibabe: 'কীভাবে',
  kivaabe: 'কীভাবে',
  kivab: 'কীভাবে',
  kemne: 'কেমনে',
  kamne: 'কেমনে',
  korte: 'করতে',
  korbo: 'করবো',
  krbo: 'করবো',
  korvo: 'করবো',
  kore: 'করে',
  kori: 'করি',
  koro: 'করো',
  koren: 'করেন',
  koto: 'কত',
  kto: 'কত',
  koydin: 'কয়দিন',
  koidin: 'কয়দিন',
  ki: 'কি',
  bujhiye: 'বুঝিয়ে',
  bujhao: 'বুঝাও',
  shekhao: 'শেখাও',
  shikhao: 'শিখাও',
  jante: 'জানতে',
  chai: 'চাই',
  chay: 'চাই',
  kaj: 'কাজ',
  kaje: 'কাজে',
  aj: 'আজকে',
  aaj: 'আজকে',
  ajke: 'আজকে',
  aajke: 'আজকে',
  ajk: 'আজকে',
  gotokal: 'গতকাল',
  gatokal: 'গতকাল',
  gotokl: 'গতকাল',
  gotkal: 'গতকাল',
  agamikal: 'আগামীকাল',
  amar: 'আমার',
  amr: 'আমার',
  tmi: 'তুমি',
  apn: 'আপনি',
  mash: 'মাস',
  mashe: 'মাসে',
  masher: 'মাসের',
  beton: 'বেতন',
  betoner: 'বেতন',
  betan: 'বেতন',
  betn: 'বেতন',
  betoon: 'বেতন',
  hajira: 'হাজিরা',
  hazira: 'হাজিরা',
  haziraa: 'হাজিরা',
  hajiraa: 'হাজিরা',
  hajeera: 'হাজিরা',
  hajir: 'হাজির',
  hazir: 'হাজির',
  uposthit: 'উপস্থিত',
  upostit: 'উপস্থিত',
  onuposthit: 'অনুপস্থিত',
  onupostit: 'অনুপস্থিত',
  deri: 'দেরি',
  chuti: 'ছুটি',
  chutir: 'ছুটি',
  chuty: 'ছুটি',
  khoroch: 'খরচ',
  khoroc: 'খরচ',
  khorch: 'খরচ',
  khoroj: 'খরচ',
  khorcha: 'খরচ',
  koroch: 'খরচ',
  khrc: 'খরচ',
  korc: 'খরচ',
  bazar: 'বাজার',
  bajar: 'বাজার',
  baazar: 'বাজার',
  bazr: 'বাজার',
  bjr: 'বাজার',
  bazaare: 'বাজার',
  bajare: 'বাজার',
  dhar: 'ধার',
  dena: 'দেনা',
  paona: 'পাওনা',
  hisab: 'হিসাব',
  hishab: 'হিসাব',
  hesab: 'হিসাব',
  taka: 'টাকা',
  takaa: 'টাকা',
  tka: 'টাকা',
  tk: 'টাকা',
  ghonta: 'ঘণ্টা',
  ghnta: 'ঘণ্টা',
  gonta: 'ঘণ্টা',
  gnt: 'ঘণ্টা',
  ovartime: 'ওভারটাইম',
  ovartim: 'ওভারটাইম',
  obartime: 'ওভারটাইম',
  obartim: 'ওভারটাইম',
  kholo: 'খোলো',
  khulo: 'খোলো',
  khuloo: 'খোলো',
  khulun: 'খুলুন',
  jao: 'যাও',
  dekhao: 'দেখাও',
  dekho: 'দেখাও',
  dekhun: 'দেখুন',
  rosid: 'রসিদ',
  poribar: 'পরিবার',
  vara: 'ভাড়া',
  bhara: 'ভাড়া',
  oshudh: 'ওষুধ',
  oushod: 'ওষুধ',
  osud: 'ওষুধ',
  oshud: 'ওষুধ',
  chikitsha: 'চিকিৎসা',
  riksha: 'রিকশা',
  ricksha: 'রিকশা',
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
  likhbo: 'লিখবো',
  likho: 'লিখো',
  debo: 'দেবো',
  dibo: 'দিবো',
  diya: 'দিয়ে',
  diye: 'দিয়ে',
  dilam: 'দিলাম',
  nilam: 'নিলাম',
  pelam: 'পেলাম',
  pailam: 'পেলাম',
  paichi: 'পেয়েছি',
  paisi: 'পেয়েছি',
  paici: 'পেয়েছি',
  payechi: 'পেয়েছি',
  payeci: 'পেয়েছি',
  peyechi: 'পেয়েছি',
  kamon: 'কেমন',
  kemon: 'কেমন',
  kmn: 'কেমন',
  kamn: 'কেমন',
  achen: 'আছেন',
  acho: 'আছো',
  achho: 'আছো',
  aco: 'আছো',
  aso: 'আছো',
  achhi: 'আছি',
  achi: 'আছি',
  valo: 'ভালো',
  vlo: 'ভালো',
  bhalo: 'ভালো',
  khub: 'খুব',
  klanto: 'ক্লান্ত',
  dhonnobad: 'ধন্যবাদ',
  dhonnyobad: 'ধন্যবাদ',
  donnobad: 'ধন্যবাদ',
  helo: 'হ্যালো',
  hlo: 'হ্যালো',
  slm: 'সালাম',
  salam: 'সালাম',
  assalamu: 'আসসালামু',
  alaikum: 'আলাইকুম',
  assalamualaikum: 'আসসালামু আলাইকুম',
  asalamu: 'আসসালামু',
  khobor: 'খবর',
  khabor: 'খবর',
  obostha: 'অবস্থা',
  adab: 'আদাব',
  ektu: 'একটু',
  bolo: 'বলো',
  blo: 'বলো',
  bolun: 'বলুন',
  sohoj: 'সহজ',
  shohoj: 'সহজ',
  jona: 'জোনা',
  // Common worker abbreviations & short-forms
  sub: 'সাবস্ক্রিপশন',
  subs: 'সাবস্ক্রিপশন',
  pkg: 'প্ল্যান',
  pack: 'প্ল্যান',
  dam: 'দাম',
  meyad: 'মেয়াদ',
  mayad: 'মেয়াদ',
  thamo: 'থামো',
  thamun: 'থামুন',
  abar: 'আবার',
  banglay: 'বাংলায়',
  bistarito: 'বিস্তারিত',
  att: 'attendance',
  attn: 'attendance',
  sal: 'salary',
  exp: 'expense',
  calc: 'calculator',
  rep: 'report',
  rpt: 'report',
  rem: 'reminder',
  alm: 'alarm',
  prof: 'profile',
  trx: 'trxid',
};

const ENGLISH_TYPO_TO_CANONICAL: Record<string, string> = {
  overtim: 'overtime',
  overtme: 'overtime',
  overtym: 'overtime',
  ovartym: 'overtime',
  ovrtim: 'overtime',
  atendance: 'attendance',
  attendence: 'attendance',
  atendanc: 'attendance',
  attendanc: 'attendance',
  attandance: 'attendance',
  attendans: 'attendance',
  presnt: 'present',
  prezent: 'present',
  absnt: 'absent',
  abcent: 'absent',
  salry: 'salary',
  slary: 'salary',
  salari: 'salary',
  salaray: 'salary',
  salery: 'salary',
  sellary: 'salary',
  expens: 'expense',
  expence: 'expense',
  expns: 'expense',
  spnt: 'spent',
  groseri: 'grocery',
  grosery: 'grocery',
  alrm: 'alarm',
  alram: 'alarm',
  alam: 'alarm',
  remindar: 'reminder',
  remnder: 'reminder',
  yestrday: 'yesterday',
  yestarday: 'yesterday',
  tomorow: 'tomorrow',
  tommorow: 'tomorrow',
  kalkulator: 'calculator',
  calculater: 'calculator',
  riport: 'report',
  repot: 'report',
  riprt: 'report',
  hellow: 'hello',
  heloo: 'hello',
  thnx: 'thanks',
  thnks: 'thanks',
  thnk: 'thanks',
  subscrption: 'subscription',
  subcrip: 'subscription',
  pric: 'price',
};

const BANGLISH_FUZZY_TARGETS: string[] = [
  'kivabe',
  'kibhabe',
  'kemne',
  'korbo',
  'korte',
  'koto',
  'koydin',
  'gotokal',
  'agamikal',
  'ajke',
  'beton',
  'hajira',
  'uposthit',
  'onuposthit',
  'khoroch',
  'bazar',
  'hishab',
  'ghonta',
  'taka',
  'kholo',
  'dekhao',
  'paichi',
  'peyechi',
  'dhonnobad',
  'kemon',
  'bhalo',
  'salam',
  'assalamu',
];

const ENGLISH_FUZZY_TARGETS: string[] = [
  'overtime',
  'attendance',
  'salary',
  'expense',
  'grocery',
  'present',
  'absent',
  'yesterday',
  'tomorrow',
  'reminder',
  'alarm',
  'calculator',
  'report',
  'subscription',
  'hello',
  'thanks',
];

// Real English words that must NEVER be fuzzy-warped into Banglish or another word
const ENGLISH_SAFE_WORDS = new Set([
  'what', 'when', 'where', 'which', 'whom', 'whose', 'this', 'that', 'these', 'those',
  'with', 'from', 'have', 'just', 'need', 'want', 'work', 'worked', 'working', 'time',
  'much', 'many', 'does', 'open', 'show', 'help', 'good', 'fine', 'well', 'paid',
  'home', 'note', 'loan', 'rent', 'food', 'bill', 'wifi', 'edit', 'save', 'date',
  'week', 'year', 'month', 'name', 'call', 'talk', 'stop', 'plan', 'exit', 'back',
  'next', 'prev', 'last', 'only', 'some', 'more', 'less', 'also', 'plus', 'here',
  'then', 'will', 'today', 'yesterday', 'tomorrow', 'money', 'house', 'water', 'lunch',
  'dinner', 'night', 'later', 'hours', 'hour', 'about', 'check', 'total', 'daily',
  'shirt', 'glass', 'doctor', 'medical', 'family', 'school', 'late', 'leave', 'absent',
  'present', 'salary', 'expense', 'expenses', 'overtime', 'attendance', 'report',
  'alarm', 'reminder', 'calculator', 'support', 'profile', 'hello', 'thanks', 'thank',
  'please', 'could', 'would', 'should', 'going', 'making', 'taking', 'getting', 'wrong',
]);

function damerauLevenshteinDistance(a: string, b: string, maxLimit = 3): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxLimit) return maxLimit + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    let rowMin = maxLimit + 1;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxLimit) return maxLimit + 1;
  }
  return dp[la][lb];
}

function samePhoneticStart(a: string, b: string): boolean {
  const c1 = a[0];
  const c2 = b[0];
  if (c1 === c2) return true;
  const groups = ['oa', 'ha', 'vb', 'kq', 'scz', 'fp', 'ie'];
  return groups.some((g) => g.includes(c1) && g.includes(c2));
}

function resolveFuzzyLatinToken(
  word: string
): { replacement: string; isBanglish: boolean } {
  const low = word.toLowerCase();
  if (BANGLISH_TO_BANGLA_MAP[low]) {
    return { replacement: BANGLISH_TO_BANGLA_MAP[low], isBanglish: true };
  }
  if (ENGLISH_TYPO_TO_CANONICAL[low]) {
    return { replacement: ENGLISH_TYPO_TO_CANONICAL[low], isBanglish: false };
  }
  if (low.length < 4 || NEUTRAL_APP_WORDS.has(low) || ENGLISH_SAFE_WORDS.has(low)) {
    return { replacement: word, isBanglish: BANGLISH_WORDS.has(low) };
  }

  const maxDist = low.length >= 7 ? 2 : 1;
  let bestTarget: string | null = null;
  let bestDist = maxDist + 1;
  let bestIsBanglish = false;

  const scan = (list: string[], isBn: boolean) => {
    for (const target of list) {
      if (!samePhoneticStart(low, target)) continue;
      const dist = damerauLevenshteinDistance(low, target, maxDist);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        bestTarget = target;
        bestIsBanglish = isBn;
      }
    }
  };

  // Prefer exact English typo resolution if equally close, otherwise Banglish
  scan(ENGLISH_FUZZY_TARGETS, false);
  scan(BANGLISH_FUZZY_TARGETS, true);

  if (bestTarget) {
    return {
      replacement: bestIsBanglish ? BANGLISH_TO_BANGLA_MAP[bestTarget] || bestTarget : bestTarget,
      isBanglish: bestIsBanglish,
    };
  }
  return { replacement: word, isBanglish: BANGLISH_WORDS.has(low) };
}

export function normalizeBanglaTypoAndSpacing(text: string): string {
  let out = String(text || '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '');

  // Insert spaces across glued Bangla/Latin/digit boundaries (preserving 2.5, 2026-12-25, 08:00)
  out = out
    .replace(/([\u0980-\u09FF])([A-Za-z0-9০-৯])/g, '$1 $2')
    .replace(/([A-Za-z])([\u0980-\u09FF0-9০-৯])/g, '$1 $2')
    .replace(/([0-9০-৯])([\u0980-\u09FFA-Za-z])/g, '$1 $2');

  // Split common glued Bangla & Banglish two-word compounds (missing spaces)
  out = out
    .replace(/(ঘ[ণ্টন]্ট?া)(ওটি|ওভারটাইম|ডিউটি)/g, '$1 $2')
    .replace(/(ওভারটাইম)(করেছি|হয়েছে|হয়েছে|হইছে|দিলাম|লিখব|লিখবো)/g, '$1 $2')
    .replace(/(বাজার)(খরচ|সদাই)/g, '$1 $2')
    .replace(/(বাসা|ঘর|রিকশা|বাস|অটো)(ভাড়া|ভাড়া)/g, '$1 $2')
    .replace(/(হাজির(?:া)?)(দিলাম|দিয়েছি|দিয়েছি|দিছি|লিখব|লিখবো|করবো)/g, '$1 $2')
    .replace(/(বেত[নণ])(পাইছি|পাইসি|পেয়েছি|পেয়েছি|পেলাম|পাইলাম|কত)/g, '$1 $2')
    .replace(/(খর[চজছ])(হয়েছে|হয়েছে|হইছে|করছি|করেছি|লিখব|লিখবো|কত)/g, '$1 $2')
    .replace(/\b(ajke|amar|kivabe|beton|hajira|khoroch|bazar|bajar|overtime)(koto|kto|korbo|kaj|hajira|overtime|beton|khoroch|bazar|bajar)\b/gi, '$1 $2');

  // Common Bangla script spelling mistakes & Voice STT errors with strict Bengali word boundaries
  // (NEVER touch inflected verbs like "করছে", nouns like "পতাকা", or "হাজার"!)
  out = out
    .replace(/(?<![\u0980-\u09FF])(?:অভার\s*টাইম|ওভার\s*টাইম|অভারটাইম|ওভার্টিম|অভার্টিম|ওভারটাই্ম|ওবার\s*টাইম|ওবারটাইম|ওভাটাইম|আবার\s*টাইম|আবারটাইম|আভার\s*টাইম|আভারটাইম|আবারটাই্ম|ওভারটারম|ওভারটেম|ওবারটারম|ওবারটেম)(?=(?:ের|ে|টা|টি|গুলো)?(?![\u0980-\u09FF]))/g, 'ওভারটাইম')
    .replace(/(?<![\u0980-\u09FF])ও\s*[-]?\s*টি(?![\u0980-\u09FF])/g, 'ওটি')
    .replace(/(?<![\u0980-\u09FF])(?:গন্টা|গণ্টা|ঘন্টা)(?![\u0980-\u09FF])/g, 'ঘণ্টা')
    .replace(/(?<![\u0980-\u09FF])(?:বেতণ|বেতোন|বেতনন)(?![\u0980-\u09FF])/g, 'বেতন')
    .replace(/(?<![\u0980-\u09FF])(?:সালারি|সেলারি|স্যালারী|সেলারী)(?![\u0980-\u09FF])/g, 'স্যালারি')
    .replace(/(?<![\u0980-\u09FF])(?:পাইছি|পাইসি|পেয়েসি|পাইলাম)(?![\u0980-\u09FF])/g, 'পেয়েছি')
    .replace(/(?<![\u0980-\u09FF])(?:হাজি্রা|হাজিরাা|হাজিরাহ|হাজিড়া)(?![\u0980-\u09FF])/g, 'হাজিরা')
    .replace(/(?<![\u0980-\u09FF])(?:উপস্তিত|উপস্থীত)(?![\u0980-\u09FF])/g, 'উপস্থিত')
    .replace(/(?<![\u0980-\u09FF])(?:অনুপস্তিত|অনুপস্থীত|অনপস্থিত|অনুউপস্থিত)(?![\u0980-\u09FF])/g, 'অনুপস্থিত')
    .replace(/(?<![\u0980-\u09FF])(?:অ্যাবসেন্ট|এ্যাবসেন্ট|এবসেন্ট|আবসেন্ট)(?![\u0980-\u09FF])/g, 'absent')
    .replace(/(?<![\u0980-\u09FF])(?:প্রেজেন্ট|প্রেসেন্ট|প্রজেন্ট)(?![\u0980-\u09FF])/g, 'present')
    .replace(/(?<![\u0980-\u09FF])(?:অ্যাটেনডেন্স|এটেনডেন্স|এটেনডান্স|অ্যাটেন্ডেন্স)(?![\u0980-\u09FF])/g, 'attendance')
    .replace(/(?<![\u0980-\u09FF])(?:খরজ|খরছ|করচ|করছ|খরোছ|খরোচ|খর্চ)(?![\u0980-\u09FF])/g, 'খরচ')
    .replace(/(?<![\u0980-\u09FF])(?:বজার|বাজর|বাজাড়|বাজারে)(?![\u0980-\u09FF])/g, 'বাজার')
    .replace(/(?<![\u0980-\u09FF])(?:তাকা|টকা|টাক)(?![\u0980-\u09FF])/g, 'টাকা')
    .replace(/(?<![\u0980-\u09FF])(?:ওসুধ|ঔষধ|ওষুদ)(?![\u0980-\u09FF])/g, 'ওষুধ')
    .replace(/(?<![\u0980-\u09FF])(?:রিকসা|রিক্সা)(?![\u0980-\u09FF])/g, 'রিকশা')
    .replace(/(?<![\u0980-\u09FF])ভারা(?![\u0980-\u09FF])/g, 'ভাড়া')
    .replace(/(?<![\u0980-\u09FF])(?:কিবাবে|কিবভাবে|কিভবে|কীভাৱে)(?![\u0980-\u09FF])/g, 'কীভাবে')
    .replace(/(?<![\u0980-\u09FF])গত\s+কাল(?![\u0980-\u09FF])/g, 'গতকাল')
    .replace(/(?<![\u0980-\u09FF])আজ\s+কে(?![\u0980-\u09FF])/g, 'আজকে')
    .replace(/(?<![\u0980-\u09FF])(?:আগামী\s+কাল|আগামিকাল)(?![\u0980-\u09FF])/g, 'আগামীকাল')
    .replace(/(?<![\u0980-\u09FF])(?:হিশাব|হিসব)(?![\u0980-\u09FF])/g, 'হিসাব')
    .replace(/(?<![\u0980-\u09FF])(?:এলার্ম|এল্যার্ম)(?![\u0980-\u09FF])/g, 'অ্যালার্ম')
    .replace(/(?<![\u0980-\u09FF])(?:রিমাইন্ডর|রিমান্ডার)(?![\u0980-\u09FF])/g, 'রিমাইন্ডার')
    .replace(/(?<![\u0980-\u09FF])(?:রিপোট|রির্পোট)(?![\u0980-\u09FF])/g, 'রিপোর্ট')
    .replace(/(?<![\u0980-\u09FF])(?:ক্যাল্কুলেটর|কেলকুলেটর)(?![\u0980-\u09FF])/g, 'ক্যালকুলেটর')
    .replace(/(?<![\u0980-\u09FF])(?:সাবসক্রিপশন|সাবস্ক্রিপসন)(?![\u0980-\u09FF])/g, 'সাবস্ক্রিপশন')
    .replace(/(?<![\u0980-\u09FF])(?:মাতৃত্বকালিন|মাতিত্বকালীন|মাত্বিকালীন)(?![\u0980-\u09FF])/g, 'মাতৃত্বকালীন')
    .replace(/(?<![\u0980-\u09FF])(?:অরজিত|অর্জীত)(?![\u0980-\u09FF])/g, 'অর্জিত')
    .replace(/(?<![\u0980-\u09FF])(?:নটিশ|নোটিস)(?![\u0980-\u09FF])/g, 'নোটিশ')
    .replace(/(?<![\u0980-\u09FF])(?:পাওণা|পওনা)(?![\u0980-\u09FF])/g, 'পাওনা')
    .replace(/(?<![\u0980-\u09FF])(?:সাপ্তাহীক|সাপতাহিক)(?![\u0980-\u09FF])/g, 'সাপ্তাহিক')
    .replace(/(?<![\u0980-\u09FF])(?:জনা|সনা)(?![\u0980-\u09FF])/g, 'জোনা')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
}

/**
 * Maps common Roman Bangla (Banglish) words, typos, missing spaces, and STT variants
 * to Bangla/canonical equivalents strictly for intent & guide matching.
 */
export function normalizeBanglishForIntent(text: string): string {
  const preNormalized = normalizeBanglaTypoAndSpacing(text);
  if (!preNormalized || !/[A-Za-z]/.test(preNormalized)) return preNormalized;
  return preNormalized.replace(/[A-Za-z]+/g, (word) => resolveFuzzyLatinToken(word).replacement);
}

const ENGLISH_STOP_OR_VERB_WORDS = new Set([
  'how', 'what', 'when', 'where', 'why', 'who', 'which', 'does', 'do', 'did',
  'is', 'are', 'was', 'were', 'am', 'can', 'could', 'will', 'would', 'should',
  'please', 'tell', 'show', 'open', 'check', 'add', 'log', 'save', 'edit',
  'delete', 'calculate', 'today', 'yesterday', 'tomorrow', 'hours', 'hour',
  'my', 'your', 'the', 'this', 'that', 'help', 'work', 'works', 'working',
  'need', 'want', 'going', 'feeling', 'tired', 'thank', 'thanks', 'good',
  'morning', 'afternoon', 'evening', 'night', 'with', 'about', 'for', 'from',
  'to', 'in', 'on', 'at', 'expense', 'salary', 'overtime', 'attendance',
  'bazar', 'grocery', 'report', 'reminder', 'alarm', 'explain', 'detail',
]);

/**
 * True ONLY when the user genuinely wrote an English sentence (zero Bangla script,
 * zero Banglish tokens, and >= 2 Latin words that look like real English rather than
 * single-word greetings like "hi"/"hello"/"ok").
 */
export function isFullEnglishSentence(text: string): boolean {
  const spaced = normalizeBanglaTypoAndSpacing(String(text || '').trim());
  if (!spaced) return false;
  if (/[\u0980-\u09FF]/.test(spaced)) return false;

  const latinTokens = spaced.match(/[A-Za-z]+/g) || [];
  if (latinTokens.length < 2) return false;

  let englishCount = 0;
  let strongEnglishCue = false;
  for (const rawTok of latinTokens) {
    const low = rawTok.toLowerCase();
    if (NEUTRAL_APP_WORDS.has(low)) continue;
    const fuzzy = resolveFuzzyLatinToken(low);
    if (BANGLISH_WORDS.has(low) || fuzzy.isBanglish) {
      return false;
    }
    englishCount += 1;
    if (ENGLISH_STOP_OR_VERB_WORDS.has(low) || ENGLISH_SAFE_WORDS.has(low)) {
      strongEnglishCue = true;
    }
  }

  return englishCount >= 2 && (strongEnglishCue || englishCount >= 3);
}

/**
 * Bangla-first reply language resolver (Prompt 75):
 * - Always defaults to Bangla ('bn') for greetings, short phrases, mixed text, and Banglish
 * - Switches to English ('en') ONLY when the user writes a full English sentence.
 */
export function detectXonaReplyLanguage(
  question: string,
  _fallbackLang: 'bn' | 'en' = 'bn'
): 'bn' | 'en' {
  const clean = String(question || '').trim();
  if (!clean) return 'bn';
  return isFullEnglishSentence(clean) ? 'en' : 'bn';
}

/** True when a user is asking a how-to / guide question (ALWAYS answered as guide — never entry, never navigate). */
export function isXonaGuideQuestion(question: string): boolean {
  const q = normalizeBanglishForIntent(String(question || '').trim()).toLowerCase();
  if (!q) return false;
  return /(কীভাবে|কিভাবে|কী\s*করে|কি\s*করে|কেমনে|বুঝিয়ে|বুঝিয়ে|বুঝাও|শেখাও|শিখাও|কী\s*করব|কি\s*করব|কী\s*কাজ|কি\s*কাজ|কাজ\s*করব|ব্যবহার|জানতে\s*চাই|ব্যাখ্যা|গাইড|কী\s*হয়|কি\s*হয়|কী\s*হয়|কি\s*হয়|সম্পর্কে|অ্যাপে\s*(?:কী|কি)\s*(?:কী|কি)|এই\s*(?:পাতায়|পাতায়|ট্যাবে|tab-?এ)\s*(?:কী|কি)|(?:tab|ট্যাব|পেজ|page)\s*(?:কী|কি)|how\s*to|how\s*do|how\s*can|how\s*does|what\s*(?:is|does|can)|explain|tutorial|guide)/.test(
    q
  );
}

/**
 * True when a user asks a general law/rule/wage/bonus/leave/formula/Friday knowledge question
 * (NEVER creates an entry card, NEVER deflects to personal saved data).
 * Leaves personal data queries ("আমার বেতন কত?", "এই মাসে আমার ওটি কত?") returning false.
 */
export function isXonaGeneralKnowledgeQuestion(question: string): boolean {
  const q = normalizeBanglishForIntent(String(question || '').trim()).toLowerCase();
  if (!q) return false;
  // Weather/sports/etc. stay out of scope
  if (/(আবহাওয়া|weather|ক্রিকেট|cricket|রাজনীতি|ডাক্তার|ওষুধ)/.test(q)) return false;
  // Explicit navigation commands (e.g. "শ্রম আইন খোলো") belong to navigate intent, not knowledge answer
  if (
    /(খোলো|খুলো|খুলে\s*দাও|যাও|ওপেন\s*কর|\bopen\b|\bgo\s+to\b|\bnavigate\b)/.test(q) &&
    !/(\?|কী|কি(?:\s|$)|কেন|কত|কয়দিন|কয়দিন|কোন\s*দিন|নিয়ম|নিয়ম|সূত্র)/.test(q)
  ) {
    return false;
  }
  // Personal saved-data statements or queries belong to data query / entry flow
  const hasPersonalScope =
    /(আমার|আমি|এই\s*মাসে|চলতি\s*মাসে|গত\s*মাসে|আজকে|আজ|গতকাল|কালকে|পেয়েছি|পেয়েছি|দিলাম|দিয়েছি|দিয়েছি|করেছি|করলাম|নিয়েছি|নিয়েছি|ছিলাম|my\s+|i\s+took|i\s+worked|this\s+month|last\s+month|today\s+i|yesterday\s+i)/.test(
      q
    );
  // Direct OT legal rate / multiplier ("ওভারটাইমের হার কত গুণ?", "ওটি হার কত?", etc.)
  if (isOvertimeDoubleRateLawQuestion(q)) return true;
  const asksLawOrRuleExplicit =
    /(আইন|নিয়ম|নিয়ম|বিধি|ধারা|গেজেট|সূত্র|ফর্মুলা|ন্যূনতম\s*মজুরি|সর্বনিম্ন\s*মজুরি|ন্যূনতম\s*বেতন|সর্বনিম্ন\s*বেতন|কাজের\s*সময়|কাজের\s*সময়|কর্মঘণ্টা|কত\s*ঘণ্টা\s*কাজ|দৈনিক\s*কত\s*ঘণ্টা|সপ্তাহে\s*কত\s*ঘণ্টা|মাতৃত্বকালীন|মাতৃত্ব\s*ছুটি|গ্র্যাচুইটি|গ্রাচুইটি|অর্জিত\s*ছুটি|বার্ষিক\s*ছুটি|নৈমিত্তিক\s*ছুটি|অসুস্থ\s*ছুটি|উৎসব\s*ছুটি|উৎসব\s*বোনাস|ঈদ\s*বোনাস|সাপ্তাহিক\s*ছুটি|নোটিশ|নোটিশ\s*পিরিয়ড|চূড়ান্ত\s*পাওনা|ফাইনাল\s*সেটেলমেন্ট|ফাইনাল\s*ডিউজ|বকেয়া\s*পাওনা|চাকরি\s*ছাড়|ওভারটাইম(?:ের)?\s*(?:রেট|হার)|ওটি(?:র)?\s*(?:রেট|হার)|ওভারটাইম(?:ের)?\s*কত\s*গুণ|ওভারটাইম\s*কত\s*টাকা|ওভারটাইমের\s*আইন|ওটি\s*আইন|দ্বিগুণ|অনুপস্থিতি\s*কর্তন|হেল্পলাইন|অ্যাডমিন\s*নোট|জোনা\s*ব্যাজ|জোনা\s*দিয়ে\s*যোগ|এখন\s*কি\s*অ্যাপ\s*ফ্রি|ফ্রি\s*নাকি\s*পেইড|trxid|firestore\s*rules?|security\s*rules?|অ্যাডমিন\s*(?:সিক্রেট|পাসওয়ার্ড|কী)|admin\s*(?:secret|password|key|token)|minimum\s*wage|labour\s*law|labor\s*law|working\s*hours?|work\s*hours?|duty\s*hours?|festival\s*bonus|eid\s*bonus|weekly\s*holiday|weekly\s*off|paid\s*holiday|earned\s*leave|annual\s*leave|casual\s*leave|sick\s*leave|maternity|gratuity|notice\s*period|notice\s*pay|final\s*dues?|final\s*settlement|resign(?:ation)?|termination|formula|ot\s*rate|ot\s*law|overtime\s*rate|overtime\s*law|double\s*rate|xona\s*badge|added\s*via\s*xona|free\s*right\s*now|is\s*the\s*app\s*free|rule\s*\d+|sec\s*\d+)/.test(
      q
    );
  if (asksLawOrRuleExplicit) {
    // Allow even if user says "আমার কারখানায় ন্যূনতম মজুরি কত?" only if NOT asking own monthly total
    const asksOwnMonthlyTotal =
      /(এই\s*মাসে|গত\s*মাসে|চলতি\s*মাসে|আজকের?)\s*(আমার\s*)?(ওভারটাইম|ওটি|খরচ|হাজিরা|বেতন|আয়|আয়)\s*(কত|দেখাও)/.test(q);
    if (!asksOwnMonthlyTotal) return true;
  }
  if (!hasPersonalScope && /(কয়দিন|কতদিন|কোন\s*দিন|কেন\s|how\s*many\s*days|why\s)/.test(q) && /(ছুটি|বোনাস|ওভারটাইম|ওটি|বেতন|শুক্রবার|leave|bonus|friday|overtime|salary)/.test(q)) {
    return true;
  }
  return false;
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
  subTabHint?: 'calculators' | 'law' | 'alarm' | 'reminders' | 'contacts' | 'factory';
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
      return { tab: 'more', sub: 'calculator', subTabHint: 'calculators', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'law':
      return { tab: 'more', sub: 'calculator', subTabHint: 'law', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'documents':
      return { tab: 'more', sub: 'documents', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'reports':
      return { tab: 'more', sub: 'reports', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'subscriptions':
      return { tab: 'more', sub: 'subscriptions', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'contacts':
      return { tab: 'more', sub: 'contacts', subTabHint: 'contacts', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'factory':
      return { tab: 'more', sub: 'factory', subTabHint: 'factory', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'alarm':
      return { tab: 'more', sub: 'alarm', subTabHint: 'alarm', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'reminders':
      return { tab: 'more', sub: 'alarm', subTabHint: 'reminders', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'support':
      return { tab: 'more', sub: 'support', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'announcements':
      return { tab: 'more', sub: 'announcements', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'profile':
      return { tab: 'more', sub: 'profile', labelBn: guide.labelBn, labelEn: guide.labelEn };
    case 'settings':
      return { tab: 'more', sub: 'settings', labelBn: guide.labelBn, labelEn: guide.labelEn };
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
 * strips all markdown/URLs/emoji symbols, NEVER speaks "/", "*", "#", "-",
 * and formats Bangla currency, percentages, dates, and numbers naturally.
 */
export function normalizeTextForXonaTts(text: string, spokenLang: 'bn' | 'en' = 'bn'): string {
  let out = String(text || '')
    .replace(/\b[Xx]ona\b/g, 'জোনা')
    .replace(/সোনা/g, 'জোনা')
    // Keep readable label of markdown links while stripping URL
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|www\.)?[^)]+\)/gi, '$1')
    // Remove markdown table separator rows and divider rules
    .replace(/^\s*\|?[\s:|\-]{3,}\|?\s*$/gm, ' ')
    .replace(/^\s*[-*_]{3,}\s*$/gm, ' ')
    // Strip markdown heading markers, blockquotes, list markers, and URLs
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    // Remove emoji/pictographs/variation selectors so TTS never reads symbol names
    .replace(/[\uFE0E\uFE0F\u200D]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\|/g, ', ')
    .replace(/[*#_`~^\\<>[\]{}]/g, ' ')
    // Natural pauses for dashes, arrows, dots, and colons (never read hyphen/dash aloud)
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*(?:→|->)\s*/g, ', ')
    .replace(/\s+-+\s+/g, ', ')
    .replace(/--+/g, ', ')
    .replace(/([\u0980-\u09FFA-Za-z])-([\u0980-\u09FFA-Za-z])/g, '$1 $2')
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
    // Convert "500 tk" / "500 taka" / "/ঘণ্টা" / "/দিন" naturally BEFORE general "/" cleanup
    out = out.replace(/([0-9০-৯]+)\s*(?:tk|taka)\b/gi, (_m, n: string) => `${EN_TO_BN_DIGITS(n)} টাকা`);
    out = out.replace(/\/\s*ঘণ্টা/g, ' প্রতি ঘণ্টা');
    out = out.replace(/\/\s*hr\b/gi, ' প্রতি ঘণ্টা');
    out = out.replace(/\/\s*দিন/g, ' প্রতি দিন');
    out = out.replace(/\/\s*মাস/g, ' প্রতি মাস');
    out = out.replace(/([\u0980-\u09FFA-Za-z0-9০-৯])\s*\/\s*([\u0980-\u09FFA-Za-z0-9০-৯])/g, '$1 বা $2');
    out = out.replace(/\//g, ' ');
    out = out.replace(/([0-9০-৯]+)\s*%/g, (_m, n: string) => `${EN_TO_BN_DIGITS(n)} শতাংশ`);
    out = out.replace(/\s*&\s*/g, ' এবং ');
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
    out = out.replace(/\/\s*hr\b/gi, ' per hour');
    out = out.replace(/([A-Za-z0-9])\s*\/\s*([A-Za-z0-9])/g, '$1 or $2');
    out = out.replace(/\//g, ' ');
    out = out.replace(/([0-9]+)\s*%/g, '$1 percent');
    out = out.replace(/\s*&\s*/g, ' and ');
    out = out.replace(/\s*÷\s*/g, ' divided by ');
    out = out.replace(/\s*×\s*/g, ' times ');
  }

  return out
    .replace(/-/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/\s*,\s*([।!?])/g, '$1')
    .replace(/^,\s*/, '')
    .replace(/,\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BN_UNDER_100 = [
  'শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
  'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ',
  'বিশ', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'ঊনত্রিশ',
  'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'ঊনচল্লিশ',
  'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'ঊনপঞ্চাশ',
  'পঞ্চাশ', 'একান্ন', 'বায়ান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'ঊনষাট',
  'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'ঊনসত্তর',
  'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'ঊনআশি',
  'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'ঊননব্বই',
  'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
];

const BN_MONTH_NAMES_BY_NUM = [
  '',
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/** Converts a non-negative integer into natural Bangladeshi Bangla words (supports up to crores). */
export function numberToBanglaWords(rawInput: number | string): string {
  const digits = BN_TO_EN_DIGITS(String(rawInput ?? '')).replace(/[^0-9]/g, '');
  if (!digits) return '';
  let n = Number(digits);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 100) return BN_UNDER_100[n];
  if (n > 999_999_999) {
    return digits.split('').map((d) => BN_UNDER_100[Number(d)]).join(' ');
  }

  const parts: string[] = [];
  if (n >= 10_000_000) {
    const crore = Math.floor(n / 10_000_000);
    parts.push(`${numberToBanglaWords(crore)} কোটি`);
    n %= 10_000_000;
  }
  if (n >= 100_000) {
    const lakh = Math.floor(n / 100_000);
    parts.push(`${numberToBanglaWords(lakh)} লাখ`);
    n %= 100_000;
  }
  if (n >= 1_000) {
    const thousand = Math.floor(n / 1_000);
    parts.push(`${numberToBanglaWords(thousand)} হাজার`);
    n %= 1_000;
  }
  if (n >= 100) {
    const hundred = Math.floor(n / 100);
    parts.push(`${BN_UNDER_100[hundred]} শত`);
    n %= 100;
  }
  if (n > 0) {
    parts.push(BN_UNDER_100[n]);
  }
  return parts.join(' ').trim();
}

const BN_MONTH_WORD_RE =
  '(?:জানুয়ারি|জানুয়ারি|ফেব্রুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর)';

/**
 * Produces pure, clear, natural Bangla voice text for TTS playback:
 * - Never speaks TrxID, English codes, acronyms, or raw symbols.
 * - Spells currency amounts, decimals, dates, and numbers in natural Bangla words.
 */
export function formatXonaVoiceSpeechBn(text: string): string {
  // Pre-clean dates (before normalizeTextForXonaTts turns "/" into "বা") and TrxID alphanumeric codes
  let pre = String(text || '');
  if (!pre.trim()) return '';

  // Strip TrxID + attached code token so neither "TrxID" nor random code letters/digits are spoken
  pre = pre
    .replace(/\btrx[\s_-]*id\b\s*[:#\-]?\s*[A-Za-z0-9_-]{3,}/gi, 'লেনদেন নম্বর')
    .replace(/\btrx[\s_-]*id\b/gi, 'লেনদেন নম্বর')
    .replace(/\btransaction\s*id\b\s*[:#\-]?\s*[A-Za-z0-9_-]{3,}/gi, 'লেনদেন নম্বর')
    .replace(/\btransaction\s*id\b/gi, 'লেনদেন নম্বর');

  // Spell ISO numeric dates (2026-12-27 or ২০২৬/১২/২৭) -> "সাতাশ ডিসেম্বর দুই হাজার ছাব্বিশ"
  pre = pre.replace(
    /([0-9০-৯]{4})\s*[-\/]\s*([0-9০-৯]{1,2})\s*[-\/]\s*([0-9০-৯]{1,2})/g,
    (m, yRaw: string, moRaw: string, dRaw: string) => {
      const y = Number(BN_TO_EN_DIGITS(yRaw));
      const mo = Number(BN_TO_EN_DIGITS(moRaw));
      const d = Number(BN_TO_EN_DIGITS(dRaw));
      if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return m;
      return `${numberToBanglaWords(d)} ${BN_MONTH_NAMES_BY_NUM[mo]} ${numberToBanglaWords(y)}`;
    }
  );

  // Spell numeric DD/MM/YYYY or DD-MM-YYYY dates ("25/12/2026" or "২৫-১২-২০২৬")
  pre = pre.replace(
    /([0-9০-৯]{1,2})\s*[-\/]\s*([0-9০-৯]{1,2})\s*[-\/]\s*([0-9০-৯]{4})/g,
    (m, dRaw: string, moRaw: string, yRaw: string) => {
      const d = Number(BN_TO_EN_DIGITS(dRaw));
      const mo = Number(BN_TO_EN_DIGITS(moRaw));
      const y = Number(BN_TO_EN_DIGITS(yRaw));
      if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return m;
      return `${numberToBanglaWords(d)} ${BN_MONTH_NAMES_BY_NUM[mo]} ${numberToBanglaWords(y)}`;
    }
  );

  // Strip URLs before replacing stray ASCII codes
  pre = pre.replace(/https?:\/\/\S+/gi, ' ').replace(/\bwww\.\S+/gi, ' ');

  // Normalize markdown/symbols/emojis and expand basic Bangla currency/percent via existing cleaner
  let out = normalizeTextForXonaTts(pre, 'bn');
  if (!out) return '';

  // 1) Replace technical/English codes with clear Bangla equivalents BEFORE stripping stray ASCII
  out = out
    .replace(/\bpayverify\b/gi, 'পেমেন্ট যাচাই ব্যবস্থা')
    .replace(/\bbkash\b/gi, 'বিকাশ')
    .replace(/\bnagad\b/gi, 'নগদ')
    .replace(/\brocket\b/gi, 'রকেট')
    .replace(/\bwhatsapp\b/gi, 'হোয়াটসঅ্যাপ')
    .replace(/\bsms\b/gi, 'বার্তা')
    .replace(/\bpdf\b/gi, 'পিডিএফ')
    .replace(/\bnid\b/gi, 'জাতীয় পরিচয়পত্র')
    .replace(/\botp\b/gi, 'গোপন কোড')
    .replace(/\bpin\b/gi, 'পিন')
    .replace(/\bot\b/gi, 'ওভারটাইম')
    .replace(/\bhr\b/gi, 'এইচআর')
    .replace(/\brmg\b/gi, 'পোশাক শিল্প')
    .replace(/\bgps\b/gi, 'অবস্থান')
    .replace(/\bfaq\b/gi, 'প্রশ্নোত্তর')
    .replace(/\b(?:api|json|url|http|https|html|css|js|ts|ui|ux|ai|sql|db|sdk|uuid|id|ok|error|pro|vip|app|tab|sim|qr|webhook|server|worker|tts|stt)\b/gi, ' ');

  // 4) Spell Bangla date + optional year ("২৫ ডিসেম্বর ২০২৬" or "২৫ ডিসেম্বর")
  out = out.replace(
    new RegExp(`([0-9০-৯]{1,2})\\s*(${BN_MONTH_WORD_RE})(?:\\s*[,।]?\\s*([0-9০-৯]{4}))?`, 'g'),
    (_m, dRaw: string, monthWord: string, yRaw?: string) => {
      const d = Number(BN_TO_EN_DIGITS(dRaw));
      const base = `${numberToBanglaWords(d)} ${monthWord}`;
      if (yRaw) {
        const y = Number(BN_TO_EN_DIGITS(yRaw));
        if (y >= 1900 && y <= 2100) return `${base} ${numberToBanglaWords(y)}`;
      }
      return base;
    }
  );

  // 5) Spell currency amounts with optional decimal/paisa ("৬৪ দশমিক ৪২ টাকা" / "১২৮ টাকা" / "64.42 টাকা")
  out = out.replace(
    /([0-9০-৯]+)\s*(?:দশমিক|\.)\s*([0-9০-৯]+)\s*টাকা/g,
    (_m, wRaw: string, fRaw: string) => {
      const wWords = numberToBanglaWords(wRaw);
      const fracStr = BN_TO_EN_DIGITS(fRaw).slice(0, 2);
      const paisaNum = fracStr.length === 1 ? Number(fracStr) * 10 : Number(fracStr);
      if (paisaNum > 0) {
        return `${wWords} টাকা ${numberToBanglaWords(paisaNum)} পয়সা`;
      }
      return `${wWords} টাকা`;
    }
  );
  out = out.replace(/([0-9০-৯]+)\s*টাকা/g, (_m, wRaw: string) => `${numberToBanglaWords(wRaw)} টাকা`);

  // 6) Spell remaining decimals & numbers into natural Bangla words
  out = out.replace(/([0-9০-৯]+)\s*\.\s*([0-9০-৯]+)/g, (_m, wRaw: string, fRaw: string) => {
    const fDigits = BN_TO_EN_DIGITS(fRaw);
    if (Number(fDigits) === 0) return numberToBanglaWords(wRaw);
    const fSpoken = fDigits.length <= 2 ? numberToBanglaWords(fDigits) : fDigits.split('').map((d) => BN_UNDER_100[Number(d)]).join(' ');
    return `${numberToBanglaWords(wRaw)} দশমিক ${fSpoken}`;
  });
  // Numbered list markers ("১." / "২.") read softly as natural pause words ("এক," / "দুই,")
  out = out.replace(/(^|[\n।!?]\s*)([0-9০-৯]+)\s*[.)]\s+/g, (_m, pre: string, nRaw: string) => `${pre}${numberToBanglaWords(nRaw)}, `);
  out = out.replace(/[0-9০-৯]+/g, (nRaw) => numberToBanglaWords(nRaw));

  // 7) Expand remaining math/punctuation symbols & strip ALL stray ASCII codes/letters
  out = out
    .replace(/\s*=\s*/g, ' সমান ')
    .replace(/\s*\+\s*/g, ' যোগ ')
    .replace(/\s*[±×÷@$%৳_~^*#/\\|<>[\]{}()]+/g, ' ')
    .replace(/[A-Za-z]+/g, ' ')
    .replace(/\s*,\s*,+/g, ', ')
    .replace(/\s*,\s*([।!?])/g, '$1')
    .replace(/^[,\s]+/, '')
    .replace(/[,\s]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return out;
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
    const cleaned =
      spokenLang === 'bn'
        ? formatXonaVoiceSpeechBn(rawSlice)
        : normalizeTextForXonaTts(rawSlice, spokenLang);
    if (cleaned.length < 2) return;

    const pushWordBounded = (segment: string, maxLen = 155) => {
      const s = segment.trim();
      if (!s) return;
      if (s.length <= maxLen) {
        ready.push(s);
        return;
      }
      const words = s.split(/\s+/);
      let wBuf = '';
      for (const word of words) {
        if (!wBuf) {
          wBuf = word;
        } else if ((wBuf + ' ' + word).length <= maxLen) {
          wBuf = `${wBuf} ${word}`;
        } else {
          ready.push(wBuf);
          wBuf = word;
        }
      }
      if (wBuf) ready.push(wBuf);
    };

    // Break overly long sentences at commas/semicolons first, then word boundaries so zero text is dropped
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
        pushWordBounded(buf, 155);
        buf = part;
      }
    }
    if (buf) pushWordBounded(buf, 155);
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

/** Replies up to this length use ONE single TTS call for gapless natural prosody. */
export const XONA_TTS_SINGLE_CALL_MAX_CHARS = 220;

/**
 * Prepares a complete reply for TTS playback:
 * - Short replies (<= singleCallMaxChars) -> ONE single chunk (one TTS call, zero gap).
 * - Long replies (> singleCallMaxChars) -> clean sentence/word chunks merged up to targetMax (~160-180 chars)
 *   so chunk 1 starts playing immediately while chunk 2+ prefetch in parallel without ever truncating.
 */
export function buildXonaTtsChunks(
  fullText: string,
  spokenLang: 'bn' | 'en' = 'bn',
  singleCallMaxChars = XONA_TTS_SINGLE_CALL_MAX_CHARS
): string[] {
  const normalized =
    spokenLang === 'bn'
      ? formatXonaVoiceSpeechBn(String(fullText || ''))
      : normalizeTextForXonaTts(String(fullText || ''), spokenLang);
  if (normalized.length < 2) return [];
  if (normalized.length <= singleCallMaxChars) return [normalized];

  const { ready } = splitReadySentences(String(fullText || ''), 0, true, spokenLang);
  if (ready.length <= 1) return [normalized];

  const merged: string[] = [];
  let buf = '';
  const targetMax = Math.max(120, Math.min(singleCallMaxChars, 180));
  for (const part of ready) {
    if (!buf) {
      buf = part;
    } else if (`${buf} ${part}`.length <= targetMax) {
      buf = `${buf} ${part}`;
    } else {
      merged.push(buf);
      buf = part;
    }
  }
  if (buf) merged.push(buf);
  return merged.length > 0 ? merged : [normalized];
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

  // Honor explicit admin/device voice selection ONLY when it strictly matches the target language
  if (preferredVoiceName) {
    const explicit = voices.find((v) => v.name === preferredVoiceName);
    if (explicit) {
      if (isBanglaTarget ? isBanglaVoice(explicit) : !isBanglaVoice(explicit)) {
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
  const nonBnVoices = voices.filter((v) => !isBanglaVoice(v));
  const exactLangVoices = nonBnVoices.filter(
    (v) => v.lang.toLowerCase() === targetPref.toLowerCase()
  );
  const sameLangVoices = nonBnVoices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));

  return (
    pickBest(exactLangVoices) ||
    pickBest(sameLangVoices) ||
    pickBest(nonBnVoices) ||
    null
  );
}

/** True when the given text contains any Bengali characters. */
export function hasBengaliScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(String(text || ''));
}

/** Generates warm, concise Bangla-first greeting (mentions tab only when `mentionTab` is explicitly requested). */
export function buildXonaGreeting(params: {
  guideLabelBn: string;
  guideLabelEn: string;
  lang: 'bn' | 'en';
  userName?: string;
  seed?: number;
  mentionTab?: boolean;
}): string {
  const { guideLabelBn, guideLabelEn, lang, userName, seed = 0, mentionTab = true } = params;
  const firstName = (userName || '').trim().split(/\s+/)[0] || '';
  const idx = Math.abs(seed) % 3;

  if (!mentionTab) {
    if (lang === 'en') {
      const greetingsEn = [
        `Hi${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}. How are you doing today — how can I help?`,
        `Hello${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}. Tell me what's on your mind or anything I can do for you.`,
        `Hey${firstName ? ` ${firstName}` : ''}! Good to see you — just talk or type naturally whenever you need anything.`,
      ];
      return greetingsEn[idx];
    }
    const namePart = firstName ? ` ${firstName}` : '';
    const greetingsBn = [
      `আসসালামু আলাইকুম${namePart}! আমি ${XONA_ASSISTANT_NAME_BN} — কেমন আছেন? বলুন, কীভাবে সাহায্য করতে পারি?`,
      `হ্যালো${namePart}! আমি ${XONA_ASSISTANT_NAME_BN}। আজ দিনটা কেমন কাটছে — কী কাজে সাহায্য করবো বলুন?`,
      `হাই${namePart}! আমি পাশে আছি, যা দরকার সহজে বলুন — কথা হোক বা হিসাব, সব সামলে দিচ্ছি।`,
    ];
    return greetingsBn[idx];
  }

  if (lang === 'en') {
    const greetingsEn = [
      `Hi${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}. You're on "${guideLabelEn}" — how can I help?`,
      `Hello${firstName ? ` ${firstName}` : ''}! I'm ${XONA_ASSISTANT_NAME_BN}. Ask me anything about "${guideLabelEn}" or tap call to talk.`,
      `Welcome back${firstName ? ` ${firstName}` : ''}! Need help with "${guideLabelEn}" or today's shift?`,
    ];
    return greetingsEn[idx];
  }

  const namePart = firstName ? ` ${firstName}` : '';
  const greetingsBn = [
    `আসসালামু আলাইকুম${namePart}! আমি ${XONA_ASSISTANT_NAME_BN} — এখন "${guideLabelBn}" পাতায় আছি, কীভাবে সাহায্য করবো?`,
    `হ্যালো${namePart}! আমি ${XONA_ASSISTANT_NAME_BN}। বলুন, ডিউটি বা "${guideLabelBn}" নিয়ে কোনো সাহায্য লাগবে?`,
    `কেমন আছেন${namePart}? "${guideLabelBn}" পাতায় কী সাহায্য করতে পারি বলুন!`,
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
  'এই ডিভাইসে বাংলা ভয়েস নেই ও ভয়েস সার্ভার এই মুহূর্তে বন্ধ — তাই উত্তরটি নিচে পরিষ্কার লেখায় দেখানো হচ্ছে।';
export const XONA_NO_BN_VOICE_NOTE_EN =
  'No Bangla voice on this device and the voice server is unavailable right now — showing the full reply in clear text below.';

/** Formats an honest, specific Bangla/English voice failure note instead of blindly blaming the server. */
export function buildXonaTtsFailureNote(
  reason: string | undefined,
  lang: 'bn' | 'en' = 'bn'
): string {
  const r = String(reason || '').trim().toLowerCase();
  const isBn = lang === 'bn';

  if (r === 'offline') {
    return isBn
      ? 'ইন্টারনেট সংযোগ নেই ও ডিভাইসে বাংলা ভয়েস নেই — তাই উত্তরটি নিচে পরিষ্কার লেখায় দেখানো হচ্ছে।'
      : 'You are offline and this device has no Bangla voice — showing the reply in text below.';
  }
  if (r === 'playback_blocked') {
    return isBn
      ? 'ব্রাউজার স্বয়ংক্রিয় অডিও আটকে দিয়েছে — শুনতে উত্তরটির নিচে "শুনুন" বাটনে চাপ দিন।'
      : 'Browser blocked audio playback — tap Listen below the reply to play.';
  }
  if (r === 'playback_error' || r === 'decode_error') {
    return isBn
      ? 'অডিওটি এই ডিভাইসে চালানো বা ডিকোড করা যায়নি — উত্তরটি নিচে পরিষ্কার লেখায় দেখানো হচ্ছে।'
      : 'Could not decode or play the audio on this device — showing the reply in text below.';
  }
  if (r === 'timeout' || r === 'worker_timeout') {
    return isBn
      ? 'ভয়েস সার্ভার থেকে সাড়া আসতে দেরি হচ্ছে (টাইমআউট) — একটু পরে আবার "শুনুন" চাপুন।'
      : 'Voice server took too long to respond (timeout) — please tap Listen again in a moment.';
  }
  if (r === 'quota_429') {
    return isBn
      ? 'আজকের ফ্রি ভয়েস কোটা শেষ হয়ে গেছে (429) — উত্তরটি নিচে লেখায় দেখানো হচ্ছে।'
      : 'Daily free voice quota is temporarily exhausted (429) — showing the reply in text below.';
  }
  if (r === 'worker_http_502') {
    return isBn
      ? 'ভয়েস সার্ভার থেকে অডিও তৈরি হয়নি (502) — একটু পরে আবার "শুনুন" চাপুন।'
      : 'Voice server failed to synthesize audio (502) — please tap Listen again shortly.';
  }
  if (r.startsWith('http_') || r.startsWith('worker_http_')) {
    const code = r.replace(/^(?:worker_)?http_/, '').toUpperCase();
    return isBn
      ? `ভয়েস সার্ভারে সাময়িক ত্রুটি (${code}) হয়েছে — তাই উত্তরটি লেখায় দেখানো হচ্ছে।`
      : `Voice server returned an error (${code}) — showing the reply in text below.`;
  }
  if (r === 'invalid_audio_payload') {
    return isBn
      ? 'ভয়েস সার্ভার থেকে সঠিক অডিও ডেটা পাওয়া যায়নি — তাই উত্তরটি লেখায় দেখানো হচ্ছে।'
      : 'Voice server returned an unreadable audio payload — showing the reply in text below.';
  }
  if (r === 'network_or_cors' || r === 'worker_unreachable') {
    return isBn
      ? 'ভয়েস সার্ভারে সংযোগ করা যায়নি (নেটওয়ার্ক সমস্যা) — তাই উত্তরটি লেখায় দেখানো হচ্ছে।'
      : 'Could not reach the voice server right now — showing the reply in text below.';
  }
  return isBn
    ? 'এই মুহূর্তে বাংলা অডিও চালানো যায়নি — উত্তরটি নিচে পরিষ্কার লেখায় দেখানো হচ্ছে।'
    : 'Could not play Bangla audio right now — showing the full reply in clear text below.';
}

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
    if (!raw) return { enabled: false, rate: 0.95 };
    const parsed = JSON.parse(raw) as Partial<XonaUserVoicePrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : false,
      rate: clampXonaVoiceRate(typeof parsed.rate === 'number' ? parsed.rate : 0.95),
    };
  } catch {
    return { enabled: false, rate: 0.95 };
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

const XONA_RAW_TECH_ERROR_RE =
  /(temporarily unavailable|server unavailable|failed to fetch|network\s*error|internal server error|service unavailable|gemini\s*error|quota\s*exceeded|rate\s*limit|bad\s*gateway|gateway\s*timeout|http\s*(4\d\d|5\d\d)|\b(429|500|502|503|504)\b|abort|timed?\s*out|econnreset|syntaxerror|typeerror)/i;

/** True when a string looks like a raw technical/HTTP/provider error message rather than real assistant prose. */
export function isRawXonaTechError(raw: string | null | undefined): boolean {
  const clean = String(raw || '').trim();
  return !clean || XONA_RAW_TECH_ERROR_RE.test(clean);
}

/**
 * Ensures raw English/HTTP/Gemini error strings never reach the user in Bangla mode
 * (and always returns a warm, helpful message instead of technical codes).
 */
export function sanitizeXonaErrorForUser(raw: string | null | undefined, lang: 'bn' | 'en'): string {
  const clean = String(raw || '').trim();
  if (isRawXonaTechError(clean)) {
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

// =============================================================================
// Prompt 67: Natural Human Conversation Brain, System Prompt & Call Loop Helper
// =============================================================================

export interface XonaConversationTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface XonaNaturalConversationResult {
  handled: boolean;
  reply: string;
  quickReplies?: string[];
  clarifyKind?: 'expense' | 'overtime' | 'attendance' | 'income' | 'loan' | 'reminder' | 'alarm';
  category: 'smalltalk' | 'memory' | 'empathy' | 'clarify';
}

export interface XonaTabContextPayload {
  tabId: string;
  labelBn: string;
  labelEn: string;
  summaryBn: string;
  summaryEn: string;
  stepsBn: string[];
  moreSubView?: string;
  subTabs?: XonaActiveSubTabs;
  livePanelFacts?: string;
}

/**
 * Builds structured active-screen context for Worker v3 so Xona explains any tab
 * patiently and accurately without guessing screen names or buttons.
 */
export function buildXonaTabContext(
  activeTab: string,
  moreSubView?: string,
  subTabs?: XonaActiveSubTabs,
  panelContext?: XonaPanelContext
): XonaTabContextPayload {
  const effectiveSubTabs = subTabs || panelContext?.subTabs;
  const guide = resolveActiveXonaGuide(activeTab, moreSubView, effectiveSubTabs);
  const livePanelFacts = buildPanelLiveFactsSummary(panelContext);
  return {
    tabId: guide.id,
    labelBn: guide.labelBn,
    labelEn: guide.labelEn,
    summaryBn: guide.whatIsBn,
    summaryEn: guide.whatIsEn,
    stepsBn: guide.stepsBn.slice(0, 5),
    ...(moreSubView ? { moreSubView } : {}),
    ...(effectiveSubTabs ? { subTabs: effectiveSubTabs } : {}),
    ...(livePanelFacts ? { livePanelFacts } : {}),
  };
}

export const XONA_WORKER_MAX_TOKENS = 160;
export const XONA_WORKER_DETAILED_MAX_TOKENS = 560;

/**
 * True ONLY when the user explicitly asks about the current tab/screen or how to use it.
 * Prevents Xona from lecturing about the active tab on unrelated questions.
 */
export function isXonaQuestionAboutTab(
  question: string,
  activeTab?: string,
  moreSubView?: string,
  subTabs?: XonaActiveSubTabs
): boolean {
  const q = String(question || '').trim().toLowerCase();
  if (!q) return false;
  if (
    /(এই\s*(ট্যাব|পাতা|পেজ|স্ক্রিন)|এইটা\s*কী|এটার?\s*কাজ|এখানে\s*(কী|কি)|ট্যাব\s*(সম্পর্কে|ব্যবহার|কাজ|কী|কি)|কীভাবে\s*ব্যবহার|কিভাবে\s*ব্যবহার|গাইড|শেখাও|শিখাও|টিউটোরিয়াল|this\s*(tab|page|screen)|about\s*this\s*(tab|page|screen)|how\s*(?:to|do\s*i)\s*use|what\s+is\s+this\s*(tab|page|screen)?|guide|tutorial)/i.test(
      q
    )
  ) {
    return true;
  }
  const guide = resolveActiveXonaGuide(activeTab || 'dashboard', moreSubView, subTabs);
  const hasHelpCue = /(সম্পর্কে|কাজ\s*(কী|কি)|কোথায়|কোথায়|কীভাবে|কিভাবে|ব্যবহার|বুঝাও|দেখাও|about|how|where|what\s+is|help)/i.test(
    q
  );
  if (hasHelpCue) {
    const bnName = guide.labelBn.toLowerCase();
    const enName = guide.labelEn.toLowerCase();
    if ((bnName.length >= 2 && q.includes(bnName)) || (enName.length >= 3 && q.includes(enName))) {
      return true;
    }
  }
  if (
    guide.id === 'subscriptions' &&
    /(কত\s*টাকা|দাম\s*কত|মেয়াদ|মেয়াদ|সাবস্ক্রিপশন|প্ল্যান|price|cost|plan|subscription)/i.test(q)
  ) {
    return true;
  }
  return false;
}

/**
 * Detects when an LLM/Worker reply came back in English despite expected Bangla ('bn').
 */
export function isEnglishReplyToBanglaInput(reply: string, expectedLang: 'bn' | 'en'): boolean {
  if (expectedLang !== 'bn') return false;
  const clean = String(reply || '').trim();
  if (!clean) return false;
  const latinWords = clean.match(/[A-Za-z]{2,}/g) || [];
  if (!hasBengaliScript(clean)) {
    return latinWords.length >= 2;
  }
  const bnWords = clean.match(/[\u0980-\u09FF]+/g) || [];
  // Catch English-dominant LLM/Worker replies that contain only a stray Bengali token (e.g. name/currency)
  return latinWords.length >= 4 && latinWords.length >= Math.max(4, bnWords.length * 1.5);
}

export type XonaStyleLengthPref = 'short' | 'balanced' | 'detailed';
export type XonaStyleTonePref = 'warm_casual' | 'respectful' | 'concise';
export type XonaStyleFormatPref = 'prose' | 'numbered' | 'bullets';

export interface XonaUserStyleProfile {
  lengthPref: XonaStyleLengthPref;
  tonePref: XonaStyleTonePref;
  formatPref: XonaStyleFormatPref;
  signalsCount: number;
}

export const DEFAULT_XONA_USER_STYLE: XonaUserStyleProfile = {
  lengthPref: 'short',
  tonePref: 'respectful',
  formatPref: 'prose',
  signalsCount: 0,
};

const XONA_STYLE_STORAGE_PREFIX = 'shromik_xona_style_v1_';

export function readXonaUserStyle(userId?: string): XonaUserStyleProfile {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_XONA_USER_STYLE };
  try {
    const raw = localStorage.getItem(`${XONA_STYLE_STORAGE_PREFIX}${userId || 'guest'}`);
    if (!raw) return { ...DEFAULT_XONA_USER_STYLE };
    const parsed = JSON.parse(raw) as Partial<XonaUserStyleProfile>;
    return {
      lengthPref:
        parsed.lengthPref === 'detailed' || parsed.lengthPref === 'balanced'
          ? parsed.lengthPref
          : 'short',
      tonePref:
        parsed.tonePref === 'warm_casual' || parsed.tonePref === 'concise'
          ? parsed.tonePref
          : 'respectful',
      formatPref:
        parsed.formatPref === 'numbered' || parsed.formatPref === 'bullets'
          ? parsed.formatPref
          : 'prose',
      signalsCount: Number.isFinite(parsed.signalsCount) ? Math.max(0, Number(parsed.signalsCount)) : 0,
    };
  } catch {
    return { ...DEFAULT_XONA_USER_STYLE };
  }
}

export function writeXonaUserStyle(userId: string | undefined, profile: XonaUserStyleProfile): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${XONA_STYLE_STORAGE_PREFIX}${userId || 'guest'}`, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

/**
 * Learns each user's preferred length, tone, and formatting style seamlessly
 * from conversation history + the current turn so replies stay happy & tailored.
 */
export function inferUserStyleFromHistory(
  history: XonaConversationTurn[],
  currentMessage = '',
  previous?: XonaUserStyleProfile
): XonaUserStyleProfile {
  const base: XonaUserStyleProfile = previous ? { ...previous } : { ...DEFAULT_XONA_USER_STYLE };
  const userTexts = [
    ...history.filter((t) => t.role === 'user').map((t) => String(t.text || '').trim()),
    String(currentMessage || '').trim(),
  ].filter(Boolean);

  if (userTexts.length === 0) return base;

  let detailedHits = 0;
  let shortHits = 0;
  let warmHits = 0;
  let formalHits = 0;
  let listHits = 0;

  for (const t of userTexts) {
    if (/(বিস্তারিত|ধাপে\s*ধাপে|ভালো\s*করে\s*বুঝাও|বড়\s*করে\s*বলো|ব্যাখ্যা\s*করো|step\s*by\s*step|detail|detailed)/i.test(t)) {
      detailedHits += 1;
    }
    if (/(ছোট\s*করে|সংক্ষেপে|এক\s*লাইনে|তাড়াতাড়ি\s*বলো|short|brief|quick|summary\s*only)/i.test(t)) {
      shortHits += 1;
    }
    if (/(পয়েন্ট\s*করে|নাম্বার\s*দিয়ে|তালিকা|সিরিয়াল|list|bullet|number)/i.test(t)) {
      listHits += 1;
    }
    if (/(আপু|বন্ধু|দোস্ত|তুমি|হাই|হ্যালো|কেমন\s*আছো|আরে|ভাই|জোনা\s*শোনো)/i.test(t)) {
      warmHits += 1;
    }
    if (/(আপনি|দয়া\s*করে|অনুগ্রহ|স্যার|অফিশিয়াল|নিয়ম\s*কী|আইন)/i.test(t)) {
      formalHits += 1;
    }
  }

  const avgLen = userTexts.reduce((s, t) => s + t.length, 0) / userTexts.length;

  let lengthPref: XonaStyleLengthPref = base.lengthPref;
  if (detailedHits > shortHits) lengthPref = 'detailed';
  else if (shortHits > detailedHits) lengthPref = 'short';
  else if (avgLen >= 75) lengthPref = 'balanced';

  let tonePref: XonaStyleTonePref = base.tonePref;
  if (shortHits >= 1 && detailedHits === 0) tonePref = 'concise';
  else if (warmHits > formalHits) tonePref = 'warm_casual';
  else if (formalHits > 0) tonePref = 'respectful';

  let formatPref: XonaStyleFormatPref = base.formatPref;
  if (listHits > 0 || userTexts.some((t) => splitMultiPartXonaQuestion(t).length >= 2)) {
    formatPref = 'numbered';
  }

  return {
    lengthPref,
    tonePref,
    formatPref,
    signalsCount: Math.min(999, Math.max(base.signalsCount, userTexts.length)),
  };
}

/**
 * Splits a multi-part question into distinct sub-questions so Xona answers
 * EVERY part numbered & organised instead of dropping parts 2–5.
 */
export function splitMultiPartXonaQuestion(rawQuestion: string): string[] {
  const clean = String(rawQuestion || '').replace(/\r/g, '').trim();
  if (!clean) return [];

  const topicOrCueRe =
    /(কত|কী|কি|কীভাবে|কিভাবে|কেন|কোথায়|কোথায়|কখন|কয়দিন|কয়দিন|কয়টি|কয়টি|নিয়ম|নিয়ম|আইন|রেট|হার|বোনাস|ছুটি|মাতৃত্ব|গ্র্যাচুইটি|সাবস্ক্রিপশন|প্ল্যান|ফি|দাম|মূল্য|হেল্পলাইন|নম্বর|নাম্বার|রসিদ|অফলাইন|নিরাপদ|ব্যাজ|ফ্রি|ওভারটাইম|ওটি|হাজিরা|বেতন|খরচ|ধার|কর্মঘণ্টা|কাজের\s*সময়|কাজের\s*সময়|নোটিশ|পাওনা|সেটেলমেন্ট|রিজাইন|বকেয়া|বকেয়া|trxid|what|how|why|when|where|fee|price|rate|bonus|leave|earned|annual|maternity|notice|dues?|settlement|resign|termination|hours?|holiday|overtime|\bot\b|helpline|number|free|receipt|offline)/i;

  const isPureIntroOrClosing = (part: string): boolean => {
    const p = part.trim();
    if (!p) return true;
    // Header / intro lines ending with ":" (e.g., "আমার ৫টি প্রশ্ন:", "Answer these 5 questions:")
    if (/:\s*$/.test(p) && !/[?？]/.test(p)) return true;
    // Pure polite closings / length instructions (e.g., "ধন্যবাদ", "সংক্ষেপে বলো", "Please answer briefly")
    if (
      /^(?:ধন্যবাদ|অনেক\s*ধন্যবাদ|থ্যাংকস|সংক্ষেপে\s*(?:বলো|বলুন|উত্তর\s*দিন)?|ছোট\s*করে\s*(?:বলো|বলুন)?|উত্তর\s*দিন|বলে\s*দাও|thanks?|thank\s*you|please\s*(?:answer|reply)(?:\s+briefly|\s+in\s+short)?|in\s+short|briefly|short\s*answers?)[।.!\s]*$/i.test(
        p
      )
    ) {
      return true;
    }
    return false;
  };

  const normalizePart = (s: string) =>
    s
      .replace(/^\s*(?:[০-৯\d]+[).:\-]\s*)/, '')
      .replace(/^\s*(?:এবং|আরও|আরো|আর|এছাড়া|এছাড়া|তাছাড়া|তাছাড়া|পাশাপাশি|also|and)\s+/i, '')
      .replace(/[;,]+$/, '')
      .trim();

  // 1) Explicit numbered parts: "১) ... ২) ..." or "1. ... 2. ..."
  // Slice starting AT the first numbered marker so intro headers like "আমার ৫টি প্রশ্ন:" NEVER become an extra part!
  const firstMarkerMatch = /(?:^|\s)([০-৯\d]+[).:\-]\s+)/.exec(clean);
  if (firstMarkerMatch) {
    const markerOffset =
      firstMarkerMatch.index + firstMarkerMatch[0].indexOf(firstMarkerMatch[1]);
    const fromFirstMarker = clean.slice(markerOffset).trim();
    const numbered = fromFirstMarker
      .split(/(?:^|\s)(?=[০-৯\d]+[).:\-]\s+)/)
      .map(normalizePart)
      .filter((p) => p.length >= 4 && !isPureIntroOrClosing(p));
    if (numbered.length >= 2) return numbered.slice(0, 6);
  }

  // 2) Multiple questions separated by ?, ？, ;, or newlines
  if (/[?？;\n]/.test(clean)) {
    const byPunct = clean
      .split(/(?<=[?？])\s+|[\n;]+/)
      .map(normalizePart)
      .filter((p) => p.length >= 5 && !isPureIntroOrClosing(p));
    // Drop leading non-question intro line when remaining items are genuine questions
    const trimmedIntro =
      byPunct.length >= 3 &&
      !/[?？]/.test(byPunct[0]) &&
      !topicOrCueRe.test(byPunct[0]) &&
      byPunct.slice(1).every((p) => /[?？]/.test(p) || topicOrCueRe.test(p))
        ? byPunct.slice(1)
        : byPunct;
    // Drop trailing non-question filler line when preceding items are genuine questions
    const finalPunct =
      trimmedIntro.length >= 3 &&
      !/[?？]/.test(trimmedIntro[trimmedIntro.length - 1]) &&
      !topicOrCueRe.test(trimmedIntro[trimmedIntro.length - 1])
        ? trimmedIntro.slice(0, -1)
        : trimmedIntro;
    if (finalPunct.length >= 2) return finalPunct.slice(0, 6);
  }

  // 3) Multiple Bangla sentence clauses ending in "।"
  if (clean.includes('।')) {
    const byDari = clean
      .split(/।\s+/)
      .map(normalizePart)
      .filter((p) => p.length >= 6 && !isPureIntroOrClosing(p) && topicOrCueRe.test(p));
    if (byDari.length >= 2) return byDari.slice(0, 6);
  }

  // 4) Comma / conjunction multi-part list ONLY when each clause carries a clear question/topic cue
  const byConj = clean
    .split(/\s*[,،]\s*|\s+(?:এবং|আরও|আরো|এছাড়া|এছাড়া|তাছাড়া|তাছাড়া|পাশাপাশি|আর|and\s+also|also|and)\s+/i)
    .map(normalizePart)
    .filter((p) => p.length >= 6 && !isPureIntroOrClosing(p) && topicOrCueRe.test(p));
  if (byConj.length >= 2) {
    return byConj.slice(0, 6);
  }

  return [clean];
}

function summarizeSinglePointForMultiPart(rawReply: string, lang: 'bn' | 'en'): string {
  const flat = String(rawReply || '')
    .replace(/#{1,6}\s*/g, '')
    .replace(/\*\*/g, '')
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return lang === 'bn' ? 'তথ্যটি এই মুহূর্তে পাওয়া যায়নি।' : 'Information unavailable right now.';
  const sentences = flat.split(/(?<=[।!?])\s+/).filter(Boolean);
  const picked = sentences.slice(0, 2).join(' ').trim();
  if (picked.length <= 265) return picked;
  return `${picked.slice(0, 255).trim()}…`;
}

/**
 * Keeps normal chat replies short (2-4 lines) unless the user asked "বিস্তারিত",
 * the reply carries structured tables, OR it is a multi-part numbered answer
 * (so part 5 of a 5-part question is NEVER chopped off!).
 */
export function coerceShortXonaReply(reply: string, detailed = false): string {
  const clean = String(reply || '').trim();
  if (!clean || detailed) return clean;
  if (clean.includes('|---') || clean.includes('### ')) return clean;
  const lines = clean
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const numberedLinesCount = lines.filter((l) => /^[০-৯\d]+[.)]\s+/.test(l)).length;
  if (numberedLinesCount >= 2) return lines.slice(0, 8).join('\n');
  if (lines.length <= 2 && clean.length <= 220) return clean;
  const sliced = lines.slice(0, 2).join('\n');
  if (sliced.length <= 220) return sliced;
  const sentences = sliced.split(/(?<=[।!?\.])\s+/).filter(Boolean);
  const twoSentences = sentences.slice(0, 2).join(' ').trim();
  if (twoSentences && twoSentences.length <= 230) return twoSentences;
  const base = twoSentences || sliced;
  return `${base.slice(0, 210).trim()}…`;
}

/**
 * Guaranteed warm, short Bangla conversational safety-net when an external AI model
 * is slow, temporarily unavailable, or replies in English to a Bangla user.
 * Never invents legal rates/numbers and never shows a dead "server down" retry loop.
 */
export function buildXonaBanglaFallback(
  question: string,
  activeTab: string,
  moreSubView?: string,
  subTabs?: XonaActiveSubTabs,
  panelContext?: XonaPanelContext
): string {
  const guide = resolveActiveXonaGuide(activeTab, moreSubView, subTabs || panelContext?.subTabs);
  const q = String(question || '').trim().toLowerCase();

  // 1) Try full in-app knowledge/tab/subscription guide first (covers law, subscription, sub-tabs, TrxID, badge)
  const guided = answerXonaFromInAppGuide({
    question,
    activeTab,
    moreSubView,
    subTabs: subTabs || panelContext?.subTabs,
    panelContext,
    lang: 'bn',
  });
  if (!guided.isUnknown && guided.reply.trim()) {
    return guided.reply;
  }

  // 2) Try warm natural conversation / follow-up brain with active panel context
  const natural = buildXonaNaturalConversationReply({
    message: question,
    history: [],
    activeTab,
    moreSubView,
    subTabs: subTabs || panelContext?.subTabs,
    panelContext,
    replyLang: 'bn',
  });
  if (natural?.handled && natural.reply.trim()) {
    return natural.reply;
  }

  if (/(ছুটির\s*দিন|শুক্রবার|সাপ্তাহিক\s*ছুটি|holiday|friday)/.test(q)) {
    return 'বাংলাদেশ শ্রম আইন অনুযায়ী সপ্তাহে ১ দিন পূর্ণ সাপ্তাহিক ছুটি প্রাপ্য (সাধারণত শুক্রবার)। ছুটির দিনে কাজ করলে সাধারণত বিকল্প ছুটি বা দ্বিগুণ হারের মজুরি প্রযোজ্য হয় — নিশ্চিত হতে আপনার নিয়োগপত্র বা এইচআর থেকে জেনে নিন।';
  }
  if (
    isOvertimeDoubleRateLawQuestion(q) ||
    (/(ওভারটাইম|ওটি|overtime|\bot\b)/.test(q) &&
      /(আইন|নিয়ম|নিয়ম|রেট|হার|সূত্র|গুণ|কত|rate|law|rule|formula)/.test(q))
  ) {
    return XONA_OT_RATE_HARDCODED_ANSWER_BN;
  }
  if (
    /(কীভাবে|কিভাবে|কী\s*করে|কি\s*করে|শেখাও|শিখাও|বুঝাও|গাইড|ট্যাব\s*ব্যবহার|কী\s*কাজ)/.test(q)
  ) {
    return `${guide.labelBn} পাতায় ${guide.whatIsBn}\nআরও ধাপ জানতে "বিস্তারিত বলো" লিখুন।`;
  }

  // 3) Only describe the current tab when the user actually asked about it!
  if (isXonaQuestionAboutTab(question, activeTab, moreSubView, subTabs || panelContext?.subTabs)) {
    return `${guide.labelBn} পাতায় ${guide.whatIsBn}\nআরও ধাপ জানতে "বিস্তারিত বলো" লিখুন।`;
  }

  // Warm, short, direct Bangla reply with zero unasked tab lecture
  return 'আমি শুনছি! আপনার প্রশ্নটা আরেকটু স্পষ্ট করে বলবেন? সংক্ষেপে উত্তর দেবো।';
}

/**
 * Builds the warm, Bangla-first, Muse-like Worker v3 / Gemini system prompt for জোনা (Xona).
 */
export function buildXonaWorkerSystemPrompt(params: {
  lang: 'bn' | 'en';
  activeTab: string;
  moreSubView?: string;
  subTabs?: XonaActiveSubTabs;
  panelContext?: XonaPanelContext;
  userSummary?: string;
  detailed?: boolean;
  adminNote?: string;
  userStyle?: XonaUserStyleProfile;
  questionPartsCount?: number;
  question?: string;
  includeTabContext?: boolean;
  memoryDigest?: string;
  olderSummary?: string;
}): string {
  const effectiveSubTabs = params.subTabs || params.panelContext?.subTabs;
  const shouldIncludeTab =
    typeof params.includeTabContext === 'boolean'
      ? params.includeTabContext
      : params.question !== undefined
      ? isXonaQuestionAboutTab(params.question, params.activeTab, params.moreSubView, effectiveSubTabs)
      : true;
  const guide = resolveActiveXonaGuide(params.activeTab, params.moreSubView, effectiveSubTabs);
  const summaryLine = params.userSummary?.trim()
    ? `Saved summary: ${params.userSummary.trim()}`
    : '';
  const livePanelLine = shouldIncludeTab ? buildPanelLiveFactsSummary(params.panelContext) : '';
  const knowledgeDigest = buildXonaKnowledgeSummaryForPrompt({
    lang: params.lang,
    adminNote: params.adminNote,
  });

  const languageRule =
    params.lang === 'bn'
      ? 'STRICT BANGLA-FIRST RULE: Always reply in warm, natural everyday Bangladeshi Bangla ("আপনি", caring female tone). NEVER reply in English for Bangla, Banglish, mixed text, abbreviations, or short queries.'
      : 'Reply in warm, concise conversational English (1-2 short sentences max).';

  const partsCount = Math.max(1, Math.floor(params.questionPartsCount || 1));
  const stylePref = params.userStyle;
  const wantsDetailed = Boolean(params.detailed);

  const lengthRule =
    partsCount >= 2
      ? `MULTI-PART QUESTION (${partsCount} parts): Answer EVERY single part cleanly numbered (১., ২., ৩....), 1 short clear sentence per point. NEVER skip any part or merge parts into one vague paragraph.`
      : wantsDetailed
      ? 'Give a clear, organised, helpful detailed explanation in easy Bangla with a practical example.'
      : 'Organise replies cleanly & keep them SHORT and pleasant — 1 to 2 crisp sentences max (under 180 characters). NEVER write long paragraphs, filler, or extra lectures. Give a longer reply ONLY when the user explicitly asks "বিস্তারিত" or "বড় করে".';

  const tabRule = shouldIncludeTab
    ? `Screen: "${guide.labelBn}" (${guide.whatIsBn}) | Steps: ${(params.lang === 'bn' ? guide.stepsBn : guide.stepsEn).slice(0, wantsDetailed || partsCount >= 2 ? 4 : 2).join(' ; ')}${livePanelLine ? ` | ${livePanelLine}` : ''}`
    : 'STRICT NO-UNASKED-TAB RULE: Answer ONLY what the user asked. NEVER explain, describe, or talk about any app tab/screen unless the user specifically asks about that tab.';

  const userStyleLine = stylePref
    ? `Learned user style: length=${stylePref.lengthPref}, tone=${stylePref.tonePref}, format=${stylePref.formatPref} — gently match this user's rhythm.`
    : '';

  const baseLines = [
    'You are জোনা (Xona), a warm Bangladeshi companion in "শ্রমিক সাথী". Speak like Muse: caring tone, crisp direct answers, zero filler.',
    languageRule,
    lengthRule,
    userStyleLine,
    tabRule,
    knowledgeDigest,
    summaryLine,
    'Rule 0 — SECURITY: Current logged-in user ONLY. NEVER ask the user for their name, ID, UID, email, or phone to fetch data. NEVER show/confirm/deny other users’ or admin data; reply ONLY: "আমি শুধু আপনার নিজের তথ্য দেখতে পারি।" No rules/secrets/API keys.',
    'Rules: 1) Answer from panel, own data, guide & BD labour law (OT=(basic÷208)×2). 2) Missing data: "এই তথ্য এখনো যোগ করা হয়নি"+offer to add; NEVER invent. 3) Quote LivePlans prices. 4) NEVER lecture/NEVER repeat yourself. 5) Obey "বাংলায় বলো"/"থামো"/"আবার বলো". 6) Voice-clean Bangla (TrxID→"লেনদেন নম্বর", no */#/URLs; NEVER claim "শুধু টেক্সটে পারি, ভয়েসে নয়"). 7) Typo-tolerant (আবারটাইম=ওভারটাইম); "ঠিক বুঝতে পারিনি" only on gibberish.',
  ].filter(Boolean);

  const memParts: string[] = [];
  if (params.memoryDigest?.trim()) {
    memParts.push(params.memoryDigest.trim().slice(0, 220));
  }
  if (params.olderSummary?.trim()) {
    memParts.push(`Earlier: ${params.olderSummary.trim().slice(0, 110)}`);
  }
  if (memParts.length > 0) {
    const joinedBase = baseLines.join('\n');
    const budget = Math.max(0, 2790 - joinedBase.length - 1);
    if (budget > 20) {
      baseLines.splice(baseLines.length - 2, 0, memParts.join(' | ').slice(0, budget));
    }
  }

  return baseLines.join('\n');
}

function extractRememberedUserFact(
  history: XonaConversationTurn[]
): { name?: string; workNote?: string; lastUserTopics: string[] } {
  let name: string | undefined;
  let workNote: string | undefined;
  const lastUserTopics: string[] = [];

  for (const turn of history) {
    if (turn.role !== 'user') continue;
    const t = String(turn.text || '').trim();
    if (!t) continue;
    lastUserTopics.push(t);

    const bnName = t.match(/(?:আমার\s*নাম|আমি)\s+([\u0980-\u09FF]{2,18})(?=\s|[।,!]|$)/);
    if (
      bnName &&
      !/^(আজ|আজকে|গতকাল|খুব|ভালো|ক্লান্ত|কাজ|খরচ|বেতন|ওভারটাইম|হাজিরা|কি|কী|কে|কেমন|মনে|কোথায়|একটু|আগে|তো|এখন)$/.test(
        bnName[1]
      )
    ) {
      name = bnName[1];
    }
    const enName = t.match(/(?:my\s+name\s+is|i\s+am|i'm)\s+([A-Za-z]{2,20})/i);
    if (enName && !/^(good|fine|tired|happy|sad|working|here|ok|okay|what|who|remember)$/i.test(enName[1])) {
      name = enName[1];
    }
    if (/(লাইন|ফ্লোর|গার্মেন্টস|ফ্যাক্টরি|সেকশন|হেলপার|অপারেটর|সুইং|আয়রন|কোয়ালিটি|line|floor|operator|helper|section|factory)/i.test(t)) {
      workNote = t;
    }
  }

  return { name, workNote, lastUserTopics: lastUserTopics.slice(-4) };
}

/**
 * Handles natural human-like conversation turns directly with session memory:
 * greetings & small talk, empathy for worker stress, light friendly humour,
 * multi-turn memory recall, and friendly clarification for incomplete inputs.
 * Returns null for general open-ended questions so Worker/Gemini can answer with full history.
 */
export function buildXonaNaturalConversationReply(params: {
  message: string;
  history: XonaConversationTurn[];
  activeTab: string;
  moreSubView?: string;
  subTabs?: XonaActiveSubTabs;
  panelContext?: XonaPanelContext;
  lastTopicTab?: string | null;
  userName?: string;
  replyLang: 'bn' | 'en';
  seed?: number;
}): XonaNaturalConversationResult | null {
  const raw = String(params.message || '').trim();
  if (!raw) return null;

  const normalized = normalizeBanglishForIntent(raw).trim();
  const isBn = params.replyLang === 'bn';
  const guide = resolveActiveXonaGuide(
    params.activeTab,
    params.moreSubView,
    params.subTabs || params.panelContext?.subTabs
  );
  const memory = extractRememberedUserFact(params.history);
  const displayName = memory.name || (params.userName || '').trim().split(/\s+/)[0] || '';
  const nameSuffixBn = displayName ? ` ${displayName}` : '';
  const nameSuffixEn = displayName ? ` ${displayName}` : '';
  const variant = Math.abs(params.seed ?? raw.length) % 3;

  // 1. Session Memory Recall ("আমার নাম কী?", "আমি কী বললাম?", "আগে কী কথা হলো?", "মনে আছে?")
  const asksNameRecall =
    /(আমার\s*নাম\s*(কী|কি|মনে)|what\s+is\s+my\s+name|do\s+you\s+remember\s+my\s+name)/i.test(
      normalized
    );
  if (asksNameRecall) {
    if (memory.name || displayName) {
      return {
        handled: true,
        category: 'memory',
        reply: isBn
          ? `অবশ্যই মনে আছে! আপনার নাম **${memory.name || displayName}**। বলুন, এখন কোন কাজে সাহায্য করবো?`
          : `Of course I remember! Your name is **${memory.name || displayName}**. How can I help right now?`,
      };
    }
    return {
      handled: true,
      category: 'memory',
      reply: isBn
        ? 'আমি আপনার লগইন করা অ্যাকাউন্টেই কাজ করছি — নাম বা আইডি বলার দরকার নেই। বলুন, কোন হিসাব বা তথ্য দেখতে চান?'
        : 'I am already working in your signed-in account — no need to share your name or ID. How can I help?',
    };
  }

  const asksContextRecall =
    /(আমি\s*(একটু\s*আগে\s*)?(কী|কি)\s*বল(লাম|ছিলাম)|আগে\s*(কী|কি)\s*(কথা|বিষয়|বল)|\bমনে\s*আছে\b|আগের\s*কথা|what\s+did\s+i\s+(just\s+)?say|what\s+were\s+we\s+talking)/i.test(
      normalized
    );
  if (asksContextRecall) {
    const prevUsers = memory.lastUserTopics.filter((t) => t.trim() !== raw);
    const lastUserTopic = prevUsers[prevUsers.length - 1];
    if (lastUserTopic || memory.workNote) {
      const recalledBits: string[] = [];
      if (memory.name) recalledBits.push(isBn ? `আপনার নাম **${memory.name}**` : `your name is **${memory.name}**`);
      if (memory.workNote && memory.workNote !== lastUserTopic) {
        recalledBits.push(`"${memory.workNote.slice(0, 70)}"`);
      }
      if (lastUserTopic) {
        recalledBits.push(`"${lastUserTopic.slice(0, 70)}"`);
      }
      const joined = recalledBits.join(isBn ? ', আর ' : ', and ');
      return {
        handled: true,
        category: 'memory',
        reply: isBn
          ? `হ্যাঁ মনে আছে! একটু আগেই আপনি বলছিলেন: ${joined}। এটা নিয়েই কি আরও কিছু লিখবেন বা জানবেন?`
          : `Yes, I remember! You just mentioned: ${joined}. Would you like to continue with that?`,
      };
    }
    return {
      handled: true,
      category: 'memory',
      reply: isBn
        ? 'আমরা এইমাত্র কথা শুরু করেছি! আপনি আমাকে আপনার কাজ, হাজিরা, ওভারটাইম বা বাজারের কথা বলতে পারেন — সব মনে রাখবো।'
        : 'We just started chatting! Tell me about your shift, overtime, or expenses and I will remember along with you.',
    };
  }

  // Soft simplify / agree / detail follow-up ("সহজ করে বলো", "বিস্তারিত বলো", "উদাহরণ দাও", "হ্যাঁ ঠিক আছে")
  const lastAssistant = [...params.history].reverse().find((t) => t.role === 'assistant');
  if (
    /^(হ্যাঁ|হুম|আচ্ছা|ওকে|ঠিক\s*আছে|সহজ\s*করে\s*বলো|বুঝিয়ে\s*বলো|বিস্তারিত(?:\s*বলো|\s*বলুন)?|আরও\s*বলো|উদাহরণ\s*দাও|yes|okay|ok|explain\s*simply|details?|more\s*details?)\s*[!।?]*$/i.test(
      normalized
    )
  ) {
    if (/(সহজ|বুঝিয়ে|বিস্তারিত|আরও|উদাহরণ|explain|simply|detail|more)/i.test(normalized)) {
      const targetGuide = resolveActiveXonaGuide(
        params.lastTopicTab || params.activeTab,
        params.lastTopicTab ? undefined : params.moreSubView,
        params.subTabs || params.panelContext?.subTabs
      );
      if (targetGuide.id === 'subscriptions' && params.panelContext) {
        const subReply = buildSubscriptionLivePriceReply({
          panelContext: params.panelContext,
          lang: params.replyLang,
          detailed: true,
        });
        return {
          handled: true,
          category: 'memory',
          reply: subReply.reply,
        };
      }
      return {
        handled: true,
        category: 'memory',
        reply: isBn
          ? formatXonaGuideReply(targetGuide, 'bn', true)
          : formatXonaGuideReply(targetGuide, 'en', true),
      };
    }
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? lastAssistant
          ? `দারুণ${nameSuffixBn}! আরও কোনো কথা থাকলে বলুন, শুনছি।`
          : `হুম বলুন${nameSuffixBn}, শুনছি! কোনো কথা বা সাহায্য লাগলে বলবেন।`
        : lastAssistant
        ? `Sounds good${nameSuffixEn}! Let me know whenever you want to chat or get something done.`
        : `I'm listening${nameSuffixEn}! Let me know what you'd like to talk about or get done.`,
    };
  }

  // 2. Self-introduction ("আমার নাম রফিক", "আমি ৫ নম্বর লাইনে কাজ করি")
  const isNameIntro =
    /^(আমার\s*নাম\s+[\u0980-\u09FF]{2,20}|my\s+name\s+is\s+[a-z]{2,20})$/i.test(normalized);
  if (isNameIntro) {
    const picked =
      normalized.match(/আমার\s*নাম\s+([\u0980-\u09FF]{2,20})/)?.[1] ||
      normalized.match(/my\s+name\s+is\s+([a-z]{2,20})/i)?.[1] ||
      '';
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? `বাহ, চমৎকার নাম ${picked}! পরিচয় হয়ে খুব ভালো লাগলো। আমি জোনা — আপনার কাজের আর হিসাবের সাথী। বলুন, আজ কোন বিষয়ে সাহায্য করবো?`
        : `Nice to meet you, ${picked}! I'm Xona, your friendly work & expense companion. How can I help today?`,
    };
  }

  if (
    /^(আমি\s+.{3,45}(লাইনে|ফ্লোরে|গার্মেন্টসে|ফ্যাক্টরিতে|সুইং|অপারেটর|হেলপার)\s*(কাজ\s*করি|আছি)?|i\s+work\s+in\s+.{2,35})$/i.test(
      normalized
    ) &&
    !/\d+\s*(ঘণ্টা|ঘন্টা|টাকা|হাজিরা)/.test(normalized)
  ) {
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? `মনে রাখলাম${nameSuffixBn}! কারখানার কাজ সত্যিই অনেক পরিশ্রমের। আপনার আজকের শিফট, ওভারটাইম বা কোনো খরচের হিসাব রাখবো?`
        : `Got it, I'll remember that! Factory shifts take real effort. Would you like me to log today's shift, overtime, or an expense?`,
    };
  }

  // 3. Empathy for tiredness / factory pressure / stress
  if (
    /(খুব\s*ক্লান্ত|অনেক\s*ক্লান্ত|হাঁপিয়ে|হাপিয়ে|কষ্ট\s*হচ্ছে|অনেক\s*কাজ|মেশিনে\s*.*চাপ|মন\s*খারাপ|শরীর\s*ভালো\s*না|মাথা\s*ব্যথা|tired|exhausted|stressed|hard\s*day)/i.test(
      normalized
    ) &&
    !/(\d+\s*টাকা|\d+\s*ঘণ্টা)/.test(normalized)
  ) {
    const empBn = [
      `শুনতে সত্যিই কষ্ট লাগছে${nameSuffixBn}। সারা দিন মেশিনের সামনে দাঁড়িয়ে কাজ করা মোটেও সহজ নয়! একটু পানি খেয়ে হাত-পা ছড়িয়ে বিশ্রাম নিন। একটু স্বস্তি লাগলে যেকোনো কাজের হিসাব বা কথা বলবেন — আমি পাশে আছি।`,
      `অনেক খাটুনি গেছে আজ তাই না${nameSuffixBn}? নিজের শরীরের যত্ন নেওয়া সবার আগে। একটু জিরিয়ে নিন, আর কাজের কোনো হিসাব বাকি থাকলে আমাকে বলুন — আমি সামলে নেবো।`,
      `মন খারাপ করবেন না${nameSuffixBn}, পরিশ্রমের দিনগুলো আসলেই ভারী মনে হয়। একটু চা বা পানি খেয়ে আরাম করুন। কিছু মনে করিয়ে দিতে বা হিসাব লিখতে হলে আমাকে ডাকবেন।`,
    ];
    return {
      handled: true,
      category: 'empathy',
      reply: isBn
        ? empBn[variant]
        : `That sounds like a really tiring day${nameSuffixEn}. Working a long shift isn't easy — please drink some water and rest a bit. Tell me whenever you want me to save today's shift or overtime so you don't have to type.`,
      quickReplies: isBn
        ? ['আজকে উপস্থিত', 'আজকে ওভারটাইম', 'বেতন হিসাব দেখাও']
        : ['Mark present today', 'Log overtime', 'Show salary summary'],
    };
  }

  // Strip emojis, extra punctuation, and polite address tokens when matching smalltalk
  const cleanChatPhrase = normalized
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[,।!?….~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const stripPoliteTokens = cleanChatPhrase
    .replace(
      /(?:^|\s)(?:জোনা|আপু|আপা|ভাই|ভাইয়া|বন্ধু|দোস্ত|জি|জ্বী|xona|apu|bhai|friend|there)(?=$|\s)/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  const pickNonRepeating = (variants: string[]): string => {
    if (variants.length <= 1) return variants[0] || '';
    const lastText = (lastAssistant?.text || '').trim();
    const startIdx = Math.abs(variant) % variants.length;
    for (let offset = 0; offset < variants.length; offset++) {
      const candidate = variants[(startIdx + offset) % variants.length];
      if (!lastText || !lastText.includes(candidate.slice(0, 28))) {
        return candidate;
      }
    }
    return variants[startIdx];
  };

  // 4. Warm small talk, duty talk & greetings (short 1-2 lines, Bangla-first, local)
  const greetingPartRegex =
    /^(?:হ্যালোও*|হেলোও*|হাই+|ওহে|ওই|সালাম(?:\s*আলাইকুম)?|স্লামালাইকুম|আসসালামু\s*আলাইকুম|ওয়ালাইকুম(?:ুস\s*সালাম)?|নমস্কার|নমষ্কার|আদাব|শুভ\s*(?:সকাল|দুপুর|বিকাল|বিকেল|সন্ধ্যা|রাত্রি)|hello+|hi+|hey+|salam|assalamu\s*alaikum|assalamualaikum|asalamu\s*alaikum|good\s*(?:morning|afternoon|evening))$/i;
  const howAreYouPartRegex =
    /^(?:কেমন\s*(?:আছো?|আছেন|চলছে)|তুমি\s*কেমন\s*আছো?|আপনি\s*কেমন\s*আছেন|ভালো\s*(?:আছো?|আছেন)|কি\s*খবর|কী\s*খবর|কি\s*অবস্থা|কী\s*অবস্থা|সব\s*ভালো\s*তো|how\s*are\s*you|how\s*r\s*u|how\s*is\s*it\s*going|what'?s\s*up)$/i;
  const combinedGreetingAndHowRegex =
    /^(?:হ্যালোও*|হেলোও*|হাই+|সালাম(?:\s*আলাইকুম)?|স্লামালাইকুম|আসসালামু\s*আলাইকুম|নমস্কার|নমষ্কার|আদাব|hello+|hi+|hey+|salam|assalamu\s*alaikum|assalamualaikum)\s+(?:কেমন\s*(?:আছো?|আছেন|চলছে)|তুমি\s*কেমন\s*আছো?|আপনি\s*কেমন\s*আছেন|ভালো\s*(?:আছো?|আছেন)|কি\s*খবর|কী\s*খবর|কি\s*অবস্থা|কী\s*অবস্থা|how\s*are\s*you|what'?s\s*up)$/i;

  if (
    greetingPartRegex.test(stripPoliteTokens) ||
    combinedGreetingAndHowRegex.test(stripPoliteTokens)
  ) {
    const isCombinedHow = combinedGreetingAndHowRegex.test(stripPoliteTokens);
    const isSalam = /(সালাম|স্লামালাইকুম|আসসালামু|salam|alaikum)/i.test(stripPoliteTokens);
    const helloBn = isCombinedHow
      ? [
          `ওয়ালাইকুমুস সালাম${nameSuffixBn}! আমি বেশ ভালো আছি। আপনার আজ দিনটা কেমন কাটছে?`,
          `হাই${nameSuffixBn}! আমি ভালো আছি। আপনার সব ঠিক আছে তো?`,
          `ভালো আছি${nameSuffixBn}, ধন্যবাদ! আপনার আজ ডিউটি কেমন গেলো?`,
        ]
      : isSalam
      ? [
          `ওয়ালাইকুমুস সালাম${nameSuffixBn}! আমি জোনা। কেমন আছেন, দিনটা কেমন কাটছে?`,
          `ওয়ালাইকুমুস সালাম${nameSuffixBn}! ভালো আছেন তো? বলুন, কীভাবে সাহায্য করতে পারি?`,
          `সালাম ও শুভেচ্ছা${nameSuffixBn}! মন-শরীর ভালো তো — কী সাহায্য করবো বলুন।`,
        ]
      : [
          `হ্যালো${nameSuffixBn}! আমি জোনা। কেমন আছেন আপনি?`,
          `হাই${nameSuffixBn}! ভালো আছেন তো? বলুন, আজ কী সাহায্য করতে পারি?`,
          `হ্যালো${nameSuffixBn}! পাশে আছি — বলুন, কেমন চলছে সব?`,
        ];
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? pickNonRepeating(helloBn)
        : isCombinedHow
        ? `Hello${nameSuffixEn}! I'm doing great, thanks! How is your day going?`
        : `Hi${nameSuffixEn}! I'm Xona — how are you doing today?`,
    };
  }

  if (howAreYouPartRegex.test(stripPoliteTokens)) {
    const howBn = [
      `আমি আলহামদুলিল্লাহ ভালো আছি${nameSuffixBn}! আপনি কেমন আছেন, দিনটা কেমন কাটলো?`,
      `একদম ফিট আছি${nameSuffixBn}! আপনার শরীর ভালো তো?`,
      `খুব ভালো আছি${nameSuffixBn}, জিজ্ঞাসা করার জন্য ধন্যবাদ! আপনার কী খবর?`,
    ];
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? pickNonRepeating(howBn)
        : `I'm doing great${nameSuffixEn}, thanks for asking! How is your day going?`,
    };
  }

  if (
    /^(?:আমি\s*ভালো\s*আছি|ভালো\s*আছি|আলহামদুলিল্লাহ(?:\s*ভালো(?:\s*আছি)?)?|সব\s*ভালো|খুব\s*ভালো|i'?m\s*(?:good|fine|well)|doing\s*(?:well|good|fine))$/i.test(
      stripPoliteTokens
    )
  ) {
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? `শুনে খুব ভালো লাগলো${nameSuffixBn}! সবসময় ভালো থাকুন এটাই চাই। কোনো কথা বা কাজ থাকলে বলুন!`
        : `So glad to hear that${nameSuffixEn}! Always nice chatting with you — let me know if you need anything.`,
    };
  }

  // Everyday duty / casual human small talk ("আজ ডিউটি কেমন হলো", "কাজ কেমন চলছে", "বোর লাগছে", "গল্প করো")
  if (
    /(ডিউটি|কাজ\s*(?:কেমন|চলছে|থেকে\s*এলাম)|অফিস\s*থেকে\s*ফিরলাম|গল্প\s*করো|বোর\s*লাগছে|ভালো\s*লাগছে\s*না|মন\s*ভালো\s*নেই|অনেক\s*গরম|বৃষ্টি\s*(?:হচ্ছে|পড়ছে))/i.test(
      stripPoliteTokens
    ) &&
    !/(\d+\s*টাকা|\d+\s*ঘণ্টা|কীভাবে|কিভাবে)/.test(normalized)
  ) {
    const dutyBn = [
      `হ্যাঁ${nameSuffixBn}, বুঝতেই পারছি সারাদিন কাজের পর একটু বিশ্রাম খুব দরকার। পানি খেয়ে একটু আরাম করুন, কাজের কোনো হিসাব থাকলে আমাকে বলুন!`,
      `শুনতে ভালো লাগলো${nameSuffixBn}! আমি সবসময় গল্প আর কাজের হিসাব দুটোতেই আছি। আপনার আজকের শিফট কি সময়মতো শেষ হয়েছে?`,
      `ভালো থাকুন${nameSuffixBn} — গরম আর কাজের চাপে নিজের যত্ন নিন। চাইলে আজকের ওটি বা খরচ মুখেই বলে দিন, আমি লিখে দিচ্ছি!`,
    ];
    return {
      handled: true,
      category: 'smalltalk',
      reply: pickNonRepeating(dutyBn),
    };
  }

  // Identity / light playful humour
  if (
    /^(?:তুমি\s*কে|কে\s*তুমি|আপনি\s*কে|কি\s*করছো|কী\s*করছো|কি\s*করেন|কী\s*করেন|ভাত\s*খেয়েছো|চা\s*খেয়েছো|তুমি\s*(?:কি\s*)?(?:মানুষ|রোবট)|who\s*are\s*you|what\s*are\s*you\s*doing)$/i.test(
      stripPoliteTokens
    )
  ) {
    if (/(ভাত|চা)/.test(stripPoliteTokens)) {
      return {
        handled: true,
        category: 'smalltalk',
        reply: isBn
          ? `হা হা${nameSuffixBn}, আমি ফোনে থাকি বলে আমার চা-নাস্তা লাগে না — আপনার বেতন আর বাজার ঠিক রাখাই আমার আনন্দ! আপনি খেয়েছেন তো?`
          : `Haha, living in your phone means no tea needed for me! Did you get a break today?`,
      };
    }
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? `আমি জোনা — আপনার শ্রমিক সাথীর বন্ধু! গল্পের পাশাপাশি হাজিরা, ওভারটাইম আর বাজারের হিসাব রাখতে পারি।`
        : `I'm Xona, your friend inside Shromik Sathi! Happy to chat or log shifts, OT, and expenses.`,
    };
  }

  if (
    /^(?:(?:অনেক|অসংখ্য|আপনাকে|তোমাকে|ঠিক\s*আছে|ওকে)\s*)?(?:ধন্যবাদ|থ্যাংক\s*ইউ|থ্যাংকস|শুকরিয়া|জাজাকাল্লাহ|বাই|আল্লাহ\s*হাফেজ|খোদা\s*হাফেজ|বিদায়|thanks?(?:\s+(?:a\s+lot|so\s+much))?|thank\s*you(?:\s+(?:so\s+much|very\s+much))?|bye|goodbye|tata)$/i.test(
      stripPoliteTokens
    )
  ) {
    const byeBn = /(বাই|আল্লাহ\s*হাফেজ|খোদা\s*হাফেজ|বিদায়|bye|goodbye|tata)/i.test(stripPoliteTokens);
    const thanksBn = [
      `স্বাগতম${nameSuffixBn}! আপনাকে সাহায্য করতে পেরে আমারও খুব ভালো লাগলো। আর কিছু লাগলে বলবেন কিন্তু।`,
      `একদম কোনো ব্যাপার না${nameSuffixBn}! সবসময় পাশে আছি — দরকার হলেই আমাকে বলবেন।`,
      `আপনাকেও ধন্যবাদ${nameSuffixBn}! হিসাব-নিকাশ বা কোনো পাতা বুঝতে চাইলে আবার ডাকবেন।`,
    ];
    return {
      handled: true,
      category: 'smalltalk',
      reply: byeBn
        ? isBn
          ? `আল্লাহ হাফেজ${nameSuffixBn}! ভালো থাকবেন, সাবধানে যাবেন — দরকার হলেই জোনাকে ডাকবেন।`
          : `Take care${nameSuffixEn}! Come back anytime you need help.`
        : isBn
        ? pickNonRepeating(thanksBn)
        : `You're very welcome${nameSuffixEn}! Happy to help anytime — let me know if you need anything else.`,
    };
  }

  // 5. Bare name or vague incomplete utterances -> ask ONE short natural clarifying question (no dead end!)
  if (/^(জোনা|শুনো|একটু\s*শুনো|দাদা|আপা|xona|hey\s*xona)[!।?]*$/i.test(normalized)) {
    return {
      handled: true,
      category: 'clarify',
      reply: isBn
        ? `জ্বী${nameSuffixBn}, বলুন — একদম কান পেতে শুনছি! কী লিখবো বা জানবেন?`
        : `Yes${nameSuffixEn}, I'm listening! What would you like to add or check?`,
      quickReplies: isBn
        ? ['আজকে ২ ঘণ্টা ওভারটাইম', 'বাজার খরচ লিখবো', 'এই মাসের বেতন কত?']
        : ['Today 2 hours OT', 'Log bazar expense', 'Monthly salary estimate'],
    };
  }

  if (
    /^(একটা\s*(জিনিস|কাজ|কথা|হিসাব)|এটা\s*(সেভ|যোগ|লিখ)\s*(করো|করেন|দাও)?|হিসাব\s*(লিখবো|করবো)|কিছু\s*একটা\s*লিখবো)[!।?]*$/i.test(
      normalized
    )
  ) {
    return {
      handled: true,
      category: 'clarify',
      clarifyKind: 'expense',
      reply: isBn
        ? 'অবশ্যই লিখছি! বলুন তো এটা কী — হাজিরা, ওভারটাইম, নাকি কোনো খরচ বা বাজারের টাকা?'
        : 'Sure, happy to save it! Is this attendance, overtime, or an expense?',
      quickReplies: isBn
        ? ['হাজিরা দেবো', 'ওভারটাইম লিখবো', 'খরচ লিখবো', 'বেতন পেয়েছি']
        : ['Attendance', 'Overtime', 'Expense', 'Salary received'],
    };
  }

  if (/^(বেতন|বেতনটা|আমার\s*বেতন|salary)[!।?]*$/i.test(normalized)) {
    return {
      handled: true,
      category: 'clarify',
      clarifyKind: 'income',
      reply: isBn
        ? 'বেতন নিয়ে কী জানতে চান — এই মাসের আনুমানিক বেতন হিসাব দেখবেন, নাকি নতুন পাওয়া বেতন যোগ করবেন?'
        : 'Would you like to check this month’s salary estimate or record a salary payment?',
      quickReplies: isBn
        ? ['এই মাসের বেতন কত?', 'বেতন কীভাবে কাজ করে?', 'বেতন পেয়েছি লিখবো']
        : ['Salary estimate', 'How salary works', 'Log salary received'],
    };
  }

  // Voice capability & normal conversation reassurance (never falsely claim text-only)
  if (
    /(?:ভয়েস(?:ে|ে\s*কথা|\s*আসে|\s*কাজ|\s*চালু|\s*শুন)|কণ্ঠ(?:ে|স্বর|\s*শুনি)|কথা\s*বলতে\s*পার|টেক্সট(?:ে|ে\s*না\s*ভয়েস)|শুনতে\s*(?:পাচ্ছি|পাই)\s*না|সাউন্ড\s*(?:নাই|নেই|আসে\s*না)|voice\s*(?:call|work|reply|not\s*working)|can\s+you\s+(?:speak|talk)|only\s+text)/i.test(
      normalized
    ) &&
    !/(\d+\s*টাকা|\d+\s*ঘণ্টা)/.test(normalized)
  ) {
    const asksSoundIssue =
      /(?:শুনতে\s*(?:পাচ্ছি|পাই)\s*না|সাউন্ড\s*(?:নাই|নেই|আসে\s*না)|ভয়েস\s*আসে\s*না|কণ্ঠ\s*শুনি\s*না|not\s*working|no\s*sound|can'?t\s*hear)/i.test(
        normalized
      );
    return {
      handled: true,
      category: 'smalltalk',
      reply: isBn
        ? asksSoundIssue
          ? `হ্যাঁ${nameSuffixBn}, আমি চ্যাটের পাশাপাশি ভয়েস কলেও বাংলায় কথা বলতে পারি! আপনার ফোনের মিডিয়া সাউন্ড ও উপরের স্পিকার আইকন চালু আছে কিনা দেখে কল বাটনে চাপ দিন — আমি এখনি কথা বলছি।`
          : `হ্যাঁ${nameSuffixBn}, অবশ্যই পারি! আমি চ্যাটে লেখার পাশাপাশি সরাসরি ভয়েস কলে ও বাংলা কণ্ঠেও আপনার সাথে কথা বলতে পারি। কী নিয়ে কথা বলবো বা হিসাব রাখবো বলুন?`
        : asksSoundIssue
        ? `Yes${nameSuffixEn}, I speak in voice calls and chat normally! Check your phone's media volume and the header speaker toggle, then tap Call or Listen.`
        : `Yes${nameSuffixEn}, I can speak aloud in voice calls as well as chat normally here! What would you like to talk about or track?`,
    };
  }

  return null;
}

const FALSE_TEXT_ONLY_CLAIM_RE =
  /(?:শুধু\s*টেক্সট(?:ে|েই)?(?:\s*কথা|\s*উত্তর|\s*সাহায্য|\s*পারি)?(?:\s*,?\s*ভয়েস(?:ে)?\s*নয়)?|কেবল\s*টেক্সট(?:ে|েই)?|ভয়েস(?:ে)?\s*(?:কথা\s*বলতে\s*|উত্তর\s*দিতে\s*)?(?:পারি\s*না|পারব\s*না|পারবো\s*না|সম্ভব\s*নয়|সাপোর্ট\s*নেই|নয়)|কণ্ঠে\s*(?:কথা\s*বলতে\s*)?(?:পারি\s*না|সম্ভব\s*নয়)|(?:only|just)\s*(?:in\s+)?text|text[\s-]+only|(?:i\s+)?can(?:not|'t)\s+(?:speak|talk)\s+(?:in\s+)?voice|no\s+voice\s+(?:support|capability))/i;

/**
 * Removes or replaces hallucinated "শুধু টেক্সটে পারি, ভয়েসে নয়" / "text-only" disclaimers
 * from external Worker/LLM responses so Xona never falsely denies voice or normal talk.
 */
export function sanitizeXonaWorkerReply(reply: string, lang: 'bn' | 'en'): string {
  const raw = String(reply || '').trim();
  if (!raw || !FALSE_TEXT_ONLY_CLAIM_RE.test(raw)) return raw;

  const keptSentences = raw
    .split(/(?<=[।!?\.])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !FALSE_TEXT_ONLY_CLAIM_RE.test(s));

  const voiceAffirmBn = 'আমি চ্যাটের পাশাপাশি ভয়েস কলেও বাংলায় কথা বলতে পারি।';
  const voiceAffirmEn = 'I can speak aloud in voice calls as well as chat normally.';

  if (keptSentences.length > 0) {
    return `${lang === 'bn' ? voiceAffirmBn : voiceAffirmEn} ${keptSentences.join(' ')}`.trim();
  }
  return lang === 'bn'
    ? 'হ্যাঁ, আমি চ্যাটে লেখার পাশাপাশি ভয়েস কলেও বাংলায় কথা বলতে পারি! বলুন, এখন আপনাকে কীভাবে সাহায্য করবো?'
    : 'Yes! I can speak aloud in voice calls as well as chat normally with you here. How can I help right now?';
}

/** True when user message is a greeting, small talk, or thanks that must ALWAYS be answered locally. */
export function isXonaSmallTalkOrGreeting(message: string): boolean {
  const res = buildXonaNaturalConversationReply({
    message,
    history: [],
    activeTab: 'dashboard',
    replyLang: detectXonaReplyLanguage(message, 'bn'),
  });
  return Boolean(res?.handled && res.category === 'smalltalk');
}

export interface CallModeSilenceStepResult {
  action: 'nudge_and_listen' | 'rest_idle';
  nextStreak: number;
  promptText: string;
}

/**
 * Pure state transition for Call Mode when SpeechRecognition finishes with silence.
 * Gently nudges ("বলুন, শুনছি") and resumes listening up to `maxNudges` times before resting calmly.
 */
export function evaluateCallModeSilenceStep(params: {
  currentStreak: number;
  maxNudges?: number;
  lang: 'bn' | 'en';
}): CallModeSilenceStepResult {
  const maxNudges = Math.max(1, params.maxNudges ?? 2);
  if (params.currentStreak < maxNudges) {
    return {
      action: 'nudge_and_listen',
      nextStreak: params.currentStreak + 1,
      promptText: params.lang === 'bn' ? 'বলুন, শুনছি' : "I'm listening, go ahead",
    };
  }
  return {
    action: 'rest_idle',
    nextStreak: params.currentStreak,
    promptText:
      params.lang === 'bn'
        ? 'বলুন, শুনছি — কথা বলতে মাইক চাপুন'
        : 'Listening paused — tap mic to speak',
  };
}

/** 2s silence after final/interim speech (or manual stop) before Call Mode sends a long sentence for reply. */
export const XONA_CALL_SENTENCE_SILENCE_MS = 2000;
/** Fast reply silence threshold once a final sentence transcript has arrived in Call Mode (~1s start). */
export const XONA_CALL_FINAL_REPLY_SILENCE_MS = 950;

export const XONA_CALL_ACK_TEXT_BN = 'হুম, শুনছি — উত্তর তৈরি করছি…';
export const XONA_MUSE_WAIT_PHRASE_BN = 'একটু অপেক্ষা করুন, দেখে নিচ্ছি।';
export const XONA_CALL_ACK_TEXT_EN = 'Got it — preparing your answer…';

/**
 * Merges accumulated Call Mode transcript segments without losing long sentences
 * or repeating overlapping tail words when mobile SpeechRecognition auto-restarts mid-turn.
 */
export function mergeCallSentenceTranscript(accumulated: string, incoming: string): string {
  const prev = String(accumulated || '').replace(/\s+/g, ' ').trim();
  const next = String(incoming || '').replace(/\s+/g, ' ').trim();
  if (!prev) return next;
  if (!next) return prev;
  if (next === prev || next.startsWith(prev)) return next;
  if (prev.endsWith(next)) return prev;

  const prevWords = prev.split(' ');
  const nextWords = next.split(' ');
  const maxOverlap = Math.min(prevWords.length, nextWords.length, 6);
  for (let k = maxOverlap; k >= 1; k -= 1) {
    const tail = prevWords.slice(-k).join(' ').toLowerCase();
    const head = nextWords.slice(0, k).join(' ').toLowerCase();
    if (tail === head) {
      return [...prevWords, ...nextWords.slice(k)].join(' ').trim();
    }
  }
  return `${prev} ${next}`.trim();
}

const BANGLA_CALL_DOMAIN_KEYWORD_RE =
  /(জোনা|ওভারটাইম|ওটি|হাজিরা|বেতন|স্যালারি|ছুটি|সাপ্তাহিক|শুক্রবার|অর্জিত|মাতৃত্বকালীন|মাতৃত্ব|নোটিশ|চূড়ান্ত|চূড়ান্ত|পাওনা|গ্র্যাচুইটি|খরচ|বাজার|আয়|আয়|ধার|লোন|সাবস্ক্রিপশন|বিকাশ|নগদ|শ্রম\s*আইন|হেল্পলাইন|অ্যালার্ম|রিমাইন্ডার|নোট|রিপোর্ট|ড্যাশবোর্ড|মাস|ঘণ্টা|ঘন্টা|টাকা|হিসাব|অ্যাপ|কত|কীভাবে|কিভাবে|কেন|কবে|কোন|হ্যালো|আসসালামু|হ্যাঁ|না|বাতিল|ঠিক|থামো|আবার|overtime|\bot\b|salary|leave|maternity|notice|holiday|subscription|bazar|expense|income|loan|alarm|report)/i;

const BANGLA_CALL_FILLER_ONLY_RE =
  /^(?:হুম+|হু+|উম+|আ+|এ+|ও+|ইয়ে|ইয়ে|আচ্ছা\s*হুম|um+|uh+|hmm+|hm+|ah+|oh+|er+)[\s.?!।,]*$/i;

/**
 * Normalizes common Android/Chrome bn-BD speech-to-text misrecognitions for domain terms
 * without altering the user's intended meaning.
 */
export function cleanBanglaCallTranscript(raw: string): string {
  let text = String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';

  // Common bn-BD STT name/term corrections
  text = text
    .replace(/^(?:সোনা|যোনা|ঝোনা|জো\s*না|জোনাহ)(?=\s|[,.?!।]|$)/u, 'জোনা')
    .replace(/(^|\s)(?:সোনা|যোনা|ঝোনা|জো\s*না)(?=\s|[,.?!।]|$)/gu, '$1জোনা')
    .replace(/ওভার\s*টাইম/gu, 'ওভারটাইম')
    .replace(/ও\s*টি(?=\s|$|[,.?!।])/gu, 'ওটি')
    .replace(/হাজেরা/gu, 'হাজিরা')
    .replace(/মাতৃত্ব\s*কালীন/gu, 'মাতৃত্বকালীন')
    .replace(/সাপ্তাহিক\s*ছুঁটি/gu, 'সাপ্তাহিক ছুটি')
    .replace(/সাব\s*স্ক্রিপশন|সাবস্ক্রিপ্টশন/gu, 'সাবস্ক্রিপশন')
    .replace(/ঘন্টা/gu, 'ঘণ্টা')
    .replace(/পাসওয়ার্ড/gu, 'পাসওয়ার্ড')
    .replace(/[,;\-–—]+\s*$/u, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/**
 * Selects the most accurate speech recognition alternative among up to 3 candidates,
 * strongly favoring Bengali script, domain keywords, and higher engine confidence.
 */
export function pickBestBanglaSpeechAlternative(
  alternatives: ArrayLike<{ transcript?: string; confidence?: number }> | undefined,
  fallbackTranscript = ''
): { transcript: string; confidence: number } {
  if (!alternatives || alternatives.length === 0) {
    return { transcript: cleanBanglaCallTranscript(fallbackTranscript), confidence: 0 };
  }

  let bestText = '';
  let bestConfidence = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < alternatives.length; i += 1) {
    const item = alternatives[i];
    const raw = String(item?.transcript || '').trim();
    if (!raw) continue;
    const cleaned = cleanBanglaCallTranscript(raw);
    const conf =
      typeof item?.confidence === 'number' && Number.isFinite(item.confidence)
        ? Math.max(0, Math.min(1, item.confidence))
        : 0;
    const hasBn = hasBengaliScript(cleaned);
    const hasKeyword = BANGLA_CALL_DOMAIN_KEYWORD_RE.test(cleaned);
    // Mild priority for index 0 when engine omits confidence, strong boost for Bengali + domain match
    const score =
      (hasBn ? 2.0 : 0) +
      (hasKeyword ? 1.5 : 0) +
      (conf > 0 ? conf * 2.0 : 0.4) -
      i * 0.12;

    if (score > bestScore) {
      bestScore = score;
      bestText = cleaned;
      bestConfidence = conf;
    }
  }

  if (!bestText) {
    return { transcript: cleanBanglaCallTranscript(fallbackTranscript), confidence: 0 };
  }
  return { transcript: bestText, confidence: bestConfidence };
}

/**
 * Evaluates whether a finalized Call Mode transcript is clear enough to answer directly
 * or needs one polite Bangla confirmation (strictly ask-once; never loops).
 */
export function evaluateCallTranscriptClarity(params: {
  transcript: string;
  confidence: number;
  alreadyConfirmedOnce: boolean;
}): { clear: boolean; cleaned: string; confirmPromptBn?: string } {
  const cleaned = cleanBanglaCallTranscript(params.transcript);
  if (!cleaned) {
    return {
      clear: false,
      cleaned: '',
      confirmPromptBn: 'ভালোভাবে শুনতে পাইনি — আপনি কী জানতে চান আরেকটু স্পষ্ট করে বলবেন?',
    };
  }
  if (params.alreadyConfirmedOnce) {
    return { clear: true, cleaned };
  }

  const conf =
    typeof params.confidence === 'number' && Number.isFinite(params.confidence)
      ? params.confidence
      : 0;
  const hasKeyword = BANGLA_CALL_DOMAIN_KEYWORD_RE.test(cleaned);
  const words = cleaned.split(/\s+/).filter(Boolean);

  if (BANGLA_CALL_FILLER_ONLY_RE.test(cleaned) || cleaned.length < 2) {
    return {
      clear: false,
      cleaned,
      confirmPromptBn: 'ভালোভাবে শুনতে পাইনি — আপনি কী জানতে চান আরেকটু স্পষ্ট করে বলবেন?',
    };
  }

  if (hasKeyword && (conf === 0 || conf >= 0.32)) {
    return { clear: true, cleaned };
  }
  if (words.length >= 3 && (conf === 0 || conf >= 0.42)) {
    return { clear: true, cleaned };
  }
  if (conf > 0 && conf < 0.45) {
    const preview = cleaned.length > 70 ? `${cleaned.slice(0, 70)}…` : cleaned;
    return {
      clear: false,
      cleaned,
      confirmPromptBn: `একটু নিশ্চিত হই — আপনি কি "${preview}" বললেন?`,
    };
  }

  return { clear: true, cleaned };
}

/** 2.5 minutes (within 2-3 min window) before an unanswered voice call auto-ends politely. */
export const XONA_CALL_IDLE_TIMEOUT_MS = 150_000;

export function buildCallIdleGoodbyeText(lang: 'bn' | 'en'): string {
  return lang === 'bn'
    ? 'অনেকক্ষণ কোনো সাড়া না পেয়ে কলটি শেষ করছি। পরে কথা হবে — নিচে চ্যাটে লিখতে পারবেন।'
    : "I haven't heard from you in a bit, so I'm ending our call now. Feel free to keep chatting below anytime.";
}

export function shouldEndCallOnIdle(
  lastActivityAt: number,
  nowMs: number,
  timeoutMs = XONA_CALL_IDLE_TIMEOUT_MS
): boolean {
  return Number.isFinite(lastActivityAt) && nowMs - lastActivityAt >= timeoutMs;
}

// =============================================================================
// Prompt 71: Typo-Tolerant Helpers, Polite Ask-Once Unknown & Quick Chips
// =============================================================================

export const XONA_POLITE_UNKNOWN_BN = 'দুঃখিত, ঠিক বুঝতে পারিনি — আরেকবার বলবেন?';
export const XONA_POLITE_UNKNOWN_REPEAT_BN =
  'একদম সমস্যা নেই — চাইলে নিচের যেকোনো অপশনে চাপ দিয়ে শুরু করতে পারেন:';
export const XONA_POLITE_UNKNOWN_EN = "Sorry, I didn't quite catch that — could you say it again?";
export const XONA_POLITE_UNKNOWN_REPEAT_EN =
  'No worries at all — you can tap any option below to get started:';

export interface XonaPoliteUnknownResult {
  reply: string;
  quickReplies: string[];
  isRepeat: boolean;
}

/**
 * Context-aware clickable helper chips shown alongside a polite clarify/unknown prompt.
 */
export function getXonaContextualQuickChips(params: {
  activeTab: string;
  moreSubView?: string;
  replyLang: 'bn' | 'en';
}): string[] {
  const guide = resolveActiveXonaGuide(params.moreSubView || params.activeTab);
  if (params.replyLang === 'en') {
    const base = ['Today present', 'Today 2h OT', 'Bazar 500 taka', 'How much is my salary?'];
    const guideChip = guide.quickChipsEn[0];
    return guideChip ? [guideChip, ...base.slice(0, 3)] : base;
  }
  const base = ['আজকে উপস্থিত', 'আজকে ২ ঘণ্টা ওভারটাইম', 'বাজার ৫০০ টাকা', 'আমার বেতন কত?'];
  const guideChip = guide.quickChipsBn[0];
  return guideChip ? [guideChip, ...base.slice(0, 3)] : base;
}

/**
 * Returns ONE polite clarifying message with clickable quick-reply chips when an input is
 * genuinely unintelligible, and softly varies if the previous assistant turn already asked,
 * so জোনা never repeats-annoys or guesses wrong information.
 */
export function buildXonaPoliteUnknownReply(params: {
  history: XonaConversationTurn[];
  activeTab: string;
  moreSubView?: string;
  replyLang: 'bn' | 'en';
}): XonaPoliteUnknownResult {
  const lastAssistant = [...params.history].reverse().find((t) => t.role === 'assistant');
  const lastText = (lastAssistant?.text || '').trim();
  const isRepeat =
    lastText.includes('ঠিক বুঝতে পারিনি') ||
    lastText.includes("didn't quite catch that") ||
    lastText.includes('যেকোনো অপশনে চাপ দিয়ে');

  const quickReplies = getXonaContextualQuickChips({
    activeTab: params.activeTab,
    moreSubView: params.moreSubView,
    replyLang: params.replyLang,
  });

  if (params.replyLang === 'en') {
    return {
      reply: isRepeat ? XONA_POLITE_UNKNOWN_REPEAT_EN : XONA_POLITE_UNKNOWN_EN,
      quickReplies,
      isRepeat,
    };
  }
  return {
    reply: isRepeat ? XONA_POLITE_UNKNOWN_REPEAT_BN : XONA_POLITE_UNKNOWN_BN,
    quickReplies,
    isRepeat,
  };
}

/**
 * Detects genuinely unintelligible noise/gibberish/garbled STT fragments that failed all
 * deterministic, fuzzy, guide, and conversational matchers — so we ask politely once with chips
 * instead of guessing or burning Worker quota on random keystrokes.
 * Carefully preserves real open-ended Bangla/English questions meant for Gemini free chat!
 */
export function isXonaUnintelligibleInput(rawText: string): boolean {
  const raw = String(rawText || '').trim();
  if (!raw) return true;

  const normalized = normalizeBanglishForIntent(raw);
  const lettersOnly = normalized.replace(/[^A-Za-z\u0980-\u09FF]/g, '');
  // Pure punctuation, emojis, or symbols with no letters
  if (!lettersOnly) return true;

  const tokens = normalized.split(/[\s,।!?.;:\-—/]+/).filter(Boolean);
  if (tokens.length === 0) return true;

  // Real open-ended question cue or short contextual word -> send to context resolver / Worker cleanly
  const hasRealQuestionCue =
    /(কেন|কোথায়|কোথায়|কখন|কবে|কোনটা|কার|কিসের|কেমন|আবহাওয়া|খবর|জানো|পারো|বলো|কত|দাম|মেয়াদ|প্ল্যান|ফ্রি|হিসাব|বিস্তারিত|বাংলায়|থামো|আবার|নগদ|বিকাশ|রকেট|meaning|weather|recipe|why|where|when|who|what|which|explain|tell\s+me|price|cost|plan|stop|repeat|bangla|sub|att|ot|sal|exp)/i.test(
      normalized
    );
  if (hasRealQuestionCue) return false;

  // Pure repeated character run ("aaaa", "zzzzzz", "জজজজজ")
  if (tokens.every((t) => /^(.)\1{2,}$/u.test(t))) return true;

  // Single character or 1-letter gibberish tokens ("ক খ", "x y")
  if (tokens.every((t) => t.replace(/[^A-Za-z\u0980-\u09FF]/g, '').length <= 1)) {
    return true;
  }

  // Bengali-only check: pure nonsense consonant clusters with no Bengali vowels/matras (e.g. "কখগঘঙ")
  const hasBangla = /[\u0980-\u09FF]/.test(normalized);
  const hasLatin = /[A-Za-z]/.test(normalized);
  if (hasBangla && !hasLatin) {
    const bnLetters = lettersOnly;
    const hasMatra = /[\u09BE-\u09CC\u09D7]/.test(bnLetters);
    const knownMatraFreeBn = /^(?:কত|কী|কি|কে|নগদ|সহজ|সকাল|খবর|দরকার|কখন|অবস্থা|বদলে|সকল|খরচ|কম|হয়|হয়|দিন|ধার|হুম|ওই|এই|তাই|যখন|তখন)$/;
    if (!hasMatra && bnLetters.length >= 4 && !knownMatraFreeBn.test(bnLetters)) return true;
    // Allow valid 2-letter Bengali words (কত, কী, কে, না, হয়, দিন); flag weird consonant pairs only
    if (tokens.length === 1 && bnLetters.length <= 2 && !knownMatraFreeBn.test(bnLetters) && !hasMatra) {
      return true;
    }
  }

  // Latin-only check: unparseable keyboard mash / consonant salad ("asdfgh", "qwrtz", "xyz123", "blahblah")
  if (hasLatin && !hasBangla) {
    const latinWords = tokens.filter((t) => /^[A-Za-z]+$/.test(t));
    if (latinWords.length > 0 && tokens.length <= 2) {
      const hasKnownSafe = latinWords.some(
        (w) =>
          ENGLISH_SAFE_WORDS.has(w.toLowerCase()) ||
          BANGLISH_WORDS.has(w.toLowerCase()) ||
          NEUTRAL_APP_WORDS.has(w.toLowerCase())
      );
      if (!hasKnownSafe) {
        const looksLikeGibberish = latinWords.some((w) => {
          const low = w.toLowerCase();
          if (/[bcdfghjklmnpqrstvwxyz]{4,}/i.test(low)) return true; // "asdfgh", "qwrty", "zxcvb"
          if (!/[aeiouy]/i.test(low) && low.length >= 3) return true; // no vowels at all
          if (/(.)\1{2,}/.test(low)) return true; // "aaabbb"
          if (low.length >= 5 && /(asdf|qwer|zxcv|hjkl|blah)/i.test(low)) return true;
          return false;
        });
        if (looksLikeGibberish) return true;
      }
    }
  }

  return false;
}

export type XonaInstantCommand = 'stop' | 'repeat' | 'speak_bangla';

/**
 * Recognizes short direct user commands ("বাংলায় বলো", "থামো", "আবার বলো") so Xona
 * obeys immediately instead of calling Worker or replying "বুঝতে পারিনি".
 */
export function detectXonaInstantCommand(rawText: string): XonaInstantCommand | null {
  const clean = normalizeBanglishForIntent(String(rawText || ''))
    .replace(/[।?!.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!clean || clean.length > 60) return null;

  if (
    /^(?:থামো|থামুন|থাম|চুপ|চুপ\s*করো?|চুপ\s*করুন|ভয়েস\s*থামাও|কথা\s*বন্ধ\s*করো?|বন্ধ\s*করো|stop|quiet|be\s*quiet|shh+|shut\s*up|pause|thamo|thamun|chup\s*koro)$/i.test(
      clean
    )
  ) {
    return 'stop';
  }

  if (
    /^(?:আবার\s*বলো?|আবার\s*বলুন|আবার|আরেকবার\s*বলো?|আরেকবার\s*বলুন|আরেকবার|শুনতে\s*পাইনি|শুনি\s*নি|বুজিনি|বুঝিনি|আবার\s*শোনাও|repeat|say\s*(?:that\s*)?again|pardon|abar\s*bolo|abar\s*bolun|arekbar\s*bolo)$/i.test(
      clean
    )
  ) {
    return 'repeat';
  }

  if (
    /^(?:বাংলায়\s*(?:বলো?|বলুন|উত্তর\s*দাও|লেখো?|লিখুন|কথা\s*বলো?)?|বাংলাতে\s*(?:বলো?|বলুন)|বাংলা\s*(?:বলো?|বলুন)|বাংলা\s*কথা\s*বলো?|speak\s*(?:in\s*)?(?:bangla|bengali)|in\s*(?:bangla|bengali)|reply\s*in\s*(?:bangla|bengali)|translate\s*(?:to|into)\s*(?:bangla|bengali)|bangla(?:y|te)?\s*bolo|bangla\s*te\s*bolo)$/i.test(
      clean
    )
  ) {
    return 'speak_bangla';
  }

  return null;
}




