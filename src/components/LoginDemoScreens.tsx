import React from 'react';
import {
  Banknote,
  Bell,
  Building2,
  Calculator,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  CloudCheck,
  Crown,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FolderLock,
  HandCoins,
  Headphones,
  Home,
  Megaphone,
  Menu,
  Mic,
  PhoneCall,
  PiggyBank,
  Plus,
  ReceiptText,
  Scale,
  Search,
  Share2,
  Upload,
  UserCheck,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { getLoginDemoDateBundle } from '../utils/loginDemoDates';

export type DemoFeatureId =
  | 'home'
  | 'salary'
  | 'attendance'
  | 'overtime'
  | 'reports'
  | 'expenses'
  | 'savings-rent'
  | 'personal-loans'
  | 'calculators'
  | 'factory-shift'
  | 'document-vault'
  | 'alarms'
  | 'contacts'
  | 'voice-smart-search'
  | 'payslip-check-share'
  | 'worker-profile'
  | 'labour-law'
  | 'announcements'
  | 'support'
  | 'subscriptions'
  | 'offline-sync-share';

export type DemoNavTab = 'home' | 'overtime' | 'attendance' | 'salary' | 'finance' | 'loans' | 'more';

export interface DemoFeatureSpec {
  id: DemoFeatureId;
  indexBn: string;
  indexEn: string;
  labelBn: string;
  labelEn: string;
  navTab: DemoNavTab;
  stepsBn: [string, string, string];
  stepsEn: [string, string, string];
}

export const DEMO_FEATURES: DemoFeatureSpec[] = [
  {
    id: 'home',
    indexBn: '০১',
    indexEn: '01',
    labelBn: 'হোম ড্যাশবোর্ড',
    labelEn: 'Home Dashboard',
    navTab: 'home',
    stepsBn: [
      'মাসিক অর্জিত বেতনের লাইভ সারাংশ দেখুন',
      'ভয়েস বা “+ ওটি যোগ” চেপে আজকের ওটি লিখুন',
      'সাথে সাথে আপডেট হওয়া আয় ও চার্ট মিলিয়ে নিন',
    ],
    stepsEn: [
      'Check your live monthly earned salary overview',
      'Tap Voice or Add OT to record today’s hours',
      'See updated earnings and weekly chart instantly',
    ],
  },
  {
    id: 'salary',
    indexBn: '০২',
    indexEn: '02',
    labelBn: 'বেতনের হিসাব',
    labelEn: 'Salary Calculation',
    navTab: 'home',
    stepsBn: [
      'প্রোফাইলে গ্রস ও মূল বেতন কাঠামো সেট করুন',
      'বেতন ও ওভারটাইমের অনুপাত চার্ট স্বয়ংক্রিয় দেখুন',
      'পে-স্লিপের সাথে প্রতিটি খাত যাচাই ও প্রিন্ট করুন',
    ],
    stepsEn: [
      'Set your gross and basic pay structure once',
      'Review automatic salary mix chart & OT totals',
      'Verify every line item and print your payslip',
    ],
  },
  {
    id: 'attendance',
    indexBn: '০৩',
    indexEn: '03',
    labelBn: 'হাজিরা ও বোনাস',
    labelEn: 'Attendance & Bonus',
    navTab: 'attendance',
    stepsBn: [
      'ক্যালেন্ডারে আজকের তারিখে ট্যাপ করুন',
      'উপস্থিত বা ছুটি নির্বাচন করে সংরক্ষণ করুন',
      'হাজিরা বোনাস বহাল আছে কি না সাথে সাথে দেখুন',
    ],
    stepsEn: [
      'Tap today’s date on the monthly calendar',
      'Mark Present or Leave to save your entry',
      'Track your attendance bonus status automatically',
    ],
  },
  {
    id: 'overtime',
    indexBn: '০৪',
    indexEn: '04',
    labelBn: 'ওভারটাইম হিসাব',
    labelEn: 'Overtime Tracking',
    navTab: 'overtime',
    stepsBn: [
      'প্রতিদিনের ওভারটাইম ঘণ্টা দ্রুত লিখুন',
      'সাধারণ ও শুক্রবার ২× রেট স্বয়ংক্রিয় যোগ হয়',
      'মাসিক ওটি চার্ট ও মোট আয় এক নজরে দেখুন',
    ],
    stepsEn: [
      'Log daily overtime hours in one quick tap',
      'Regular and Friday 2× rates calculate automatically',
      'Track total monthly OT hours and earnings chart',
    ],
  },
  {
    id: 'reports',
    indexBn: '০৫',
    indexEn: '05',
    labelBn: 'রিপোর্ট ও ব্যাকআপ',
    labelEn: 'Reports & Backup',
    navTab: 'more',
    stepsBn: [
      'হাজিরা, ছুটি বা বেতন রিপোর্ট ট্যাব বাছুন',
      'মাসিক চার্ট ও উপস্থিতি হারের তুলনা দেখুন',
      'CSV প্রিন্ট করুন বা নিরাপদ JSON ব্যাকআপ নিন',
    ],
    stepsEn: [
      'Switch between Attendance, Leave & Salary tabs',
      'Inspect monthly attendance and salary trend charts',
      'Export CSV, print, or save a local JSON backup',
    ],
  },
  {
    id: 'expenses',
    indexBn: '০৬',
    indexEn: '06',
    labelBn: 'খরচের হিসাব',
    labelEn: 'Expense Tracking',
    navTab: 'more',
    stepsBn: [
      '“+ নতুন খরচ” চেপে খরচের খাত বাছুন',
      'টাকার অঙ্ক লিখে সেভ করলে চার্ট আপডেট হয়',
      'মাসিক মোট খরচ ও হাতে বাকি ব্যালেন্স দেখুন',
    ],
    stepsEn: [
      'Tap Add Expense and select a category',
      'Save the amount to update category bars live',
      'Check monthly spending and remaining balance',
    ],
  },
  {
    id: 'savings-rent',
    indexBn: '০৭',
    indexEn: '07',
    labelBn: 'সঞ্চয় ও বাসা ভাড়া',
    labelEn: 'Savings & Rent',
    navTab: 'more',
    stepsBn: [
      'ঈদ বা পরিবারের জন্য সঞ্চয় লক্ষ্য ঠিক করুন',
      'মাসিক জমা যোগ করলে অগ্রগতি বার বাড়ে',
      'বাসা ভাড়া ও বিদ্যুৎ বিল পরিশোধ টিক দিন',
    ],
    stepsEn: [
      'Set a monthly savings goal for Eid or family',
      'Add a deposit to see goal progress grow live',
      'Mark house rent and utility bills as paid',
    ],
  },
  {
    id: 'personal-loans',
    indexBn: '০৮',
    indexEn: '08',
    labelBn: 'ধার-দেনা হিসাব',
    labelEn: 'Loans & Debt',
    navTab: 'more',
    stepsBn: [
      'মোট পাওনা ও দেনার খাতা আলাদাভাবে দেখুন',
      'ব্যক্তির নাম বাছাই করে আংশিক পরিশোধ লিখুন',
      'বাকি ব্যালেন্স ও ফেরতের তারিখ ট্র্যাক করুন',
    ],
    stepsEn: [
      'Compare total lent and borrowed balances',
      'Select a person and log a partial repayment',
      'Track remaining balance and due date clearly',
    ],
  },
  {
    id: 'calculators',
    indexBn: '০৯',
    indexEn: '09',
    labelBn: 'ক্যালকুলেটরসমূহ',
    labelEn: 'Calculators',
    navTab: 'more',
    stepsBn: [
      'ওটি রেট, ঈদ বোনাস বা চূড়ান্ত পাওনা বাছুন',
      'মূল বেতন ও চাকরির মেয়াদ বসিয়ে দিন',
      'শ্রম আইন অনুযায়ী সঠিক পাওনা মুহূর্তেই পান',
    ],
    stepsEn: [
      'Choose OT rate, Eid bonus, or settlement mode',
      'Enter basic salary and service duration',
      'Get exact labour-law figures ready to save',
    ],
  },
  {
    id: 'factory-shift',
    indexBn: '১০',
    indexEn: '10',
    labelBn: 'কারখানা ও শিফট',
    labelEn: 'Factory & Shift',
    navTab: 'more',
    stepsBn: [
      'ডে, নাইট বা রোটেটিং শিফট প্যাটার্ন বাছুন',
      'হাজিরা বোনাসের পাঞ্চ সময় নির্ধারণ করুন',
      'পূর্ববর্তী ও বর্তমান কারখানার বেতন তুলনা দেখুন',
    ],
    stepsEn: [
      'Pick your Day, Night, or Rotating shift',
      'Configure your attendance bonus punch window',
      'Compare salary growth across factory jobs',
    ],
  },
  {
    id: 'document-vault',
    indexBn: '১১',
    indexEn: '11',
    labelBn: 'কাগজপত্র ভল্ট',
    labelEn: 'Document Vault',
    navTab: 'more',
    stepsBn: [
      '“+ নথি আপলোড” চেপে আইডি বা পে-স্লিপ দিন',
      'নথির ধরন ও তারিখসহ নিরাপদ ভল্টে সেভ হয়',
      'প্রয়োজনে যেকোনো সময় দেখুন ও ডাউনলোড করুন',
    ],
    stepsEn: [
      'Tap Upload to add an ID card or payslip',
      'Store categorized images or PDFs safely',
      'Open or download your records anytime',
    ],
  },
  {
    id: 'alarms',
    indexBn: '১২',
    indexEn: '12',
    labelBn: 'অ্যালার্ম ও রিমাইন্ডার',
    labelEn: 'Alarm & Reminders',
    navTab: 'more',
    stepsBn: [
      'ডে বা নাইট শিফটের সময় ও দিন নির্ধারণ করুন',
      'এক ট্যাপেই অ্যালার্ম চালু বা বন্ধ করুন',
      'বেতন দিবস ও বিলের রিমাইন্ডার সময়মতো পান',
    ],
    stepsEn: [
      'Set your shift wake-up time and repeat days',
      'Flip the switch to enable or pause alarms',
      'Stay reminded for payday and monthly bills',
    ],
  },
  {
    id: 'contacts',
    indexBn: '১৩',
    indexEn: '13',
    labelBn: 'জরুরি যোগাযোগ',
    labelEn: 'Important Contacts',
    navTab: 'more',
    stepsBn: [
      'নাম বা পদবি লিখে দ্রুত নম্বর খুঁজুন',
      'সুপারভাইজার, এইচআর বা শ্রমিক হেল্পলাইন বাছুন',
      'এক ট্যাপেই সরাসরি কল করুন অফলাইনেও',
    ],
    stepsEn: [
      'Search contacts quickly by name or role',
      'Access supervisor, HR, and worker helplines',
      'Place a direct call in one tap even offline',
    ],
  },
  {
    id: 'voice-smart-search',
    indexBn: '১৪',
    indexEn: '14',
    labelBn: 'ভয়েস ও স্মার্ট সার্চ',
    labelEn: 'Voice & Smart Search',
    navTab: 'home',
    stepsBn: [
      'মাইক বাটন চেপে বাংলায় আপনার হিসাব বলুন',
      'অ্যাপ স্বয়ংক্রিয়ভাবে ওটি বা খরচ তৈরি করে',
      'সার্চ বারে তারিখ লিখে সরাসরি রিপোর্ট দেখুন',
    ],
    stepsEn: [
      'Tap Mic and speak your entry in Bengali',
      'Review the auto-parsed OT or expense entry',
      'Search any date to jump straight to its log',
    ],
  },
  {
    id: 'payslip-check-share',
    indexBn: '১৫',
    indexEn: '15',
    labelBn: 'পে-স্লিপ যাচাই ও শেয়ার',
    labelEn: 'Payslip Check & Share',
    navTab: 'home',
    stepsBn: [
      'কারখানার পে-স্লিপের সাথে অ্যাপের হিসাব বসান',
      'প্রতিটি খাত মিলিয়ে গরমিল আছে কি না যাচাই করুন',
      'এক ক্লিকেই মাসিক সারাংশ পরিবারে পাঠান',
    ],
    stepsEn: [
      'Line up factory payslip amounts with app totals',
      'Verify every item to spot any pay shortfall',
      'Share your clean monthly summary with family',
    ],
  },
  {
    id: 'worker-profile',
    indexBn: '১৬',
    indexEn: '16',
    labelBn: 'শ্রমিক প্রোফাইল',
    labelEn: 'Worker Profile',
    navTab: 'more',
    stepsBn: [
      'ব্যক্তিগত তথ্য, পদবি ও চাকরির মেয়াদ দেখুন',
      'গ্রস ও মূল বেতন কাঠামো সহজে আপডেট করুন',
      'নিরাপদে সংরক্ষণ ও পাসওয়ার্ড পরিবর্তন করুন',
    ],
    stepsEn: [
      'Review personal details, role, and tenure',
      'Update gross and basic salary anytime',
      'Save securely and manage your password',
    ],
  },
  {
    id: 'labour-law',
    indexBn: '১৭',
    indexEn: '17',
    labelBn: 'শ্রম আইন সহায়তা',
    labelEn: 'Labour Law Help',
    navTab: 'more',
    stepsBn: [
      'ওভারটাইম, ছুটি বা মজুরি বিষয় নির্বাচন করুন',
      'সহজ বাংলায় আপনার অধিকারসংক্রান্ত প্রশ্ন দেখুন',
      'বাংলাদেশ শ্রম আইনের ধারাসহ ব্যাখ্যা পড়ুন',
    ],
    stepsEn: [
      'Pick overtime, leave, or wage topics',
      'Ask or select common garment worker questions',
      'Read clear answers with Labour Act sections',
    ],
  },
  {
    id: 'announcements',
    indexBn: '১৮',
    indexEn: '18',
    labelBn: 'অ্যাডমিন নোটিশ',
    labelEn: 'Announcements',
    navTab: 'more',
    stepsBn: [
      'মজুরি ও সরকারি ছুটির নতুন নোটিশ দেখুন',
      'যেকোনো নোটিশে ট্যাপ করে বিস্তারিত পড়ুন',
      'গুরুত্বপূর্ণ আপডেট পরে আবার সহজেই খুলুন',
    ],
    stepsEn: [
      'Browse wage updates and holiday notices',
      'Tap a notice to read the full announcement',
      'Keep key updates saved for quick reference',
    ],
  },
  {
    id: 'support',
    indexBn: '১৯',
    indexEn: '19',
    labelBn: 'সাপোর্ট টিকেট',
    labelEn: 'Support Desk',
    navTab: 'more',
    stepsBn: [
      'বিষয় বাছাই করে আপনার প্রশ্ন বা সমস্যা লিখুন',
      'অ্যাপ থেকেই সরাসরি সাপোর্ট টিকেট পাঠান',
      'একই স্ক্রিনে দ্রুত সমাধান ও উত্তর পড়ুন',
    ],
    stepsEn: [
      'Choose a topic and describe your question',
      'Submit your help ticket directly in-app',
      'Read team replies right inside your ticket list',
    ],
  },
  {
    id: 'subscriptions',
    indexBn: '২০',
    indexEn: '20',
    labelBn: 'সাবস্ক্রিপশন ও প্ল্যান',
    labelEn: 'Subscriptions & Plans',
    navTab: 'more',
    stepsBn: [
      'ফ্রি ও প্রো মাসিক বা বার্ষিক প্ল্যান দেখুন',
      'কুপন কোড প্রয়োগ করে ছাড় উপভোগ করুন',
      'বিকাশ বা নগদে দ্রুত প্যাকেজ চালু করুন',
    ],
    stepsEn: [
      'Compare Free and Pro monthly or yearly plans',
      'Apply a coupon code for instant discount',
      'Activate quickly via bKash or Nagad',
    ],
  },
  {
    id: 'offline-sync-share',
    indexBn: '২১',
    indexEn: '21',
    labelBn: 'অফলাইন সিঙ্ক ও শেয়ার',
    labelEn: 'Offline Sync & Share',
    navTab: 'more',
    stepsBn: [
      'ইন্টারনেট না থাকলেও নিরাপদে হিসাব লিখুন',
      'নেটওয়ার্ক এলেই সব তথ্য ক্লাউডে সিঙ্ক হয়',
      'অ্যাপ ইনস্টল করুন ও সহকর্মীদের লিংক দিন',
    ],
    stepsEn: [
      'Keep logging work even with no internet',
      'Auto-syncs every record safely once online',
      'Install the PWA or share with coworkers',
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* Lightweight SVG / CSS Chart & UI Primitives                                */
/* -------------------------------------------------------------------------- */

interface DonutSegment {
  value: number;
  color: string;
}

const MiniSvgDonut: React.FC<{
  segments: DonutSegment[];
  centerTop: string;
  centerBottom: string;
  size?: number;
}> = ({ segments, centerTop, centerBottom, size = 78 }) => {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;

  let cumulative = 0;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-100 dark:text-slate-800"
        />
        {segments.map((seg, i) => {
          const fraction = seg.value / total;
          const arcLength = Math.max(0, fraction * circumference - 1.5);
          const rotation = (cumulative / total) * 360;
          cumulative += seg.value;
          const targetOffset = circumference - arcLength;

          return (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeLinecap="butt"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={targetOffset}
              transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
              className="demo-donut-arc"
              style={
                {
                  '--donut-circumference': `${circumference}`,
                  '--donut-target': `${targetOffset}`,
                  animationDelay: `${i * 110}ms`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="text-[11px] font-extrabold text-slate-900 dark:text-white tabular-nums">
          {centerTop}
        </span>
        <span className="text-[7px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
          {centerBottom}
        </span>
      </div>
    </div>
  );
};

const MiniBarChart: React.FC<{
  bars: { label: string; pct: number; accent?: boolean }[];
  heightClass?: string;
}> = ({ bars, heightClass = 'h-14' }) => (
  <div className={`w-full ${heightClass} flex items-end justify-between gap-1.5 pt-1`}>
    {bars.map((bar, idx) => (
      <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-1">
        <div className="w-full flex-1 flex items-end justify-center">
          <div
            className={`w-full max-w-[18px] rounded-t-md demo-bar-y ${
              bar.accent
                ? 'bg-[#047857] dark:bg-emerald-400'
                : 'bg-emerald-200 dark:bg-emerald-900/80'
            }`}
            style={{
              height: `${Math.max(18, Math.min(100, bar.pct))}%`,
              animationDelay: `${idx * 70}ms`,
            }}
          />
        </div>
        <span className="text-[7px] font-semibold text-slate-500 dark:text-slate-400 leading-none truncate max-w-full">
          {bar.label}
        </span>
      </div>
    ))}
  </div>
);

const stepRing = (step: number, target: number): string =>
  step === target
    ? 'demo-step-active ring-2 ring-[#047857] dark:ring-emerald-400 transition-shadow duration-300'
    : 'transition-shadow duration-300';

/* Consistent Phone App Shell (Header + Main Content + 4-Tab Bottom Nav) */
const DemoScreenShell: React.FC<{
  isBn: boolean;
  navTab: DemoNavTab;
  title: string;
  icon?: React.ReactNode;
  rightMeta?: string;
  children: React.ReactNode;
}> = ({ isBn, navTab, title, icon, rightMeta, children }) => (
  <div className="h-full w-full bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between px-3 py-2.5 lg:px-3.5 lg:py-3 select-none">
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Mini App Header */}
      <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="text-[11px] lg:text-[12px] font-extrabold text-slate-900 dark:text-white truncate">
            {title}
          </span>
        </div>
        {rightMeta && (
          <span className="text-[8.5px] lg:text-[9.5px] font-semibold text-[#047857] dark:text-emerald-400 shrink-0 tabular-nums">
            {rightMeta}
          </span>
        )}
      </div>

      {/* Screen Content */}
      <div className="flex-1 flex flex-col gap-2 min-h-0 overflow-hidden">{children}</div>
    </div>

    {/* Consistent 5-Tab Bottom Nav matching live app: হোম, হাজিরা, বেতন, হিসাব, আরও */}
    <div className="grid grid-cols-5 pt-1.5 mt-1.5 border-t border-slate-200/80 dark:border-slate-800 text-center text-[7.5px] lg:text-[8.5px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
      <div
        className={`flex flex-col items-center gap-0.5 ${
          navTab === 'home' ? 'text-[#047857] dark:text-emerald-400 font-bold' : ''
        }`}
      >
        <Home className="w-3 h-3" />
        <span className="whitespace-nowrap">{isBn ? 'হোম' : 'Home'}</span>
      </div>
      <div
        className={`flex flex-col items-center gap-0.5 ${
          navTab === 'attendance' || navTab === 'overtime'
            ? 'text-[#047857] dark:text-emerald-400 font-bold'
            : ''
        }`}
      >
        <Calendar className="w-3 h-3" />
        <span className="whitespace-nowrap">{isBn ? 'হাজিরা' : 'Attend'}</span>
      </div>
      <div
        className={`flex flex-col items-center gap-0.5 ${
          navTab === 'salary' ? 'text-[#047857] dark:text-emerald-400 font-bold' : ''
        }`}
      >
        <Banknote className="w-3 h-3" />
        <span className="whitespace-nowrap">{isBn ? 'বেতন' : 'Salary'}</span>
      </div>
      <div
        className={`flex flex-col items-center gap-0.5 ${
          navTab === 'finance' || navTab === 'loans'
            ? 'text-[#047857] dark:text-emerald-400 font-bold'
            : ''
        }`}
      >
        <Wallet className="w-3 h-3" />
        <span className="whitespace-nowrap">{isBn ? 'হিসাব' : 'Accounts'}</span>
      </div>
      <div
        className={`flex flex-col items-center gap-0.5 ${
          navTab === 'more' ? 'text-[#047857] dark:text-emerald-400 font-bold' : ''
        }`}
      >
        <Menu className="w-3 h-3" />
        <span className="whitespace-nowrap">{isBn ? 'আরও' : 'More'}</span>
      </div>
    </div>
  </div>
);

/* -------------------------------------------------------------------------- */
/* All 21 Interactive Feature Demo Screens                                    */
/* -------------------------------------------------------------------------- */

const ScreenHome: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const otAdded = step >= 2;
  const dates = getLoginDemoDateBundle();
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="home"
      title={isBn ? 'শ্রমিক সাথী' : 'Shromik Sathi'}
      rightMeta={isBn ? dates.monthYearBn : dates.monthYearEn}
      icon={<Home className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Earned Salary Hero Card */}
      <div
        className={`rounded-xl bg-gradient-to-br from-[#047857] to-[#0f766e] text-white p-2.5 lg:p-3 shadow-xs ${stepRing(
          step,
          0
        )}`}
      >
        <div className="flex items-center justify-between text-[8.5px] lg:text-[9.5px] text-emerald-100 font-medium">
          <span className="truncate">{isBn ? 'চলতি মাসের অর্জিত বেতন' : 'Earned Salary (Month)'}</span>
          <span className="font-bold shrink-0">{isBn ? 'বোনাস বহাল' : 'Bonus On'}</span>
        </div>
        <div className="mt-0.5 text-[18px] lg:text-[21px] font-extrabold tracking-tight tabular-nums leading-tight">
          {otAdded ? (isBn ? '৳ ১৬,৭০৫' : '৳ 16,705') : isBn ? '৳ ১৬,৪৫০' : '৳ 16,450'}
        </div>
        <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center justify-between text-[8.5px] lg:text-[9.5px] text-emerald-50/95 tabular-nums">
          <span>{otAdded ? (isBn ? 'ওটি: ৳ ৩,৫০৫' : 'OT: ৳ 3,505') : isBn ? 'ওটি: ৳ ৩,২৫০' : 'OT: ৳ 3,250'}</span>
          <span>{isBn ? 'বোনাস: ৳ ৭০০' : 'Bonus: ৳ 700'}</span>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 py-1.5 px-2 flex items-center justify-center gap-1 text-[9px] lg:text-[10px] font-bold text-[#047857] dark:text-emerald-300">
          <Mic className="w-3 h-3 shrink-0" />
          <span className="truncate">{isBn ? 'ভয়েস এন্ট্রি' : 'Voice Entry'}</span>
        </div>
        <div
          className={`rounded-lg bg-[#047857] text-white py-1.5 px-2 flex items-center justify-center gap-1 text-[9px] lg:text-[10px] font-bold ${stepRing(
            step,
            1
          )}`}
        >
          <Plus className="w-3 h-3 shrink-0" />
          <span className="truncate">{isBn ? 'ওটি যোগ করুন' : 'Add OT'}</span>
        </div>
      </div>

      {/* Weekly Earnings Mini Bar Chart */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex-1 flex flex-col justify-between ${stepRing(
          step,
          2
        )}`}
      >
        <div className="flex items-center justify-between text-[8.5px] lg:text-[9.5px]">
          <span className="font-bold text-slate-700 dark:text-slate-200">
            {isBn ? 'সাপ্তাহিক ওটি প্রবণতা' : 'Weekly OT Trend'}
          </span>
          <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums">
            {otAdded ? (isBn ? '৩৪.৫ ঘণ্টা' : '34.5 hrs') : isBn ? '৩২ ঘণ্টা' : '32 hrs'}
          </span>
        </div>
        <MiniBarChart
          heightClass="flex-1 min-h-[58px] max-h-[124px]"
          bars={[
            { label: isBn ? 'শ' : 'Sa', pct: 55 },
            { label: isBn ? 'র' : 'Su', pct: 70 },
            { label: isBn ? 'সো' : 'Mo', pct: 60 },
            { label: isBn ? 'ম' : 'Tu', pct: 80 },
            { label: isBn ? 'বু' : 'We', pct: 50 },
            { label: isBn ? 'আজ' : 'Now', pct: otAdded ? 96 : 64, accent: true },
          ]}
        />
      </div>

      {/* Today's Update Row */}
      <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 flex items-center justify-between text-[8.5px] lg:text-[9.5px]">
        <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
          {otAdded
            ? isBn
              ? 'আজকের ওটি +২.৫ ঘণ্টা যোগ হয়েছে'
              : 'Today +2.5h OT saved'
            : isBn
            ? 'উপস্থিতি: ২২ দিন · সচল'
            : 'Present: 22 days · Active'}
        </span>
        <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums shrink-0">
          {otAdded ? (isBn ? '+৳ ২৫৫' : '+৳ 255') : isBn ? '৯৬%' : '96%'}
        </span>
      </div>
    </DemoScreenShell>
  );
};

const ScreenSalary: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="home"
    title={isBn ? 'বেতন ও পে-স্লিপ' : 'Salary & Payslip'}
    rightMeta={isBn ? 'শ্রম আইন' : 'Labour Law'}
    icon={<Banknote className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Real Animated Salary Mix Donut Chart Card */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center gap-3 ${stepRing(
        step,
        1
      )}`}
    >
      <MiniSvgDonut
        size={74}
        centerTop={step >= 1 ? (isBn ? '৳ ১৮,৯২০' : '৳ 18.9k') : isBn ? '৳ ১৩,৫০০' : '৳ 13.5k'}
        centerBottom={isBn ? 'মোট প্রাপ্য' : 'Net Pay'}
        segments={[
          { value: 68, color: '#047857' },
          { value: 24, color: '#0f766e' },
          { value: 8, color: '#f59e0b' },
        ]}
      />
      <div className="flex-1 min-w-0 space-y-1">
        <div className="text-[8px] font-semibold text-slate-500 dark:text-slate-400">
          {isBn ? 'বেতন বিভাজন চার্ট' : 'Salary Mix Chart'}
        </div>
        <div className="space-y-1 text-[8.5px] lg:text-[9.5px]">
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
              <span className="w-2 h-2 rounded-xs bg-[#047857] shrink-0" />
              {isBn ? 'গ্রস' : 'Gross'}
            </span>
            <span className="font-bold tabular-nums">{isBn ? '৬৮%' : '68%'}</span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
              <span className="w-2 h-2 rounded-xs bg-[#0f766e] shrink-0" />
              {isBn ? 'ওভারটাইম' : 'Overtime'}
            </span>
            <span className="font-bold tabular-nums">{isBn ? '২৪%' : '24%'}</span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
              <span className="w-2 h-2 rounded-xs bg-[#f59e0b] shrink-0" />
              {isBn ? 'বোনাস' : 'Bonus'}
            </span>
            <span className="font-bold tabular-nums">{isBn ? '৮%' : '8%'}</span>
          </div>
        </div>
      </div>
    </div>

    {/* Breakdown Rows */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 text-[9px] lg:text-[10px] ${stepRing(
        step,
        0
      )}`}
    >
      <div className="px-2.5 py-1.5 flex items-center justify-between">
        <span className="text-slate-600 dark:text-slate-300">{isBn ? 'মোট গ্রস বেতন' : 'Gross Salary'}</span>
        <span className="font-bold tabular-nums">{isBn ? '৳ ১৩,৫০০' : '৳ 13,500'}</span>
      </div>
      <div className="px-2.5 py-1.5 flex items-center justify-between">
        <span className="text-slate-600 dark:text-slate-300">{isBn ? 'ওভারটাইম (৩৮ ঘণ্টা)' : 'Overtime (38h)'}</span>
        <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
          {isBn ? '+ ৳ ৪,৭২০' : '+ ৳ 4,720'}
        </span>
      </div>
      <div className="px-2.5 py-1.5 flex items-center justify-between">
        <span className="text-slate-600 dark:text-slate-300">{isBn ? 'হাজিরা বোনাস' : 'Attend. Bonus'}</span>
        <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
          {isBn ? '+ ৳ ৭০০' : '+ ৳ 700'}
        </span>
      </div>
      <div className="px-2.5 py-1.5 flex items-center justify-between">
        <span className="text-slate-600 dark:text-slate-300">{isBn ? 'ঘণ্টা প্রতি রেট' : 'Hourly OT Rate'}</span>
        <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
          {isBn ? '৳ ১২৪.২১' : '৳ 124.21'}
        </span>
      </div>
    </div>

    {/* Verify Payslip CTA */}
    <div
      className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center justify-between text-[9px] lg:text-[10px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
        step,
        2
      )}`}
    >
      <span className="flex items-center gap-1.5 truncate">
        <ReceiptText className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          {step === 2
            ? isBn
              ? 'পে-স্লিপ যাচাইকৃত · প্রিন্ট প্রস্তুত'
              : 'Payslip Verified · Ready to Print'
            : isBn
            ? 'পে-স্লিপ যাচাই ও প্রিন্ট'
            : 'Verify & Print Payslip'}
        </span>
      </span>
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
    </div>
  </DemoScreenShell>
);

const ScreenAttendance: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const markedToday = step >= 1;
  const dates = getLoginDemoDateBundle();
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="attendance"
      title={isBn ? 'হাজিরা ক্যালেন্ডার' : 'Attendance'}
      rightMeta={markedToday ? (isBn ? '২২/২৬ দিন' : '22/26 days') : isBn ? '২১/২৬ দিন' : '21/26 days'}
      icon={<CalendarCheck2 className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Interactive Calendar Grid */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5">
        <div className="grid grid-cols-7 gap-1 text-center text-[7.5px] font-bold text-slate-400 mb-1.5">
          {(isBn ? ['শ', 'র', 'সো', 'ম', 'বু', 'বৃ', 'শু'] : ['Sa', 'Su', 'Mo', 'Tu', 'We', 'Th', 'Fr']).map(
            (day, i) => (
              <span key={i}>{day}</span>
            )
          )}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {dates.calendarDays.map((cell, idx) => {
            if (cell.type === 'blank') {
              return <div key={idx} aria-hidden="true" className="h-5 lg:h-6" />;
            }
            const isToday = cell.type === 'today';
            return (
              <div
                key={idx}
                className={`h-5 lg:h-6 rounded-md flex items-center justify-center text-[8.5px] lg:text-[9.5px] font-bold tabular-nums transition-colors duration-300 ${
                  isToday
                    ? markedToday
                      ? 'bg-[#047857] text-white demo-pop-in'
                      : `bg-emerald-50 dark:bg-emerald-950/60 text-[#047857] dark:text-emerald-300 border border-dashed border-[#047857] ${stepRing(
                          step,
                          0
                        )}`
                    : cell.type === 'present'
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-[#047857] dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isToday && markedToday ? <Check className="w-3 h-3 stroke-[3]" /> : isBn ? cell.dBn : cell.dEn}
              </div>
            );
          })}
        </div>
      </div>

      {/* Attendance Donut + Quick Mark Row */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2 flex items-center gap-2.5 ${stepRing(
          step,
          1
        )}`}
      >
        <MiniSvgDonut
          size={54}
          centerTop={markedToday ? (isBn ? '৯৬%' : '96%') : isBn ? '৯২%' : '92%'}
          centerBottom={isBn ? 'উপস্থিতি' : 'Rate'}
          segments={[
            { value: markedToday ? 22 : 21, color: '#047857' },
            { value: 3, color: '#f59e0b' },
            { value: 1, color: '#6366f1' },
          ]}
        />
        <div className="flex-1 min-w-0 text-[8.5px] lg:text-[9.5px] space-y-0.5">
          <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
            {markedToday
              ? isBn
                ? `${dates.todayWithWeekdayBn} · উপস্থিত`
                : `${dates.todayWithWeekdayEn} · Present`
              : isBn
              ? `${dates.todayWithWeekdayBn} · বাকি`
              : `${dates.todayWithWeekdayEn} · Tap`}
          </div>
          <div className="text-[8px] text-slate-500 dark:text-slate-400">
            {isBn ? 'উপস্থিত ২২ · সাপ্তাহিক ছুটি ৩ · অনুপস্থিত ০' : 'Present 22 · Holiday 3 · Absent 0'}
          </div>
        </div>
      </div>

      {/* Bonus Eligibility Banner */}
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center gap-1.5 text-[9px] lg:text-[10px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
          step,
          2
        )}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">
          {isBn ? 'হাজিরা বোনাস বহাল (৳ ৭০০)' : 'Attendance Bonus Intact (৳ 700)'}
        </span>
      </div>
    </DemoScreenShell>
  );
};

const ScreenOvertime: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const loggedNew = step >= 1;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="overtime"
      title={isBn ? 'ওভারটাইম হিসাব' : 'Overtime'}
      rightMeta={loggedNew ? (isBn ? '৩৮ ঘণ্টা' : '38 hrs') : isBn ? '৩৫ ঘণ্টা' : '35 hrs'}
      icon={<Clock className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Hero + Add Row */}
      <div
        className={`rounded-xl bg-gradient-to-br from-[#047857] to-[#0f766e] text-white p-2.5 flex items-center justify-between gap-2 ${stepRing(
          step,
          0
        )}`}
      >
        <div>
          <div className="text-[8px] text-emerald-100">{isBn ? 'চলতি মাসের ওটি আয়' : 'Monthly OT Pay'}</div>
          <div className="text-[17px] lg:text-[19px] font-extrabold tabular-nums leading-tight">
            {loggedNew ? (isBn ? '৳ ৪,৭২০' : '৳ 4,720') : isBn ? '৳ ৪,৩৪৭' : '৳ 4,347'}
          </div>
          <div className="text-[8px] text-emerald-100/90 tabular-nums">
            {isBn ? '৳ ১২৪.২১/ঘণ্টা · শুক্র ২×' : '৳ 124.21/hr · Fri 2×'}
          </div>
        </div>
        <span className="px-2 py-1.5 rounded-lg bg-white/15 text-[8.5px] font-bold flex items-center gap-1 shrink-0">
          <Plus className="w-3 h-3" />
          {isBn ? '+ ৩ ঘণ্টা' : '+ 3 hrs'}
        </span>
      </div>

      {/* OT Mix Donut Chart */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2 flex items-center gap-2.5 ${stepRing(
          step,
          2
        )}`}
      >
        <MiniSvgDonut
          size={58}
          centerTop={loggedNew ? (isBn ? '৩৮ ঘ.' : '38h') : isBn ? '৩৫ ঘ.' : '35h'}
          centerBottom={isBn ? 'মোট ওটি' : 'Total'}
          segments={[
            { value: 72, color: '#047857' },
            { value: 28, color: '#f59e0b' },
          ]}
        />
        <div className="flex-1 space-y-1 text-[8.5px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span className="w-2 h-2 rounded-xs bg-[#047857]" />
              {isBn ? 'সাধারণ ওটি' : 'Regular OT'}
            </span>
            <span className="font-bold tabular-nums">{isBn ? '৩০ ঘণ্টা' : '30h'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span className="w-2 h-2 rounded-xs bg-[#f59e0b]" />
              {isBn ? 'শুক্রবার (২×)' : 'Friday (2×)'}
            </span>
            <span className="font-bold tabular-nums">{isBn ? '৮ ঘণ্টা' : '8h'}</span>
          </div>
        </div>
      </div>

      {/* Daily Log */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-[8.5px] lg:text-[9.5px] ${stepRing(
          step,
          1
        )}`}
      >
        {loggedNew && (
          <div className="px-2.5 py-1.5 flex justify-between items-center bg-emerald-50/70 dark:bg-emerald-950/40 demo-pop-in">
            <span className="font-bold text-[#047857] dark:text-emerald-300">
              {isBn ? 'আজ · ৩ ঘণ্টা (নতুন)' : 'Today · 3 hrs (New)'}
            </span>
            <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums">
              {isBn ? '+ ৳ ৩৭৩' : '+ ৳ 373'}
            </span>
          </div>
        )}
        <div className="px-2.5 py-1.5 flex justify-between items-center">
          <span>
            {isBn
              ? `${getLoginDemoDateBundle().recentFridayWithWeekdayBn} · ৮ ঘ.`
              : `${getLoginDemoDateBundle().recentFridayWithWeekdayEn} · 8h`}
          </span>
          <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
            {isBn ? '+ ৳ ৯৯৪' : '+ ৳ 994'}
          </span>
        </div>
        <div className="px-2.5 py-1.5 flex justify-between items-center">
          <span>
            {isBn
              ? `${getLoginDemoDateBundle().recentWorkdayWithWeekdayBn} · ২.৫ ঘ.`
              : `${getLoginDemoDateBundle().recentWorkdayWithWeekdayEn} · 2.5h`}
          </span>
          <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
            {isBn ? '+ ৳ ৩১০' : '+ ৳ 310'}
          </span>
        </div>
      </div>
    </DemoScreenShell>
  );
};

const ScreenReports: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const showSalaryTab = step >= 1;
  const dates = getLoginDemoDateBundle();
  const trendLabels = isBn ? dates.trendMonthsBn : dates.trendMonthsEn;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'রিপোর্ট ও ব্যাকআপ' : 'Reports & Backup'}
      rightMeta={isBn ? dates.shortMonthBn : dates.shortMonthEn}
      icon={<FileSpreadsheet className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* 3 Report Tabs */}
      <div className={`grid grid-cols-3 gap-1 text-center text-[8.5px] font-bold rounded-lg p-0.5 ${stepRing(step, 0)}`}>
        <span
          className={`rounded-md py-1.5 transition-colors ${
            !showSalaryTab
              ? 'bg-[#047857] text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isBn ? 'হাজিরা' : 'Attend'}
        </span>
        <span className="rounded-md py-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300">
          {isBn ? 'ছুটি' : 'Leave'}
        </span>
        <span
          className={`rounded-md py-1.5 transition-colors ${
            showSalaryTab
              ? 'bg-[#047857] text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {isBn ? 'বেতন' : 'Salary'}
        </span>
      </div>

      {/* Dynamic Chart Switch: Attendance Donut -> 4-Month Salary Bar Chart */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex-1 flex flex-col justify-between ${stepRing(
          step,
          1
        )}`}
      >
        {!showSalaryTab ? (
          <div className="flex items-center gap-3 my-auto">
            <MiniSvgDonut
              size={70}
              centerTop={isBn ? '৯৬%' : '96%'}
              centerBottom={isBn ? 'উপস্থিতি' : 'Present'}
              segments={[
                { value: 82, color: '#047857' },
                { value: 12, color: '#f59e0b' },
                { value: 6, color: '#6366f1' },
              ]}
            />
            <div className="flex-1 text-[8.5px] space-y-1">
              <div className="font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'মাসিক হাজিরা সারাংশ' : 'Attendance Summary'}
              </div>
              <div className="text-slate-500 dark:text-slate-400">
                {isBn ? 'উপস্থিত: ২২ · ছুটি: ৩ · নৈমিত্তিক: ১' : 'Present: 22 · Off: 3 · Leave: 1'}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between demo-pop-in">
            <div className="flex items-center justify-between text-[8.5px] mb-1">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {isBn ? '৪ মাসের বেতন প্রবণতা' : '4-Month Salary Trend'}
              </span>
              <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums">
                {isBn ? '৳ ১৮,৯২০' : '৳ 18,920'}
              </span>
            </div>
            <MiniBarChart
              heightClass="h-20"
              bars={[
                { label: trendLabels[0], pct: 68 },
                { label: trendLabels[1], pct: 76 },
                { label: trendLabels[2], pct: 84 },
                { label: trendLabels[3], pct: 98, accent: true },
              ]}
            />
          </div>
        )}
      </div>

      {/* Export & JSON Backup Actions */}
      <div className={`grid grid-cols-2 gap-2 text-[8.5px] font-bold rounded-xl ${stepRing(step, 2)}`}>
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-[#047857] dark:text-emerald-300 py-2 text-center">
          {isBn ? 'প্রিন্ট / CSV' : 'Print / CSV'}
        </div>
        <div className="rounded-lg bg-slate-900 dark:bg-slate-800 text-white py-2 flex items-center justify-center gap-1">
          <Download className="w-3 h-3" />
          <span>{step === 2 ? (isBn ? 'ব্যাকআপ সেভ' : 'Backed Up') : isBn ? 'ব্যাকআপ' : 'Backup'}</span>
        </div>
      </div>
    </DemoScreenShell>
  );
};

const ScreenExpenses: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const addedFood = step >= 1;
  const dates = getLoginDemoDateBundle();
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'খরচের হিসাব' : 'Expenses'}
      rightMeta={isBn ? dates.shortMonthBn : dates.shortMonthEn}
      icon={<Wallet className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Header Metric + Add */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2">
        <div>
          <div className="text-[8px] text-slate-500 dark:text-slate-400">
            {isBn ? 'মোট মাসিক খরচ' : 'Monthly Spending'}
          </div>
          <div className="text-[16px] lg:text-[18px] font-extrabold tabular-nums">
            {addedFood ? (isBn ? '৳ ৯,৮৫০' : '৳ 9,850') : isBn ? '৳ ৯,৩০০' : '৳ 9,300'}
          </div>
        </div>
        <span
          className={`px-2 py-1.5 rounded-lg bg-[#047857] text-white text-[8.5px] font-bold flex items-center gap-1 shrink-0 ${stepRing(
            step,
            0
          )}`}
        >
          <Plus className="w-3 h-3" />
          {isBn ? 'নতুন খরচ' : 'Add'}
        </span>
      </div>

      {/* Animated Category Horizontal Bar Chart */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-2 ${stepRing(
          step,
          1
        )}`}
      >
        <div className="text-[8.5px] font-bold text-slate-700 dark:text-slate-200">
          {isBn ? 'খাতভিত্তিক খরচের চার্ট' : 'Spending by Category'}
        </div>
        {[
          {
            name: isBn ? 'বাসা ভাড়া' : 'House Rent',
            amt: isBn ? '৳ ৪,৫০০' : '৳ 4,500',
            w: '46%',
            color: 'bg-[#047857]',
          },
          {
            name: isBn ? 'বাজার ও খাবার' : 'Food & Groceries',
            amt: addedFood ? (isBn ? '৳ ৩,২০০' : '৳ 3,200') : isBn ? '৳ ২,৬৫০' : '৳ 2,650',
            w: addedFood ? '34%' : '28%',
            color: 'bg-amber-500',
          },
          {
            name: isBn ? 'পরিবারে পাঠানো' : 'Family Support',
            amt: isBn ? '৳ ২,১৫০' : '৳ 2,150',
            w: '22%',
            color: 'bg-teal-500',
          },
        ].map((cat, idx) => (
          <div key={idx} className="space-y-0.5 text-[8.5px]">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">{cat.name}</span>
              <span className="font-bold tabular-nums">{cat.amt}</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full demo-bar-x ${cat.color}`}
                style={{ width: cat.w, animationDelay: `${idx * 90}ms` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Remaining Balance */}
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center justify-between text-[9px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
          step,
          2
        )}`}
      >
        <span>{isBn ? 'হাতে অবশিষ্ট ব্যালেন্স' : 'Remaining Balance'}</span>
        <span className="tabular-nums font-extrabold">{isBn ? '৳ ৯,০৭০' : '৳ 9,070'}</span>
      </div>
    </DemoScreenShell>
  );
};

const ScreenSavingsRent: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const deposited = step >= 1;
  const rentPaid = step === 2;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'সঞ্চয় ও বাসা ভাড়া' : 'Savings & Rent'}
      rightMeta={deposited ? (isBn ? '৬৫%' : '65%') : isBn ? '৫৮%' : '58%'}
      icon={<PiggyBank className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Animated Savings Goal */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 ${stepRing(
          step,
          0
        )}`}
      >
        <div className="flex justify-between text-[9px] font-bold">
          <span>{isBn ? 'ঈদের সঞ্চয় লক্ষ্য' : 'Eid Savings Goal'}</span>
          <span className="text-[#047857] dark:text-emerald-400 tabular-nums">
            {deposited ? (isBn ? '৬৫%' : '65%') : isBn ? '৫৮%' : '58%'}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#047857] transition-all duration-500 demo-bar-x"
            style={{ width: deposited ? '65%' : '58%' }}
          />
        </div>
        <div className="flex justify-between text-[8px] text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            {deposited
              ? isBn
                ? 'জমা: ৳ ১৩,০০০ / ৳ ২০,০০০'
                : 'Saved: ৳ 13,000 / ৳ 20,000'
              : isBn
              ? 'জমা: ৳ ১১,৫০০ / ৳ ২০,০০০'
              : 'Saved: ৳ 11,500 / ৳ 20,000'}
          </span>
          {deposited && (
            <span className="font-bold text-[#047857] dark:text-emerald-400 demo-pop-in">
              {isBn ? '+৳ ১,৫০০' : '+৳ 1,500'}
            </span>
          )}
        </div>
      </div>

      {/* Monthly Savings Bar Chart */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2 ${stepRing(
          step,
          1
        )}`}
      >
        <div className="text-[8px] font-bold text-slate-600 dark:text-slate-300 mb-1">
          {isBn ? 'মাসিক সঞ্চয় জমা' : 'Monthly Deposits'}
        </div>
        <MiniBarChart
          heightClass="h-12"
          bars={(() => {
            const labels = isBn
              ? getLoginDemoDateBundle().trendMonthsBn
              : getLoginDemoDateBundle().trendMonthsEn;
            return [
              { label: labels[0], pct: 48 },
              { label: labels[1], pct: 62 },
              { label: labels[2], pct: 74 },
              { label: labels[3], pct: deposited ? 92 : 68, accent: true },
            ];
          })()}
        />
      </div>

      {/* Rent & Utility Bills */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-[8.5px] lg:text-[9.5px] ${stepRing(
          step,
          2
        )}`}
      >
        <div className="px-2.5 py-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1 font-semibold">
            {rentPaid && <CheckCircle2 className="w-3 h-3 text-[#047857] dark:text-emerald-400" />}
            {isBn ? 'বাসা ভাড়া' : 'House Rent'}
          </span>
          <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
            {rentPaid ? (isBn ? 'পরিশোধিত · ৳ ৪,৫০০' : 'Paid · ৳ 4,500') : isBn ? '৳ ৪,৫০০' : '৳ 4,500'}
          </span>
        </div>
        <div className="px-2.5 py-1.5 flex items-center justify-between">
          <span>{isBn ? 'বিদ্যুৎ ও গ্যাস বিল' : 'Electricity & Gas'}</span>
          <span className="font-bold tabular-nums">{isBn ? '৳ ১,১০০' : '৳ 1,100'}</span>
        </div>
      </div>
    </DemoScreenShell>
  );
};

const ScreenPersonalLoans: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const repaid = step >= 1;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'ধার-দেনা হিসাব' : 'Loans & Debt'}
      icon={<HandCoins className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Lent vs Borrowed KPI Cards */}
      <div className={`grid grid-cols-2 gap-2 rounded-xl ${stepRing(step, 0)}`}>
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 p-2">
          <div className="text-[8px] font-semibold text-[#047857] dark:text-emerald-300">
            {isBn ? 'মোট পাওনা' : 'Total Lent'}
          </div>
          <div className="text-[14px] font-extrabold text-[#047857] dark:text-emerald-300 tabular-nums">
            {repaid ? (isBn ? '৳ ৪,০০০' : '৳ 4,000') : isBn ? '৳ ৫,০০০' : '৳ 5,000'}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 p-2">
          <div className="text-[8px] font-semibold text-amber-700 dark:text-amber-300">
            {isBn ? 'মোট দেনা' : 'Borrowed'}
          </div>
          <div className="text-[14px] font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
            {isBn ? '৳ ২,০০০' : '৳ 2,000'}
          </div>
        </div>
      </div>

      {/* Animated Ratio Bar */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5">
        <div className="flex justify-between text-[8px] font-semibold text-slate-500 dark:text-slate-400">
          <span>{isBn ? 'পাওনা বনাম দেনা অনুপাত' : 'Lent vs Borrowed Ratio'}</span>
          <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
            {repaid ? (isBn ? '৬৭% / ৩৩%' : '67% / 33%') : isBn ? '৭১% / ২৯%' : '71% / 29%'}
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-amber-400 overflow-hidden">
          <div
            className="h-full bg-[#047857] demo-bar-x transition-all duration-500"
            style={{ width: repaid ? '67%' : '71%' }}
          />
        </div>
      </div>

      {/* Person Ledger Card */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-[8.5px] lg:text-[9.5px] ${stepRing(
          step,
          1
        )}`}
      >
        <div className="px-2.5 py-2 flex justify-between items-center">
          <div>
            <div className="font-bold">{isBn ? 'মো: করিম (সহকর্মী)' : 'Karim (Coworker)'}</div>
            <div className="text-[8px] text-slate-500">
              {isBn
                ? `ফেরত · ${getLoginDemoDateBundle().upcomingDueDateWithWeekdayBn}`
                : `Due · ${getLoginDemoDateBundle().upcomingDueDateWithWeekdayEn}`}
            </div>
          </div>
          <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums">
            {repaid ? (isBn ? '৳ ২,০০০' : '৳ 2,000') : isBn ? '৳ ৩,০০০' : '৳ 3,000'}
          </span>
        </div>
        <div className={`px-2.5 py-1.5 flex justify-between items-center text-[8px] ${stepRing(step, 2)}`}>
          <span className="text-slate-600 dark:text-slate-300">
            {repaid ? (isBn ? 'আংশিক পরিশোধ যুক্ত (+৳ ১,০০০)' : 'Partial repaid (+৳ 1,000)') : isBn ? 'পূর্বের পরিশোধ' : 'Previous Paid'}
          </span>
          <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
            {repaid ? (isBn ? '৳ ৩,০০০' : '৳ 3,000') : isBn ? '৳ ২,০০০' : '৳ 2,000'}
          </span>
        </div>
      </div>
    </DemoScreenShell>
  );
};

const ScreenCalculators: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'সুবিধা ক্যালকুলেটর' : 'Calculators'}
    rightMeta={isBn ? 'ধারা ১০৮' : 'Sec. 108'}
    icon={<Calculator className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Mode Selector */}
    <div className={`grid grid-cols-3 gap-1 text-center text-[8px] font-bold rounded-lg p-0.5 ${stepRing(step, 0)}`}>
      <span className="rounded-md bg-[#047857] text-white py-1.5">{isBn ? 'ওটি রেট' : 'OT Rate'}</span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'ঈদ বোনাস' : 'Eid Bonus'}
      </span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'চূড়ান্ত' : 'Final Pay'}
      </span>
    </div>

    {/* Input Fields */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 text-[8.5px] ${stepRing(
        step,
        1
      )}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-slate-500 dark:text-slate-400">{isBn ? 'মূল বেতন (বেসিক)' : 'Basic Salary'}</span>
        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-extrabold tabular-nums">
          {isBn ? '৳ ৮,৫০০' : '৳ 8,500'}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-slate-500 dark:text-slate-400">{isBn ? 'মাসিক ওভারটাইম' : 'Monthly OT'}</span>
        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-extrabold tabular-nums">
          {isBn ? '৩৮ ঘণ্টা' : '38 hrs'}
        </span>
      </div>
    </div>

    {/* Computed Result Card */}
    <div
      className={`rounded-xl bg-gradient-to-br from-[#047857] to-[#0f766e] text-white p-2.5 space-y-1 flex-1 flex flex-col justify-center ${stepRing(
        step,
        2
      )}`}
    >
      <div className="text-[8px] text-emerald-100">
        {isBn ? 'শ্রম আইন ফর্মুলা: (মূল বেতন ÷ ২০৮) × ২' : 'Formula: (Basic ÷ 208) × 2'}
      </div>
      <div className="flex items-baseline justify-between">
        <span className="text-[9px] text-emerald-50">{isBn ? 'ঘণ্টা প্রতি রেট' : 'Hourly Rate'}</span>
        <span className="text-[16px] font-extrabold tabular-nums">
          {step >= 1 ? (isBn ? '৳ ৮১.৭৩' : '৳ 81.73') : '—'}
        </span>
      </div>
      <div className="pt-1 border-t border-white/15 flex items-center justify-between text-[9px] font-bold tabular-nums">
        <span>{isBn ? '৩৮ ঘণ্টার মোট ওটি' : '38h Total OT'}</span>
        <span>{step === 2 ? (isBn ? '৳ ৩,১০৬' : '৳ 3,106') : isBn ? 'হিসাব হচ্ছে…' : 'Calculating…'}</span>
      </div>
    </div>
  </DemoScreenShell>
);

const ScreenFactoryShift: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'কারখানা ও শিফট' : 'Factory & Shift'}
    rightMeta={isBn ? 'ডে শিফট' : 'Day Shift'}
    icon={<Building2 className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Shift Pattern Selector */}
    <div className={`grid grid-cols-3 gap-1 text-center text-[8px] font-bold rounded-lg p-0.5 ${stepRing(step, 0)}`}>
      <span className="rounded-md bg-[#047857] text-white py-1.5">{isBn ? 'ডে শিফট' : 'Day'}</span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'নাইট' : 'Night'}
      </span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'রোটেটিং' : 'Rotating'}
      </span>
    </div>

    {/* Bonus Punch Window */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center justify-between text-[8.5px] ${stepRing(
        step,
        1
      )}`}
    >
      <div>
        <div className="font-bold text-slate-800 dark:text-slate-100">
          {isBn ? 'বোনাস পাঞ্চ সময়সীমা' : 'Bonus Punch Window'}
        </div>
        <div className="text-[7.5px] text-slate-500">
          {isBn ? 'সকাল ০৮:০০ শিফট শুরু' : 'Shift starts 08:00 AM'}
        </div>
      </div>
      <span className="font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums">
        {isBn ? '০৭:৫৫ সকাল' : '07:55 AM'}
      </span>
    </div>

    {/* Factory Salary Growth Comparison Bar Chart */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex-1 flex flex-col justify-between ${stepRing(
        step,
        2
      )}`}
    >
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="font-bold text-slate-700 dark:text-slate-200">
          {isBn ? 'কারখানাভিত্তিক বেতন তুলনা' : 'Factory Pay Comparison'}
        </span>
        <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">
          {isBn ? '+৩১%' : '+31%'}
        </span>
      </div>
      <MiniBarChart
        heightClass="h-16"
        bars={[
          { label: isBn ? '২০২৩' : '2023', pct: 48 },
          { label: isBn ? '২০২৪' : '2024', pct: 64 },
          { label: isBn ? '২০২৫' : '2025', pct: 78 },
          { label: isBn ? 'বর্তমান' : 'Current', pct: 96, accent: true },
        ]}
      />
    </div>
  </DemoScreenShell>
);

