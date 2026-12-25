/**
 * Practical Guided Demo Tour definitions for জোনা (Xona).
 * Every tour points to REAL DOM elements inside Shromik Sathi (zero fake data, zero saves).
 * Safe for both browser and Node unit tests.
 */
import type { MoreSubView, NavTab } from '../types';

export interface XonaTourStep {
  id: string;
  /** CSS selectors checked in priority order until a visible real element is found. */
  selectors: string[];
  titleBn: string;
  titleEn: string;
  textBn: string;
  textEn: string;
  voiceBn: string;
  voiceEn: string;
  mockLabelBn: string;
  mockLabelEn: string;
}

export interface XonaTourDefinition {
  tabId: string;
  tab: NavTab;
  sub?: MoreSubView;
  titleBn: string;
  titleEn: string;
  steps: XonaTourStep[];
}

export interface XonaTourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface XonaTooltipPlacement {
  top: number;
  left: number;
  width: number;
  side: 'top' | 'bottom' | 'left' | 'right' | 'center';
  arrowX?: number;
  arrowY?: number;
}

export const XONA_TOUR_DEFINITIONS: Record<string, XonaTourDefinition> = {
  salary: {
    tabId: 'salary',
    tab: 'salary',
    titleBn: 'বেতন ডেমো ট্যুর',
    titleEn: 'Salary Demo Tour',
    steps: [
      {
        id: 'sal-hero',
        selectors: ['[data-testid="salary-hero-card"]', '[data-testid="salary-view"]'],
        titleBn: 'মাসিক বেতনের মূল হিসাব',
        titleEn: 'Monthly Salary Overview',
        textBn:
          'এখানে এই মাসের মোট প্রাপ্য, ইতিমধ্যে কত টাকা পেয়েছেন এবং কত বাকি আছে — এক নজরে দেখা যায়।',
        textEn:
          'Here you see your estimated payable, total received so far, and remaining due for the month.',
        voiceBn:
          'প্রথমে দেখুন মাসিক বেতনের মূল কার্ড। এখানে প্রাপ্য, প্রাপ্ত ও বাকি টাকা একসাথে দেখা যায়।',
        voiceEn: 'First, this is your monthly salary overview showing payable, received, and due.',
        mockLabelBn: 'মূল কার্ড · প্রাপ্য ও বাকি',
        mockLabelEn: 'Hero · Payable & Due',
      },
      {
        id: 'sal-breakdown',
        selectors: [
          '[data-testid="salary-breakdown-card"]',
          '[data-testid="saved-salary-statement-card"]',
          '[data-testid="salary-empty-breakdown"]',
        ],
        titleBn: 'বেতন বিশ্লেষণ ও ভাতা',
        titleEn: 'Salary Breakdown & Allowances',
        textBn:
          'মূল বেতন, বাড়ি ভাড়া, চিকিৎসা, যাতায়াত, খাদ্য ভাতা, ওভারটাইম ও কর্তন আলাদাভাবে এখানে দেখানো হয়।',
        textEn:
          'Basic salary, house rent, medical, transport, food allowances, overtime, and deductions appear here.',
        voiceBn:
          'এটি বেতন বিশ্লেষণ অংশ। মূল বেতন, সব ভাতা, ওভারটাইম ও কর্তনের আলাদা হিসাব এখানে পাবেন।',
        voiceEn: 'This section breaks down your basic pay, allowances, overtime, and deductions.',
        mockLabelBn: 'বিশ্লেষণ · ভাতা ও ওটি',
        mockLabelEn: 'Breakdown · Allowances',
      },
      {
        id: 'sal-received',
        selectors: ['[data-testid="add-received-payment-btn"]', '[data-testid="salary-received-card"]'],
        titleBn: 'পেয়েছি যোগ করুন',
        titleEn: 'Record Received Payment',
        textBn:
          'কারখানা থেকে টাকা হাতে বা বিকাশে পেলে এই বাটনে ট্যাপ করে পরিমাণ ও মাধ্যম লিখুন। ডেমোতে কিছু সেভ হবে না।',
        textEn:
          'Tap here when you receive salary in cash or mobile banking to log the exact amount. Nothing is saved in demo.',
        voiceBn:
          'বেতন হাতে বা বিকাশে পেলে এই বাটনে চাপ দিয়ে লিখে রাখবেন। এখন ডেমো চলছে, তাই কিছুই সেভ হবে না।',
        voiceEn: 'Tap here to log payments you receive. Demo mode never saves any data.',
        mockLabelBn: '+ পেয়েছি যোগ করুন',
        mockLabelEn: '+ Add Received',
      },
      {
        id: 'sal-payslip',
        selectors: [
          '[data-testid="salary-payslip-checker-card"]',
          '[data-testid="open-payslip-report-btn"]',
        ],
        titleBn: 'পেইস্লিপ মিলিয়ে দেখুন',
        titleEn: 'Compare Payslip',
        textBn:
          'অফিসের পেইস্লিপের সংখ্যার সাথে অ্যাপের হিসাব লাইন-বাই-লাইন মিলিয়ে কোনো গরমিল আছে কিনা সহজেই যাচাই করুন।',
        textEn:
          'Compare your factory payslip line by line with the app estimate to spot any mismatch quickly.',
        voiceBn:
          'পেইস্লিপ যাচাই কার্ডে আপনার কাগজের পেইস্লিপ মিলিয়ে দেখতে পারবেন কোথায় কম বা বেশি আছে।',
        voiceEn: 'Use the payslip checker to verify your factory payslip line by line.',
        mockLabelBn: 'পেইস্লিপ যাচাই',
        mockLabelEn: 'Payslip Check',
      },
      {
        id: 'sal-summary',
        selectors: [
          '[data-testid="salary-year-summary-card"]',
          '[data-testid="salary-increment-tracker-card"]',
          '[data-testid="salary-reports-card"]',
        ],
        titleBn: 'বার্ষিক সারাংশ ও ইনক্রিমেন্ট',
        titleEn: 'Yearly Summary & Increment',
        textBn:
          'সারা বছরে মোট কত আয় হলো, ইনক্রিমেন্ট ইতিহাস এবং রিপোর্ট ডাউনলোড — সব এই নিচের অংশে পাবেন।',
        textEn:
          'Track your yearly earnings, salary increment history, and downloadable reports in this lower section.',
        voiceBn:
          'শেষে নিচে পাবেন সারা বছরের বেতনের সারাংশ ও ইনক্রিমেন্ট হিসাব। বেতন ট্যুর এখানেই শেষ!',
        voiceEn: 'Finally, below you can review yearly earnings and increment history.',
        mockLabelBn: 'বার্ষিক হিসাব ও রিপোর্ট',
        mockLabelEn: 'Yearly & Reports',
      },
    ],
  },

  attendance: {
    tabId: 'attendance',
    tab: 'attendance',
    titleBn: 'হাজিরা ডেমো ট্যুর',
    titleEn: 'Attendance Demo Tour',
    steps: [
      {
        id: 'att-summary',
        selectors: ['[data-testid="attendance-summary-card"]', '[data-testid="attendance-v2-root"]'],
        titleBn: 'মাসিক হাজিরার সারাংশ',
        titleEn: 'Monthly Attendance Summary',
        textBn:
          'চলতি মাসে কতদিন উপস্থিত, অনুপস্থিত, ছুটি ও ওভারটাইম হয়েছে তা উপরেই দেখা যায়।',
        textEn: 'See your present days, absences, holidays, and overtime hours at the top.',
        voiceBn: 'হাজিরা পাতার উপরে দেখুন মোট উপস্থিত, অনুপস্থিত ও ছুটির হিসাব।',
        voiceEn: 'At the top of Attendance, check your monthly present, absent, and holiday counts.',
        mockLabelBn: 'সারাংশ · উপস্থিত ও ছুটি',
        mockLabelEn: 'Summary · Counts',
      },
      {
        id: 'att-calendar',
        selectors: ['[data-testid="attendance-calendar-card"]', '[data-testid="attendance-calendar-grid"]'],
        titleBn: 'তারিখ ও ক্যালেন্ডার বাছাই',
        titleEn: 'Pick Date from Calendar',
        textBn:
          'যেকোনো তারিখে ট্যাপ করে উপস্থিত, অনুপস্থিত বা ছুটি লিখতে পারবেন। শুক্রবার সাপ্তাহিক ছুটি, তবে প্রয়োজনে বদলানো যায়।',
        textEn:
          'Tap any date to mark present, absent, or leave. Friday is weekly off, yet editable when you work.',
        voiceBn:
          'ক্যালেন্ডারের যেকোনো তারিখে চাপ দিয়ে হাজিরা দিন। শুক্রবার সাধারণত সাপ্তাহিক ছুটি থাকে।',
        voiceEn: 'Tap any calendar date to record attendance. Friday defaults to weekly off.',
        mockLabelBn: 'ক্যালেন্ডার · তারিখ বাছাই',
        mockLabelEn: 'Calendar · Date Picker',
      },
      {
        id: 'att-mark-today',
        selectors: ['[data-testid="mark-today-attendance-btn"]', '[data-testid="attendance-day-sheet"]'],
        titleBn: 'আজকের হাজিরা দিন',
        titleEn: 'Mark Today Quickly',
        textBn:
          'এক ট্যাপেই আজকের উপস্থিতি, দেরি বা ছুটি সংরক্ষণ করতে এই বাটনটি ব্যবহার করুন।',
        textEn: 'Use this quick action button to record today’s attendance in one tap.',
        voiceBn: 'দ্রুত আজকের হাজিরা দিতে এই বাটনে ট্যাপ করবেন। ডেমোতে কোনো তথ্য বদলাবে না।',
        voiceEn: 'Tap this button to mark today quickly. Demo mode makes no changes.',
        mockLabelBn: 'আজকের হাজিরা বাটন',
        mockLabelEn: 'Mark Today Button',
      },
      {
        id: 'att-ot-tab',
        selectors: ['[data-testid="subtab-overtime-btn"]'],
        titleBn: 'ওভারটাইম সাব-ট্যাব',
        titleEn: 'Overtime Sub-tab',
        textBn:
          'হাজিরার পাশেই ওভারটাইম সাব-ট্যাবে গিয়ে ঘণ্টার হিসাব ও আনুমানিক ওটি আয় যোগ করতে পারবেন।',
        textEn: 'Switch to the Overtime sub-tab right next to Attendance to log OT hours.',
        voiceBn: 'এই সাব-ট্যাবে গেলে প্রতিদিনের ওভারটাইম ঘণ্টা ও টাকা হিসাব করতে পারবেন।',
        voiceEn: 'Switch to this sub-tab to track daily overtime hours and pay.',
        mockLabelBn: 'ওভারটাইম সাব-ট্যাব',
        mockLabelEn: 'Overtime Sub-tab',
      },
      {
        id: 'att-log',
        selectors: ['[data-testid="attendance-bonus-strip"]', '[data-testid="attendance-monthly-log-card"]'],
        titleBn: 'হাজিরা বোনাস ও মাসিক তালিকা',
        titleEn: 'Bonus & Monthly Log',
        textBn:
          'হাজিরা বোনাসের অবস্থা এবং পুরো মাসের সব রেকর্ড নিচের তালিকায় পরিষ্কারভাবে জমা থাকে।',
        textEn: 'Review your attendance bonus eligibility and complete monthly log below.',
        voiceBn: 'নিচে হাজিরা বোনাসের অবস্থা ও পুরো মাসের তালিকা পাবেন। হাজিরা ট্যুর শেষ!',
        voiceEn: 'Below you can check attendance bonus status and your full monthly log.',
        mockLabelBn: 'বোনাস ও মাসিক লগ',
        mockLabelEn: 'Bonus & Monthly Log',
      },
    ],
  },

  overtime: {
    tabId: 'overtime',
    tab: 'overtime',
    titleBn: 'ওভারটাইম ডেমো ট্যুর',
    titleEn: 'Overtime Demo Tour',
    steps: [
      {
        id: 'ot-hero',
        selectors: [
          '[data-testid="overtime-ticker-card"]',
          '[data-testid="daily-overtime-header-card"]',
          '[data-testid="overtime-subtab-panel"]',
        ],
        titleBn: 'মাসিক ওভারটাইম সারাংশ',
        titleEn: 'Monthly Overtime Totals',
        textBn: 'এই মাসে মোট কত ঘণ্টা ওভারটাইম এবং কত টাকা আয় হয়েছে তা এখানে সরাসরি দেখা যায়।',
        textEn: 'View total overtime hours and estimated earnings for the month right here.',
        voiceBn: 'এখানে চলতি মাসের মোট ওভারটাইম ঘণ্টা ও আনুমানিক আয় দেখা যায়।',
        voiceEn: 'Here you can see total overtime hours and estimated pay for the month.',
        mockLabelBn: 'মোট ঘণ্টা ও আয়',
        mockLabelEn: 'Total Hours & Pay',
      },
      {
        id: 'ot-form',
        selectors: ['[data-testid="overtime-entry-form"]', '[data-testid="ot-hours-input"]'],
        titleBn: 'ওভারটাইম ঘণ্টা যোগ করুন',
        titleEn: 'Add Overtime Hours',
        textBn: 'তারিখ ও ওভারটাইম ঘণ্টা লিখলে সাথে সাথে আনুমানিক টাকার হিসাব দেখাবে।',
        textEn: 'Select a date and enter hours to see the instant estimated payout.',
        voiceBn: 'তারিখ ও ঘণ্টা লিখলেই জোনা বা অ্যাপ সাথে সাথে আনুমানিক ওটি টাকা দেখিয়ে দেবে।',
        voiceEn: 'Enter the date and hours to preview your overtime payout immediately.',
        mockLabelBn: 'ঘণ্টা যোগ ফর্ম',
        mockLabelEn: 'OT Entry Form',
      },
      {
        id: 'ot-rate',
        selectors: [
          '[data-testid="overtime-readonly-rate-box"]',
          '[data-testid="toggle-ot-policy-btn"]',
          '[data-testid="ot-live-preview-amount"]',
        ],
        titleBn: 'ঘণ্টা প্রতি ওটি রেট',
        titleEn: 'Hourly OT Rate',
        textBn: 'এখানে মূল বেতন অনুযায়ী আপনার ওভারটাইম হার দেখায়; চাইলে প্রোফাইল থেকে কাস্টম রেট বসাতে পারবেন।',
        textEn: 'Shows your hourly rate from basic salary; customize it in Profile if needed.',
        voiceBn: 'এখানে প্রতি ঘণ্টা ওভারটাইম হার দেখানো হয়। প্রয়োজনে নিয়ম বদলাতে পারবেন।',
        voiceEn: 'This box displays your hourly overtime rate and calculation rule.',
        mockLabelBn: 'ঘণ্টা প্রতি রেট',
        mockLabelEn: 'Hourly OT Rate',
      },
      {
        id: 'ot-list',
        selectors: [
          '[data-testid="overtime-list-card"]',
          '[data-testid="monthly-overtime-list-card"]',
          '[data-testid="overtime-goal-card"]',
        ],
        titleBn: 'মাসিক তালিকা ও লক্ষ্য',
        titleEn: 'History List & Goal',
        textBn: 'আগের সব ওভারটাইম এন্ট্রি নিচে সাজানো থাকে — চাইলে এডিট বা মুছতে পারবেন।',
        textEn: 'All logged overtime entries appear below where you can review or edit them.',
        voiceBn: 'নিচে পুরো মাসের ওভারটাইম তালিকা আছে। ওভারটাইম ট্যুর এখানেই শেষ!',
        voiceEn: 'Below is your full overtime log. That completes the Overtime tour!',
        mockLabelBn: 'ওভারটাইম তালিকা',
        mockLabelEn: 'OT History List',
      },
    ],
  },

  dashboard: {
    tabId: 'dashboard',
    tab: 'dashboard',
    titleBn: 'হোম ডেমো ট্যুর',
    titleEn: 'Home Demo Tour',
    steps: [
      {
        id: 'home-hero',
        selectors: ['[data-testid="home-earned-salary-hero-card"]', '[data-testid="dashboard-view"]'],
        titleBn: 'চলতি মাসের অর্জিত বেতন',
        titleEn: 'Earned Salary So Far',
        textBn: 'আজ পর্যন্ত আপনি আনুমানিক কত টাকা বেতন ও ওভারটাইম অর্জন করেছেন তা হোমেই দেখা যায়।',
        textEn: 'Track how much salary and overtime you have earned so far this month right on Home.',
        voiceBn: 'হোম পাতার উপরে আপনার আজ পর্যন্ত অর্জিত বেতন ও ওভারটাইমের হিসাব থাকে।',
        voiceEn: 'Home highlights your earned salary and overtime up to today.',
        mockLabelBn: 'হোম · অর্জিত বেতন',
        mockLabelEn: 'Home · Earned Pay',
      },
      {
        id: 'home-today',
        selectors: ['[data-testid="home-today-earning-card"]'],
        titleBn: 'আজকের আয় ও অবস্থা',
        titleEn: 'Today’s Status & Pay',
        textBn: 'আজকের তারিখ, উপস্থিতি ও আনুমানিক আয় এখান থেকেই দ্রুত দেখতে বা আপডেট করতে পারবেন।',
        textEn: 'Check today’s date, attendance status, and estimated earnings from this card.',
        voiceBn: 'এই কার্ডে আজকের তারিখ, হাজিরা অবস্থা এবং আজকের আয় একসাথে দেখা যায়।',
        voiceEn: 'Check or update today’s attendance and daily earning here.',
        mockLabelBn: 'আজকের হিসাব কার্ড',
        mockLabelEn: 'Today’s Card',
      },
      {
        id: 'home-quick',
        selectors: ['[data-testid="home-quick-actions"]'],
        titleBn: 'দ্রুত কাজের শর্টকাট',
        titleEn: 'Quick Action Shortcuts',
        textBn: 'বেতন, ওভারটাইম, খরচ বা ভয়েস এন্ট্রিতে এক ট্যাপেই যেতে এই বাটনগুলো ব্যবহার করুন।',
        textEn: 'Jump directly to Salary, Overtime, Expense, or Voice entry in one tap.',
        voiceBn: 'এই শর্টকাট বাটনগুলো দিয়ে বেতন, ওভারটাইম ও খরচে দ্রুত যাওয়া যায়।',
        voiceEn: 'Use these shortcuts to jump straight into key daily tasks.',
        mockLabelBn: 'দ্রুত শর্টকাট',
        mockLabelEn: 'Quick Actions',
      },
      {
        id: 'home-calendar',
        selectors: ['[data-testid="home-calendar-card"]'],
        titleBn: 'মাসিক ক্যালেন্ডার ওভারভিউ',
        titleEn: 'Monthly Calendar',
        textBn: 'পুরো মাসের হাজিরা, ছুটি ও গুরুত্বপূর্ণ দিনের রঙিন ছবি এখানে দেখতে পাবেন।',
        textEn: 'See a color-coded overview of your month’s attendance and holidays.',
        voiceBn: 'নিচে মাসিক ক্যালেন্ডারে পুরো মাসের অবস্থা এক নজরে দেখা যায়। হোম ট্যুর শেষ!',
        voiceEn: 'The calendar summarizes your month at a glance. Home tour complete!',
        mockLabelBn: 'মাসিক ক্যালেন্ডার',
        mockLabelEn: 'Monthly Calendar',
      },
    ],
  },

  expenses: {
    tabId: 'expenses',
    tab: 'expenses',
    titleBn: 'হিসাব ও খরচ ডেমো ট্যুর',
    titleEn: 'Expenses Demo Tour',
    steps: [
      {
        id: 'exp-subtabs',
        selectors: ['[data-testid="expenses-subtab-expenses"]', '[data-testid="expenses-view-root"]'],
        titleBn: 'খরচ ও ধার-দেনা বিভাগ',
        titleEn: 'Expenses & Loans Switch',
        textBn: 'এখান থেকে দৈনিক খরচ এবং ব্যক্তিগত ধার-দেনার হিসাবের মধ্যে সহজেই বদলানো যায়।',
        textEn: 'Switch between daily Expenses and Personal Loans right from the top.',
        voiceBn: 'উপরে দুইটি বিভাগ আছে — দৈনিক খরচ এবং ধার-দেনার হিসাব।',
        voiceEn: 'Switch between daily expenses and personal loans at the top.',
        mockLabelBn: 'খরচ | ধার-দেনা',
        mockLabelEn: 'Expenses | Loans',
      },
      {
        id: 'exp-hero',
        selectors: ['[data-testid="expenses-hero-card"]', '[data-testid="edit-budget-trigger-btn"]'],
        titleBn: 'মাসিক খরচ ও বাজেট',
        titleEn: 'Monthly Spent & Budget',
        textBn: 'এই মাসে কত খরচ হয়েছে, বাজেট কত সেট করা আছে এবং কত বাকি — এখানে সরাসরি দেখায়।',
        textEn: 'See monthly spending, your budget limit, and remaining balance here.',
        voiceBn: 'এখানে চলতি মাসের মোট খরচ এবং বাজেটের সাথে তুলনা দেখা যায়।',
        voiceEn: 'This card compares your spending against your monthly budget.',
        mockLabelBn: 'বাজেট ও মোট খরচ',
        mockLabelEn: 'Budget & Total',
      },
      {
        id: 'exp-add',
        selectors: ['[data-testid="open-add-expense-btn"]', '[data-testid="expense-entry-list-card"]'],
        titleBn: 'নতুন খরচ যোগ করুন',
        titleEn: 'Add New Expense',
        textBn: 'বাজার, ভাড়া, ওষুধ বা যাতায়াতের খরচ এই বাটনে চাপ দিয়ে যোগ করুন। ডেমোতে কিছু সেভ হবে না।',
        textEn: 'Tap here to add food, rent, medical, or transport costs. Nothing saves in demo.',
        voiceBn: 'নতুন খরচ লিখতে এই বাটনে ট্যাপ করুন। ডেমোতে কোনো খরচ সেভ হবে না।',
        voiceEn: 'Tap here to log a new expense. Demo mode never modifies your data.',
        mockLabelBn: '+ খরচ যোগ করুন',
        mockLabelEn: '+ Add Expense',
      },
      {
        id: 'exp-bazar',
        selectors: ['[data-testid="bazar-checklist-card"]', '[data-testid="category-breakdown-card"]'],
        titleBn: 'বাজার তালিকা ও খাতভিত্তিক হিসাব',
        titleEn: 'Bazar List & Categories',
        textBn: 'বাজারের তালিকা সাজিয়ে রাখুন এবং কোন খাতে কত খরচ হলো তা রঙিন চিত্রে দেখুন।',
        textEn: 'Keep a shopping checklist and see spending broken down by category.',
        voiceBn: 'এখানে বাজারের তালিকা এবং কোন খাতে বেশি খরচ হচ্ছে তার চিত্র পাবেন। হিসাব ট্যুর শেষ!',
        voiceEn: 'Manage your bazar list and inspect category totals below.',
        mockLabelBn: 'বাজার ও খাতভিত্তিক',
        mockLabelEn: 'Bazar & Categories',
      },
    ],
  },

  more: {
    tabId: 'more',
    tab: 'more',
    sub: 'menu',
    titleBn: 'আরও মেনু ডেমো ট্যুর',
    titleEn: 'More Menu Demo Tour',
    steps: [
      {
        id: 'more-menu',
        selectors: ['[data-testid="more-unified-menu"]', '[data-testid="more-desktop-workspace"]'],
        titleBn: 'সব অতিরিক্ত টুল এক জায়গায়',
        titleEn: 'All Extra Tools',
        textBn:
          'ক্যালকুলেটর, শ্রম আইন, ডকুমেন্ট ভল্ট, রিপোর্ট, অ্যালার্ম, কারখানার তথ্য, সাপোর্ট ও প্রোফাইল এখানে পাবেন।',
        textEn:
          'Access Calculators, Labor Law, Document Vault, Reports, Alarms, Support, and Profile here.',
        voiceBn: 'আরও পাতায় পাবেন ক্যালকুলেটর, ডকুমেন্ট ভল্ট, রিপোর্ট, অ্যালার্ম, সাপোর্ট ও প্রোফাইল।',
        voiceEn: 'More gathers Calculators, Vault, Reports, Alarms, Support, and Profile.',
        mockLabelBn: 'টুল মেনু গ্রিড',
        mockLabelEn: 'Tools Menu Grid',
      },
      {
        id: 'more-theme',
        selectors: ['[data-testid="more-menu-theme-toggle-btn"]', '[data-testid="more-menu-lang-toggle-btn"]'],
        titleBn: 'ভাষা ও ডার্ক মোড',
        titleEn: 'Language & Dark Mode',
        textBn: 'আপনার পছন্দমতো বাংলা/English ভাষা এবং হালকা/ডার্ক মোড এখান থেকেই বদলানো যায়।',
        textEn: 'Switch between BN/EN language and Light/Dark theme whenever you like.',
        voiceBn: 'এখান থেকে বাংলা ও ইংরেজি ভাষা এবং ডার্ক মোড চালু বা বন্ধ করতে পারবেন। আরও ট্যুর শেষ!',
        voiceEn: 'Switch language and light or dark mode right from here.',
        mockLabelBn: 'ভাষা ও থিম',
        mockLabelEn: 'Language & Theme',
      },
    ],
  },
};

