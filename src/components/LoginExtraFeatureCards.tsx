import React, { useEffect, useState } from 'react';
import type { Language } from '../types';
import { FeatureDemoCard, type FeatureCardSpec } from './FeatureDemoCard';

export interface LoginExtraFeatureCardsProps {
  lang: Language;
}

const EXTRA_FEATURES: FeatureCardSpec[] = [
  {
    id: 'overtime-tracking',
    demoFeatureId: 'overtime',
    indexBn: '০৪',
    indexEn: '04',
    titleBn: 'ওভারটাইম হিসাব',
    titleEn: 'Overtime Tracking',
    descBn:
      'প্রতিদিনের ওভারটাইম ঘণ্টা, শিফট অনুযায়ী সময় এবং সাপ্তাহিক বা সরকারি ছুটির দ্বিগুণ রেট স্বয়ংক্রিয়ভাবে হিসাব করুন।',
    descEn:
      'Log daily overtime hours with shift-aware start/end times, custom or formula hourly rates, and Friday/holiday 2× rates.',
    stepsBn: [
      'নিচের মেনু থেকে “ওভারটাইম” ট্যাব খুলুন।',
      'তারিখ, সময় ও মোট ওটি ঘণ্টা লিখে সেভ করুন।',
      'মাসিক মোট ওটি আয় ও বাদ পড়া দিনের সতর্কতা দেখুন।',
    ],
    stepsEn: [
      'Open the Overtime tab from the navigation bar.',
      'Select the date, shift hours, and save your OT.',
      'Review monthly OT totals and missing-day alerts.',
    ],
  },
  {
    id: 'reports-backup',
    demoFeatureId: 'reports',
    indexBn: '০৫',
    indexEn: '05',
    titleBn: 'রিপোর্ট ও ব্যাকআপ',
    titleEn: 'Reports & Backup',
    descBn:
      'মাসিক হাজিরা, ছুটি ও বেতনের রিপোর্ট প্রিন্ট বা CSV ডাউনলোড করুন, নিরাপদ JSON ব্যাকআপ রাখুন এবং মুছে ফেলা রেকর্ড পুনরুদ্ধার করুন।',
    descEn:
      'Generate monthly attendance, leave, and salary reports with print/CSV export, safe JSON backup/restore, and deleted record recovery.',
    stepsBn: [
      'আরও মেনু থেকে “রিপোর্টসমূহ” নির্বাচন করুন।',
      'হাজিরা, ছুটি বা বেতন ট্যাব দেখে প্রিন্ট বা CSV নিন।',
      'প্রয়োজনে JSON ব্যাকআপ নিন বা মুছে ফেলা তথ্য ফেরত আনুন।',
    ],
    stepsEn: [
      'Open Reports & Backup from the More menu.',
      'Switch between Attendance, Leave, and Salary tabs to print or export CSV.',
      'Download a JSON backup or restore deleted records in one tap.',
    ],
  },
  {
    id: 'expenses',
    demoFeatureId: 'expenses',
    indexBn: '০৬',
    indexEn: '06',
    titleBn: 'খরচের হিসাব',
    titleEn: 'Expenses',
    descBn:
      'প্রতিদিনের বাজার, বাসা ভাড়া ও পরিবারে পাঠানো টাকার খাতভিত্তিক হিসাব রাখুন এবং মাসিক বাজেট নিয়ন্ত্রণে রাখুন।',
    descEn:
      'Track daily groceries, rent, and family transfers by category to stay within your monthly budget.',
    stepsBn: [
      'খরচ ট্যাবে গিয়ে “+ খরচ যোগ করুন” চাপুন।',
      'খাত (খাবার, ভাড়া, পরিবার) ও টাকার পরিমাণ লিখুন।',
      'মাস শেষে মোট খরচ ও অবশিষ্ট সঞ্চয় দেখে নিন।',
    ],
    stepsEn: [
      'Open Expenses and tap "Add Expense".',
      'Choose a category and enter the amount.',
      'Review monthly totals and remaining balance.',
    ],
  },
  {
    id: 'savings-rent',
    demoFeatureId: 'savings-rent',
    indexBn: '০৭',
    indexEn: '07',
    titleBn: 'সঞ্চয় লক্ষ্য ও বাসা ভাড়া',
    titleEn: 'Savings Goals & Rent Bills',
    descBn:
      'ঈদ বা বাড়ির জন্য মাসিক সঞ্চয় লক্ষ্য ঠিক করুন এবং বাসা ভাড়া, বিদ্যুৎ ও গ্যাস বিলের মাসিক রসিদ আলাদা রাখুন।',
    descEn:
      'Set personal savings goals for Eid or family and manage monthly house rent, utility bills, and advance installments.',
    stepsBn: [
      'ব্যক্তিগত হিসাব পেজে সঞ্চয় বা বাসা ভাড়া অংশ খুলুন।',
      'লক্ষ্যের পরিমাণ অথবা মাসিক ভাড়া ও বিল সেট করুন।',
      'প্রতি মাসে জমা ও পরিশোধের অগ্রগতি ট্র্যাক করুন।',
    ],
    stepsEn: [
      'Open the Savings or Rent Bills section inside Personal Finance.',
      'Set your savings target or monthly rent and utility amounts.',
      'Track deposits and paid bills month by month.',
    ],
  },
  {
    id: 'personal-loans',
    demoFeatureId: 'personal-loans',
    indexBn: '০৮',
    indexEn: '08',
    titleBn: 'ধার-দেনা ও ঋণ হিসাব',
    titleEn: 'Personal Loans & Debt',
    descBn:
      'কাউকে ধার দেওয়া বা নেওয়া টাকার ব্যক্তিভিত্তিক খাতা, আংশিক পরিশোধ এবং ফেরত দেওয়ার তারিখ মনে রাখুন।',
    descEn:
      'Maintain a person-by-person ledger for money lent or borrowed with partial repayments, due alerts, and printable statements.',
    stepsBn: [
      'আরও মেনু থেকে “ধার-দেনা ও ঋণ হিসাব” খুলুন।',
      'পাওনা বা দেনা নির্বাচন করে ব্যক্তির নাম ও টাকা লিখুন।',
      'কিস্তি বা আংশিক পরিশোধ হলে সাথে সাথে আপডেট করুন।',
    ],
    stepsEn: [
      'Open Personal Loans & Debt from the More menu.',
      'Choose Lent or Borrowed and enter the person and amount.',
      'Log partial repayments anytime to update the remaining balance.',
    ],
  },
  {
    id: 'calculators',
    demoFeatureId: 'calculators',
    indexBn: '০৯',
    indexEn: '09',
    titleBn: 'ক্যালকুলেটরসমূহ',
    titleEn: 'Calculators',
    descBn:
      'বাংলাদেশ শ্রম আইন অনুযায়ী ওভারটাইম রেট, ঈদ বোনাস, ইনক্রিমেন্ট, ছুটি নগদায়ন ও চূড়ান্ত পাওনা মুহূর্তেই বের করুন।',
    descEn:
      'Calculate labour-law overtime rates, Eid bonus, annual increment, leave encashment, and final settlement with a built-in keypad.',
    stepsBn: [
      'আরও মেনু থেকে “বেতন ও সুবিধা ক্যালকুলেটর” খুলুন।',
      'প্রয়োজনীয় হিসাব বাছাই করে মূল বেতন ও সময়কাল দিন।',
      'সঠিক পাওনা দেখুন, সেভ করুন বা প্রিন্ট নিন।',
    ],
    stepsEn: [
      'Open Salary & Benefits Calculator from the More menu.',
      'Pick a benefit calculator and enter basic salary or tenure.',
      'View the legal breakdown, save to history, or print.',
    ],
  },
  {
    id: 'factory-shift',
    demoFeatureId: 'factory-shift',
    indexBn: '১০',
    indexEn: '10',
    titleBn: 'কারখানা ও শিফট',
    titleEn: 'Factory & Shift',
    descBn:
      'ডে, নাইট বা রোটেটিং শিফটের সময়সূচি, হাজিরা বোনাসের পাঞ্চ সময় এবং পূর্ববর্তী কারখানার চাকরির ইতিহাস সংরক্ষণ করুন।',
    descEn:
      'Configure Day, Night, or Rotating shift schedules, attendance bonus punch windows, and compare your workplace career history.',
    stepsBn: [
      'আরও মেনু থেকে “কারখানা ও শিফট” খুলুন।',
      'আপনার শিফট প্যাটার্ন ও পাঞ্চ সময় নির্ধারণ করুন।',
      'নতুন কারখানায় যোগ দিলে পূর্ববর্তী তথ্য নিরাপদে সংরক্ষণ করুন।',
    ],
    stepsEn: [
      'Open Factory & Shift from the More menu.',
      'Set your Day, Night, or Rotating shift and bonus punch window.',
      'Record job transitions while preserving past factory history.',
    ],
  },
  {
    id: 'document-vault',
    demoFeatureId: 'document-vault',
    indexBn: '১১',
    indexEn: '11',
    titleBn: 'কাগজপত্র ভল্ট',
    titleEn: 'Document Vault',
    descBn:
      'অফিস আইডি কার্ড, নিয়োগপত্র, পে-স্লিপ, ইনক্রিমেন্ট ও ছুটির অনুমোদনপত্রের ছবি বা PDF নিরাপদ ভল্টে জমা রাখুন।',
    descEn:
      'Keep private copies of your ID card, appointment letter, payslips, increment letters, and leave approvals ready to download.',
    stepsBn: [
      'আরও মেনু থেকে “কাগজপত্র ভল্ট” খুলুন।',
      'নথির নাম, ধরন ও তারিখ দিয়ে ছবি বা PDF আপলোড করুন।',
      'প্রয়োজনে যেকোনো সময় দেখে নিন বা ডাউনলোড করুন।',
    ],
    stepsEn: [
      'Open Document Vault from the More menu.',
      'Enter document title, category, and upload an image or PDF.',
      'Access or download your stored records whenever needed.',
    ],
  },
  {
    id: 'alarms',
    demoFeatureId: 'alarms',
    indexBn: '১২',
    indexEn: '12',
    titleBn: 'অ্যালার্ম ও রিমাইন্ডার',
    titleEn: 'Alarm & Reminders',
    descBn:
      'ডে বা নাইট শিফট ডিউটি অ্যালার্ম, বেতন তারিখ ও প্রতিদিনের ওটি এন্ট্রি মনে রাখার রিমাইন্ডার সেট করুন।',
    descEn:
      'Set day or night shift alarms with custom tones plus reminders for payday, bills, and calendar dates.',
    stepsBn: [
      'অ্যালার্ম পেজে গিয়ে সময়, রিংটোন ও শিফট দিন বাছুন।',
      'রিমাইন্ডার অংশে বেতন বা বিলের তারিখ যোগ করুন।',
      'যেকোনো সময় টগল করে চালু বা বন্ধ করুন।',
    ],
    stepsEn: [
      'Pick your shift wake-up time, tone, and repeat days.',
      'Add salary date or bill payment reminders.',
      'Toggle individual alarms on or off anytime.',
    ],
  },
  {
    id: 'contacts',
    demoFeatureId: 'contacts',
    indexBn: '১৩',
    indexEn: '13',
    titleBn: 'জরুরি যোগাযোগ',
    titleEn: 'Important Contacts',
    descBn:
      'সুপারভাইজার, লাইন চিফ, ফ্যাক্টরি এইচআর এবং জরুরি সরকারি হেল্পলাইন নম্বরগুলো এক জায়গায় সাজিয়ে রাখুন।',
    descEn:
      'Keep supervisor, line chief, HR office, and verified worker helpline numbers organized and ready offline.',
    stepsBn: [
      'আরও মেনু থেকে “গার্মেন্টস ও কন্ট্যাক্ট বুক” খুলুন।',
      'পদবি ও বিভাগ লিখে প্রয়োজনীয় নম্বর সংরক্ষণ করুন।',
      'প্রয়োজনে এক ট্যাপেই সরাসরি কল করুন।',
    ],
    stepsEn: [
      'Open Garment & Contacts from the More menu.',
      'Save coworkers or HR contacts by role and department.',
      'Call any saved number or helpline in one tap.',
    ],
  },
  {
    id: 'voice-smart-search',
    demoFeatureId: 'voice-smart-search',
    indexBn: '১৪',
    indexEn: '14',
    titleBn: 'ভয়েস এন্ট্রি ও স্মার্ট সার্চ',
    titleEn: 'Voice Entry & Smart Search',
    descBn:
      'মুখে বাংলায় বলে ওভারটাইম, হাজিরা বা খরচ লিখুন এবং হোম সার্চ বারে যেকোনো তারিখ বা ফিচার মুহূর্তেই খুঁজে নিন।',
    descEn:
      'Speak in Bengali to log overtime, attendance, expenses, or reminders, and search any date or screen directly from Home.',
    stepsBn: [
      'হোম স্ক্রিনে মাইক বাটন চেপে বাংলায় আপনার হিসাব বলুন।',
      'স্বয়ংক্রিয়ভাবে তৈরি এন্ট্রি যাচাই করে সেভ করুন।',
      'সার্চ বারে “১৯ তারিখ” বা ফিচারের নাম লিখে দ্রুত রিপোর্ট দেখুন।',
    ],
    stepsEn: [
      'Tap the Voice button on Home and speak your entry naturally.',
      'Review the auto-filled overtime, attendance, or expense card and save.',
      'Type any date or feature name in Smart Search to jump right there.',
    ],
  },
  {
    id: 'payslip-check-share',
    demoFeatureId: 'payslip-check-share',
    indexBn: '১৫',
    indexEn: '15',
    titleBn: 'পে-স্লিপ যাচাই ও পরিবারে শেয়ার',
    titleEn: 'Payslip Check & Family Share',
    descBn:
      'কারখানার পে-স্লিপের সাথে অ্যাপের হিসাব মিলিয়ে কোনো গরমিল আছে কি না যাচাই করুন এবং মাসিক সারাংশ পরিবারে শেয়ার করুন।',
    descEn:
      'Compare your factory payslip line-by-line against Shromik Sathi totals to spot shortfalls, and share monthly summaries with family.',
    stepsBn: [
      'বেতন পেজে গিয়ে “পে-স্লিপ যাচাই” বাটনে ক্লিক করুন।',
      'পে-স্লিপের অঙ্ক বসিয়ে বা ছবি তুলে হিসাব মিলিয়ে নিন।',
      'এক ক্লিকেই মাসিক আয়ের সারাংশ পরিবারকে পাঠান।',
    ],
    stepsEn: [
      'Tap "Payslip Check" inside the Salary screen.',
      'Compare each factory payslip line against your tracked totals.',
      'Share a clean monthly summary card with your family in one tap.',
    ],
  },
  {
    id: 'worker-profile',
    demoFeatureId: 'worker-profile',
    indexBn: '১৬',
    indexEn: '16',
    titleBn: 'শ্রমিক প্রোফাইল',
    titleEn: 'Worker Profile',
    descBn:
      'ব্যক্তিগত তথ্য, পদবি, যোগদানের মেয়াদ, গ্রস ও মূল বেতন কাঠামো আপডেট করুন এবং পাসওয়ার্ড নিরাপদে পরিবর্তন করুন।',
    descEn:
      'Manage your worker profile, designation, service tenure, gross/basic salary structure, and account password in one place.',
    stepsBn: [
      'আরও মেনু থেকে “শ্রমিক প্রোফাইল” খুলুন।',
      'ব্যক্তিগত, চাকরি বা বেতন কাঠামোর তথ্য এডিট করে সেভ করুন।',
      'নিরাপত্তা অংশ থেকে যেকোনো সময় পাসওয়ার্ড পরিবর্তন করুন।',
    ],
    stepsEn: [
      'Open Worker Profile from the More menu.',
      'Update personal details, job info, or salary breakdown anytime.',
      'Change your account password securely whenever needed.',
    ],
  },
  {
    id: 'labour-law',
    demoFeatureId: 'labour-law',
    indexBn: '১৭',
    indexEn: '17',
    titleBn: 'শ্রম আইন সহায়তা',
    titleEn: 'Labour Law Help',
    descBn:
      'বাংলাদেশ শ্রম আইন অনুযায়ী কর্মঘণ্টা, ওভারটাইম, মাতৃত্বকালীন ছুটি ও বেতন অধিকার সহজ বাংলায় জানুন ও প্রশ্ন করুন।',
    descEn:
      'Read clear guides and ask questions about Bangladesh Labour Act rules covering overtime, leave, and wage rights.',
    stepsBn: [
      'আরও মেনু থেকে “রিমাইন্ডার ও আইন” খুলুন।',
      'ওভারটাইম, ছুটি বা বেতন নিয়ে আপনার প্রশ্ন লিখুন বা বিষয় বাছুন।',
      'শ্রম আইনের ধারাসহ সহজ ব্যাখ্যা পড়ে অধিকার জেনে নিন।',
    ],
    stepsEn: [
      'Open Reminders & Law from the More menu.',
      'Type a question or browse overtime, leave, and wage sections.',
      'Read plain-language explanations with section references.',
    ],
  },
  {
    id: 'announcements',
    demoFeatureId: 'announcements',
    indexBn: '১৮',
    indexEn: '18',
    titleBn: 'অ্যাডমিন নোটিশ',
    titleEn: 'Announcements',
    descBn:
      'মজুরি আপডেট, সরকারি ছুটি ও অ্যাপের নতুন সুবিধাসংক্রান্ত সব গুরুত্বপূর্ণ নোটিশ এক জায়গায় পড়ুন।',
    descEn:
      'Read official updates on wage rules, public holidays, and new app improvements in a dedicated notice feed.',
    stepsBn: [
      'আরও মেনু থেকে “অ্যাডমিন নোটিশ” খুলুন।',
      'যেকোনো নোটিশে ক্লিক করে বিস্তারিত বার্তা পড়ুন।',
      'প্রয়োজনীয় আপডেটগুলো পরে আবার যেকোনো সময় দেখে নিন।',
    ],
    stepsEn: [
      'Open Announcements from the More menu.',
      'Tap any notice to read the full update.',
      'Revisit saved notices whenever you need them.',
    ],
  },
  {
    id: 'support',
    demoFeatureId: 'support',
    indexBn: '১৯',
    indexEn: '19',
    titleBn: 'সাপোর্ট',
    titleEn: 'Support',
    descBn:
      'হিসাব বুঝতে অসুবিধা বা অ্যাপের যেকোনো সমস্যায় সরাসরি সাপোর্ট টিকেট পাঠিয়ে দ্রুত সমাধান ও উত্তর পান।',
    descEn:
      'Submit a direct help ticket for calculation questions, bug reports, or account assistance and read replies in-app.',
    stepsBn: [
      'আরও মেনু থেকে “সহায়তা ও নীতিমালা” খুলুন।',
      'বিষয় বাছাই করে আপনার প্রশ্ন বা সমস্যা লিখে পাঠান।',
      'একই স্ক্রিনেই টিকেটের উত্তর ও আপডেট দেখুন।',
    ],
    stepsEn: [
      'Open Support & Privacy from the More menu.',
      'Select a topic and submit your question or issue.',
      'Track support replies directly inside your ticket list.',
    ],
  },
  {
    id: 'subscriptions',
    demoFeatureId: 'subscriptions',
    indexBn: '২০',
    indexEn: '20',
    titleBn: 'সাবস্ক্রিপশন ও প্ল্যান',
    titleEn: 'Subscriptions & Plans',
    descBn:
      'আপনার চালু প্ল্যান, ব্যবহারের সীমা, মাসিক বা বার্ষিক প্যাকেজ, কুপন ছাড় এবং বিকাশ বা নগদে রিনিউ পরিচালনা করুন।',
    descEn:
      'Check your active plan and usage, compare monthly or yearly packages, apply coupons, and upgrade via bKash or Nagad.',
    stepsBn: [
      'আরও মেনু থেকে “সাবস্ক্রিপশন ও প্ল্যান” খুলুন।',
      'আপনার পছন্দের মাসিক বা বার্ষিক প্ল্যান নির্বাচন করুন।',
      'কুপন থাকলে প্রয়োগ করে বিকাশ বা নগদে অর্ডার সম্পন্ন করুন।',
    ],
    stepsEn: [
      'Open Subscriptions & Plans from the More menu.',
      'Compare monthly or yearly tiers and select a plan.',
      'Apply any coupon code and complete payment via bKash or Nagad.',
    ],
  },
  {
    id: 'offline-sync-share',
    demoFeatureId: 'offline-sync-share',
    indexBn: '২১',
    indexEn: '21',
    titleBn: 'অফলাইন সিঙ্ক ও অ্যাপ শেয়ার',
    titleEn: 'Offline Sync & Share App',
    descBn:
      'ইন্টারনেট ছাড়াও হিসাব লিখুন—অনলাইন হলেই ক্লাউডে সিঙ্ক হবে; আর অ্যাপ ইনস্টল ও সহকর্মীদের সাথে লিংক শেয়ার করুন।',
    descEn:
      'Record entries offline with automatic cloud sync when back online, install as a mobile app, and share the link with coworkers.',
    stepsBn: [
      '“অ্যাপ ইনস্টল” চেপে ফোনের হোম স্ক্রিনে যুক্ত করুন।',
      'নেটওয়ার্ক না থাকলেও কাজ করুন—অনলাইন হলে অটো সিঙ্ক হবে।',
      'আরও মেনুর শেয়ার বাটন থেকে বন্ধুদের কাছে অ্যাপ লিংক পাঠান।',
    ],
    stepsEn: [
      'Tap Install App to add Shromik Sathi to your home screen.',
      'Keep logging offline—data syncs automatically when online.',
      'Use Share App in the More drawer to send the link to friends.',
    ],
  },
];

export const LoginExtraFeatureCards: React.FC<LoginExtraFeatureCardsProps> = ({ lang }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      data-testid="extra-feature-cards-grid"
      className={`mt-[14px] sm:mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[14px] sm:gap-5 transition-[opacity,transform] duration-400 ease-out motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'opacity-0 translate-y-3'
      }`}
    >
      {EXTRA_FEATURES.map((feature) => (
        <FeatureDemoCard key={feature.id} feature={feature} lang={lang} />
      ))}
    </div>
  );
};

export default LoginExtraFeatureCards;