const ScreenDocumentVault: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const uploaded = step >= 1;
  const dates = getLoginDemoDateBundle();
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'কাগজপত্র ভল্ট' : 'Document Vault'}
      rightMeta={uploaded ? (isBn ? '৩টি নথি' : '3 files') : isBn ? '২টি নথি' : '2 files'}
      icon={<FolderLock className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Upload CTA */}
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-dashed border-[#047857]/60 dark:border-emerald-600/60 p-2.5 flex items-center justify-center gap-1.5 text-[9px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
          step,
          0
        )}`}
      >
        <Upload className="w-3.5 h-3.5" />
        <span>{isBn ? '+ নতুন নথি বা PDF আপলোড করুন' : '+ Upload Document / PDF'}</span>
      </div>

      {/* Stored Documents */}
      <div className="space-y-1.5 flex-1">
        {uploaded && (
          <div
            className={`rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 px-2.5 py-2 flex items-center justify-between text-[8.5px] demo-pop-in ${stepRing(
              step,
              1
            )}`}
          >
            <div>
              <div className="font-bold text-[#047857] dark:text-emerald-400">
                {isBn ? dates.payslipFileBn : dates.payslipFileEn}
              </div>
              <div className="text-[7.5px] text-slate-500">{isBn ? 'পে-স্লিপ · এইমাত্র যুক্ত' : 'Payslip · Just added'}</div>
            </div>
            <Download className={`w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 ${step === 2 ? 'scale-110' : ''}`} />
          </div>
        )}
        <div
          className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between text-[8.5px] ${stepRing(
            step,
            2
          )}`}
        >
          <div>
            <div className="font-bold">{isBn ? 'অফিস আইডি কার্ড' : 'Factory ID Card'}</div>
            <div className="text-[7.5px] text-slate-500">{isBn ? 'পরিচয়পত্র · নিরাপদ' : 'ID · Protected'}</div>
          </div>
          <Download className="w-3.5 h-3.5 text-slate-400" />
        </div>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between text-[8.5px]">
          <div>
            <div className="font-bold">{isBn ? 'নিয়োগপত্র' : 'Appointment Letter'}</div>
            <div className="text-[7.5px] text-slate-500">{isBn ? 'চাকরি নথি · সংরক্ষিত' : 'Job Record · Saved'}</div>
          </div>
          <Download className="w-3.5 h-3.5 text-slate-400" />
        </div>
      </div>
    </DemoScreenShell>
  );
};