// Map More sub-views to lightweight real tours anchored on subview container/backbar
const SUBVIEW_TOUR_META: Record<
  string,
  { tab: NavTab; sub: MoreSubView; titleBn: string; titleEn: string; textBn: string; textEn: string }
> = {
  personal_loans: {
    tab: 'expenses',
    sub: 'personal_loans',
    titleBn: 'ধার-দেনা',
    titleEn: 'Personal Loans',
    textBn: 'কার কাছ থেকে ধার নিয়েছেন বা কাকে দিয়েছেন এবং কত বাকি আছে — সব এখানে নিরাপদে জমা থাকে।',
    textEn: 'Track money you borrowed or lent with partial repayments and due reminders.',
  },
  calculator: {
    tab: 'more',
    sub: 'calculator',
    titleBn: 'ক্যালকুলেটর ও শ্রম আইন',
    titleEn: 'Calculators & Law',
    textBn: 'ওভারটাইম, বোনাস, ছুটি নগদায়ন ও বাংলাদেশ শ্রম আইনের সহজ হিসাব এখানে পাবেন।',
    textEn: 'Compute overtime, bonus, leave encashment, and read simplified Bangladesh Labor Law notes.',
  },
  documents: {
    tab: 'more',
    sub: 'documents',
    titleBn: 'ডকুমেন্ট ভল্ট',
    titleEn: 'Document Vault',
    textBn: 'এনআইডি, আইডি কার্ড, পেইস্লিপ ও প্রয়োজনীয় কাগজপত্র গোপনীয়ভাবে সংরক্ষণ করুন।',
    textEn: 'Privately store NID, ID cards, payslips, and work documents.',
  },
  reports: {
    tab: 'more',
    sub: 'reports',
    titleBn: 'রিপোর্ট ও বিশ্লেষণ',
    titleEn: 'Reports & Analytics',
    textBn: 'মাসিক ও বাৎসরিক হাজিরা, ওভারটাইম, বেতন ও খরচের রিপোর্ট ও চার্ট এখানে দেখুন।',
    textEn: 'Explore monthly and yearly charts covering attendance, OT, salary, and expenses.',
  },
  subscriptions: {
    tab: 'more',
    sub: 'subscriptions',
    titleBn: 'সাবস্ক্রিপশন ও প্ল্যান',
    titleEn: 'Subscription & Plans',
    textBn: 'আপনার প্ল্যানের অবস্থা, মেয়াদ, পেমেন্ট ইতিহাস ও রসিদ এখানে পাবেন।',
    textEn: 'Check plan status, expiry date, payment history, and download receipts.',
  },
  contacts: {
    tab: 'more',
    sub: 'contacts',
    titleBn: 'কন্টাক্ট বুক',
    titleEn: 'Contact Book',
    textBn: 'জরুরি নম্বর, সহকর্মী ও সুপারভাইজারের নম্বর সহজেই জমা রাখুন।',
    textEn: 'Save emergency numbers, coworkers, and supervisor contacts.',
  },
  factory: {
    tab: 'more',
    sub: 'factory',
    titleBn: 'কারখানার তথ্য',
    titleEn: 'Factory Info',
    textBn: 'কারখানার নাম, বিভাগ, পদবি, যোগদানের তারিখ ও চাকরির মেয়াদ এখানে সাজানো থাকে।',
    textEn: 'Keep factory details, department, designation, joining date, and tenure updated.',
  },
  alarm: {
    tab: 'more',
    sub: 'alarm',
    titleBn: 'অ্যালার্ম ও রিমাইন্ডার',
    titleEn: 'Alarms & Reminders',
    textBn: 'ডিউটি অ্যালার্ম, বাসা ভাড়া বা ওষুধের রিমাইন্ডার এখান থেকে সেট করুন।',
    textEn: 'Set duty alarms, bill reminders, and personal notes.',
  },
  support: {
    tab: 'more',
    sub: 'support',
    titleBn: 'সাপোর্ট ও হেল্পলাইন',
    titleEn: 'Support & Helpline',
    textBn: 'শ্রমিক হেল্পলাইন ১৬৩৫৭, জরুরি ৯৯৯ এবং অ্যাডমিনকে সরাসরি বার্তা পাঠানোর ব্যবস্থা এখানে আছে।',
    textEn: 'Access helpline 16357, emergency 999, and send messages directly to support.',
  },
  profile: {
    tab: 'more',
    sub: 'profile',
    titleBn: 'প্রোফাইল ও সেটিংস',
    titleEn: 'Profile & Settings',
    textBn: 'মূল বেতন, ভাতা, ভাষা, ডার্ক মোড এবং "জোনা দেখান" সুইচ এখান থেকে নিয়ন্ত্রণ করা যায়।',
    textEn: 'Manage basic salary, allowances, language, dark mode, and the Show Xona toggle.',
  },
};

/** Resolves a guided demo tour definition for any app tab or More sub-view. */
export function resolveXonaDemoTour(tabId?: string | null): XonaTourDefinition {
  const key = String(tabId || 'dashboard').trim().toLowerCase();
  if (XONA_TOUR_DEFINITIONS[key]) return XONA_TOUR_DEFINITIONS[key];

  const subMeta = SUBVIEW_TOUR_META[key];
  if (subMeta) {
    return {
      tabId: key,
      tab: subMeta.tab,
      sub: subMeta.sub,
      titleBn: `${subMeta.titleBn} ডেমো`,
      titleEn: `${subMeta.titleEn} Demo`,
      steps: [
        {
          id: `${key}-overview`,
          selectors: [
            '[data-testid="expenses-loans-subtab-panel"]',
            '[data-testid="more-subview-backbar"]',
            'main',
          ],
          titleBn: subMeta.titleBn,
          titleEn: subMeta.titleEn,
          textBn: subMeta.textBn,
          textEn: subMeta.textEn,
          voiceBn: `${subMeta.titleBn} পাতায় স্বাগতম। ${subMeta.textBn}`,
          voiceEn: `Welcome to ${subMeta.titleEn}. ${subMeta.textEn}`,
          mockLabelBn: subMeta.titleBn,
          mockLabelEn: subMeta.titleEn,
        },
        {
          id: `${key}-back`,
          selectors: ['[data-testid="more-back-to-menu-btn"]', '[data-testid="mobile-bottom-nav"]', 'nav'],
          titleBn: 'সহজেই ফিরে যান',
          titleEn: 'Easy Navigation Back',
          textBn: 'কাজ শেষে উপরের ফিরুন বাটন অথবা নিচের মেনু থেকে অন্য যেকোনো ট্যাবে যেতে পারবেন।',
          textEn: 'Return anytime using the back button above or the navigation menu.',
          voiceBn: 'কাজ শেষে সহজেই উপরের বা নিচের মেনু দিয়ে আগের পাতায় ফিরতে পারবেন।',
          voiceEn: 'You can return anytime using the back button or bottom navigation.',
          mockLabelBn: 'ফিরুন / মেনু',
          mockLabelEn: 'Back / Menu',
        },
      ],
    };
  }

  return XONA_TOUR_DEFINITIONS.dashboard;
}