const ScreenAlarms: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const alarmOn = step >= 1;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'অ্যালার্ম ও রিমাইন্ডার' : 'Alarms & Alerts'}
      icon={<Bell className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Main Shift Alarm Card with Live Toggle */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 flex items-center justify-between gap-2 ${stepRing(
          step,
          0
        )}`}
      >
        <div>
          <div className="text-[18px] font-extrabold tabular-nums leading-none">
            {isBn ? '০৬:৩০ সকাল' : '06:30 AM'}
          </div>
          <div className="text-[8.5px] font-semibold text-slate-600 dark:text-slate-300 mt-1">
            {isBn ? 'ডে শিফট ডিউটি · শনি–বৃহস্পতি' : 'Day Shift · Sat–Thu'}
          </div>
        </div>
        {/* Animated Toggle */}
        <div
          className={`w-10 h-5.5 rounded-full p-0.5 transition-colors duration-300 flex items-center ${
            alarmOn ? 'bg-[#047857] justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
          } ${stepRing(step, 1)}`}
        >
          <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
        </div>
      </div>

      {/* Overtime Entry Evening Reminder */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center justify-between">
        <div>
          <div className="text-[13px] font-extrabold tabular-nums">{isBn ? '০৯:০০ রাত' : '09:00 PM'}</div>
          <div className="text-[8px] text-slate-500">{isBn ? 'প্রতিদিনের ওটি এন্ট্রি মনে করাবে' : 'Daily OT log reminder'}</div>
        </div>
        <span className="text-[8px] font-bold text-[#047857] dark:text-emerald-400">{isBn ? 'চালু' : 'ON'}</span>
      </div>

      {/* Payday Reminder */}
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 p-2.5 flex items-center justify-between text-[8.5px] ${stepRing(
          step,
          2
        )}`}
      >
        <div>
          <div className="font-bold text-[#047857] dark:text-emerald-300">
            {isBn ? 'বেতন দিবস রিমাইন্ডার' : 'Payday Reminder'}
          </div>
          <div className="text-[7.5px] text-slate-600 dark:text-slate-400">
            {isBn ? 'প্রতি মাসের ৭ তারিখ · সকাল ১০টা' : 'Every 7th of month · 10:00 AM'}
          </div>
        </div>
        <Bell className="w-4 h-4 text-[#047857] dark:text-emerald-400 shrink-0" />
      </div>
    </DemoScreenShell>
  );
};

const ScreenContacts: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'জরুরি যোগাযোগ' : 'Contacts'}
    rightMeta={isBn ? 'অফলাইনে চলে' : 'Offline'}
    icon={<PhoneCall className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Search Input */}
    <div
      className={`rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 flex items-center gap-1.5 text-[8.5px] text-slate-500 ${stepRing(
        step,
        0
      )}`}
    >
      <Search className="w-3 h-3 text-[#047857] dark:text-emerald-400 shrink-0" />
      <span className="truncate text-slate-800 dark:text-slate-200 font-medium">
        {isBn ? 'সুপারভাইজার' : 'Supervisor'}
      </span>
    </div>

    {/* Contact List */}
    <div className="space-y-1.5 flex-1">
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between ${stepRing(
          step,
          1
        )}`}
      >
        <div>
          <div className="text-[9.5px] font-bold">{isBn ? 'মো: রফিকুল ইসলাম' : 'Md. Rafiqul Islam'}</div>
          <div className="text-[8px] text-slate-500">{isBn ? 'লাইন সুপারভাইজার · ফ্লোর ৩' : 'Line Supervisor · Floor 3'}</div>
        </div>
        <span
          className={`w-7 h-7 rounded-full bg-[#047857] text-white flex items-center justify-center shrink-0 ${stepRing(
            step,
            2
          )}`}
        >
          <PhoneCall className="w-3.5 h-3.5" />
        </span>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between">
        <div>
          <div className="text-[9.5px] font-bold">{isBn ? 'ফ্যাক্টরি এইচআর অফিস' : 'Factory HR Office'}</div>
          <div className="text-[8px] text-slate-500">{isBn ? 'ছুটি ও বেতন ডেস্ক' : 'Leave & Payroll Desk'}</div>
        </div>
        <span className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-[#047857] dark:text-emerald-400 flex items-center justify-center shrink-0">
          <PhoneCall className="w-3.5 h-3.5" />
        </span>
      </div>

      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center justify-between text-[8.5px]">
        <div>
          <div className="font-bold text-[#047857] dark:text-emerald-300">
            {isBn ? 'শ্রমিক সহায়তা হেল্পলাইন' : 'Worker Helpline'}
          </div>
          <div className="text-[8px] text-slate-600 dark:text-slate-400 tabular-nums">
            {isBn ? 'সরকারি হটলাইন · ১৬৩৫৭' : 'Govt Hotline · 16357'}
          </div>
        </div>
        <span className="font-extrabold text-[#047857] dark:text-emerald-300 tabular-nums">
          {isBn ? '১৬৩৫৭' : '16357'}
        </span>
      </div>
    </div>
  </DemoScreenShell>
);

const ScreenVoiceSearch: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="home"
    title={isBn ? 'ভয়েস ও স্মার্ট সার্চ' : 'Voice & Search'}
    icon={<Mic className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Smart Search Bar */}
    <div
      className={`rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-1.5 flex items-center justify-between text-[8.5px] ${stepRing(
        step,
        2
      )}`}
    >
      <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium truncate">
        <Search className="w-3 h-3 text-[#047857] dark:text-emerald-400 shrink-0" />
        {step === 2
          ? isBn
            ? getLoginDemoDateBundle().searchDateSampleBn
            : getLoginDemoDateBundle().searchDateSampleEn
          : isBn
          ? 'তারিখ বা ফিচার খুঁজুন…'
          : 'Search date or screen…'}
      </span>
    </div>

    {/* Voice Capture Stage */}
    <div
      className={`rounded-xl bg-gradient-to-br from-[#047857] to-[#0f766e] text-white p-2.5 text-center space-y-1.5 ${stepRing(
        step,
        0
      )}`}
    >
      <div className="flex items-center justify-center gap-1 h-5">
        {[12, 18, 24, 16, 22, 14, 10].map((h, i) => (
          <span
            key={i}
            className="w-1 rounded-full bg-emerald-200 demo-voice-bar"
            style={{ height: `${h}px`, animationDelay: `${i * 90}ms` }}
          />
        ))}
      </div>
      <div className="text-[9.5px] font-bold">
        {isBn ? '“আজ ৩ ঘণ্টা ওভারটাইম করেছি”' : '“I worked 3 hours overtime today”'}
      </div>
    </div>

    {/* Auto-Parsed Entry Card */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 ${stepRing(
        step,
        1
      )}`}
    >
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="font-bold text-[#047857] dark:text-emerald-400">
          {isBn ? 'স্বয়ংক্রিয় তৈরি এন্ট্রি' : 'Auto-Parsed Entry'}
        </span>
        <CheckCircle2 className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400" />
      </div>
      <div className="flex items-center justify-between text-[9.5px] font-extrabold tabular-nums">
        <span>{isBn ? 'ওভারটাইম · ৩ ঘণ্টা' : 'Overtime · 3 hrs'}</span>
        <span className="text-[#047857] dark:text-emerald-400">{isBn ? '+ ৳ ৩৭৩' : '+ ৳ 373'}</span>
      </div>
    </div>
  </DemoScreenShell>
);