/**
 * Pure geometry helper that places the tour tooltip card so:
 * - On mobile (375px), it fits inside viewport margins and NEVER overlaps the bottom nav + minimized bar.
 * - On desktop (>=900px), it prefers placing the tooltip to the side (right/left) when room exists.
 */
export function computeSpotlightPlacement(params: {
  target: XonaTourRect | null;
  viewportWidth: number;
  viewportHeight: number;
  isMobile: boolean;
  bottomReservedPx?: number;
  tooltipHeight?: number;
}): XonaTooltipPlacement {
  const { target, viewportWidth, viewportHeight, isMobile } = params;
  const margin = isMobile ? 12 : 20;
  const bottomReserved = params.bottomReservedPx ?? (isMobile ? 148 : 88);
  const estHeight = params.tooltipHeight ?? 190;
  const maxCardW = isMobile ? Math.min(350, viewportWidth - margin * 2) : 340;
  const safeMaxBottom = Math.max(margin + estHeight, viewportHeight - bottomReserved);

  if (!target) {
    return {
      top: Math.max(margin, Math.round((safeMaxBottom - estHeight) / 2)),
      left: Math.max(margin, Math.round((viewportWidth - maxCardW) / 2)),
      width: maxCardW,
      side: 'center',
    };
  }

  const targetRight = target.left + target.width;
  const targetBottom = target.top + target.height;
  const targetCenterX = target.left + target.width / 2;
  const targetCenterY = target.top + target.height / 2;

  // Prefer side tooltip on wider desktop screens when enough horizontal space exists
  if (!isMobile && viewportWidth >= 900) {
    const rightSpace = viewportWidth - targetRight - margin;
    const leftSpace = target.left - margin;
    if (rightSpace >= maxCardW + 20) {
      const top = Math.max(
        margin,
        Math.min(safeMaxBottom - estHeight, Math.round(targetCenterY - estHeight / 2))
      );
      return {
        top,
        left: Math.round(targetRight + 18),
        width: maxCardW,
        side: 'right',
        arrowY: Math.max(24, Math.min(estHeight - 24, Math.round(targetCenterY - top))),
      };
    }
    if (leftSpace >= maxCardW + 20) {
      const top = Math.max(
        margin,
        Math.min(safeMaxBottom - estHeight, Math.round(targetCenterY - estHeight / 2))
      );
      return {
        top,
        left: Math.round(target.left - maxCardW - 18),
        width: maxCardW,
        side: 'left',
        arrowY: Math.max(24, Math.min(estHeight - 24, Math.round(targetCenterY - top))),
      };
    }
  }

  // Mobile / stacked fallback: place BELOW or ABOVE target, never overlapping bottom nav
  const clampedLeft = Math.max(
    margin,
    Math.min(viewportWidth - maxCardW - margin, Math.round(targetCenterX - maxCardW / 2))
  );
  const arrowX = Math.max(24, Math.min(maxCardW - 24, Math.round(targetCenterX - clampedLeft)));

  const spaceBelow = safeMaxBottom - targetBottom - 16;
  if (spaceBelow >= estHeight) {
    return {
      top: Math.round(targetBottom + 14),
      left: clampedLeft,
      width: maxCardW,
      side: 'bottom',
      arrowX,
    };
  }

  const spaceAbove = target.top - margin - 16;
  if (spaceAbove >= estHeight) {
    return {
      top: Math.max(margin, Math.round(target.top - estHeight - 14)),
      left: clampedLeft,
      width: maxCardW,
      side: 'top',
      arrowX,
    };
  }

  // Very tall element on small screen: anchor neatly near top safe area or above bottom bar
  const preferTop = target.top > viewportHeight * 0.35;
  return {
    top: preferTop ? margin : Math.max(margin, safeMaxBottom - estHeight),
    left: clampedLeft,
    width: maxCardW,
    side: preferTop ? 'top' : 'bottom',
    arrowX,
  };
}