const ScreenPayslipCheck: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="home"
    title={isBn ? 'পে-স্লিপ যাচাই' : 'Payslip Check'}
    rightMeta={step >= 1 ? (isBn ? '১০০% মিলেছে' : '100% Match') : isBn ? 'তুলনা' : 'Compare'}
    icon={<FileCheck2 className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Line-by-line Comparison */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-[8.5px] lg:text-[9px] ${stepRing(
        step,
        0
      )}`}
    >
      <div className="px-2.5 py-1.5 flex justify-between font-bold text-slate-500 text-[8px]">
        <span>{isBn ? 'খাত' : 'Item'}</span>
        <span>{isBn ? 'অ্যাপ / পে-স্লিপ' : 'App / Payslip'}</span>
      </div>
      {[
        { k: isBn ? 'গ্রস বেতন' : 'Gross Pay', v: isBn ? '৳ ১৩,৫০০' : '৳ 13,500' },
        { k: isBn ? 'ওভারটাইম' : 'Overtime', v: isBn ? '৳ ৪,৭২০' : '৳ 4,720' },
        { k: isBn ? 'হাজিরা বোনাস' : 'Bonus', v: isBn ? '৳ ৭০০' : '৳ 700' },
      ].map((row, i) => (
        <div key={i} className="px-2.5 py-1.5 flex items-center justify-between">
          <span className="text-slate-600 dark:text-slate-300">{row.k}</span>
          <span className="flex items-center gap-1 font-bold tabular-nums">
            <span>{row.v}</span>
            {step >= 1 && <CheckCircle2 className="w-3 h-3 text-[#047857] dark:text-emerald-400 demo-pop-in" />}
          </span>
        </div>
      ))}
    </div>

    {/* Verdict Card */}
    <div
      className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 p-2.5 text-center ${stepRing(
        step,
        1
      )}`}
    >
      <div className="text-[9.5px] font-extrabold text-[#047857] dark:text-emerald-300">
        {isBn ? 'মোট প্রাপ্য ৳ ১৮,৯২০ — কোনো গরমিল নেই' : 'Total ৳ 18,920 — Zero Shortfall'}
      </div>
    </div>

    {/* Family Share Button */}
    <div
      className={`rounded-xl bg-[#047857] text-white py-2 px-3 flex items-center justify-center gap-1.5 text-[9px] font-bold ${stepRing(
        step,
        2
      )}`}
    >
      <Share2 className="w-3.5 h-3.5" />
      <span>{isBn ? 'পরিবারে মাসিক সারাংশ শেয়ার করুন' : 'Share Summary with Family'}</span>
    </div>
  </DemoScreenShell>
);

const ScreenWorkerProfile: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'শ্রমিক প্রোফাইল' : 'Worker Profile'}
    icon={<UserCheck className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Identity Header */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 flex items-center gap-2.5 ${stepRing(
        step,
        0
      )}`}
    >
      <div className="w-9 h-9 rounded-full bg-[#047857] text-white font-extrabold text-xs flex items-center justify-center shrink-0">
        {isBn ? 'আ' : 'A'}
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-extrabold truncate">{isBn ? 'আরিফুল ইসলাম' : 'Ariful Islam'}</div>
        <div className="text-[8px] text-slate-500 truncate">
          {isBn ? 'সিনিয়র অপারেটর · ২ বছর ৮ মাস' : 'Sr. Operator · 2y 8m'}
        </div>
      </div>
    </div>

    {/* Salary Structure */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-[8.5px] lg:text-[9.5px] ${stepRing(
        step,
        1
      )}`}
    >
      <div className="px-2.5 py-1.5 flex justify-between">
        <span className="text-slate-500">{isBn ? 'গ্রস বেতন' : 'Gross Salary'}</span>
        <span className="font-bold tabular-nums">{isBn ? '৳ ১৩,৫০০' : '৳ 13,500'}</span>
      </div>
      <div className="px-2.5 py-1.5 flex justify-between">
        <span className="text-slate-500">{isBn ? 'মূল বেতন (বেসিক)' : 'Basic Salary'}</span>
        <span className="font-bold tabular-nums">{isBn ? '৳ ৮,৫০০' : '৳ 8,500'}</span>
      </div>
      <div className="px-2.5 py-1.5 flex justify-between">
        <span className="text-slate-500">{isBn ? 'হাজিরা বোনাস' : 'Attendance Bonus'}</span>
        <span className="font-bold text-[#047857] dark:text-emerald-400 tabular-nums">{isBn ? '৳ ৭০০' : '৳ 700'}</span>
      </div>
    </div>

    {/* Save State */}
    <div
      className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center justify-center gap-1.5 text-[9px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
        step,
        2
      )}`}
    >
      <CheckCircle2 className="w-3.5 h-3.5" />
      <span>{step === 2 ? (isBn ? 'প্রোফাইল নিরাপদে সংরক্ষিত' : 'Profile Saved Securely') : isBn ? 'পরিবর্তন সেভ করুন' : 'Save Changes'}</span>
    </div>
  </DemoScreenShell>
);

const ScreenLabourLaw: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'শ্রম আইন সহায়তা' : 'Labour Law'}
    rightMeta={isBn ? 'বাংলাদেশ আইন' : 'BD Act'}
    icon={<Scale className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Topic Selector */}
    <div className={`grid grid-cols-3 gap-1 text-center text-[8px] font-bold rounded-lg p-0.5 ${stepRing(step, 0)}`}>
      <span className="rounded-md bg-[#047857] text-white py-1.5">{isBn ? 'ওভারটাইম' : 'Overtime'}</span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'ছুটি' : 'Leave'}
      </span>
      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 py-1.5 text-slate-600 dark:text-slate-300">
        {isBn ? 'মজুরি' : 'Wages'}
      </span>
    </div>

    {/* Worker Question */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 text-[9px] font-bold text-slate-800 dark:text-slate-100 ${stepRing(
        step,
        1
      )}`}
    >
      {isBn ? 'প্রশ্ন: ওভারটাইম ভাতার হার কীভাবে হিসাব করা হয়?' : 'Q: How is the legal overtime rate calculated?'}
    </div>

    {/* Legal Answer Card */}
    <div
      className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 p-2.5 space-y-1 flex-1 ${stepRing(
        step,
        2
      )}`}
    >
      <div className="text-[8.5px] font-extrabold text-[#047857] dark:text-emerald-300">
        {isBn ? 'ধারা ১০৮ · বাংলাদেশ শ্রম আইন' : 'Section 108 · BD Labour Act'}
      </div>
      <p className="text-[8.5px] leading-relaxed text-slate-700 dark:text-slate-200">
        {isBn
          ? 'দৈনিক ৮ ঘণ্টার অতিরিক্ত কাজের জন্য শ্রমিক মূল বেতনের দ্বিগুণ (২×) হারে ওভারটাইম ভাতা পাওয়ার অধিকারী।'
          : 'Work beyond 8 hours daily entitles a worker to double (2×) the basic hourly wage rate.'}
      </p>
    </div>
  </DemoScreenShell>
);

const ScreenAnnouncements: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'অ্যাডমিন নোটিশ' : 'Announcements'}
    rightMeta={isBn ? '২টি নতুন' : '2 New'}
    icon={<Megaphone className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 p-2.5 space-y-1 ${stepRing(
        step,
        0
      )}`}
    >
      <div className="flex items-center justify-between text-[8px]">
        <span className="font-extrabold text-[#047857] dark:text-emerald-400">
          {isBn ? 'জরুরি আপডেট' : 'Important Update'}
        </span>
        <span className="text-slate-400">{isBn ? 'আজ' : 'Today'}</span>
      </div>
      <div className="text-[9.5px] font-bold">
        {isBn ? 'সরকারি ছুটি ও ওটি হিসাব আপডেট' : 'Public Holiday & OT Rule Update'}
      </div>
      {step >= 1 && (
        <p className="text-[8px] text-slate-600 dark:text-slate-300 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800 demo-pop-in">
          {isBn
            ? 'সাপ্তাহিক ও সরকারি ছুটিতে কাজের ওভারটাইম এখন স্বয়ংক্রিয় দ্বিগুণ রেটে যুক্ত হবে।'
            : 'Holiday overtime entries now apply double-rate rules automatically.'}
        </p>
      )}
    </div>

    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-0.5 ${stepRing(
        step,
        2
      )}`}
    >
      <div className="flex items-center justify-between text-[8px] text-slate-500">
        <span>{isBn ? 'অ্যাপ টিপস' : 'App Guide'}</span>
        {step === 2 && <CheckCircle2 className="w-3 h-3 text-[#047857] dark:text-emerald-400" />}
      </div>
      <div className="text-[9px] font-bold">
        {isBn ? 'হাজিরা বোনাস নিয়ম সেট করার নির্দেশিকা' : 'Guide to monthly attendance bonus rules'}
      </div>
    </div>
  </DemoScreenShell>
);

const ScreenSupport: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => (
  <DemoScreenShell
    isBn={isBn}
    navTab="more"
    title={isBn ? 'সাপোর্ট টিকেট' : 'Support Desk'}
    icon={<Headphones className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
  >
    {/* Ticket Composer */}
    <div
      className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1 ${stepRing(
        step,
        0
      )}`}
    >
      <div className="flex items-center justify-between text-[8px]">
        <span className="font-bold text-slate-700 dark:text-slate-200">
          {isBn ? 'টিকেট #১০৪২ · ওটি রেট' : 'Ticket #1042 · OT Rate'}
        </span>
        <span className="font-bold text-[#047857] dark:text-emerald-400">
          {step >= 1 ? (isBn ? 'উত্তর এসেছে' : 'Replied') : isBn ? 'পাঠানো হচ্ছে' : 'Sending'}
        </span>
      </div>
      <div className="text-[8.5px] text-slate-600 dark:text-slate-300">
        {isBn ? 'নাইট শিফট অ্যালাউন্স কীভাবে যোগ করব?' : 'How do I include night shift allowance?'}
      </div>
    </div>

    {/* Reply Thread */}
    <div
      className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 p-2.5 space-y-1 flex-1 ${stepRing(
        step,
        2
      )}`}
    >
      <div className="text-[8px] font-extrabold text-[#047857] dark:text-emerald-300">
        {isBn ? 'শ্রমিক সাথী সাপোর্ট টিম' : 'Shromik Sathi Support'}
      </div>
      <p className="text-[8.5px] text-slate-700 dark:text-slate-200 leading-relaxed">
        {step >= 1
          ? isBn
            ? 'আরও → কারখানা ও শিফট অংশে গিয়ে নাইট শিফট ভাতা সেট করলেই মাসিক বেতনে যুক্ত হবে।'
            : 'Open More → Factory & Shift and enter your night allowance to include it automatically.'
          : isBn
          ? 'আপনার টিকেট জমা নেওয়া হয়েছে…'
          : 'Your support ticket has been received…'}
      </p>
    </div>
  </DemoScreenShell>
);

const ScreenSubscriptions: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const couponApplied = step >= 1;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'সাবস্ক্রিপশন প্ল্যান' : 'Subscriptions'}
      rightMeta={step === 2 ? (isBn ? 'প্রো চালু' : 'Pro Active') : isBn ? 'ফ্রি' : 'Free'}
      icon={<Crown className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />}
    >
      {/* Plan Comparison */}
      <div className={`grid grid-cols-2 gap-2 rounded-xl ${stepRing(step, 0)}`}>
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2">
          <div className="text-[8px] text-slate-500">{isBn ? 'ফ্রি প্ল্যান' : 'Free Plan'}</div>
          <div className="text-[13px] font-extrabold tabular-nums">{isBn ? '৳ ০' : '৳ 0'}</div>
          <div className="text-[7.5px] text-slate-500 mt-0.5">{isBn ? 'মূল হিসাব' : 'Core tools'}</div>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-[#047857] to-[#0f766e] text-white p-2">
          <div className="text-[8px] text-emerald-100">{isBn ? 'প্রো মাসিক' : 'Pro Monthly'}</div>
          <div className="text-[13px] font-extrabold tabular-nums">
            {couponApplied ? (isBn ? '৳ ৩৯' : '৳ 39') : isBn ? '৳ ৪৯' : '৳ 49'}
          </div>
          <div className="text-[7.5px] text-emerald-100 mt-0.5">{isBn ? 'সব সুবিধা আনলিমিটেড' : 'Full access'}</div>
        </div>
      </div>

      {/* Coupon Applied Row */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 flex items-center justify-between text-[8.5px] ${stepRing(
          step,
          1
        )}`}
      >
        <span className="font-mono font-bold text-slate-700 dark:text-slate-200">SAVE20</span>
        <span className="font-bold text-[#047857] dark:text-emerald-400">
          {couponApplied ? (isBn ? '২০% ছাড় প্রযোজ্য ✓' : '20% Applied ✓') : isBn ? 'কুপন দিন' : 'Apply Coupon'}
        </span>
      </div>

      {/* Payment Channels */}
      <div
        className={`rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-2 flex items-center justify-between text-[8.5px] font-bold text-[#047857] dark:text-emerald-300 ${stepRing(
          step,
          2
        )}`}
      >
        <span>{isBn ? 'বিকাশ / নগদ পেমেন্ট' : 'bKash / Nagad Pay'}</span>
        <span>{step === 2 ? (isBn ? 'সক্রিয় ✓' : 'Active ✓') : '→'}</span>
      </div>
    </DemoScreenShell>
  );
};

const ScreenOfflineSync: React.FC<{ isBn: boolean; step: number }> = ({ isBn, step }) => {
  const synced = step >= 1;
  return (
    <DemoScreenShell
      isBn={isBn}
      navTab="more"
      title={isBn ? 'অফলাইন সিঙ্ক ও শেয়ার' : 'Offline & Share'}
      rightMeta={synced ? (isBn ? 'সিঙ্ক সম্পন্ন' : 'Synced') : isBn ? 'অফলাইন' : 'Offline'}
      icon={
        synced ? (
          <CloudCheck className="w-3.5 h-3.5 text-[#047857] dark:text-emerald-400 shrink-0" />
        ) : (
          <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
        )
      }
    >
      {/* Offline / Sync Status Card */}
      <div
        className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-2 ${stepRing(
          step,
          0
        )}`}
      >
        <div className="flex items-center justify-between text-[8.5px] font-bold">
          <span>{synced ? (isBn ? 'ক্লাউড সিঙ্ক সম্পন্ন' : 'Cloud Sync Complete') : isBn ? 'অফলাইনে ৩টি এন্ট্রি সংরক্ষিত' : '3 Entries Saved Offline'}</span>
          <span className="text-[#047857] dark:text-emerald-400 tabular-nums">
            {synced ? (isBn ? '১০০%' : '100%') : isBn ? '৬০%' : '60%'}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              synced ? 'bg-[#047857] w-full' : 'bg-amber-500 w-3/5'
            }`}
          />
        </div>
        <div className={`text-[8px] text-slate-500 dark:text-slate-400 ${stepRing(step, 1)} rounded px-1 py-0.5`}>
          {synced
            ? isBn
              ? 'সব হাজিরা ও ওটি নিরাপদে ব্যাকআপ হয়েছে'
              : 'All attendance & OT safely backed up'
            : isBn
            ? 'নেটওয়ার্ক এলেই স্বয়ংক্রিয় আপলোড হবে'
            : 'Will upload automatically once online'}
        </div>
      </div>

      {/* Share & Install Actions */}
      <div
        className={`rounded-xl bg-[#047857] text-white py-2 px-3 flex items-center justify-center gap-1.5 text-[9px] font-bold ${stepRing(
          step,
          2
        )}`}
      >
        <Share2 className="w-3.5 h-3.5" />
        <span>
          {step === 2
            ? isBn
              ? 'সহকর্মীদের সাথে লিংক কপি হয়েছে ✓'
              : 'App Share Link Copied ✓'
            : isBn
            ? 'অ্যাপ ইনস্টল ও লিংক শেয়ার করুন'
            : 'Install & Share App Link'}
        </span>
      </div>
    </DemoScreenShell>
  );
};

export const DemoFeatureScreen: React.FC<{
  featureId: DemoFeatureId;
  isBn: boolean;
  step: number;
}> = ({ featureId, isBn, step }) => {
  switch (featureId) {
    case 'home':
      return <ScreenHome isBn={isBn} step={step} />;
    case 'salary':
      return <ScreenSalary isBn={isBn} step={step} />;
    case 'attendance':
      return <ScreenAttendance isBn={isBn} step={step} />;
    case 'overtime':
      return <ScreenOvertime isBn={isBn} step={step} />;
    case 'reports':
      return <ScreenReports isBn={isBn} step={step} />;
    case 'expenses':
      return <ScreenExpenses isBn={isBn} step={step} />;
    case 'savings-rent':
      return <ScreenSavingsRent isBn={isBn} step={step} />;
    case 'personal-loans':
      return <ScreenPersonalLoans isBn={isBn} step={step} />;
    case 'calculators':
      return <ScreenCalculators isBn={isBn} step={step} />;
    case 'factory-shift':
      return <ScreenFactoryShift isBn={isBn} step={step} />;
    case 'document-vault':
      return <ScreenDocumentVault isBn={isBn} step={step} />;
    case 'alarms':
      return <ScreenAlarms isBn={isBn} step={step} />;
    case 'contacts':
      return <ScreenContacts isBn={isBn} step={step} />;
    case 'voice-smart-search':
      return <ScreenVoiceSearch isBn={isBn} step={step} />;
    case 'payslip-check-share':
      return <ScreenPayslipCheck isBn={isBn} step={step} />;
    case 'worker-profile':
      return <ScreenWorkerProfile isBn={isBn} step={step} />;
    case 'labour-law':
      return <ScreenLabourLaw isBn={isBn} step={step} />;
    case 'announcements':
      return <ScreenAnnouncements isBn={isBn} step={step} />;
    case 'support':
      return <ScreenSupport isBn={isBn} step={step} />;
    case 'subscriptions':
      return <ScreenSubscriptions isBn={isBn} step={step} />;
    case 'offline-sync-share':
      return <ScreenOfflineSync isBn={isBn} step={step} />;
  }
};
