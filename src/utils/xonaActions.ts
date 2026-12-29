import type {
  AlarmItem,
  AttendanceRecord,
  AttendanceStatus,
  ExpenseCategory,
  ExpenseRecord,
  Language,
  MoreSubView,
  NavTab,
  OvertimeRecord,
  PaymentMethod,
  PersonalLoan,
  PersonalLoanDirection,
  ReminderItem,
  SalaryPayment,
  SalaryRecord,
  WeeklyHolidayDay,
  WorkerProfile,
  WorkShiftPattern,
} from '../types';
import {
  calculateOvertimeEstimate,
  computeMonthlySalarySummary,
  formatBDT,
  getEffectiveHourlyOtRate,
  getLoanDirection,
  getLoanOriginalAmount,
  getLoanPersonName,
  isFutureDate,
  isOtherIncomePayment,
  roundCurrency,
  shiftDateISO,
  summarizeAllPersonalLoans,
  summarizeAttendanceForMonth,
  summarizeMonthlyPayments,
  summarizeOvertimeRecords,
  toBengaliDigits,
  toEnglishDigits,
} from './calculations';
import { formatDateWithWeekday, getWeekdayName } from './i18n';
import {
  encodeCalendarReminderNotes,
  parseCalendarReminderMeta,
} from './calendarReminders';
import {
  buildPanelLiveFactsSummary,
  buildSubscriptionLivePriceReply,
  isXonaGeneralKnowledgeQuestion,
  isXonaGuideQuestion,
  isXonaSmallTalkOrGreeting,
  normalizeBanglishForIntent,
  resolveActiveXonaGuide,
  type XonaConversationTurn,
  type XonaPanelContext,
  type XonaRichBlock,
} from './xonaGuide';
import {
  formatXonaProfileValue,
  getXonaProfileFieldLabel,
  type XonaProfileEditableField,
} from './xonaProfileLiveFill';

export type XonaActionKind =
  | 'overtime'
  | 'attendance'
  | 'expense'
  | 'income'
  | 'loan'
  | 'reminder'
  | 'alarm'
  | 'note'
  | 'profile';

export type XonaActionOperation = 'create' | 'update' | 'delete';

export type XonaNavHint = 'calculators' | 'law' | 'alarm' | 'reminders' | 'contacts' | 'factory';

export interface XonaNavigateTarget {
  tab: NavTab;
  sub?: MoreSubView;
  dateISO?: string;
  subTabHint?: XonaNavHint;
  labelBn: string;
  labelEn: string;
  ctaLabelBn?: string;
  ctaLabelEn?: string;
  highlightRecordId?: string;
}

export interface XonaDataSnapshot {
  todayISO: string;
  currentMonthISO: string;
  selectedMonth: string;
  profile: WorkerProfile;
  overtime: OvertimeRecord[];
  salaryRecords: SalaryRecord[];
  payments: SalaryPayment[];
  attendance: AttendanceRecord[];
  expenses: ExpenseRecord[];
  loans: PersonalLoan[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
}

export interface XonaBazarItem {
  label: string;
  amount: number;
}

export interface XonaActionProposal {
  id: string;
  operation: XonaActionOperation;
  kind: XonaActionKind;
  date: string; // YYYY-MM-DD
  existingId?: string;
  // Kind-specific payload fields
  hours?: number; // overtime
  hourlyRate?: number;
  estimatedEarnings?: number;
  attendanceStatus?: AttendanceStatus; // attendance
  fridayChoiceNeeded?: boolean;
  amount?: number; // expense / income / loan (exact paisa)
  expenseCategory?: ExpenseCategory;
  items?: XonaBazarItem[]; // itemized bazar/grocery rows
  paymentMethod?: PaymentMethod;
  isOtherIncome?: boolean;
  incomeSource?: string;
  loanDirection?: PersonalLoanDirection;
  personName?: string;
  alarmTime?: string; // HH:mm
  title?: string; // reminder / alarm / note / description
  notes?: string;
  calendarEventKind?: 'birthday' | 'event' | 'task' | 'note';
  repeatYearly?: boolean;
  // Profile live-edit payload
  profileUpdates?: Partial<WorkerProfile>;
  profileFocusField?: XonaProfileEditableField;
  // Confirmation metadata
  duplicateWarningBn?: string;
  duplicateWarningEn?: string;
  oldValueSummaryBn?: string;
  oldValueSummaryEn?: string;
  // Future-date restriction & explicit planned opt-in (for overtime & attendance)
  isFutureRestricted?: boolean;
  plannedFutureConfirmed?: boolean;
  futureWarningBn?: string;
  futureWarningEn?: string;
  rawTranscript: string;
  // Exact snapshot for undo / update restoration
  previousRecord?: unknown;
}

export interface XonaClarificationPrompt {
  questionBn: string;
  questionEn: string;
  pendingKind?: XonaActionKind;
  pendingDate?: string;
  pendingCategory?: ExpenseCategory;
  pendingPerson?: string;
  pendingDirection?: PersonalLoanDirection;
  pendingAmount?: number;
  pendingAlarmHour?: number;
  pendingProfileField?: XonaProfileEditableField;
  quickRepliesBn?: string[];
  quickRepliesEn?: string[];
}

export type XonaIntentResult =
  | { type: 'action'; proposal: XonaActionProposal }
  | {
      type: 'query';
      replyBn: string;
      replyEn: string;
      hasData: boolean;
      navigate?: XonaNavigateTarget;
      richBlocks?: XonaRichBlock[];
    }
  | { type: 'navigate'; target: XonaNavigateTarget; replyBn: string; replyEn: string }
  | {
      type: 'protected_guide';
      replyBn: string;
      replyEn: string;
      navigate: XonaNavigateTarget;
    }
  | { type: 'clarify'; clarification: XonaClarificationPrompt }
  | { type: 'none' };

export const XONA_NOTE_MARKER = '[নোট]';

const BN_MONTH_SHORT: Record<string, string> = {
  '01': 'জানুয়ারি',
  '02': 'ফেব্রুয়ারি',
  '03': 'মার্চ',
  '04': 'এপ্রিল',
  '05': 'মে',
  '06': 'জুন',
  '07': 'জুলাই',
  '08': 'আগস্ট',
  '09': 'সেপ্টেম্বর',
  '10': 'অক্টোবর',
  '11': 'নভেম্বর',
  '12': 'ডিসেম্বর',
};

const EN_MONTH_SHORT: Record<string, string> = {
  '01': 'January',
  '02': 'February',
  '03': 'March',
  '04': 'April',
  '05': 'May',
  '06': 'June',
  '07': 'July',
  '08': 'August',
  '09': 'September',
  '10': 'October',
  '11': 'November',
  '12': 'December',
};

const MONTH_NAME_TO_NUM: Array<[RegExp, string]> = [
  [/জানুয়ারি|জানুয়ারি|january|\bjan\b/, '01'],
  [/ফেব্রুয়ারি|ফেব্রুয়ারি|february|\bfeb\b/, '02'],
  [/মার্চ|march|\bmar\b/, '03'],
  [/এপ্রিল|april|\bapr\b/, '04'],
  [/মে\b|may/, '05'],
  [/জুন|june|\bjun\b/, '06'],
  [/জুলাই|july|\bjul\b/, '07'],
  [/আগস্ট|august|\baug\b/, '08'],
  [/সেপ্টেম্বর|september|\bsep\b|\bsept\b/, '09'],
  [/অক্টোবর|october|\boct\b/, '10'],
  [/নভেম্বর|november|\bnov\b/, '11'],
  [/ডিসেম্বর|december|\bdec\b/, '12'],
];

const EXPENSE_CATEGORY_LABELS_BN: Record<ExpenseCategory, string> = {
  food: 'বাজার/খাবার',
  rent: 'বাসা ভাড়া ও বিল',
  transport: 'যাতায়াত',
  family: 'পরিবার',
  medical: 'চিকিৎসা/ওষুধ',
  education: 'শিক্ষা',
  other: 'অন্যান্য খরচ',
};

const EXPENSE_CATEGORY_LABELS_EN: Record<ExpenseCategory, string> = {
  food: 'Food/Grocery',
  rent: 'Rent & Bills',
  transport: 'Transport',
  family: 'Family',
  medical: 'Medical',
  education: 'Education',
  other: 'Other Expense',
};

const ATTENDANCE_STATUS_LABELS_BN: Record<AttendanceStatus, string> = {
  present: 'উপস্থিত',
  absent: 'অনুপস্থিত',
  late: 'দেরি',
  approved_leave: 'ছুটি',
  weekly_holiday: 'সাপ্তাহিক ছুটি',
  public_holiday: 'সরকারি ছুটি',
};

const ATTENDANCE_STATUS_LABELS_EN: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  approved_leave: 'Approved Leave',
  weekly_holiday: 'Weekly Holiday',
  public_holiday: 'Public Holiday',
};

const PAYMENT_METHOD_LABELS_BN: Record<PaymentMethod, string> = {
  cash: 'নগদ (Cash)',
  bkash: 'বিকাশ',
  nagad: 'নগদ অ্যাপ',
  rocket: 'রকেট',
  bank: 'ব্যাংক',
};

const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  cash: 'Cash',
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  bank: 'Bank',
};

/**
 * Formats an ISO date cleanly for confirmation cards:
 * e.g. "আজ ২৪ ডিসেম্বর, বৃহস্পতিবার" (BN) or "Today 24 December, Thursday" (EN).
 */
export function formatXonaShortDate(
  dateISO: string,
  todayISO: string,
  lang: Language = 'bn'
): string {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    return formatDateWithWeekday(todayISO, lang);
  }
  const [, m, d] = dateISO.split('-');
  const dayNum = Number(d);
  const weekday = getWeekdayName(dateISO, lang);
  const prefixBn =
    dateISO === todayISO
      ? 'আজ '
      : dateISO === shiftDateISO(todayISO, -1)
      ? 'গতকাল '
      : dateISO === shiftDateISO(todayISO, 1)
      ? 'আগামীকাল '
      : '';
  const prefixEn =
    dateISO === todayISO
      ? 'Today '
      : dateISO === shiftDateISO(todayISO, -1)
      ? 'Yesterday '
      : dateISO === shiftDateISO(todayISO, 1)
      ? 'Tomorrow '
      : '';
  if (lang === 'bn') {
    return `${prefixBn}${toBengaliDigits(dayNum)} ${BN_MONTH_SHORT[m] || m}${
      weekday ? `, ${weekday}` : ''
    }`;
  }
  return `${prefixEn}${dayNum} ${EN_MONTH_SHORT[m] || m}${weekday ? `, ${weekday}` : ''}`;
}

export function isFridayISO(dateISO: string): boolean {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return false;
  const dt = new Date(`${dateISO}T00:00:00`);
  return !Number.isNaN(dt.getTime()) && dt.getDay() === 5;
}

export function formatExactHours(hours: number, lang: Language = 'bn'): string {
  const clean = roundCurrency(Math.max(0, Number(hours) || 0));
  const str = Number.isInteger(clean) ? String(clean) : String(clean).replace(/\.?0+$/, '');
  return lang === 'bn' ? `${toBengaliDigits(str)} ঘণ্টা` : `${str} hrs`;
}

export function formatTime12hSimple(time24: string, lang: Language = 'bn'): string {
  const match = (time24 || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24;
  const h24 = Number(match[1]);
  const m = Number(match[2]);
  if (lang === 'bn') {
    const period =
      h24 < 5
        ? 'রাত'
        : h24 < 12
        ? 'সকাল'
        : h24 < 15
        ? 'দুপুর'
        : h24 < 18
        ? 'বিকাল'
        : h24 < 20
        ? 'সন্ধ্যা'
        : 'রাত';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${period} ${toBengaliDigits(h12)}:${toBengaliDigits(String(m).padStart(2, '0'))}`;
  }
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getExpenseCategoryLabel(category: ExpenseCategory, lang: Language = 'bn'): string {
  return lang === 'bn' ? EXPENSE_CATEGORY_LABELS_BN[category] : EXPENSE_CATEGORY_LABELS_EN[category];
}

export function getAttendanceStatusLabel(status: AttendanceStatus, lang: Language = 'bn'): string {
  return lang === 'bn'
    ? ATTENDANCE_STATUS_LABELS_BN[status]
    : ATTENDANCE_STATUS_LABELS_EN[status];
}

export function getPaymentMethodLabel(method: PaymentMethod, lang: Language = 'bn'): string {
  return lang === 'bn' ? PAYMENT_METHOD_LABELS_BN[method] : PAYMENT_METHOD_LABELS_EN[method];
}

function makeProposalId(): string {
  return `xp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

const WEEKDAY_STRIP_REGEX =
  /(?:শুক্রবার|বৃহস্পতিবার|বুধবার|মঙ্গলবার|সোমবার|রবিবার|শনিবার|friday|thursday|wednesday|tuesday|monday|sunday|saturday|fri|thu|wed|tue|mon|sun|sat)(?=$|[\s,;:।!?.\-—])/gi;

const DATE_TOKEN_LABEL_REGEX =
  /^(?:আজ|আজকে|গতকাল|আগামীকাল|তারিখ|তারিখে|date|today|yesterday|tomorrow|মোট|total|শুক্রবার|বৃহস্পতিবার|বুধবার|মঙ্গলবার|সোমবার|রবিবার|শনিবার|জানুয়ারি|জানুয়ারি|ফেব্রুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর|jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december|friday|thursday|wednesday|tuesday|monday|sunday|saturday)$/i;

/**
 * Wraps a Bengali/English number word regex with strict Unicode token boundaries
 * so words like "শুক্রবার" (contains "বার"), "সাথে" (contains "সাত"), "একমাত্র" (contains "এক"),
 * or "আটকে" (contains "আট") NEVER parse as phantom money/hours.
 */
function bnTokenBoundary(wordPattern: string): RegExp {
  return new RegExp(`(?:^|[\\s,;:।!?(\\[\\-—])(?:${wordPattern})(?=$|[\\s,;:।!?)\\]\\-—])`, 'i');
}

/**
 * Exact paisa-safe parser for numeric & Bengali spoken values.
 * Returns null if no explicit number is present — NEVER guesses.
 */
export function parseExactMoneyOrNumber(text: string): number | null {
  const normalized = toEnglishDigits(text)
    .toLowerCase()
    .replace(/,/g, '')
    // Always strip weekday names first so "শুক্রবার"/"রবিবার" etc. NEVER match any word-number!
    .replace(WEEKDAY_STRIP_REGEX, ' ')
    .trim();
  if (!normalized) return null;

  // Pattern: "120 টাকা 50 পয়সা"
  const takaPaisa = normalized.match(/(\d+)\s*(?:টাকা|taka|tk)\s*(\d{1,2})\s*(?:পয়সা|পয়সা|paisa)/);
  if (takaPaisa) {
    return roundCurrency(Number(takaPaisa[1]) + Number(takaPaisa[2]) / 100);
  }

  // Pattern: decimal/integer digits
  const digitMatch = normalized.match(/(\d+(?:\.\d{1,2})?)/);
  if (digitMatch) {
    const val = Number(digitMatch[1]);
    if (Number.isFinite(val) && val > 0) return roundCurrency(val);
  }

  // Spoken Bengali decimals / fractions (strict word boundaries)
  if (bnTokenBoundary('আড়াই|আড়াই').test(normalized)) return 2.5;
  if (bnTokenBoundary('দেড়|দেড়').test(normalized)) return 1.5;
  if (bnTokenBoundary('আধা|অর্ধেক|half').test(normalized)) return 0.5;

  const hasThousand = bnTokenBoundary('হাজার|thousand').test(normalized);
  const hasHundred = bnTokenBoundary('শত|শো|hundred').test(normalized);

  // Handle "পাঁচশো" / "দুই হাজার" etc.
  if (/(?:^|[\s,])(?:পাঁচশো|পাঁচশ|পাচশ|পাঁচ\s*শত|পাঁচ\s*শো)(?=$|[\s,।!?])/.test(normalized)) return 500;
  if (/(?:^|[\s,])(?:দুইশো|দুইশ|দুশো|দুশ|দুই\s*শত|দুই\s*শো)(?=$|[\s,।!?])/.test(normalized)) return 200;
  if (/(?:^|[\s,])(?:তিনশো|তিনশ|তিন\s*শত|তিন\s*শো)(?=$|[\s,।!?])/.test(normalized)) return 300;
  if (/(?:^|[\s,])(?:চারশো|চারশ|চার\s*শত|চার\s*শো)(?=$|[\s,।!?])/.test(normalized)) return 400;
  if (/(?:^|[\s,])(?:একশো|একশ|এক\s*শত|এক\s*শো)(?=$|[\s,।!?])/.test(normalized)) return 100;

  // NOTE: "বার" alone means "times" (e.g. "২ বার") or weekday suffix ("শুক্রবার") — NEVER 12!
  // Only explicit "বারো" means 12.
  const wordMap: Array<[RegExp, number]> = [
    [bnTokenBoundary('বারো|twelve'), 12],
    [bnTokenBoundary('এগারো|eleven'), 11],
    [bnTokenBoundary('পনেরো|পনের|fifteen'), 15],
    [bnTokenBoundary('বিশ|কুড়ি|কুড়ি|twenty'), 20],
    [bnTokenBoundary('ত্রিশ|thirty'), 30],
    [bnTokenBoundary('পঞ্চাশ|fifty'), 50],
    [bnTokenBoundary('দশ|ten'), 10],
    [bnTokenBoundary('নয়|নয়|nine'), 9],
    [bnTokenBoundary('আট|eight'), 8],
    [bnTokenBoundary('সাত|seven'), 7],
    [bnTokenBoundary('ছয়|ছয়|six'), 6],
    [bnTokenBoundary('পাঁচ|পাচ|five'), 5],
    [bnTokenBoundary('চার|four'), 4],
    [bnTokenBoundary('তিন|three'), 3],
    [bnTokenBoundary('দুই|দু|two'), 2],
    [bnTokenBoundary('এক|one'), 1],
  ];

  const hasHalfPrefix = bnTokenBoundary('সাড়ে|সাড়ে').test(normalized);
  for (const [pattern, val] of wordMap) {
    if (pattern.test(normalized)) {
      if (hasThousand) return val * 1000;
      if (hasHundred) return val * 100;
      if (hasHalfPrefix && val >= 1 && val <= 12) return roundCurrency(val + 0.5);
      return val;
    }
  }
  if (hasThousand) return 1000;
  if (hasHundred) return 100;
  return null;
}

function parseExplicitDateFromText(
  normalized: string,
  todayISO: string,
  allowFuture: boolean
): { dateISO: string; cleaned: string; isExplicit: boolean; isFutureRejected?: boolean } {
  let cleaned = normalized;
  let dateISO = todayISO;
  let isExplicit = false;
  let isFutureRejected = false;

  // ISO YYYY-MM-DD
  const isoMatch = cleaned.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    const candidate = isoMatch[1];
    cleaned = cleaned.replace(isoMatch[0], ' ');
    dateISO = candidate;
    isExplicit = true;
    if (!allowFuture && isFutureDate(candidate, todayISO)) isFutureRejected = true;
  }

  // Day + month name ("25 ডিসেম্বর" / "25 dec") OR month + day ("ডিসেম্বর 25" / "dec 25")
  if (!isExplicit) {
    for (const [mRegex, mNum] of MONTH_NAME_TO_NUM) {
      const dayBefore = new RegExp(`(\\d{1,2})\\s*(?:ই|শে|ঠা|লা|রা|তারিখ|তারিখে|tarikh)?\\s*(?:${mRegex.source})`);
      const matchBefore = cleaned.match(dayBefore);
      if (matchBefore) {
        const dayVal = Number(matchBefore[1]);
        if (dayVal >= 1 && dayVal <= 31) {
          const candidate = `${todayISO.slice(0, 4)}-${mNum}-${String(dayVal).padStart(2, '0')}`;
          cleaned = cleaned.replace(matchBefore[0], ' ');
          dateISO = candidate;
          isExplicit = true;
          if (!allowFuture && isFutureDate(candidate, todayISO)) isFutureRejected = true;
          break;
        }
      }
      const dayAfter = new RegExp(`(?:${mRegex.source})\\s*(\\d{1,2})\\s*(?:ই|শে|ঠা|লা|রা|তারিখ|তারিখে|tarikh)?`);
      const matchAfter = cleaned.match(dayAfter);
      if (matchAfter) {
        const dayVal = Number(matchAfter[1]);
        if (dayVal >= 1 && dayVal <= 31) {
          const candidate = `${todayISO.slice(0, 4)}-${mNum}-${String(dayVal).padStart(2, '0')}`;
          cleaned = cleaned.replace(matchAfter[0], ' ');
          dateISO = candidate;
          isExplicit = true;
          if (!allowFuture && isFutureDate(candidate, todayISO)) isFutureRejected = true;
          break;
        }
      }
    }
  }

  // Day + "তারিখ" / "tarikh": e.g. "25 তারিখ" or "25 তারিখে"
  if (!isExplicit) {
    const dayOnly = cleaned.match(/(\d{1,2})\s*(?:তারিখ|তারিখে|tarikh|tarikhe|ই|শে|ঠা|লা|রা)(?=$|[\s,;:।!?])/i);
    if (dayOnly) {
      const dayVal = Number(dayOnly[1]);
      if (dayVal >= 1 && dayVal <= 31) {
        const candidate = `${todayISO.slice(0, 7)}-${String(dayVal).padStart(2, '0')}`;
        cleaned = cleaned.replace(dayOnly[0], ' ');
        dateISO = candidate;
        isExplicit = true;
        if (!allowFuture && isFutureDate(candidate, todayISO)) isFutureRejected = true;
      }
    }
  }

  if (!isExplicit && /আগামীকাল|tomorrow/.test(cleaned)) {
    const next = shiftDateISO(todayISO, 1);
    cleaned = cleaned.replace(/আগামীকাল|tomorrow/g, ' ');
    dateISO = next;
    isExplicit = true;
    if (!allowFuture) isFutureRejected = true;
  } else if (!isExplicit && /গতকাল|yesterday/.test(cleaned)) {
    cleaned = cleaned.replace(/গতকাল|yesterday/g, ' ');
    dateISO = shiftDateISO(todayISO, -1);
    isExplicit = true;
  } else if (!isExplicit && /পরশু/.test(cleaned)) {
    const offset = allowFuture ? 2 : -2;
    cleaned = cleaned.replace(/পরশু/g, ' ');
    dateISO = shiftDateISO(todayISO, offset);
    isExplicit = true;
  } else if (!isExplicit && /কালকে|কাল\b/.test(cleaned)) {
    const offset = allowFuture ? 1 : -1;
    cleaned = cleaned.replace(/কালকে|কাল\b/g, ' ');
    dateISO = shiftDateISO(todayISO, offset);
    isExplicit = true;
  } else if (/আজকে|আজকের|আজ(?=$|[\s,;:।!?])|today/.test(cleaned)) {
    cleaned = cleaned.replace(/আজকে|আজকের|আজ(?=$|[\s,;:।!?])|today/g, ' ');
    if (!isExplicit) {
      dateISO = todayISO;
      isExplicit = true;
    }
  }

  // Always strip weekday names so "শুক্রবার"/"রবিবার" never pollute amounts or categories
  cleaned = cleaned.replace(WEEKDAY_STRIP_REGEX, ' ').replace(/\s+/g, ' ').trim();

  if (isFutureRejected) {
    return { dateISO, cleaned, isExplicit, isFutureRejected: true };
  }
  return { dateISO, cleaned, isExplicit };
}

function parseExpenseCategory(normalized: string): ExpenseCategory {
  if (/বাজার|খাবার|চাল|ডাল|সবজি|মাছ|মাংস|নাস্তা|টিফিন|চা\b|food|grocery|lunch|dinner/.test(normalized)) {
    return 'food';
  }
  if (/বাসা\s*ভাড়া|বাসা\s*ভাড়া|ঘর\s*ভাড়া|ঘর\s*ভাড়া|বিদ্যুৎ|কারেন্ট|গ্যাস|পানি|ইন্টারনেট|wifi|বিল\b|rent|bill/.test(normalized)) {
    return 'rent';
  }
  if (/রিকশা|ভ্যান|বাস\b|গাড়ি|গাড়ি|অটো|যাতায়াত|যাতায়াত|ভাড়া|ভাড়া|transport|bus|rickshaw/.test(normalized)) {
    return 'transport';
  }
  if (/ওষুধ|ডাক্তার|হাসপাতাল|চিকিৎসা|medicine|doctor|medical/.test(normalized)) {
    return 'medical';
  }
  if (/বাড়ি|বাড়ি|পরিবার|বাবা|মা\b|বউ|স্ত্রী|family|home/.test(normalized)) {
    return 'family';
  }
  if (/স্কুল|পড়াশোনা|পড়াশোনা|বই|খাতা|টিউশন|education|school/.test(normalized)) {
    return 'education';
  }
  return 'other';
}

/**
 * Extracts itemized bazar/expense pairs from natural Bangla, Banglish, or English input:
 * e.g. "বাজার: চাল 300, ডাল 150, তেল 200" or "চাল ৩০০ টাকা ডাল ১৫০ টাকা".
 * Returns [] unless at least 2 distinct valid items are found.
 */
export function parseBazarItemList(rawText: string): XonaBazarItem[] {
  const spacedRaw = toEnglishDigits(String(rawText || ''))
    .replace(/([\u0980-\u09FF])([0-9])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([\u0980-\u09FFA-Za-z])/g, '$1 $2')
    .replace(/(?:^|\s)(?:তাকা|টকা|টাক)(?=$|[\s,;\n|+])/gi, ' টাকা');
  const cleaned = spacedRaw
    .replace(WEEKDAY_STRIP_REGEX, ' ')
    .replace(
      /\d{1,2}\s*(?:ই|শে|ঠা|লা|রা|তারিখ|তারিখে|tarikh)?\s*(?:জানুয়ারি|জানুয়ারি|ফেব্রুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর|january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)/gi,
      ' '
    )
    .replace(
      /^\s*(?:আজকে|আজকের|আজ|গতকাল|ajke|aj|gotokal|today|yesterday)?\s*(?:(?:বাজার|বজার)(?:ের|ে)?(?:\s*তালিকা|\s*লিস্ট|\s*list)?|ba*za*r(?:\s*list)?|bajar(?:\s*list)?|grocer[yi](?:\s*list)?|expense|খর[চজছ]|khoro[cjh]?)\s*[:\-–]?\s*/i,
      ''
    )
    .trim();
  if (!cleaned) return [];

  const items: XonaBazarItem[] = [];
  const itemPrefixStrip = /^(?:এবং|আর|and|plus|\+|,|\.|;|\||•|-)+\s*/i;
  const currencySuffixStrip = /\s*(?:টাকা|টাকায়|টাকায়|taka|tka|tk|bdt)\.?\s*$/i;

  const pairRegex =
    /([^0-9,;\n|+:]+?)\s+(\d+(?:\.\d{1,2})?)\s*(?:টাকা|টাকায়|টাকায়|taka|tka|tk|bdt)?(?=$|[\s,;\n|+])/gi;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(cleaned)) !== null) {
    const label = match[1]
      .replace(itemPrefixStrip, '')
      .replace(currencySuffixStrip, '')
      .replace(/[:\-–]+$/g, '')
      .trim();
    const amount = roundCurrency(Number(match[2]));
    if (
      label.length >= 2 &&
      Number.isFinite(amount) &&
      amount > 0 &&
      !DATE_TOKEN_LABEL_REGEX.test(label)
    ) {
      items.push({ label: label.slice(0, 40), amount });
    }
  }

  return items.length >= 2 ? items : [];
}

function parsePaymentMethod(normalized: string): PaymentMethod {
  if (/বিকাশ|bkash/.test(normalized)) return 'bkash';
  if (/নগদ\s*অ্যাপ|nagad/.test(normalized)) return 'nagad';
  if (/রকেট|rocket/.test(normalized)) return 'rocket';
  if (/ব্যাংক|bank/.test(normalized)) return 'bank';
  return 'cash';
}

function parseAlarmTime(normalized: string): {
  time24?: string;
  ambiguousHour?: number;
  missingTime?: boolean;
} {
  const hasMorning = /সকাল|ভোর|morning|\bam\b/.test(normalized);
  const hasNoon = /দুপুর|noon/.test(normalized);
  const hasAfternoon = /বিকাল|বিকেল|afternoon/.test(normalized);
  const hasEvening = /সন্ধ্যা|evening/.test(normalized);
  const hasNight = /রাত|night|\bpm\b/.test(normalized);
  const hasPeriod = hasMorning || hasNoon || hasAfternoon || hasEvening || hasNight;

  const hhmm = normalized.match(/(\d{1,2})\s*[:.]\s*(\d{2})/);
  const hourOnly = normalized.match(/(\d{1,2})\s*(?:টা|টায়|টায়|বাজে|o'clock|am|pm)/);

  let hour: number | null = null;
  let minute = 0;

  if (hhmm) {
    hour = Number(hhmm[1]);
    minute = Number(hhmm[2]);
  } else if (hourOnly) {
    hour = Number(hourOnly[1]);
    if (/সাড়ে|সাড়ে/.test(normalized)) minute = 30;
    else if (/সোয়া|সোয়া/.test(normalized)) minute = 15;
    else if (/পৌনে/.test(normalized)) {
      hour = hour > 1 ? hour - 1 : 12;
      minute = 45;
    }
  } else {
    // Spoken hour like "সকাল সাতটা"
    const spoken = normalized.match(
      /(এক|দুই|তিন|চার|পাঁচ|পাচ|ছয়|ছয়|সাত|আট|নয়|নয়|দশ|এগারো|বারো)\s*(?:টা|টায়|টায়|বাজে)/
    );
    if (spoken) {
      const map: Record<string, number> = {
        এক: 1,
        দুই: 2,
        তিন: 3,
        চার: 4,
        পাঁচ: 5,
        পাচ: 5,
        ছয়: 6,
        ছয়: 6,
        সাত: 7,
        আট: 8,
        নয়: 9,
        নয়: 9,
        দশ: 10,
        এগারো: 11,
        বারো: 12,
      };
      hour = map[spoken[1]] ?? null;
      if (/সাড়ে|সাড়ে/.test(normalized)) minute = 30;
    }
  }

  if (hour === null || !Number.isFinite(hour) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { missingTime: true };
  }

  // Ambiguous 12h time with no period marker
  if (!hasPeriod && hour >= 1 && hour <= 12) {
    return { ambiguousHour: hour };
  }

  let h24 = hour;
  if (hasMorning) {
    if (hour === 12) h24 = 0;
  } else if (hasNoon) {
    if (hour >= 1 && hour < 12) h24 = hour + 12;
  } else if (hasAfternoon || hasEvening) {
    if (hour >= 1 && hour < 12) h24 = hour + 12;
  } else if (hasNight) {
    if (hour >= 1 && hour <= 11) h24 = hour >= 6 ? hour + 12 : hour;
    else if (hour === 12) h24 = 0;
  }

  return { time24: `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

function extractLoanPerson(text: string): string {
  const cleaned = text.trim();
  const patterns = [
    /([^\s]+(?:\s+[^\s]+)?)\s*(?:এর|র)?\s*(?:কাছ\s*থেকে|থেকে)/,
    /([^\s]+)\s*কে\s+/,
    /(?:from|to)\s+([a-zA-Z\u0980-\u09FF]+)/i,
  ];
  for (const pat of patterns) {
    const m = cleaned.match(pat);
    if (m && m[1]) {
      const candidate = m[1]
        .replace(/(আজ|আজকে|গতকাল|কালকে|আমি|টাকা|ধার|লোন|দিলাম|নিলাম|পেলাম|দিয়েছি|দিয়েছি|নিয়েছি|নিয়েছি)/g, '')
        .trim();
      if (candidate.length >= 2) return candidate;
    }
  }
  return '';
}

function detectNavigationTarget(normalized: string): XonaNavigateTarget | null {
  // Never mistake a guide/how-to question (e.g. "হাজিরা tab-এ কীভাবে কাজ করবো?") for navigation
  if (isXonaGuideQuestion(normalized)) {
    return null;
  }

  // Never mistake a data query ("কত", "কয়দিন") for navigation
  if (/(কত|কয়দিন|কয়দিন|কতগুলো|কতটা|how\s*much|how\s*many)/.test(normalized)) return null;

  // Navigate ONLY on explicit open/go verbs (NOT bare "tab", "ট্যাব", "পেজ", "page", "মেনু")
  const hasNavVerb = /(খোলো|খুলো|খুলে\s*দাও|যাও|নিয়ে\s*যাও|নিয়ে\s*যাও|ওপেন|open|go\s*to|navigate|show\s*tab)/.test(
    normalized
  );
  if (!hasNavVerb) return null;

  const targets: Array<{ test: RegExp; target: XonaNavigateTarget }> = [
    {
      test: /(বেতন|স্যালারি|salary)/,
      target: { tab: 'salary', labelBn: 'বেতন', labelEn: 'Salary' },
    },
    {
      test: /(ওভারটাইম|ওটি|overtime|\bot\b)/,
      target: { tab: 'overtime', labelBn: 'ওভারটাইম', labelEn: 'Overtime' },
    },
    {
      test: /(হাজিরা|হাজির|উপস্থিতি|attendance)/,
      target: { tab: 'attendance', labelBn: 'হাজিরা', labelEn: 'Attendance' },
    },
    {
      test: /(ধার|দেনা|লোন|loan)/,
      target: { tab: 'expenses', sub: 'personal_loans', labelBn: 'ধার-দেনা', labelEn: 'Loans' },
    },
    {
      test: /(হিসাব|খরচ|expense|accounts)/,
      target: { tab: 'expenses', labelBn: 'হিসাব ও খরচ', labelEn: 'Accounts & Expenses' },
    },
    {
      test: /(ক্যালকুলেটর|calculator)/,
      target: {
        tab: 'more',
        sub: 'calculator',
        subTabHint: 'calculators',
        labelBn: 'ক্যালকুলেটর',
        labelEn: 'Calculators',
      },
    },
    {
      test: /(শ্রম\s*আইন|আইন|law)/,
      target: {
        tab: 'more',
        sub: 'calculator',
        subTabHint: 'law',
        labelBn: 'শ্রম আইন',
        labelEn: 'Labor Law',
      },
    },
    {
      test: /(ভল্ট|ডকুমেন্ট|কাগজপত্র|vault|document)/,
      target: { tab: 'more', sub: 'documents', labelBn: 'ডকুমেন্ট ভল্ট', labelEn: 'Document Vault' },
    },
    {
      test: /(রিপোর্ট|বিশ্লেষণ|report)/,
      target: { tab: 'more', sub: 'reports', labelBn: 'রিপোর্ট ও বিশ্লেষণ', labelEn: 'Reports' },
    },
    {
      test: /(সাবস্ক্রিপশন|প্ল্যান|subscription|plan)/,
      target: { tab: 'more', sub: 'subscriptions', labelBn: 'সাবস্ক্রিপশন', labelEn: 'Subscription' },
    },
    {
      test: /(কন্টাক্ট|ফোনবুক|contact)/,
      target: {
        tab: 'more',
        sub: 'contacts',
        subTabHint: 'contacts',
        labelBn: 'কন্টাক্ট বুক',
        labelEn: 'Contacts',
      },
    },
    {
      test: /(কারখানা|factory|workplace)/,
      target: {
        tab: 'more',
        sub: 'factory',
        subTabHint: 'factory',
        labelBn: 'কারখানার তথ্য',
        labelEn: 'Factory Info',
      },
    },
    {
      test: /(নোটিশ|ঘোষণা|notice|notices|announcement|announcements)/,
      target: { tab: 'more', sub: 'announcements', labelBn: 'নোটিশ ও ঘোষণা', labelEn: 'Notices' },
    },
    {
      test: /(রিমাইন্ডার|নোট(?![িী])|reminder|\bnote\b)/,
      target: {
        tab: 'more',
        sub: 'alarm',
        subTabHint: 'reminders',
        labelBn: 'রিমাইন্ডার ও নোট',
        labelEn: 'Reminders & Notes',
      },
    },
    {
      test: /(অ্যালার্ম|alarm)/,
      target: {
        tab: 'more',
        sub: 'alarm',
        subTabHint: 'alarm',
        labelBn: 'অ্যালার্ম',
        labelEn: 'Alarms',
      },
    },
    {
      test: /(সাপোর্ট|সাহায্য|support|help)/,
      target: { tab: 'more', sub: 'support', labelBn: 'সাপোর্ট', labelEn: 'Support' },
    },
    {
      test: /(সেটিংস|ভাষা|ডার্ক\s*মোড|settings|dark\s*mode|theme)/,
      target: { tab: 'more', sub: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings' },
    },
    {
      test: /(প্রোফাইল|profile)/,
      target: { tab: 'more', sub: 'profile', labelBn: 'প্রোফাইল', labelEn: 'Profile' },
    },
    {
      test: /(হোম|ড্যাশবোর্ড|home|dashboard)/,
      target: { tab: 'dashboard', labelBn: 'হোম', labelEn: 'Home' },
    },
    {
      test: /(আরও|more)/,
      target: { tab: 'more', sub: 'menu', labelBn: 'আরও', labelEn: 'More' },
    },
  ];

  for (const item of targets) {
    if (item.test.test(normalized)) return item.target;
  }
  return null;
}

function detectProtectedSettingsIntent(normalized: string): XonaIntentResult | null {
  const hasChangeVerb = /(বদলা|পরিবর্তন|চেঞ্জ|এডিট|সেট\s*কর|কেনো|কিনবো|পেমেন্ট\s*কর|চালু\s*কর|বন্ধ\s*কর|আপগ্রেড|change|update|edit|buy|upgrade|pay\s*subscription|trxid)/.test(
    normalized
  );
  if (!hasChangeVerb) return null;

  if (/(সাবস্ক্রিপশন|প্ল্যান|trxid|subscription|plan\s*upgrade)/.test(normalized)) {
    return {
      type: 'protected_guide',
      replyBn:
        'নিরাপত্তার জন্য সাবস্ক্রিপশন বা পেমেন্ট ভয়েস কমান্ডে পরিবর্তন করা হয় না। আমি শুধু গাইড করতে পারি—নিচের বাটনে চাপ দিয়ে সাবস্ক্রিপশন পেজে গিয়ে নিজে সম্পন্ন করুন।',
      replyEn:
        'For security, subscriptions and payments cannot be changed by voice. Tap below to open the Subscription page and complete it manually.',
      navigate: { tab: 'more', sub: 'subscriptions', labelBn: 'সাবস্ক্রিপশন পেজ', labelEn: 'Subscription' },
    };
  }

  if (/(বেসিক\s*বেতন|গ্রস\s*বেতন|বেতন\s*সেটিংস|ওটি\s*রেট|ওভারটাইম\s*রেট|salary\s*setting|basic\s*salary|gross\s*salary|ot\s*rate)/.test(normalized)) {
    return {
      type: 'protected_guide',
      replyBn:
        'বেতনের মূল সেটিংস (বেসিক/গ্রস বেতন বা ওটি রেট) ভয়েস কমান্ডে বদলানো হয় না যাতে হিসাব ভুল না হয়। প্রোফাইল ও সেটিংস থেকে নিজে আপডেট করুন।',
      replyEn:
        'Core salary settings (basic/gross salary or OT rate) cannot be modified by voice to protect your calculations. Please update them in Profile & Settings.',
      navigate: { tab: 'more', sub: 'profile', labelBn: 'প্রোফাইল ও সেটিংস', labelEn: 'Profile & Settings' },
    };
  }

  if (/(পাসওয়ার্ড|পাসওয়ার্ড|ইমেইল|password|email)/.test(normalized)) {
    return {
      type: 'protected_guide',
      replyBn:
        'নিরাপত্তার কারণে ইমেইল বা পাসওয়ার্ড ভয়েস কমান্ডে পরিবর্তন করা যায় না। নিচের বাটনে চাপ দিয়ে প্রোফাইল ও সেটিংস পেজ খুলুন।',
      replyEn:
        'For safety, your email or password cannot be changed by voice. Tap below to open Profile & Settings.',
      navigate: { tab: 'more', sub: 'profile', labelBn: 'প্রোফাইল ও সেটিংস', labelEn: 'Profile & Settings' },
    };
  }

  return null;
}

const BD_PHONE_PATTERN = /(?:\+?880\s*-?\s*)?01[3-9]\d{2}[-\s]?\d{6}/;

function cleanExtractedPhone(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[^\d+]/g, '');
  if (/^\+?8801[3-9]\d{8}$/.test(digits)) {
    return digits.startsWith('+') ? digits : `+${digits}`;
  }
  const m = digits.match(/01[3-9]\d{8}/);
  return m ? m[0] : '';
}

function parseShiftPatternFromText(normalized: string): WorkShiftPattern | null {
  if (/(নাইট|রাত|রাতের|night)/.test(normalized)) return 'night';
  if (/(রোটেশন|রোটেটিং|সাপ্তাহিক\s*শিফট|rotat)/.test(normalized)) return 'weekly_rotation';
  if (/(জেনারেল|সাধারণ|general)/.test(normalized)) return 'general';
  if (/(ডে|দিন|দিনের|\bday\b)/.test(normalized)) return 'day';
  return null;
}

function parseWeeklyHolidayFromText(normalized: string): WeeklyHolidayDay | null {
  if (/(শুক্রবার|friday)/.test(normalized)) return 'friday';
  if (/(শনিবার|saturday)/.test(normalized)) return 'saturday';
  if (/(রবিবার|রোববার|sunday)/.test(normalized)) return 'sunday';
  if (/(সোমবার|monday)/.test(normalized)) return 'monday';
  if (/(মঙ্গলবার|tuesday)/.test(normalized)) return 'tuesday';
  if (/(বুধবার|wednesday)/.test(normalized)) return 'wednesday';
  if (/(বৃহস্পতিবার|thursday)/.test(normalized)) return 'thursday';
  return null;
}

function buildProfileProposal(params: {
  updates: Partial<WorkerProfile>;
  focusField: XonaProfileEditableField;
  rawTranscript: string;
  snapshot: XonaDataSnapshot;
}): XonaActionProposal {
  const { updates, focusField, rawTranscript, snapshot } = params;
  const previousFields: Partial<WorkerProfile> = {};
  const oldPartsBn: string[] = [];
  const oldPartsEn: string[] = [];
  for (const k of Object.keys(updates) as Array<keyof WorkerProfile>) {
    (previousFields as Record<string, unknown>)[k] = snapshot.profile[k];
    oldPartsBn.push(
      `${getXonaProfileFieldLabel(k, 'bn')}: ${formatXonaProfileValue(k, snapshot.profile[k], 'bn')}`
    );
    oldPartsEn.push(
      `${getXonaProfileFieldLabel(k, 'en')}: ${formatXonaProfileValue(k, snapshot.profile[k], 'en')}`
    );
  }
  return {
    id: makeProposalId(),
    operation: 'update',
    kind: 'profile',
    date: snapshot.todayISO,
    profileUpdates: updates,
    profileFocusField: focusField,
    title: getXonaProfileFieldLabel(focusField, 'bn'),
    oldValueSummaryBn: oldPartsBn.join(', '),
    oldValueSummaryEn: oldPartsEn.join(', '),
    rawTranscript,
    previousRecord: previousFields,
  };
}

function stripProfileBoilerplate(text: string): string {
  return text
    .replace(
      /(আমার|এখানে|সেখানে|ওখানে|তারপর|প্রোফাইলে|প্রোফাইলের|প্রোফাইল|দয়া\s*করে|দয়া\s*করে|প্লিজ|জোনা|গিয়ে|গিয়ে|যাও|যান|খোলো|খুলুন|খুলে|চলো|চলুন|ওপেন|please|go\s*to|open|then|and|my|in\s+profile|profile|set\s+to|change\s+to|update\s+to|add)/gi,
      ' '
    )
    .replace(
      /(জরুরি\s*যোগাযোগ(?:ের)?|জরুরী\s*যোগাযোগ(?:ের)?|জরুরি\s*নাম্বার|জরুরী\s*নাম্বার|জরুরি\s*নম্বর|জরুরী\s*নম্বর|ইমারজেন্সি\s*(?:কন্টাক্ট|যোগাযোগ|নাম্বার|নম্বর)?|emergency\s*(?:contact|number)?|মোবাইল\s*(?:নাম্বার|নম্বর)?|ফোন\s*(?:নাম্বার|নম্বর)?|mobile\s*(?:number)?|phone\s*(?:number)?|নাম্বারটা|নম্বরটা|নাম্বার|নম্বর|number|জরুরি\s*ঠিকানা|বাসার\s*ঠিকানা|ঠিকানা|address|পূর্ণ\s*নাম|নাম|full\s*name|name|কারখানার?\s*নাম|ফ্যাক্টরির?\s*নাম|factory\s*name|এলাকা|শাখা|branch|area|সেকশন|লাইন|ডিপার্টমেন্ট|department|line|পদবী|পদবি|designation|আইডি\s*(?:নম্বর|নাম্বার)?|কার্ড\s*(?:নম্বর|নাম্বার)?|employee\s*id|বেতন\s*গ্রেড|গ্রেড|salary\s*grade|grade)/gi,
      ' '
    )
    .replace(
      /(হিসেবে|বসাও|বসিয়ে\s*দাও|বসিয়ে\s*দাও|বসিয়ে|বসিয়ে|লিখে\s*দাও|যোগ\s*করো?|যোগ\s*করুন|অ্যাড\s*করো?|এড\s*করো?|সেট\s*করো?|সেট\s*করুন|আপডেট\s*করো?|চেঞ্জ\s*করো?|বদলাও|বদলে\s*দাও|পরিবর্তন\s*করো?|করে\s*দাও|করো|করুন|দাও|হবে|হলো|টা|টি|ঃ|:|=|-|,|।|!|\.)/gi,
      ' '
    )
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function detectProfileUpdateIntent(
  rawText: string,
  normalized: string,
  snapshot: XonaDataSnapshot
): XonaIntentResult | null {
  // Never confuse questions asking "what is my phone/shift/address?" with edits!
  if (/(কী|কি|কত|কোনটা|বলো|দেখাও|জানতে\s*চাই|জানো|আছে\s*কি|what\s+is|show\s+my|\?)/.test(normalized) && !/(যোগ\s*কর|অ্যাড|এড|সেট\s*কর|আপডেট|চেঞ্জ|বদলা|পরিবর্তন|add|set|update|change|edit)/.test(normalized)) {
    return null;
  }

  const asciiDigitsText = toEnglishDigits(rawText);
  const phoneMatch = asciiDigitsText.match(BD_PHONE_PATTERN);
  const extractedPhone = phoneMatch ? cleanExtractedPhone(phoneMatch[0]) : '';
  const hasActionVerb = /(যোগ\s*কর|বসাও|বসিয়ে|বসিয়ে|অ্যাড|এড|সেট\s*কর|আপডেট|চেঞ্জ|বদলা|পরিবর্তন|করে\s*দাও|করে\s*দিন|এডিট|লিখে\s*দাও|add|set|update|change|edit|save|put)/.test(
    normalized
  );

  // 1) Emergency Contact (জরুরি যোগাযোগ / ইমারজেন্সি নাম্বার)
  if (/(জরুরি\s*যোগাযোগ|জরুরী\s*যোগাযোগ|জরুরি\s*নাম্বার|জরুরী\s*নাম্বার|জরুরি\s*নম্বর|ইমারজেন্সি\s*(?:কন্টাক্ট|যোগাযোগ|নাম্বার|নম্বর)?|emergency\s*(?:contact|number)?)/.test(normalized)) {
    if (extractedPhone) {
      const namePart = stripProfileBoilerplate(asciiDigitsText.replace(BD_PHONE_PATTERN, ' ')).trim();
      const value = namePart ? `${namePart} (${extractedPhone})` : extractedPhone;
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { emergencyContact: value },
          focusField: 'emergencyContact',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
    const cleaned = stripProfileBoilerplate(rawText);
    if (cleaned.length >= 3 && hasActionVerb) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { emergencyContact: cleaned.slice(0, 80) },
          focusField: 'emergencyContact',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
    return {
      type: 'clarify',
      clarification: {
        questionBn: 'জরুরি যোগাযোগের নম্বরটি (বা নাম ও নম্বর) বলুন বা লিখুন — আমি প্রোফাইলে গিয়ে সরাসরি বসিয়ে দিচ্ছি।',
        questionEn: 'Please tell or type your emergency contact number (or name and number) — I will fill it right in your Profile.',
        pendingKind: 'profile',
        pendingProfileField: 'emergencyContact',
      },
    };
  }

  // 2) Mobile / Phone Number (মোবাইল নাম্বার / ফোন নম্বর)
  if (/(মোবাইল\s*(?:নাম্বার|নম্বর)?|ফোন\s*(?:নাম্বার|নম্বর)|mobile\s*(?:number)?|phone\s*(?:number)?)/.test(normalized) && (hasActionVerb || Boolean(extractedPhone))) {
    if (extractedPhone) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { phone: extractedPhone },
          focusField: 'phone',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
    return {
      type: 'clarify',
      clarification: {
        questionBn: 'আপনার মোবাইল নম্বরটি বলুন বা লিখুন — আমি প্রোফাইলে গিয়ে সরাসরি বসিয়ে দিচ্ছি।',
        questionEn: 'Please tell or type your mobile number — I will fill it right into your Profile.',
        pendingKind: 'profile',
        pendingProfileField: 'phone',
      },
    };
  }

  // 3) Address / Emergency Address (ঠিকানা / জরুরি ঠিকানা / বাসার ঠিকানা)
  if (/(জরুরি\s*ঠিকানা|বাসার\s*ঠিকানা|বর্তমান\s*ঠিকানা|স্থায়ী\s*ঠিকানা|ঠিকানা|home\s*address|address)/.test(normalized) && hasActionVerb) {
    const cleaned = stripProfileBoilerplate(rawText);
    if (cleaned.length >= 2) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { address: cleaned.slice(0, 140) },
          focusField: 'address',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
    return {
      type: 'clarify',
      clarification: {
        questionBn: 'আপনার ঠিকানাটি বলুন বা লিখুন — আমি প্রোফাইলে গিয়ে বসিয়ে দিচ্ছি।',
        questionEn: 'Please tell or type your address — I will fill it right into your Profile.',
        pendingKind: 'profile',
        pendingProfileField: 'address',
      },
    };
  }

  // 4) Shift Change (শিফট চেঞ্জ / ডে / নাইট / রোটেশন / জেনারেল শিফট)
  if (/(শিফট|shift)/.test(normalized) && (hasActionVerb || /(নাইট|রাত|ডে|রোটেশন|জেনারেল|night|day|rotat|general)/.test(normalized))) {
    const shift = parseShiftPatternFromText(normalized);
    if (shift) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { shiftPattern: shift },
          focusField: 'shiftPattern',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
    return {
      type: 'clarify',
      clarification: {
        questionBn: 'কোন শিফটে পরিবর্তন করতে চান — ডে, নাইট, রোটেশন নাকি জেনারেল শিফট?',
        questionEn: 'Which shift would you like to switch to — Day, Night, Rotating, or General?',
        pendingKind: 'profile',
        pendingProfileField: 'shiftPattern',
        quickRepliesBn: ['ডে শিফট', 'নাইট শিফট', 'রোটেশন শিফট', 'জেনারেল শিফট'],
        quickRepliesEn: ['Day Shift', 'Night Shift', 'Rotating Shift', 'General Shift'],
      },
    };
  }

  // 5) Weekly Holiday (সাপ্তাহিক ছুটি)
  if (/(সাপ্তাহিক\s*ছুটি|ছুটির\s*দিন|weekly\s*holiday|weekend)/.test(normalized) && hasActionVerb) {
    const day = parseWeeklyHolidayFromText(normalized);
    if (day) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { weeklyHolidayDay: day },
          focusField: 'weeklyHolidayDay',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
  }

  // 6) Expected Payday (বেতনের তারিখ)
  if (/(বেতনের\s*তারিখ|পেমেন্টের\s*তারিখ|বেতন\s*দেওয়ার\s*তারিখ|salary\s*date|pay\s*day|payday)/.test(normalized) && hasActionVerb) {
    const dayMatch = toEnglishDigits(normalized).match(/\b([1-9]|[12]\d|3[01])\b/);
    if (dayMatch) {
      return {
        type: 'action',
        proposal: buildProfileProposal({
          updates: { expectedPayDay: Number(dayMatch[1]) },
          focusField: 'expectedPayDay',
          rawTranscript: rawText,
          snapshot,
        }),
      };
    }
  }

  // 7) Factory / Branch / Department / Designation / Employee ID / Salary Grade / Full Name
  const textFieldMap: Array<{ re: RegExp; field: XonaProfileEditableField; askBn: string; askEn: string }> = [
    { re: /(কারখানার?\s*নাম|ফ্যাক্টরির?\s*নাম|factory\s*name)/, field: 'factoryName', askBn: 'কারখানার নামটি বলুন বা লিখুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your factory name and I will fill it in.' },
    { re: /(পদবী|পদবি|designation)/, field: 'designation', askBn: 'আপনার পদবীটি বলুন বা লিখুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your designation and I will fill it in.' },
    { re: /(আইডি\s*(?:নম্বর|নাম্বার)|কার্ড\s*(?:নম্বর|নাম্বার)|employee\s*id)/, field: 'employeeId', askBn: 'আপনার আইডি/কার্ড নম্বরটি বলুন বা লিখুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your employee ID and I will fill it in.' },
    { re: /(সেকশন|ডিপার্টমেন্ট|department|লাইনের?\s*নাম)/, field: 'department', askBn: 'আপনার সেকশন বা লাইনের নামটি বলুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your department/line name and I will fill it in.' },
    { re: /(এলাকা|শাখা|branch)/, field: 'factoryBranch', askBn: 'কারখানার এলাকা বা শাখাটি বলুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your area/branch and I will fill it in.' },
    { re: /(বেতন\s*গ্রেড|salary\s*grade|গ্রেড)/, field: 'salaryGrade', askBn: 'আপনার বেতন গ্রেডটি বলুন — আমি বসিয়ে দিচ্ছি।', askEn: 'Tell or type your salary grade and I will fill it in.' },
    { re: /(পূর্ণ\s*নাম|আমার\s*নাম|নাম\s*বদলা|নাম\s*পরিবর্তন|নাম\s*চেঞ্জ|full\s*name|my\s*name)/, field: 'fullName', askBn: 'আপনার পূর্ণ নামটি বলুন বা লিখুন — আমি প্রোফাইলে বসিয়ে দিচ্ছি।', askEn: 'Tell or type your full name and I will fill it in.' },
  ];

  for (const spec of textFieldMap) {
    if (spec.re.test(normalized) && hasActionVerb) {
      const cleaned = stripProfileBoilerplate(rawText);
      if (cleaned.length >= 1) {
        return {
          type: 'action',
          proposal: buildProfileProposal({
            updates: { [spec.field]: cleaned.slice(0, 80) },
            focusField: spec.field,
            rawTranscript: rawText,
            snapshot,
          }),
        };
      }
      return {
        type: 'clarify',
        clarification: {
          questionBn: spec.askBn,
          questionEn: spec.askEn,
          pendingKind: 'profile',
          pendingProfileField: spec.field,
        },
      };
    }
  }

  return null;
}

function getPrevMonthISO(monthISO: string): string {
  const m = String(monthISO || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthISO;
  let y = Number(m[1]);
  let mon = Number(m[2]) - 1;
  if (mon <= 0) {
    mon = 12;
    y -= 1;
  }
  return `${String(y).padStart(4, '0')}-${String(mon).padStart(2, '0')}`;
}

function formatMonthDeltaMoneyBn(curr: number, prev: number): string {
  const diff = roundCurrency(curr - prev);
  if (Math.abs(diff) < 0.01) return 'সমান';
  return `${diff > 0 ? '+' : '-'}${formatBDT(Math.abs(diff), 'bn')}`;
}

function formatMonthDeltaHoursBn(curr: number, prev: number): string {
  const diff = Math.round((curr - prev) * 10) / 10;
  if (Math.abs(diff) < 0.05) return 'সমান';
  return `${diff > 0 ? '+' : '-'}${formatExactHours(Math.abs(diff), 'bn')}`;
}

function formatMonthDeltaDaysBn(curr: number, prev: number): string {
  const diff = Math.round(curr - prev);
  if (diff === 0) return 'সমান';
  return `${diff > 0 ? '+' : '-'}${toBengaliDigits(Math.abs(diff))} দিন`;
}

type XonaTopicDomain =
  | 'subscriptions'
  | 'expenses'
  | 'overtime'
  | 'attendance'
  | 'salary'
  | 'personal_loans'
  | 'reports';

function inferRecentTopicInfo(history?: XonaConversationTurn[]): {
  domain: XonaTopicDomain | null;
  recentText: string;
} {
  if (!Array.isArray(history) || history.length === 0) {
    return { domain: null, recentText: '' };
  }
  const recentTurns = history.slice(-4);
  const combined = recentTurns.map((t) => String(t?.text || '')).join(' ');
  for (let i = recentTurns.length - 1; i >= 0; i--) {
    const raw = String(recentTurns[i]?.text || '').trim();
    if (!raw) continue;
    const norm = normalizeBanglishForIntent(toEnglishDigits(raw).toLowerCase());
    if (/(সাবস্ক্রিপশন|প্ল্যান|প্যাকেজ|মেয়াদ|মেয়াদ|trxid|subscription|plan\b|vip|pro\b)/.test(norm)) {
      return { domain: 'subscriptions', recentText: combined };
    }
    if (
      /(বাজার|খরচ|চাল|ডাল|সবজি|মাছ|মাংস|খাবার|নাস্তা|টিফিন|বাসা\s*ভাড়া|রিকশা|ওষুধ|বিল|bazar|expense|grocery|market)/.test(
        norm
      )
    ) {
      return { domain: 'expenses', recentText: combined };
    }
    if (/(ওভারটাইম|ওটি|overtime|\bot\b)/.test(norm)) {
      return { domain: 'overtime', recentText: combined };
    }
    if (/(ধার|দেনা|পাওনা|লোন|loan)/.test(norm)) {
      return { domain: 'personal_loans', recentText: combined };
    }
    if (/(বেতন|স্যালারি|salary|বেতন\s*পেয়েছি)/.test(norm)) {
      return { domain: 'salary', recentText: combined };
    }
    if (/(হাজিরা|উপস্থিত|অনুপস্থিত|দেরি|ছুটি|attendance|present|absent)/.test(norm)) {
      return { domain: 'attendance', recentText: combined };
    }
    if (/(রিপোর্ট|report)/.test(norm)) {
      return { domain: 'reports', recentText: combined };
    }
  }
  return { domain: null, recentText: combined };
}

function buildQueryResponse(
  normalized: string,
  snapshot: XonaDataSnapshot,
  panelContext?: XonaPanelContext,
  history?: XonaConversationTurn[]
): XonaIntentResult | null {
  const activeGuide = panelContext
    ? resolveActiveXonaGuide(panelContext.activeTab, panelContext.moreSubView, panelContext.subTabs)
    : null;
  const activePanelId = activeGuide?.id || null;
  const recentTopic = inferRecentTopicInfo(history);

  // 0. Report query ("আমার রিপোর্ট", "রিপোর্ট দেখাও", "মাসিক রিপোর্ট", "এই মাসের হিসাব", "my report")
  const explicitReportQuery =
    /(আমার\s*রিপোর্ট|রিপোর্ট(?:টা|টি|ের)?\s*(?:কত|দেখাও|দাও|বলো|চাই|কী|কি)?|মাসিক\s*রিপোর্ট|(?:এই|গত)\s*মাসের\s*রিপোর্ট|(?:কাজ|বেতন|খরচ)(?:ের)?\s*রিপোর্ট|এই\s*মাসের\s*হিসাব|মাসের\s*হিসাব|সারাংশ|my\s*report|monthly\s*report|show\s*(?:my\s*)?report|\breport\b)/.test(
      normalized
    );

  const hasExplicitOtherDomain =
    /(ওভারটাইম|ওটি|overtime|\bot\b|হাজিরা|হাজির|উপস্থিত|অনুপস্থিত|ছুটি|দেরি|attendance|present|absent|leave|বেতন|স্যালারি|salary|খরচ|বাজার|ব্যয়|ব্যয়|expense|spent|ধার|দেনা|পাওনা|লোন|loan)/.test(
      normalized
    );

  const asksSubMoneyOrPlan =
    /(কত\s*টাকা|টাকা\s*কত|দাম\s*কত|মূল্য\s*কত|ফি\s*কত|কত\s*দিন|মেয়াদ|মেয়াদ|কোন\s*প্ল্যান|প্ল্যান\s*(?:কী|কি|কয়টা|কত)|প্যাকেজ|price|cost|how\s*much|duration|validity|plans?)/i.test(
      normalized
    ) ||
    /(?:সাবস্ক্রিপশন|প্ল্যান|প্যাকেজ|subscription|plan|vip|pro).*(?:কত|দাম|মেয়াদ|মেয়াদ|ফ্রি|price|cost)/i.test(
      normalized
    ) ||
    ((activePanelId === 'subscriptions' || recentTopic.domain === 'subscriptions') &&
      /^(?:কত|দাম|টাকা|মেয়াদ|মেয়াদ|প্ল্যান|ফ্রি|সাবস্ক্রিপশন|price|cost|how\s*much|free\??)\s*[?!।]*$/i.test(
        normalized
      ));

  if (
    !hasExplicitOtherDomain &&
    asksSubMoneyOrPlan &&
    (activePanelId === 'subscriptions' ||
      recentTopic.domain === 'subscriptions' ||
      /(সাবস্ক্রিপশন|প্ল্যান|প্যাকেজ|subscription|vip|pro)/i.test(normalized))
  ) {
    const effectiveSubCtx: XonaPanelContext = panelContext || {
      activeTab: 'more',
      moreSubView: 'subscriptions',
    };
    const resBn = buildSubscriptionLivePriceReply({ panelContext: effectiveSubCtx, lang: 'bn' });
    const resEn = buildSubscriptionLivePriceReply({ panelContext: effectiveSubCtx, lang: 'en' });
    return {
      type: 'query',
      hasData: true,
      replyBn: resBn.reply,
      replyEn: resEn.reply,
      navigate: {
        tab: 'more',
        sub: 'subscriptions',
        labelBn: 'সাবস্ক্রিপশন দেখুন',
        labelEn: 'Open Subscription',
      },
    };
  }

  const isContextFollowUpQuery =
    !hasExplicitOtherDomain &&
    !explicitReportQuery &&
    /(কত\s*টাকা|টাকা\s*কত|দাম\s*কত|টোটাল\s*কত|মোট\s*কত|হিসাব\s*কত|কয়দিন|কয়দিন|কত\s*ঘণ্টা|কত\s*ঘন্টা|কত\??$|how\s*much|how\s*many|total|balance)/i.test(
      normalized
    );

  const contextDomain: XonaTopicDomain | null =
    isContextFollowUpQuery
      ? activePanelId === 'expenses' ||
        activePanelId === 'salary' ||
        activePanelId === 'overtime' ||
        activePanelId === 'attendance' ||
        activePanelId === 'personal_loans' ||
        activePanelId === 'reports'
        ? activePanelId
        : recentTopic.domain
      : null;

  const isReportQuery = explicitReportQuery || contextDomain === 'reports';

  const isQuery =
    isReportQuery ||
    Boolean(contextDomain) ||
    /(কত|কয়দিন|কয়দিন|কতগুলো|কতটা|হিসাব\s*বল|কত\s*টাকা|কত\s*ঘণ্টা|কত\s*ঘন্টা|how\s*much|how\s*many|total\s*|balance)/.test(
      normalized
    );
  if (isXonaGeneralKnowledgeQuestion(normalized)) return null;
  if (!isQuery) return null;

  const isTodayScope = /(আজকে|আজকের|আজ\b|today)/.test(normalized);
  const targetMonth = snapshot.selectedMonth || snapshot.currentMonthISO || snapshot.todayISO.slice(0, 7);
  const prevMonth = getPrevMonthISO(targetMonth);
  const monthLabelBn = `${BN_MONTH_SHORT[targetMonth.slice(5, 7)] || targetMonth.slice(5, 7)} ${toBengaliDigits(
    targetMonth.slice(0, 4)
  )}`;
  const prevMonthLabelBn =
    BN_MONTH_SHORT[prevMonth.slice(5, 7)] || prevMonth.slice(5, 7);
  const monthLabelEn = `${EN_MONTH_SHORT[targetMonth.slice(5, 7)] || targetMonth.slice(5, 7)} ${targetMonth.slice(
    0,
    4
  )}`;

  if (isReportQuery) {
    const monthAtt = snapshot.attendance.filter((a) => (a.month || a.date?.slice(0, 7)) === targetMonth);
    const monthOt = snapshot.overtime.filter((r) => (r.month || r.date?.slice(0, 7)) === targetMonth);
    const monthExp = snapshot.expenses.filter((e) => (e.month || e.date?.slice(0, 7)) === targetMonth);
    const monthSal = snapshot.salaryRecords.find((s) => s.month === targetMonth) || null;
    const monthPay = snapshot.payments.filter((p) => p.month === targetMonth);

    const prevMonthAtt = snapshot.attendance.filter((a) => (a.month || a.date?.slice(0, 7)) === prevMonth);
    const prevMonthOt = snapshot.overtime.filter((r) => (r.month || r.date?.slice(0, 7)) === prevMonth);
    const prevMonthExp = snapshot.expenses.filter((e) => (e.month || e.date?.slice(0, 7)) === prevMonth);

    const hasSalaryBase =
      Number(snapshot.profile.basicSalary) > 0 ||
      Number(snapshot.profile.grossSalary) > 0 ||
      Boolean(monthSal) ||
      monthPay.length > 0;

    if (monthAtt.length === 0 && monthOt.length === 0 && monthExp.length === 0 && !hasSalaryBase) {
      return {
        type: 'query',
        hasData: false,
        replyBn: `${monthLabelBn} মাসের রিপোর্টের জন্য এখনো কোনো তথ্য নেই।`,
        replyEn: `No report data found for ${monthLabelEn} yet.`,
        navigate: { tab: 'more', sub: 'reports', labelBn: 'রিপোর্ট পেজ', labelEn: 'Reports Page' },
      };
    }

    const att = summarizeAttendanceForMonth(monthAtt);
    const otSum = summarizeOvertimeRecords(snapshot.overtime, targetMonth, snapshot.todayISO);
    const totalExp = roundCurrency(monthExp.reduce((acc, e) => acc + (Number(e.amount) || 0), 0));
    const totalReceived = roundCurrency(monthPay.reduce((acc, p) => acc + (Number(p.amountReceived) || 0), 0));
    const salSummary = hasSalaryBase
      ? computeMonthlySalarySummary({
          profile: snapshot.profile,
          salaryRecord: monthSal,
          monthAttendance: monthAtt,
          otSummary: { monthlyHours: otSum.monthlyHours, monthlyEarnings: otSum.monthlyEarnings },
        })
      : null;

    const prevAtt = summarizeAttendanceForMonth(prevMonthAtt);
    const prevOtSum = summarizeOvertimeRecords(snapshot.overtime, prevMonth, snapshot.todayISO);
    const prevTotalExp = roundCurrency(prevMonthExp.reduce((acc, e) => acc + (Number(e.amount) || 0), 0));
    const hasPrevData = prevMonthAtt.length > 0 || prevMonthOt.length > 0 || prevMonthExp.length > 0;

    const estNetPay = salSummary ? roundCurrency(salSummary.totals.estimatedNetPayable) : 0;
    const otEarnings = roundCurrency(otSum.monthlyEarnings);

    const overviewRows: string[][] = [
      ['উপস্থিত', `${toBengaliDigits(att.presentDays)} দিন`],
      ['অনুপস্থিত ও দেরি', `${toBengaliDigits(att.absentDays)} অনু · ${toBengaliDigits(att.lateDays)} দেরি`],
      [
        'ওভারটাইম',
        `${formatExactHours(otSum.monthlyHours, 'bn')} (${formatBDT(otEarnings, 'bn')})`,
      ],
    ];
    if (salSummary) {
      overviewRows.push(['আনুমানিক বেতন', formatBDT(estNetPay, 'bn')]);
    }
    if (totalReceived > 0) {
      overviewRows.push(['বেতন প্রাপ্তি', formatBDT(totalReceived, 'bn')]);
    }
    overviewRows.push(['মোট খরচ', formatBDT(totalExp, 'bn')]);

    const reportBlocks: XonaRichBlock[] = [
      {
        type: 'table',
        title: `${monthLabelBn} — সারসংক্ষেপ`,
        headers: ['বিবরণ', 'হিসাব'],
        rows: overviewRows,
        highlightLastRow: true,
      },
      {
        type: 'table',
        title: `আগের মাসের তুলনা (${prevMonthLabelBn} → ${monthLabelBn.split(' ')[0]})`,
        headers: ['বিষয়', prevMonthLabelBn, 'পার্থক্য'],
        rows: hasPrevData
          ? [
              [
                'উপস্থিত',
                `${toBengaliDigits(prevAtt.presentDays)} দিন`,
                formatMonthDeltaDaysBn(att.presentDays, prevAtt.presentDays),
              ],
              [
                'ওভারটাইম',
                formatExactHours(prevOtSum.monthlyHours, 'bn'),
                formatMonthDeltaHoursBn(otSum.monthlyHours, prevOtSum.monthlyHours),
              ],
              [
                'খরচ',
                formatBDT(prevTotalExp, 'bn'),
                formatMonthDeltaMoneyBn(totalExp, prevTotalExp),
              ],
            ]
          : [['তুলনা তথ্য', 'তথ্য নেই', 'প্রথম মাস']],
      },
    ];

    const budgetTarget = Number(snapshot.profile.monthlyBudgetTarget) || 0;
    if (budgetTarget > 0 && totalExp > 0) {
      const pct = Math.min(100, Math.round((totalExp / budgetTarget) * 100));
      reportBlocks.push({
        type: 'progress',
        label: 'মাসিক বাজেট ব্যবহার',
        valueLabel: `${formatBDT(totalExp, 'bn')} · ${toBengaliDigits(pct)}%`,
        percent: pct,
        tone: pct >= 95 ? 'rose' : pct >= 75 ? 'amber' : 'emerald',
        subtext: `লক্ষ্যমাত্রা ${formatBDT(budgetTarget, 'bn')}`,
      });
    } else if (salSummary && salSummary.totals.estimatedNetPayable > 0 && totalReceived > 0) {
      const pct = Math.min(
        100,
        Math.round((totalReceived / salSummary.totals.estimatedNetPayable) * 100)
      );
      reportBlocks.push({
        type: 'progress',
        label: 'বেতন প্রাপ্তি',
        valueLabel: `${toBengaliDigits(pct)}%`,
        percent: pct,
        tone: pct >= 100 ? 'emerald' : 'amber',
        subtext: `${formatBDT(totalReceived, 'bn')} পাওয়া গেছে`,
      });
    } else if (monthAtt.length > 0) {
      const attPct = Math.round((att.presentDays / Math.max(1, monthAtt.length)) * 100);
      reportBlocks.push({
        type: 'progress',
        label: 'উপস্থিতির হার',
        valueLabel: `${toBengaliDigits(attPct)}%`,
        percent: attPct,
        tone: attPct >= 85 ? 'emerald' : attPct >= 65 ? 'amber' : 'rose',
        subtext: `${toBengaliDigits(att.presentDays)} দিন উপস্থিত (${toBengaliDigits(monthAtt.length)} দিনের মধ্যে)`,
      });
    }

    const moneyChartItems: Array<{
      label: string;
      value: number;
      valueLabel: string;
      tone: 'emerald' | 'teal' | 'amber' | 'sky' | 'rose';
    }> = [];
    if (salSummary && estNetPay > 0) {
      moneyChartItems.push({
        label: 'আনুমানিক বেতন',
        value: estNetPay,
        valueLabel: formatBDT(estNetPay, 'bn'),
        tone: 'emerald',
      });
    }
    if (otEarnings > 0) {
      moneyChartItems.push({
        label: 'ওটি আয়',
        value: otEarnings,
        valueLabel: formatBDT(otEarnings, 'bn'),
        tone: 'teal',
      });
    }
    if (totalReceived > 0) {
      moneyChartItems.push({
        label: 'বেতন প্রাপ্তি',
        value: totalReceived,
        valueLabel: formatBDT(totalReceived, 'bn'),
        tone: 'sky',
      });
    }
    if (totalExp > 0) {
      moneyChartItems.push({
        label: 'মোট খরচ',
        value: totalExp,
        valueLabel: formatBDT(totalExp, 'bn'),
        tone: 'amber',
      });
    }

    if (moneyChartItems.length > 0) {
      const maxMoney = Math.max(1, ...moneyChartItems.map((it) => it.value));
      reportBlocks.push({
        type: 'mini_chart',
        variant: 'bar',
        title: `${monthLabelBn} — আয়, ওভারটাইম ও খরচ (বার চার্ট)`,
        items: moneyChartItems.map((it) => ({
          ...it,
          percent: it.value > 0 ? Math.max(8, Math.round((it.value / maxMoney) * 100)) : 0,
        })),
      });
    } else if (monthAtt.length > 0 || otSum.monthlyHours > 0) {
      const workItems = [
        {
          label: 'উপস্থিত',
          value: att.presentDays,
          valueLabel: `${toBengaliDigits(att.presentDays)} দিন`,
          tone: 'emerald' as const,
        },
        {
          label: 'অনুপস্থিত',
          value: att.absentDays,
          valueLabel: `${toBengaliDigits(att.absentDays)} দিন`,
          tone: 'rose' as const,
        },
        {
          label: 'দেরি',
          value: att.lateDays,
          valueLabel: `${toBengaliDigits(att.lateDays)} দিন`,
          tone: 'amber' as const,
        },
        {
          label: 'ওটি ঘণ্টা',
          value: otSum.monthlyHours,
          valueLabel: formatExactHours(otSum.monthlyHours, 'bn'),
          tone: 'sky' as const,
        },
      ];
      const maxWork = Math.max(1, ...workItems.map((w) => w.value));
      reportBlocks.push({
        type: 'mini_chart',
        variant: 'bar',
        title: `${monthLabelBn} — হাজিরা ও ওভারটাইম চিত্র`,
        items: workItems.map((w) => ({
          ...w,
          percent: w.value > 0 ? Math.max(10, Math.round((w.value / maxWork) * 100)) : 4,
        })),
      });
    }

    if (monthExp.length > 0 && totalExp > 0) {
      const catMap = new Map<ExpenseCategory, number>();
      for (const e of monthExp) {
        const cat = (e.category || 'other') as ExpenseCategory;
        catMap.set(cat, roundCurrency((catMap.get(cat) || 0) + (Number(e.amount) || 0)));
      }
      const tones: Array<'emerald' | 'teal' | 'amber' | 'sky' | 'rose'> = [
        'emerald',
        'teal',
        'amber',
        'sky',
        'rose',
      ];
      const sortedAll = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
      const donutEntries: Array<{ label: string; amt: number }> = [];
      if (sortedAll.length <= 5) {
        for (const [cat, amt] of sortedAll) {
          donutEntries.push({ label: getExpenseCategoryLabel(cat, 'bn'), amt: roundCurrency(amt) });
        }
      } else {
        for (const [cat, amt] of sortedAll.slice(0, 4)) {
          donutEntries.push({ label: getExpenseCategoryLabel(cat, 'bn'), amt: roundCurrency(amt) });
        }
        const restSum = roundCurrency(sortedAll.slice(4).reduce((s, [, amt]) => s + amt, 0));
        if (restSum > 0) {
          const existingOther = donutEntries.find((entry) => entry.label === 'অন্যান্য');
          if (existingOther) {
            existingOther.amt = roundCurrency(existingOther.amt + restSum);
          } else {
            donutEntries.push({ label: 'অন্যান্য', amt: restSum });
          }
        }
      }
      reportBlocks.push({
        type: 'mini_chart',
        variant: 'donut',
        title: 'খরচের খাতভিত্তিক চিত্র',
        centerLabel: 'মোট খরচ',
        centerValue: formatBDT(totalExp, 'bn'),
        items: donutEntries.map((entry, idx) => ({
          label: entry.label,
          value: entry.amt,
          valueLabel: formatBDT(entry.amt, 'bn'),
          percent: Math.round((entry.amt / totalExp) * 100),
          tone: tones[idx % tones.length],
        })),
      });
    }

    const salVoiceBn = salSummary
      ? `, এবং আনুমানিক বেতন ${formatBDT(salSummary.totals.estimatedNetPayable, 'bn')}`
      : '';
    const compareVoiceBn =
      hasPrevData && prevTotalExp > 0
        ? ` আগের মাসের চেয়ে খরচ ${
            totalExp > prevTotalExp
              ? `${formatBDT(totalExp - prevTotalExp, 'bn')} বেড়েছে`
              : totalExp < prevTotalExp
              ? `${formatBDT(prevTotalExp - totalExp, 'bn')} কমেছে`
              : 'সমান আছে'
          }।`
        : '';
    const salPartEn = salSummary
      ? `, estimated net salary ${formatBDT(salSummary.totals.estimatedNetPayable, 'en')}`
      : '';

    return {
      type: 'query',
      hasData: true,
      replyBn: `### ${monthLabelBn} মাসের রিপোর্ট\nএই মাসে উপস্থিতি ${toBengaliDigits(
        att.presentDays
      )} দিন, ওভারটাইম ${formatExactHours(otSum.monthlyHours, 'bn')}${salVoiceBn}। মোট খরচ ${formatBDT(
        totalExp,
        'bn'
      )}।${compareVoiceBn}`,
      replyEn: `### ${monthLabelEn} Report\nPresent ${att.presentDays} days, overtime ${formatExactHours(
        otSum.monthlyHours,
        'en'
      )}${salPartEn}. Total expenses ${formatBDT(totalExp, 'en')}.`,
      richBlocks: reportBlocks,
      navigate: { tab: 'more', sub: 'reports', labelBn: 'রিপোর্ট পেজ', labelEn: 'Reports Page' },
    };
  }

  // 1. Overtime query
  if (contextDomain === 'overtime' || /(ওভারটাইম|ওটি|overtime|\bot\b)/.test(normalized)) {
    const otRecords = snapshot.overtime.filter((r) => r.month === targetMonth);
    const todayOt = snapshot.overtime.filter((r) => r.date === snapshot.todayISO);
    if (isTodayScope) {
      if (todayOt.length === 0) {
        return {
          type: 'query',
          hasData: false,
          replyBn: `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'bn')} ওভারটাইমের কোনো তথ্য নেই।`,
          replyEn: `No overtime data found for ${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'en')}.`,
          navigate: { tab: 'overtime', labelBn: 'ওভারটাইম দেখুন', labelEn: 'Open Overtime' },
        };
      }
      const sum = summarizeOvertimeRecords(snapshot.overtime, targetMonth, snapshot.todayISO);
      return {
        type: 'query',
        hasData: true,
        replyBn: `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'bn')}: ওভারটাইম **${formatExactHours(
          sum.dailyHours,
          'bn'
        )}**, আনুমানিক আয় **${formatBDT(sum.dailyEarnings, 'bn')}**।`,
        replyEn: `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'en')}: Overtime **${formatExactHours(
          sum.dailyHours,
          'en'
        )}**, estimated **${formatBDT(sum.dailyEarnings, 'en')}**.`,
        navigate: { tab: 'overtime', labelBn: 'ওভারটাইম দেখুন', labelEn: 'Open Overtime' },
      };
    }

    if (otRecords.length === 0) {
      return {
        type: 'query',
        hasData: false,
        replyBn: `${monthLabelBn} মাসে ওভারটাইমের কোনো তথ্য নেই।`,
        replyEn: `No overtime data found for ${monthLabelEn}.`,
        navigate: { tab: 'overtime', labelBn: 'ওভারটাইম দেখুন', labelEn: 'Open Overtime' },
      };
    }
    const sum = summarizeOvertimeRecords(snapshot.overtime, targetMonth, snapshot.todayISO);
    return {
      type: 'query',
      hasData: true,
      replyBn: `${monthLabelBn} মাসে মোট ওভারটাইম: **${formatExactHours(
        sum.monthlyHours,
        'bn'
      )}** (${toBengaliDigits(otRecords.length)} দিন), আনুমানিক আয় **${formatBDT(
        sum.monthlyEarnings,
        'bn'
      )}**।`,
      replyEn: `${monthLabelEn} total overtime: **${formatExactHours(sum.monthlyHours, 'en')}** (${
        otRecords.length
      } days), estimated **${formatBDT(sum.monthlyEarnings, 'en')}**.`,
      richBlocks: [
        {
          type: 'table',
          title: `${monthLabelBn} — ওভারটাইম হিসাব`,
          headers: ['বিবরণ', 'মান'],
          rows: [
            ['মোট দিন', `${toBengaliDigits(otRecords.length)} দিন`],
            ['মোট ঘণ্টা', formatExactHours(sum.monthlyHours, 'bn')],
            ['আনুমানিক আয়', formatBDT(sum.monthlyEarnings, 'bn')],
          ],
          highlightLastRow: true,
        },
      ],
      navigate: { tab: 'overtime', labelBn: 'ওভারটাইম দেখুন', labelEn: 'Open Overtime' },
    };
  }

  // 2. Attendance query
  if (
    contextDomain === 'attendance' ||
    /(হাজিরা|হাজির|উপস্থিত|অনুপস্থিত|ছুটি|দেরি|attendance|present|absent|leave)/.test(normalized)
  ) {
    const monthAtt = snapshot.attendance.filter((a) => a.month === targetMonth);
    if (monthAtt.length === 0) {
      return {
        type: 'query',
        hasData: false,
        replyBn: `${monthLabelBn} মাসে হাজিরার কোনো তথ্য নেই।`,
        replyEn: `No attendance data found for ${monthLabelEn}.`,
        navigate: { tab: 'attendance', labelBn: 'হাজিরা দেখুন', labelEn: 'Open Attendance' },
      };
    }
    const att = summarizeAttendanceForMonth(monthAtt);
    const totalMarked = Math.max(1, att.presentDays + att.lateDays + att.absentDays);
    const attRate = Math.round(((att.presentDays + att.lateDays) / totalMarked) * 100);
    return {
      type: 'query',
      hasData: true,
      replyBn: `${monthLabelBn} মাসের হাজিরা: উপস্থিত **${toBengaliDigits(
        att.presentDays
      )} দিন**, দেরি **${toBengaliDigits(att.lateDays)} দিন**, অনুপস্থিত **${toBengaliDigits(
        att.absentDays
      )} দিন**, ছুটি **${toBengaliDigits(att.approvedLeaveDays)} দিন**, সাপ্তাহিক ছুটি **${toBengaliDigits(
        att.weeklyHolidays
      )} দিন**।`,
      replyEn: `${monthLabelEn} attendance: Present **${att.presentDays}d**, Late **${att.lateDays}d**, Absent **${att.absentDays}d**, Leave **${att.approvedLeaveDays}d**, Weekly holiday **${att.weeklyHolidays}d**.`,
      richBlocks: [
        {
          type: 'table',
          title: `${monthLabelBn} — হাজিরার সারাংশ`,
          headers: ['অবস্থা', 'দিন'],
          rows: [
            ['উপস্থিত', `${toBengaliDigits(att.presentDays)} দিন`],
            ['দেরি', `${toBengaliDigits(att.lateDays)} দিন`],
            ['অনুপস্থিত', `${toBengaliDigits(att.absentDays)} দিন`],
            ['অনুমোদিত ছুটি', `${toBengaliDigits(att.approvedLeaveDays)} দিন`],
            ['সাপ্তাহিক ছুটি', `${toBengaliDigits(att.weeklyHolidays)} দিন`],
          ],
        },
        {
          type: 'progress',
          label: 'উপস্থিতির হার',
          valueLabel: `${toBengaliDigits(attRate)}%`,
          percent: attRate,
          tone: attRate >= 85 ? 'emerald' : attRate >= 65 ? 'amber' : 'rose',
        },
      ],
      navigate: { tab: 'attendance', labelBn: 'হাজিরা দেখুন', labelEn: 'Open Attendance' },
    };
  }

  // 3. Salary query
  if (contextDomain === 'salary' || /(বেতন|স্যালারি|salary|pay|আয়|আয়)/.test(normalized)) {
    const monthSalaryRec = snapshot.salaryRecords.find((s) => s.month === targetMonth) || null;
    const monthAtt = snapshot.attendance.filter((a) => a.month === targetMonth);
    const monthPayments = snapshot.payments.filter((p) => p.month === targetMonth);
    const hasAnyBase =
      Number(snapshot.profile.basicSalary) > 0 ||
      Number(snapshot.profile.grossSalary) > 0 ||
      Boolean(monthSalaryRec) ||
      monthPayments.length > 0;

    if (!hasAnyBase) {
      return {
        type: 'query',
        hasData: false,
        replyBn: `${monthLabelBn} মাসে বেতনের কোনো তথ্য নেই — এই তথ্য এখনো যোগ করা হয়নি। চাইলে এখনই বেতন সেটিংস বা পেমেন্ট যোগ করতে পারেন।`,
        replyEn: `No salary data has been added yet for ${monthLabelEn}. You can add your salary settings or a payment now.`,
        navigate: { tab: 'salary', labelBn: 'বেতন ট্যাব খুলুন', labelEn: 'Open Salary' },
      };
    }

    const otSum = summarizeOvertimeRecords(snapshot.overtime, targetMonth, snapshot.todayISO);
    const salSummary = computeMonthlySalarySummary({
      profile: snapshot.profile,
      salaryRecord: monthSalaryRec,
      monthAttendance: monthAtt,
      otSummary: { monthlyHours: otSum.monthlyHours, monthlyEarnings: otSum.monthlyEarnings },
    });
    const netPayable = salSummary.totals.estimatedNetPayable;
    const paySummary = summarizeMonthlyPayments(netPayable, monthPayments);
    const receivedPct =
      netPayable > 0 ? Math.min(100, Math.round((paySummary.totalReceived / netPayable) * 100)) : 0;

    const salBlocks: XonaRichBlock[] = [
      {
        type: 'table',
        title: `${monthLabelBn} — বেতন বিশ্লেষণ`,
        headers: ['বিবরণ', 'টাকা'],
        rows: [
          ['মূল ও ভাতা (মোট)', formatBDT(salSummary.wageBase, 'bn')],
          ['ওভারটাইম আয়', formatBDT(otSum.monthlyEarnings, 'bn')],
          ...(salSummary.deductionsTotal > 0
            ? [['মোট কর্তন', `-${formatBDT(salSummary.deductionsTotal, 'bn')}`]]
            : []),
          ['আনুমানিক প্রাপ্য', formatBDT(netPayable, 'bn')],
          ['প্রাপ্ত', formatBDT(paySummary.totalReceived, 'bn')],
          ['বাকি', formatBDT(paySummary.outstandingBalance, 'bn')],
        ],
        highlightLastRow: true,
      },
    ];
    if (netPayable > 0) {
      salBlocks.push({
        type: 'progress',
        label: 'বেতন প্রাপ্তির অগ্রগতি',
        valueLabel: `${toBengaliDigits(receivedPct)}%`,
        percent: receivedPct,
        tone: receivedPct >= 100 ? 'emerald' : receivedPct > 0 ? 'amber' : 'emerald',
        subtext: `প্রাপ্ত ${formatBDT(paySummary.totalReceived, 'bn')} / প্রাপ্য ${formatBDT(netPayable, 'bn')}`,
      });
    }

    return {
      type: 'query',
      hasData: true,
      replyBn: `${monthLabelBn} মাসের বেতন: আনুমানিক প্রাপ্য **${formatBDT(
        netPayable,
        'bn'
      )}**, পেয়েছেন **${formatBDT(paySummary.totalReceived, 'bn')}**, বাকি **${formatBDT(
        paySummary.outstandingBalance,
        'bn'
      )}** (ওভারটাইমসহ)।`,
      replyEn: `${monthLabelEn} salary: Net payable **${formatBDT(
        netPayable,
        'en'
      )}**, Received **${formatBDT(paySummary.totalReceived, 'en')}**, Due **${formatBDT(
        paySummary.outstandingBalance,
        'en'
      )}** (incl. OT).`,
      richBlocks: salBlocks,
      navigate: { tab: 'salary', labelBn: 'বেতন ট্যাব খুলুন', labelEn: 'Open Salary' },
    };
  }

  // 4. Expense query
  if (contextDomain === 'expenses' || /(খরচ|বাজার|ব্যয়|ব্যয়|expense|spent)/.test(normalized)) {
    const filtered = isTodayScope
      ? snapshot.expenses.filter((e) => e.date === snapshot.todayISO)
      : snapshot.expenses.filter((e) => e.month === targetMonth);

    if (filtered.length === 0) {
      return {
        type: 'query',
        hasData: false,
        replyBn: isTodayScope
          ? `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'bn')} খরচের কোনো তথ্য নেই।`
          : `${monthLabelBn} মাসে খরচের কোনো তথ্য নেই।`,
        replyEn: isTodayScope
          ? `No expense data found for ${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'en')}.`
          : `No expense data found for ${monthLabelEn}.`,
        navigate: { tab: 'expenses', labelBn: 'হিসাব দেখুন', labelEn: 'Open Accounts' },
      };
    }

    const total = roundCurrency(filtered.reduce((acc, e) => acc + (Number(e.amount) || 0), 0));
    const expBlocks: XonaRichBlock[] = [];
    if (total > 0) {
      const catMap = new Map<ExpenseCategory, number>();
      for (const e of filtered) {
        const cat = (e.category || 'other') as ExpenseCategory;
        catMap.set(cat, roundCurrency((catMap.get(cat) || 0) + (Number(e.amount) || 0)));
      }
      const tones: Array<'emerald' | 'teal' | 'amber' | 'sky' | 'rose'> = [
        'emerald',
        'teal',
        'amber',
        'sky',
        'rose',
      ];
      const sortedCats = Array.from(catMap.entries()).sort((a, b) => b[1] - a[1]);
      const topCats = sortedCats.length > 5 ? sortedCats.slice(0, 4) : sortedCats;
      const overflowAmt =
        sortedCats.length > 5
          ? roundCurrency(sortedCats.slice(4).reduce((acc, [, amt]) => acc + amt, 0))
          : 0;
      const chartEntries: Array<{ label: string; amt: number }> = topCats.map(([cat, amt]) => ({
        label: getExpenseCategoryLabel(cat, 'bn'),
        amt,
      }));
      if (overflowAmt > 0) {
        const existingOther = chartEntries.find((entry) => entry.label === 'অন্যান্য');
        if (existingOther) {
          existingOther.amt = roundCurrency(existingOther.amt + overflowAmt);
        } else {
          chartEntries.push({ label: 'অন্যান্য', amt: overflowAmt });
        }
      }
      expBlocks.push({
        type: 'mini_chart',
        title: isTodayScope ? 'আজকের খরচের খাত' : `${monthLabelBn} — খরচের খাত`,
        items: chartEntries.map(({ label, amt }, idx) => ({
          label,
          value: amt,
          valueLabel: formatBDT(amt, 'bn'),
          percent: total > 0 ? Math.round((amt / total) * 100) : 0,
          tone: tones[idx % tones.length],
        })),
      });
    }

    const budgetTarget = Number(snapshot.profile.monthlyBudgetTarget) || 0;
    if (!isTodayScope && budgetTarget > 0) {
      const pct = Math.round((total / budgetTarget) * 100);
      expBlocks.push({
        type: 'progress',
        label: 'মাসিক বাজেট ব্যবহার',
        valueLabel: `${toBengaliDigits(pct)}%`,
        percent: pct,
        tone: pct >= 95 ? 'rose' : pct >= 75 ? 'amber' : 'emerald',
        subtext: `খরচ ${formatBDT(total, 'bn')} / বাজেট ${formatBDT(budgetTarget, 'bn')}`,
      });
    }

    return {
      type: 'query',
      hasData: true,
      replyBn: isTodayScope
        ? `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'bn')} মোট খরচ: **${formatBDT(
            total,
            'bn'
          )}** (${toBengaliDigits(filtered.length)}টি এন্ট্রি)।`
        : `${monthLabelBn} মাসে মোট খরচ: **${formatBDT(total, 'bn')}** (${toBengaliDigits(
            filtered.length
          )}টি এন্ট্রি)।`,
      replyEn: isTodayScope
        ? `${formatXonaShortDate(snapshot.todayISO, snapshot.todayISO, 'en')} total expense: **${formatBDT(
            total,
            'en'
          )}** (${filtered.length} entries).`
        : `${monthLabelEn} total expense: **${formatBDT(total, 'en')}** (${filtered.length} entries).`,
      richBlocks: expBlocks,
      navigate: { tab: 'expenses', labelBn: 'হিসাব দেখুন', labelEn: 'Open Accounts' },
    };
  }

  // 5. Loan query
  if (contextDomain === 'personal_loans' || /(ধার|দেনা|পাওনা|লোন|loan)/.test(normalized)) {
    const activeLoans = snapshot.loans.filter((l) => !l.isArchived);
    if (activeLoans.length === 0) {
      return {
        type: 'query',
        hasData: false,
        replyBn: 'ধার-দেনার কোনো তথ্য নেই।',
        replyEn: 'No loan records found.',
        navigate: { tab: 'expenses', sub: 'personal_loans', labelBn: 'ধার-দেনা দেখুন', labelEn: 'Open Loans' },
      };
    }
    const sum = summarizeAllPersonalLoans(activeLoans, snapshot.todayISO);
    return {
      type: 'query',
      hasData: true,
      replyBn: `ধার-দেনার হিসাব: আপনি পাবেন **${formatBDT(
        sum.totalToReceive,
        'bn'
      )}**, আপনি দেবেন **${formatBDT(sum.totalToRepay, 'bn')}**।`,
      replyEn: `Loan summary: Receivable **${formatBDT(sum.totalToReceive, 'en')}**, Payable **${formatBDT(
        sum.totalToRepay,
        'en'
      )}**.`,
      richBlocks: [
        {
          type: 'table',
          title: 'ধার-দেনার সারসংক্ষেপ',
          headers: ['ধরন', 'টাকা'],
          rows: [
            ['আপনি পাবেন', formatBDT(sum.totalToReceive, 'bn')],
            ['আপনি দেবেন', formatBDT(sum.totalToRepay, 'bn')],
          ],
          highlightLastRow: false,
        },
      ],
      navigate: { tab: 'expenses', sub: 'personal_loans', labelBn: 'ধার-দেনা দেখুন', labelEn: 'Open Loans' },
    };
  }

  return null;
}

/** Builds the exact Bangla/English duplicate-OT reminder prompt (card + voice single source of truth). */
export function buildDuplicateOtReminderText(
  dateISO: string,
  todayISO: string,
  existingHours: number,
  lang: 'bn' | 'en'
): string {
  const hrsText = formatExactHours(existingHours, lang);
  if (lang === 'bn') {
    const prefix =
      dateISO === todayISO
        ? 'আজ'
        : `${formatXonaShortDate(dateISO, todayISO, 'bn')} তারিখে`;
    return `${prefix} ইতিমধ্যে ${hrsText} OT যোগ আছে — বদলাবেন, যোগ করবেন, নাকি রাখবেন?`;
  }
  const prefix =
    dateISO === todayISO
      ? 'Today'
      : `On ${formatXonaShortDate(dateISO, todayISO, 'en')},`;
  return `${prefix} already has ${hrsText} OT saved — replace, add, or keep?`;
}

function buildOvertimeProposal(params: {
  operation: XonaActionOperation;
  dateISO: string;
  hours: number;
  notes: string;
  rawTranscript: string;
  snapshot: XonaDataSnapshot;
  existingRecord?: OvertimeRecord;
}): XonaActionProposal {
  const { operation, dateISO, hours, notes, rawTranscript, snapshot, existingRecord } = params;
  const profile = snapshot.profile;
  const wageBase = profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;
  const customRate =
    profile.otCalculationMode === 'manual' && Number(profile.otCustomHourlyRate) > 0
      ? Number(profile.otCustomHourlyRate)
      : undefined;
  const est = calculateOvertimeEstimate(
    wageBase,
    profile.otDivisor || 208,
    profile.otMultiplier || 2,
    hours,
    customRate
  );
  const hourlyRate = est.hourlyRate > 0 ? est.hourlyRate : getEffectiveHourlyOtRate(profile);
  const estimatedEarnings = est.estimatedEarnings > 0 ? est.estimatedEarnings : roundCurrency(hourlyRate * hours);
  const isFri = isFridayISO(dateISO);

  let duplicateWarningBn: string | undefined;
  let duplicateWarningEn: string | undefined;
  let oldValueSummaryBn: string | undefined;
  let oldValueSummaryEn: string | undefined;

  if (existingRecord) {
    oldValueSummaryBn = `ওভারটাইম ${formatExactHours(existingRecord.approvedHours, 'bn')} (${formatBDT(
      existingRecord.estimatedEarnings,
      'bn'
    )})`;
    oldValueSummaryEn = `Overtime ${formatExactHours(existingRecord.approvedHours, 'en')} (${formatBDT(
      existingRecord.estimatedEarnings,
      'en'
    )})`;
    if (operation !== 'delete') {
      duplicateWarningBn = buildDuplicateOtReminderText(
        dateISO,
        snapshot.todayISO,
        existingRecord.approvedHours,
        'bn'
      );
      duplicateWarningEn = buildDuplicateOtReminderText(
        dateISO,
        snapshot.todayISO,
        existingRecord.approvedHours,
        'en'
      );
    }
  }

  return {
    id: makeProposalId(),
    operation: existingRecord && operation === 'create' ? 'update' : operation,
    kind: 'overtime',
    date: dateISO,
    existingId: existingRecord?.id,
    hours: roundCurrency(hours),
    hourlyRate,
    estimatedEarnings,
    fridayChoiceNeeded: isFri && operation !== 'delete',
    notes,
    rawTranscript,
    duplicateWarningBn,
    duplicateWarningEn,
    oldValueSummaryBn,
    oldValueSummaryEn,
    previousRecord: existingRecord ? { ...existingRecord } : undefined,
  };
}

/**
 * Main deterministic parser for Bangla/English voice & text actions.
 * Strict rules:
 * - Never guesses missing amount, hours, or ambiguous alarm period.
 * - Never blocks Friday (marks fridayChoiceNeeded so UI asks holiday vs present+OT).
 * - Always checks duplicates & attaches old value snapshot for update/delete/overwrite.
 * - Never mutates protected settings (salary settings/profile/subscription/payment).
 */
export function parseXonaIntent(
  rawText: string,
  snapshot: XonaDataSnapshot,
  pendingClarification?: XonaClarificationPrompt | null,
  panelContext?: XonaPanelContext,
  history?: XonaConversationTurn[]
): XonaIntentResult {
  const text = (rawText || '').trim();
  if (!text) return { type: 'none' };

  const normalized = normalizeBanglishForIntent(toEnglishDigits(text).toLowerCase().trim());

  // RULE 1 (HIGHEST PRIORITY): GUIDE / HOW-TO / GENERAL LAW-RULE questions and greetings/smalltalk
  // ALWAYS route to built-in local answers (NEVER entry, clarification, or navigation).
  if (
    isXonaGuideQuestion(normalized) ||
    isXonaGeneralKnowledgeQuestion(normalized) ||
    isXonaSmallTalkOrGreeting(text)
  ) {
    return { type: 'none' };
  }

  // 0. If there was a pending clarification question and the user answered concisely.
  //    NEVER hijack a full sentence, question, or server complaint as a clarification answer!
  const looksLikeNewQuestionOrSentence =
    /\?/.test(normalized) ||
    normalized.split(/\s+/).filter(Boolean).length > 5 ||
    /(সার্ভার|server|কাজ\s*করছে\s*না|সমস্যা|এরর|error|অ্যাপ|app|হেল্প|help|কেন|কীভাবে|কিভাবে|কী\s*হয়েছে|কি\s*হয়েছে|বুঝিনি)/.test(
      normalized
    );

  if (
    !looksLikeNewQuestionOrSentence &&
    (pendingClarification?.pendingKind || pendingClarification?.pendingAmount)
  ) {
    if (/^(না|বাতিল|বাদ|cancel|no)$/i.test(normalized)) {
      return { type: 'none' };
    }
    if (pendingClarification.pendingKind === 'profile' && pendingClarification.pendingProfileField) {
      const field = pendingClarification.pendingProfileField;
      const asciiDigits = toEnglishDigits(text);
      const matchedPhone = asciiDigits.match(BD_PHONE_PATTERN);
      const cleanPhone = matchedPhone ? cleanExtractedPhone(matchedPhone[0]) : '';
      if (field === 'emergencyContact') {
        const namePart = stripProfileBoilerplate(asciiDigits.replace(BD_PHONE_PATTERN, ' ')).trim();
        const val = cleanPhone ? (namePart ? `${namePart} (${cleanPhone})` : cleanPhone) : text.trim().slice(0, 80);
        if (val) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { emergencyContact: val }, focusField: 'emergencyContact', rawTranscript: text, snapshot }),
          };
        }
      } else if (field === 'phone') {
        if (cleanPhone) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { phone: cleanPhone }, focusField: 'phone', rawTranscript: text, snapshot }),
          };
        }
      } else if (field === 'shiftPattern') {
        const sh = parseShiftPatternFromText(normalized);
        if (sh) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { shiftPattern: sh }, focusField: 'shiftPattern', rawTranscript: text, snapshot }),
          };
        }
      } else if (field === 'weeklyHolidayDay') {
        const wd = parseWeeklyHolidayFromText(normalized);
        if (wd) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { weeklyHolidayDay: wd }, focusField: 'weeklyHolidayDay', rawTranscript: text, snapshot }),
          };
        }
      } else if (field === 'expectedPayDay') {
        const dm = asciiDigits.match(/\b([1-9]|[12]\d|3[01])\b/);
        if (dm) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { expectedPayDay: Number(dm[1]) }, focusField: 'expectedPayDay', rawTranscript: text, snapshot }),
          };
        }
      } else {
        const val = text.trim().slice(0, 140);
        if (val) {
          return {
            type: 'action',
            proposal: buildProfileProposal({ updates: { [field]: val }, focusField: field, rawTranscript: text, snapshot }),
          };
        }
      }
    }
    const kind = pendingClarification.pendingKind;
    if (kind === 'alarm' && pendingClarification.pendingAlarmHour !== undefined) {
      if (/সকাল|ভোর|morning|\bam\b/.test(normalized)) {
        const h = pendingClarification.pendingAlarmHour;
        const h24 = h === 12 ? 0 : h;
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'alarm',
            date: pendingClarification.pendingDate || snapshot.todayISO,
            alarmTime: `${String(h24).padStart(2, '0')}:00`,
            title: 'ডিউটি অ্যালার্ম',
            rawTranscript: text,
          },
        };
      }
      if (/রাত|বিকাল|সন্ধ্যা|দুপুর|night|evening|afternoon|\bpm\b/.test(normalized)) {
        const h = pendingClarification.pendingAlarmHour;
        const h24 = h === 12 ? 12 : h + 12;
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'alarm',
            date: pendingClarification.pendingDate || snapshot.todayISO,
            alarmTime: `${String(h24).padStart(2, '0')}:00`,
            title: 'ডিউটি অ্যালার্ম',
            rawTranscript: text,
          },
        };
      }
    }

    // Strip explicit dates and weekdays BEFORE reading a follow-up number!
    const clarifyDateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    const num = parseExactMoneyOrNumber(clarifyDateInfo.cleaned);
    if (kind && num !== null && num > 0) {
      const targetDate = pendingClarification.pendingDate || snapshot.todayISO;
      if (kind === 'overtime' && num <= 16) {
        const existing = snapshot.overtime.find((o) => o.date === targetDate);
        return {
          type: 'action',
          proposal: buildOvertimeProposal({
            operation: 'create',
            dateISO: targetDate,
            hours: num,
            notes: `${toBengaliDigits(num)} ঘণ্টা ওভারটাইম`,
            rawTranscript: text,
            snapshot,
            existingRecord: existing,
          }),
        };
      }
      if (kind === 'expense') {
        const cat = pendingClarification.pendingCategory || 'other';
        const dup = snapshot.expenses.find(
          (e) => e.date === targetDate && e.category === cat && Math.abs(e.amount - num) < 0.005
        );
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'expense',
            date: targetDate,
            amount: roundCurrency(num),
            expenseCategory: cat,
            title: getExpenseCategoryLabel(cat, 'bn'),
            notes: text,
            rawTranscript: text,
            duplicateWarningBn: dup
              ? `একই তারিখে ${getExpenseCategoryLabel(cat, 'bn')} ${formatBDT(dup.amount, 'bn')} আগে থেকেই আছে।`
              : undefined,
            duplicateWarningEn: dup
              ? `Duplicate ${getExpenseCategoryLabel(cat, 'en')} ${formatBDT(dup.amount, 'en')} already exists on this date.`
              : undefined,
          },
        };
      }
      if (kind === 'income') {
        const dup = snapshot.payments.find(
          (p) => p.paymentDate === targetDate && Math.abs(p.amountReceived - num) < 0.005
        );
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'income',
            date: targetDate,
            amount: roundCurrency(num),
            paymentMethod: 'cash',
            isOtherIncome: false,
            notes: text,
            rawTranscript: text,
            duplicateWarningBn: dup
              ? `একই তারিখে ${formatBDT(dup.amountReceived, 'bn')} পেমেন্ট আগে থেকেই আছে।`
              : undefined,
            duplicateWarningEn: dup
              ? `Payment of ${formatBDT(dup.amountReceived, 'en')} already exists on this date.`
              : undefined,
          },
        };
      }
      if (kind === 'loan' && pendingClarification.pendingDirection) {
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'loan',
            date: targetDate,
            amount: roundCurrency(num),
            loanDirection: pendingClarification.pendingDirection,
            personName: pendingClarification.pendingPerson || 'অজানা ব্যক্তি',
            notes: text,
            rawTranscript: text,
          },
        };
      }
    }

    // Bare amount clarification answered with type ("খরচ", "আয়", "ধার")
    if (pendingClarification.pendingAmount && pendingClarification.pendingAmount > 0) {
      const amt = pendingClarification.pendingAmount;
      const targetDate = pendingClarification.pendingDate || snapshot.todayISO;
      if (/খরচ|বাজার|expense/.test(normalized)) {
        const cat = parseExpenseCategory(normalized);
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'expense',
            date: targetDate,
            amount: amt,
            expenseCategory: cat,
            title: text,
            notes: text,
            rawTranscript: text,
          },
        };
      }
      if (/বেতন|আয়|আয়|income|salary/.test(normalized)) {
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'income',
            date: targetDate,
            amount: amt,
            paymentMethod: parsePaymentMethod(normalized),
            isOtherIncome: !/বেতন|salary/.test(normalized),
            notes: text,
            rawTranscript: text,
          },
        };
      }
      if (/ধার\s*নিলাম|borrowed/.test(normalized)) {
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'loan',
            date: targetDate,
            amount: amt,
            loanDirection: 'borrowed',
            personName: extractLoanPerson(text) || 'অজানা ব্যক্তি',
            notes: text,
            rawTranscript: text,
          },
        };
      }
      if (/ধার\s*দিলাম|lent/.test(normalized)) {
        return {
          type: 'action',
          proposal: {
            id: makeProposalId(),
            operation: 'create',
            kind: 'loan',
            date: targetDate,
            amount: amt,
            loanDirection: 'lent',
            personName: extractLoanPerson(text) || 'অজানা ব্যক্তি',
            notes: text,
            rawTranscript: text,
          },
        };
      }
    }
  }

  // 1. Protected settings (NEVER mutate salary settings/subscription/payment/password/email)
  const protectedRes = detectProtectedSettingsIntent(normalized);
  if (protectedRes) return protectedRes;

  // 1.5 Live Profile & Shift updates (emergency contact, phone, address, shift, holiday, factory info)
  const profileRes = detectProfileUpdateIntent(text, normalized, snapshot);
  if (profileRes) return profileRes;

  // 2. Navigation intents (natural, friendly replies — never robotic "Opened Attendance." stubs!)
  const navTarget = detectNavigationTarget(normalized);
  if (navTarget) {
    const variant = text.length % 3;
    const replyBn =
      variant === 0
        ? `ঠিক আছে, আপনার জন্য ${navTarget.labelBn} পাতাটা খুলে দিলাম। এখানে কিছু বুঝতে চাইলে বলবেন!`
        : variant === 1
        ? `এই নিন, ${navTarget.labelBn} পাতা খুলে দিলাম — কোনো সাহায্য লাগলে জানাবেন।`
        : `চলে এসেছি ${navTarget.labelBn} পাতায়! কী করতে চান বলুন।`;
    const replyEn =
      variant === 0
        ? `Here you go — I took you to ${navTarget.labelEn}. Let me know if you need help here!`
        : variant === 1
        ? `Sure thing, you're now on ${navTarget.labelEn}. Ask me anytime if you'd like guidance.`
        : `Switched over to ${navTarget.labelEn}. What would you like to do here?`;
    return {
      type: 'navigate',
      target: navTarget,
      replyBn,
      replyEn,
    };
  }

  // 3. Query intents (real user data, live panel/subscription pricing, "তথ্য নেই" if empty)
  const queryRes = buildQueryResponse(normalized, snapshot, panelContext, history);
  if (queryRes) return queryRes;

  // Detect delete/edit intent verbs
  const isDelete = /(মুছে\s*দাও|মুছে\s*ফেলো|ডিলিট|বাদ\s*দাও|delete|remove)/.test(normalized);
  const isEdit = /(বদলে|পরিবর্তন\s*কর|এডিট\s*কর|আপডেট\s*কর|সংশোধন\s*কর|change|edit|update)/.test(
    normalized
  );

  // 4. NOTE intent
  if (/^(নোট|note)\b|নোট\s*(লেখো|রাখো|করো|যোগ|দাও)/.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, true);
    const cleanedNote = text
      .replace(/^(নোট\s*(লেখো|রাখো|করো|যোগ\s*করো|দাও)?\s*[:\-—]?|note\s*[:\-—]?)/i, '')
      .trim();
    if (!cleanedNote) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'নোটে কী লিখে রাখবো?',
          questionEn: 'What should I write in the note?',
          pendingKind: 'note',
          pendingDate: dateInfo.dateISO,
        },
      };
    }
    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'note',
        date: dateInfo.dateISO,
        title: cleanedNote.slice(0, 120),
        notes: `${XONA_NOTE_MARKER} ${cleanedNote}`.slice(0, 250),
        rawTranscript: text,
      },
    };
  }

  // 5. ALARM intent
  if (/(অ্যালার্ম|এলার্ম|alarm)/.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, true);
    if (isDelete) {
      const target = snapshot.alarms[0];
      if (!target) {
        return {
          type: 'query',
          hasData: false,
          replyBn: 'মুছে ফেলার মতো কোনো অ্যালার্ম নেই।',
          replyEn: 'No alarm found to delete.',
        };
      }
      return {
        type: 'action',
        proposal: {
          id: makeProposalId(),
          operation: 'delete',
          kind: 'alarm',
          date: dateInfo.dateISO,
          existingId: target.id,
          alarmTime: target.time,
          title: target.label,
          oldValueSummaryBn: `অ্যালার্ম: ${formatTime12hSimple(target.time, 'bn')} (${target.label})`,
          oldValueSummaryEn: `Alarm: ${formatTime12hSimple(target.time, 'en')} (${target.label})`,
          previousRecord: { ...target },
          rawTranscript: text,
        },
      };
    }

    const parsedTime = parseAlarmTime(dateInfo.cleaned);
    if (parsedTime.missingTime) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'কয়টার সময় অ্যালার্ম সেট করবো? (যেমন: সকাল ৭টা)',
          questionEn: 'What time should I set the alarm? (e.g. 7 AM)',
          pendingKind: 'alarm',
          pendingDate: dateInfo.dateISO,
          quickRepliesBn: ['সকাল ৭টা', 'সকাল ৮টা', 'রাত ৮টা'],
          quickRepliesEn: ['7 AM', '8 AM', '8 PM'],
        },
      };
    }
    if (parsedTime.ambiguousHour !== undefined) {
      const hBn = toBengaliDigits(parsedTime.ambiguousHour);
      return {
        type: 'clarify',
        clarification: {
          questionBn: `সকাল ${hBn}টা নাকি রাত ${hBn}টায় অ্যালার্ম দেবো?`,
          questionEn: `Should I set the alarm for ${parsedTime.ambiguousHour} AM or PM?`,
          pendingKind: 'alarm',
          pendingDate: dateInfo.dateISO,
          pendingAlarmHour: parsedTime.ambiguousHour,
          quickRepliesBn: [`সকাল ${hBn}টা`, `রাত ${hBn}টা`],
          quickRepliesEn: [`${parsedTime.ambiguousHour} AM`, `${parsedTime.ambiguousHour} PM`],
        },
      };
    }

    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'alarm',
        date: dateInfo.dateISO,
        alarmTime: parsedTime.time24,
        title: /ওটি|ওভারটাইম/.test(normalized)
          ? 'ওভারটাইম অ্যালার্ম'
          : /ওষুধ|মেডিসিন/.test(normalized)
          ? 'ওষুধ খাওয়ার সময়'
          : 'ডিউটি অ্যালার্ম',
        rawTranscript: text,
      },
    };
  }

  // 5.5. BIRTHDAY / CALENDAR EVENT intent (MUST run before generic reminder & memory!)
  if (/(জন্মদিন|বার্থডে|বর্থডে|birthday|bday|b-day)/i.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, true);
    if (!dateInfo.isExplicit) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'কোন তারিখে জন্মদিনটা ক্যালেন্ডারে সেট করবো? (যেমন: ২ ডিসেম্বর মায়ের জন্মদিন)',
          questionEn: 'Which date should I save this birthday on the calendar? (e.g., 2 December Mom birthday)',
          pendingKind: 'reminder',
          pendingDate: snapshot.todayISO,
        },
      };
    }
    const mmdd = dateInfo.dateISO.slice(5, 10);
    const cleanedName = dateInfo.cleaned
      .replace(/(মনে\s*(?:রেখো|রাখো|রাখবে|রাখবা|করিয়ে\s*দাও|করিয়ে\s*দিও|করিয়ে\s*দাও)|রিমাইন্ডার|ক্যালেন্ডারে|ক্যালেন্ডার|ইভেন্ট|সেট\s*কর[োেুন]?|যোগ\s*কর[োেুন]?|রাখ[োে]?|দাও|লিখ[োে]?|এর\s*জন্মদিন|র\s*জন্মদিন|জন্মদিনটা|জন্মদিন|বার্থডে|বর্থডে|'s\s*birthday|birthday|bday|b-day|remember|remind\s*me|set|add|save|on|for|at|calendar|event|yearly|প্রতি\s*বছর)/gi, ' ')
      .replace(/[-–—,:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const person = cleanedName.slice(0, 60);
    const titleBn = person ? `${person}-এর জন্মদিন` : 'জন্মদিন';
    const titleEn = person ? `${person}'s Birthday` : 'Birthday';
    const isEnText = !/[\u0985-\u09B9]/.test(text);
    const title = isEnText ? titleEn : titleBn;

    const existingSameDayBirthday = snapshot.reminders.find((r) => {
      if (!r.dueDate || r.dueDate.slice(5, 10) !== mmdd) return false;
      const meta = parseCalendarReminderMeta(r);
      if (meta.primaryType !== 'birthday') return false;
      if (!person) return true;
      return r.title.toLowerCase().includes(person.toLowerCase());
    });

    const encodedNotes = encodeCalendarReminderNotes(
      {
        eventKind: 'birthday',
        eventTime: 'none',
        hasTime: false,
        offsetType: 'days_before',
        offsetValue: 1,
        alarmEnabled: false,
        toneId: 'gentle_chime',
        reminderEnabled: false,
        reminderHoursBefore: 24,
      },
      person ? `${person} — প্রতি বছর রিপিট` : 'প্রতি বছর রিপিট'
    );

    if (isDelete && existingSameDayBirthday) {
      return {
        type: 'action',
        proposal: {
          id: makeProposalId(),
          operation: 'delete',
          kind: 'reminder',
          calendarEventKind: 'birthday',
          repeatYearly: true,
          date: existingSameDayBirthday.dueDate || dateInfo.dateISO,
          existingId: existingSameDayBirthday.id,
          title: existingSameDayBirthday.title,
          personName: person || existingSameDayBirthday.title,
          oldValueSummaryBn: `জন্মদিন: ${existingSameDayBirthday.title} (${formatXonaShortDate(existingSameDayBirthday.dueDate, snapshot.todayISO, 'bn')})`,
          oldValueSummaryEn: `Birthday: ${existingSameDayBirthday.title} (${formatXonaShortDate(existingSameDayBirthday.dueDate, snapshot.todayISO, 'en')})`,
          previousRecord: { ...existingSameDayBirthday },
          rawTranscript: text,
        },
      };
    }

    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: existingSameDayBirthday ? 'update' : 'create',
        kind: 'reminder',
        calendarEventKind: 'birthday',
        repeatYearly: true,
        date: dateInfo.dateISO,
        existingId: existingSameDayBirthday?.id,
        title,
        personName: person || undefined,
        notes: encodedNotes,
        duplicateWarningBn: existingSameDayBirthday
          ? `এই তারিখে আগে থেকেই "${existingSameDayBirthday.title}" জন্মদিন সেভ করা আছে — বদলাবেন, নাকি রাখবেন?`
          : undefined,
        duplicateWarningEn: existingSameDayBirthday
          ? `"${existingSameDayBirthday.title}" is already saved on this date — update or keep it?`
          : undefined,
        oldValueSummaryBn: existingSameDayBirthday
          ? `আগের তথ্য: ${existingSameDayBirthday.title}`
          : undefined,
        oldValueSummaryEn: existingSameDayBirthday
          ? `Previous: ${existingSameDayBirthday.title}`
          : undefined,
        previousRecord: existingSameDayBirthday ? { ...existingSameDayBirthday } : undefined,
        rawTranscript: text,
      },
    };
  }

  // 6. REMINDER intent
  if (/(রিমাইন্ডার|মনে\s*করিয়ে|মনে\s*করিয়ে|মনে\s*রেখো|reminder|remind)/.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, true);
    if (isDelete) {
      const target = snapshot.reminders.find((r) => !r.isCompleted) || snapshot.reminders[0];
      if (!target) {
        return {
          type: 'query',
          hasData: false,
          replyBn: 'মুছে ফেলার মতো কোনো রিমাইন্ডার নেই।',
          replyEn: 'No reminder found to delete.',
        };
      }
      return {
        type: 'action',
        proposal: {
          id: makeProposalId(),
          operation: 'delete',
          kind: 'reminder',
          date: target.dueDate || dateInfo.dateISO,
          existingId: target.id,
          title: target.title,
          oldValueSummaryBn: `রিমাইন্ডার: ${target.title} (${formatXonaShortDate(
            target.dueDate,
            snapshot.todayISO,
            'bn'
          )})`,
          oldValueSummaryEn: `Reminder: ${target.title} (${formatXonaShortDate(
            target.dueDate,
            snapshot.todayISO,
            'en'
          )})`,
          previousRecord: { ...target },
          rawTranscript: text,
        },
      };
    }
    const cleanTitle = text
      .replace(/(রিমাইন্ডার\s*(দাও|সেট\s*করো|রাখো|যোগ\s*করো)?|মনে\s*করি[য়য]ে\s*দাও|remind\s*me\s*(to)?|reminder)/gi, '')
      .trim();
    if (!cleanTitle) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'কী বিষয়ে রিমাইন্ডার মনে করিয়ে দেবো?',
          questionEn: 'What should I remind you about?',
          pendingKind: 'reminder',
          pendingDate: dateInfo.dateISO,
        },
      };
    }
    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'reminder',
        date: dateInfo.dateISO,
        title: cleanTitle.slice(0, 120),
        notes: text,
        rawTranscript: text,
      },
    };
  }

  // 7. OVERTIME intent
  if (/(ওভারটাইম|ওটি|overtime|\bot\b|ঘণ্টা\s*ডিউটি|ঘন্টা\s*ডিউটি)/.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    if (dateInfo.isFutureRejected) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'ভবিষ্যতের তারিখে ওভারটাইম যোগ করা যায় না। আজ নাকি গতকালের ওভারটাইম লিখবো?',
          questionEn: 'Overtime cannot be added for a future date. Should I log it for today or yesterday?',
          pendingKind: 'overtime',
          quickRepliesBn: ['আজকে ২ ঘণ্টা ওভারটাইম', 'গতকাল ২ ঘণ্টা ওভারটাইম'],
          quickRepliesEn: ['Today 2 hours overtime', 'Yesterday 2 hours overtime'],
        },
      };
    }

    const existing = snapshot.overtime.find((o) => o.date === dateInfo.dateISO);
    if (isDelete) {
      if (!existing) {
        return {
          type: 'query',
          hasData: false,
          replyBn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'bn')} তারিখে মুছে ফেলার মতো কোনো ওভারটাইম নেই।`,
          replyEn: `No overtime record found on ${formatXonaShortDate(
            dateInfo.dateISO,
            snapshot.todayISO,
            'en'
          )} to delete.`,
        };
      }
      return {
        type: 'action',
        proposal: buildOvertimeProposal({
          operation: 'delete',
          dateISO: dateInfo.dateISO,
          hours: existing.approvedHours,
          notes: existing.notes,
          rawTranscript: text,
          snapshot,
          existingRecord: existing,
        }),
      };
    }

    const hours = parseExactMoneyOrNumber(dateInfo.cleaned);
    if (hours === null || hours <= 0 || hours > 16) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'bn')} — কত ঘণ্টা ওভারটাইম যোগ করবো?`,
          questionEn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'en')} — how many hours of overtime?`,
          pendingKind: 'overtime',
          pendingDate: dateInfo.dateISO,
          quickRepliesBn: ['১ ঘণ্টা', '২ ঘণ্টা', '২.৫ ঘণ্টা', '৩ ঘণ্টা'],
          quickRepliesEn: ['1', '2', '2.5', '3'],
        },
      };
    }

    return {
      type: 'action',
      proposal: buildOvertimeProposal({
        operation: isEdit && existing ? 'update' : 'create',
        dateISO: dateInfo.dateISO,
        hours,
        notes: `${toBengaliDigits(hours)} ঘণ্টা ওভারটাইম`,
        rawTranscript: text,
        snapshot,
        existingRecord: existing,
      }),
    };
  }

  // 8. ATTENDANCE intent (ENTRY only if user states own fact or explicit attendance action — NEVER questions!)
  if (/(হাজিরা|হাজির|উপস্থিত|অনুপস্থিত|দেরি|ছুটি|সাপ্তাহিক\s*ছুটি|সরকারি\s*ছুটি|attendance|present|absent|late|leave)/.test(normalized)) {
    const looksLikeQuestion =
      /\?/.test(normalized) ||
      /(কী|কি(?:\s|$|\?)|কেন|কয়দিন|কয়দিন|কতদিন|কোন\s*দিন|কবে|কত\b|আইন|নিয়ম|নিয়ম|বিধি|ধারা|সূত্র|tab|ট্যাব|পেজ|page|\bwhy\b|\bwhat\b|\bwhen\b|how\s*many|\blaw\b|\brule\b)/.test(
        normalized
      );
    const hasPersonalFactVerb =
      /(নিয়েছি|নিয়েছি|নিলাম|নিয়েছিলাম|নিয়েছিলাম|দিয়েছি|দিয়েছি|দিলাম|দিছি|করেছি|করলাম|হয়েছি|হয়েছি|ছিলাম|আছি|ছিল|মার্ক|সেভ|লিখ|যোগ\s*কর|mark\s+me|i\s+took|i\s+was|i\s+am\s+(?:present|absent|late|on\s+leave)|set\s+today|log\s+)/.test(
        normalized
      );
    const isShortFactPhrase =
      !looksLikeQuestion &&
      /^(?:আজ(?:কে)?|গতকাল|কাল(?:কে)?|পরশু)?\s*(?:আমি\s*)?(উপস্থিত|হাজির|অনুপস্থিত|দেরি|লেট|সাপ্তাহিক\s*ছুটি|সরকারি\s*ছুটি|ছুটি|present|absent|late|weekly\s*holiday|public\s*holiday|leave)$/.test(
        normalized
      );
    const isBareAttendanceKeyword =
      !looksLikeQuestion &&
      /^(?:আজ(?:কে)?|গতকাল|কাল(?:কে)?|পরশু)?\s*(?:হাজিরা|attendance)$/.test(normalized);
    if (
      (looksLikeQuestion && !hasPersonalFactVerb) ||
      (!hasPersonalFactVerb && !isShortFactPhrase && !isBareAttendanceKeyword && !isDelete)
    ) {
      const hasLegacyStatusWithDate =
        !looksLikeQuestion &&
        /(আজ(?:কে)?|গতকাল|কাল(?:কে)?|পরশু|\d{1,2}\s*(?:তারিখ|জানু|ফেব|মার্চ|এপ্রি|মে|জুন|জুলাই|আগস্ট|সেপ্টে|অক্টো|নভে|ডিসে))/.test(
          normalized
        ) &&
        /(উপস্থিত|হাজির|অনুপস্থিত|দেরি|লেট|সাপ্তাহিক\s*ছুটি|সরকারি\s*ছুটি|ছুটি|present|absent|late|leave)/.test(
          normalized
        );
      if (!hasLegacyStatusWithDate) {
        return { type: 'none' };
      }
    }
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    if (dateInfo.isFutureRejected) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'ভবিষ্যতের তারিখে হাজিরা দেওয়া যায় না। আজকের হাজিরা লিখবো কি?',
          questionEn: 'Attendance cannot be marked for a future date. Should I log today?',
          pendingKind: 'attendance',
          quickRepliesBn: ['আজকে উপস্থিত', 'গতকাল উপস্থিত'],
          quickRepliesEn: ['Present today', 'Present yesterday'],
        },
      };
    }

    const existing = snapshot.attendance.find((a) => a.date === dateInfo.dateISO);
    if (isDelete) {
      if (!existing) {
        return {
          type: 'query',
          hasData: false,
          replyBn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'bn')} তারিখে মুছে ফেলার মতো কোনো হাজিরা নেই।`,
          replyEn: `No attendance record found on ${formatXonaShortDate(
            dateInfo.dateISO,
            snapshot.todayISO,
            'en'
          )} to delete.`,
        };
      }
      return {
        type: 'action',
        proposal: {
          id: makeProposalId(),
          operation: 'delete',
          kind: 'attendance',
          date: dateInfo.dateISO,
          existingId: existing.id,
          attendanceStatus: existing.status,
          oldValueSummaryBn: `হাজিরা: ${getAttendanceStatusLabel(existing.status, 'bn')}`,
          oldValueSummaryEn: `Attendance: ${getAttendanceStatusLabel(existing.status, 'en')}`,
          previousRecord: { ...existing },
          rawTranscript: text,
        },
      };
    }

    let status: AttendanceStatus | null = null;
    if (/অনুপস্থিত|absent|অ্যাবসেন্ট/.test(normalized)) status = 'absent';
    else if (/দেরি|লেট|late/.test(normalized)) status = 'late';
    else if (/সরকারি\s*ছুটি|public\s*holiday/.test(normalized)) status = 'public_holiday';
    else if (/সাপ্তাহিক\s*ছুটি|weekly\s*holiday/.test(normalized)) status = 'weekly_holiday';
    else if (/ছুটি|leave/.test(normalized)) status = 'approved_leave';
    else if (
      /উপস্থিত|present|প্রেজেন্ট|ডিউটি\s*কর|(?:আজ(?:কে)?|গতকাল|কাল|আমি)\s*হাজির(?![\u0980-\u09FF])|হাজির\s*(?:আছি|ছিলাম|হয়েছি|হয়েছি|দিলাম|দিয়েছি|দিয়েছি|দিছি)/.test(
        normalized
      )
    ) {
      status = 'present';
    }

    const isFri = isFridayISO(dateInfo.dateISO);
    if (status === null) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'bn')} — উপস্থিত, অনুপস্থিত নাকি ছুটি হিসেবে লিখবো?`,
          questionEn: `${formatXonaShortDate(dateInfo.dateISO, snapshot.todayISO, 'en')} — Present, Absent, or Leave?`,
          pendingKind: 'attendance',
          pendingDate: dateInfo.dateISO,
          quickRepliesBn: isFri
            ? ['আজকে সাপ্তাহিক ছুটি', 'আজকে উপস্থিত']
            : ['আজকে উপস্থিত', 'আজকে অনুপস্থিত', 'আজকে ছুটি'],
          quickRepliesEn: isFri
            ? ['Weekly holiday', 'Present']
            : ['Present', 'Absent', 'Leave'],
        },
      };
    }

    const oldAttBn = existing ? `হাজিরা: ${getAttendanceStatusLabel(existing.status, 'bn')}` : undefined;
    const oldAttEn = existing ? `Attendance: ${getAttendanceStatusLabel(existing.status, 'en')}` : undefined;

    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: existing ? 'update' : 'create',
        kind: 'attendance',
        date: dateInfo.dateISO,
        existingId: existing?.id,
        attendanceStatus: status,
        fridayChoiceNeeded: isFri && status === 'present',
        notes: text,
        rawTranscript: text,
        duplicateWarningBn: existing ? `এই তারিখে আগে থেকেই ${oldAttBn} আছে — বদলে নতুন মান সেভ হবে।` : undefined,
        duplicateWarningEn: existing ? `Already recorded as ${oldAttEn} — saving will update it.` : undefined,
        oldValueSummaryBn: oldAttBn,
        oldValueSummaryEn: oldAttEn,
        previousRecord: existing ? { ...existing } : undefined,
      },
    };
  }

  // 9. LOAN intent (ধার নিলাম / দিলাম)
  if (/(ধার|লোন|ঋণ|loan|borrow|lent)/.test(normalized)) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    const amount = parseExactMoneyOrNumber(dateInfo.cleaned);
    const isBorrowed = /(নিলাম|নিয়েছি|নিয়েছি|পাইলাম|borrow)/.test(normalized);
    const isLent = /(দিলাম|দিয়েছি|দিয়েছি|পাঠাইলাম|lent|gave)/.test(normalized);
    const person = extractLoanPerson(text);

    if (!isBorrowed && !isLent) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'ধার কি নিলাম (আমি দেব), নাকি দিলাম (আমি পাব)?',
          questionEn: 'Did you borrow this loan (you owe) or lend it (owed to you)?',
          pendingKind: 'loan',
          pendingDate: dateInfo.dateISO,
          pendingAmount: amount || undefined,
          pendingPerson: person || undefined,
          quickRepliesBn: amount ? ['ধার নিলাম', 'ধার দিলাম'] : undefined,
          quickRepliesEn: amount ? ['Borrowed', 'Lent'] : undefined,
        },
      };
    }

    const direction: PersonalLoanDirection = isBorrowed ? 'borrowed' : 'lent';
    if (amount === null || amount <= 0) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: `কত টাকা ${direction === 'borrowed' ? 'ধার নিয়েছেন' : 'ধার দিয়েছেন'}?`,
          questionEn: `How much did you ${direction === 'borrowed' ? 'borrow' : 'lend'}?`,
          pendingKind: 'loan',
          pendingDate: dateInfo.dateISO,
          pendingDirection: direction,
          pendingPerson: person || 'অজানা ব্যক্তি',
          quickRepliesBn: ['৫০০ টাকা', '১,০০০ টাকা', '২,০০০ টাকা'],
          quickRepliesEn: ['500 BDT', '1,000 BDT', '2,000 BDT'],
        },
      };
    }

    const dup = snapshot.loans.find(
      (l) =>
        !l.isArchived &&
        getLoanDirection(l) === direction &&
        Math.abs(getLoanOriginalAmount(l) - amount) < 0.005 &&
        l.transactionDate === dateInfo.dateISO
    );

    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'loan',
        date: dateInfo.dateISO,
        amount: roundCurrency(amount),
        loanDirection: direction,
        personName: person || 'অজানা ব্যক্তি',
        notes: text,
        rawTranscript: text,
        duplicateWarningBn: dup
          ? `একই তারিখে ${getLoanPersonName(dup)}-এর সাথে ${formatBDT(
              getLoanOriginalAmount(dup),
              'bn'
            )} ধার আগে থেকেই আছে।`
          : undefined,
        duplicateWarningEn: dup
          ? `A loan of ${formatBDT(getLoanOriginalAmount(dup), 'en')} with ${getLoanPersonName(
              dup
            )} already exists on this date.`
          : undefined,
      },
    };
  }

  // 10. INCOME / SALARY RECEIVED intent
  if (
    /(?:(?:বেতন|স্যালারি|আয়|আয়|বোনাস|টাকা)\s*(?:পে|পাই|জমা)|(?:বেতন|স্যালারি|বোনাস)[^\n?]{0,24}(?:পেয়েছি|পেলাম|পাইছি|পাইলাম|received|got\s*paid)|জমা\s*হয়েছে|জমা\s*হয়েছে|salary\s*(?:received|got)|income\s*received|got\s*paid)/.test(
      normalized
    )
  ) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    const amount = parseExactMoneyOrNumber(dateInfo.cleaned);
    if (amount === null || amount <= 0) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: 'কত টাকা পেয়েছেন?',
          questionEn: 'How much money did you receive?',
          pendingKind: 'income',
          pendingDate: dateInfo.dateISO,
          quickRepliesBn: ['১০,০০০ টাকা', '১৫,০০০ টাকা', '২০,০০০ টাকা'],
          quickRepliesEn: ['10,000 BDT', '15,000 BDT', '20,000 BDT'],
        },
      };
    }
    const isOther = !/(বেতন|স্যালারি|salary)/.test(normalized);
    const method = parsePaymentMethod(normalized);
    const dup = snapshot.payments.find(
      (p) =>
        p.paymentDate === dateInfo.dateISO &&
        Math.abs(p.amountReceived - amount) < 0.005 &&
        isOtherIncomePayment(p) === isOther
    );
    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'income',
        date: dateInfo.dateISO,
        amount: roundCurrency(amount),
        paymentMethod: method,
        isOtherIncome: isOther,
        incomeSource: isOther ? (/বোনাস/.test(normalized) ? 'বোনাস' : 'অন্যান্য আয়') : 'বেতন',
        notes: text,
        rawTranscript: text,
        duplicateWarningBn: dup
          ? `একই তারিখে ${formatBDT(dup.amountReceived, 'bn')} আয় আগে থেকেই লেখা আছে।`
          : undefined,
        duplicateWarningEn: dup
          ? `Income of ${formatBDT(dup.amountReceived, 'en')} already exists on this date.`
          : undefined,
      },
    };
  }

  // 11. EXPENSE intent (delete last expense OR create expense)
  const isExpenseKeyword = /(খরচ|বাজার|চাল|ডাল|সবজি|মাছ|মাংস|খাবার|টিফিন|নাস্তা|বাসা\s*ভাড়া|বাসা\s*ভাড়া|ঘর\s*ভাড়া|ঘর\s*ভাড়া|রিকশা|বাস\s*ভাড়া|বাস\s*ভাড়া|গাড়ি|গাড়ি|ওষুধ|ডাক্তার|বিদ্যুৎ|গ্যাস|পানি|ইন্টারনেট|বিল|expense|spent|bazar)/.test(
    normalized
  );
  if (isExpenseKeyword) {
    const dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
    if (isDelete) {
      const candidate =
        snapshot.expenses.find((e) => e.date === dateInfo.dateISO) ||
        (/শেষের|সর্বশেষ|last/.test(normalized) ? snapshot.expenses[0] : undefined);
      if (!candidate) {
        return {
          type: 'query',
          hasData: false,
          replyBn: 'মুছে ফেলার মতো কোনো খরচের এন্ট্রি খুঁজে পাওয়া যায়নি।',
          replyEn: 'No matching expense entry found to delete.',
        };
      }
      return {
        type: 'action',
        proposal: {
          id: makeProposalId(),
          operation: 'delete',
          kind: 'expense',
          date: candidate.date,
          existingId: candidate.id,
          amount: candidate.amount,
          expenseCategory: candidate.category,
          title: candidate.description || getExpenseCategoryLabel(candidate.category, 'bn'),
          oldValueSummaryBn: `${getExpenseCategoryLabel(candidate.category, 'bn')} ${formatBDT(
            candidate.amount,
            'bn'
          )}`,
          oldValueSummaryEn: `${getExpenseCategoryLabel(candidate.category, 'en')} ${formatBDT(
            candidate.amount,
            'en'
          )}`,
          previousRecord: { ...candidate },
          rawTranscript: text,
        },
      };
    }

    const category = parseExpenseCategory(dateInfo.cleaned);
    const bazarItems = parseBazarItemList(dateInfo.cleaned);
    const itemsTotal =
      bazarItems.length >= 2
        ? roundCurrency(bazarItems.reduce((sum, item) => sum + item.amount, 0))
        : null;
    const amount = itemsTotal !== null && itemsTotal > 0 ? itemsTotal : parseExactMoneyOrNumber(dateInfo.cleaned);
    if (amount === null || amount <= 0) {
      return {
        type: 'clarify',
        clarification: {
          questionBn: `${getExpenseCategoryLabel(category, 'bn')} — কত টাকা খরচ হয়েছে?`,
          questionEn: `${getExpenseCategoryLabel(category, 'en')} — how much did you spend?`,
          pendingKind: 'expense',
          pendingDate: dateInfo.dateISO,
          pendingCategory: category,
          quickRepliesBn: ['১০০ টাকা', '২০০ টাকা', '৫০০ টাকা', '১,০০০ টাকা'],
          quickRepliesEn: ['100 BDT', '200 BDT', '500 BDT', '1,000 BDT'],
        },
      };
    }

    const dup = snapshot.expenses.find(
      (e) =>
        e.date === dateInfo.dateISO &&
        e.category === category &&
        Math.abs(e.amount - amount) < 0.005
    );

    const itemizedSummary =
      bazarItems.length >= 2
        ? bazarItems.map((it) => `${it.label} ${toBengaliDigits(it.amount)}`).join(', ')
        : undefined;

    const cleanSingleTitle = (() => {
      if (itemizedSummary) return itemizedSummary;
      const stripped = dateInfo.cleaned
        .replace(/[0-9০-৯]+(?:[.,][0-9০-৯]+)?\s*(?:টাকা|পয়সা|পয়সা|taka|tk)?/gi, ' ')
        .replace(/(?:করছি|করেছি|করলাম|হয়েছে|হয়েছে|হইছে|লিখো|লেখো|যোগ\s*করো|দাও|দিন|খরচ\s*করছি|খরচ\s*হয়েছে|expense|spent)/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return stripped || getExpenseCategoryLabel(category, 'bn');
    })();

    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'expense',
        date: dateInfo.dateISO,
        amount: roundCurrency(amount),
        expenseCategory: category,
        ...(bazarItems.length >= 2 ? { items: bazarItems } : {}),
        title: cleanSingleTitle.slice(0, 120),
        notes: cleanSingleTitle.slice(0, 200),
        rawTranscript: text,
        duplicateWarningBn: dup
          ? `একই তারিখে ${getExpenseCategoryLabel(category, 'bn')} ${formatBDT(
              dup.amount,
              'bn'
            )} আগে থেকেই আছে।`
          : undefined,
        duplicateWarningEn: dup
          ? `Duplicate ${getExpenseCategoryLabel(category, 'en')} ${formatBDT(
              dup.amount,
              'en'
            )} already exists on this date.`
          : undefined,
      },
    };
  }

  // 12. Bare explicit money amount with no clear type:
  //     First check active panel OR recent conversation history (e.g. talking about বাজার -> "৫০০ টাকা" logs expense directly).
  //     Otherwise ask ONE short clarifying question (NEVER invent a card!).
  const bareDateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, false);
  const bareMoneyText = bareDateInfo.cleaned;
  const hasExplicitCurrencyUnit = /(টাকা|taka|tk|৳|bdt)/i.test(bareMoneyText);
  const bareAmount = bareMoneyText ? parseExactMoneyOrNumber(bareMoneyText) : null;
  const isPureDateLike =
    bareDateInfo.isExplicit && !hasExplicitCurrencyUnit && bareAmount === null;
  const isBareSmallDayNumber =
    !hasExplicitCurrencyUnit &&
    /^\d{1,2}$/.test(bareMoneyText.trim()) &&
    Number(bareMoneyText.trim()) >= 1 &&
    Number(bareMoneyText.trim()) <= 31;

  const activeGuideForBare = panelContext
    ? resolveActiveXonaGuide(panelContext.activeTab, panelContext.moreSubView, panelContext.subTabs)
    : null;
  const recentForBare = inferRecentTopicInfo(history);
  const bazarInHistory = /(বাজার|চাল|ডাল|সবজি|মাছ|মাংস|খাবার|নাস্তা|টিফিন|মুদি|bazar|grocery|food)/i.test(
    recentForBare.recentText
  );

  // Guard: on Subscription panel, money queries like "৪৯ টাকা?" refer to plan pricing, NEVER personal expense clarification.
  if (activeGuideForBare?.id === 'subscriptions' && bareAmount !== null && bareAmount > 0 && hasExplicitCurrencyUnit) {
    const subBn = buildSubscriptionLivePriceReply({ panelContext, lang: 'bn' });
    const subEn = buildSubscriptionLivePriceReply({ panelContext, lang: 'en' });
    return {
      type: 'query',
      hasData: true,
      replyBn: subBn.reply,
      replyEn: subEn.reply,
      navigate: {
        tab: 'more',
        sub: 'subscriptions',
        labelBn: 'সাবস্ক্রিপশন দেখুন',
        labelEn: 'Open Subscription',
      },
    };
  }

  if (
    !isPureDateLike &&
    bareAmount !== null &&
    bareAmount > 0 &&
    (recentForBare.domain === 'expenses' || activeGuideForBare?.id === 'expenses') &&
    (hasExplicitCurrencyUnit || !isBareSmallDayNumber || bazarInHistory) &&
    !/(tab|ট্যাব|কী|কিভাবে|কীভাবে|কোথায়|কোথায়|what|how|why|\?)/.test(normalized)
  ) {
    const inferredCat: ExpenseCategory = bazarInHistory ? 'food' : 'other';
    const dup = snapshot.expenses.find(
      (e) =>
        e.date === bareDateInfo.dateISO &&
        e.category === inferredCat &&
        Math.abs(e.amount - bareAmount) < 0.005
    );
    const titleLabel = bazarInHistory
      ? 'বাজার'
      : getExpenseCategoryLabel(inferredCat, 'bn');
    return {
      type: 'action',
      proposal: {
        id: makeProposalId(),
        operation: 'create',
        kind: 'expense',
        date: bareDateInfo.dateISO,
        amount: roundCurrency(bareAmount),
        expenseCategory: inferredCat,
        title: titleLabel,
        notes: `${titleLabel} — ${text}`,
        rawTranscript: text,
        duplicateWarningBn: dup
          ? `একই তারিখে ${getExpenseCategoryLabel(inferredCat, 'bn')} ${formatBDT(
              dup.amount,
              'bn'
            )} আগে থেকেই আছে।`
          : undefined,
        duplicateWarningEn: dup
          ? `Duplicate ${getExpenseCategoryLabel(inferredCat, 'en')} ${formatBDT(
              dup.amount,
              'en'
            )} already exists on this date.`
          : undefined,
      },
    };
  }

  if (
    !isPureDateLike &&
    !isBareSmallDayNumber &&
    bareAmount !== null &&
    bareAmount > 0 &&
    hasExplicitCurrencyUnit &&
    !/(tab|ট্যাব|কী|কিভাবে|কীভাবে|কোথায়|কোথায়|what|how|why|\?)/.test(normalized)
  ) {
    return {
      type: 'clarify',
      clarification: {
        questionBn: `${formatBDT(bareAmount, 'bn')} — এটি কি খরচ, আয়, নাকি ধার হিসেবে লিখবো?`,
        questionEn: `${formatBDT(bareAmount, 'en')} — should I save this as an expense, income, or loan?`,
        pendingAmount: bareAmount,
        pendingDate: bareDateInfo.dateISO,
        // Keep pendingKind undefined so a later unrelated sentence can NEVER silently become an expense card!
        quickRepliesBn: ['খরচ', 'বেতন/আয়', 'ধার নিলাম', 'ধার দিলাম'],
        quickRepliesEn: ['Expense', 'Income', 'Borrowed', 'Lent'],
      },
    };
  }

  return { type: 'none' };
}

/**
 * Generates the exact human-friendly confirmation question text for a proposal.
 * Example: "আজ ২৪ ডিসেম্বর, বৃহস্পতিবার — ওভারটাইম ২ ঘণ্টা যোগ করবো?"
 */
export function formatProposalConfirmQuestion(
  proposal: XonaActionProposal,
  todayISO: string,
  lang: Language = 'bn'
): string {
  const dateLabel = formatXonaShortDate(proposal.date, todayISO, lang);
  const verbBn =
    proposal.operation === 'delete'
      ? 'মুছে ফেলবো?'
      : proposal.operation === 'update'
      ? 'বদলে সেভ করবো?'
      : 'যোগ করবো?';
  const verbEn =
    proposal.operation === 'delete'
      ? 'delete this?'
      : proposal.operation === 'update'
      ? 'update and save?'
      : 'add this?';

  if (lang === 'bn') {
    switch (proposal.kind) {
      case 'overtime': {
        const hrs = formatExactHours(proposal.hours || 0, 'bn');
        if (proposal.fridayChoiceNeeded) {
          return `${dateLabel} (সাপ্তাহিক ছুটি) — ওভারটাইম ${hrs} কীভাবে যোগ করবো?`;
        }
        return `${dateLabel} — ওভারটাইম ${hrs} ${verbBn}`;
      }
      case 'attendance': {
        const st = getAttendanceStatusLabel(proposal.attendanceStatus || 'present', 'bn');
        if (proposal.fridayChoiceNeeded) {
          return `${dateLabel} (সাপ্তাহিক ছুটি) — হাজিরা "${st}" নাকি "সাপ্তাহিক ছুটি" হিসেবে লিখবো?`;
        }
        return `${dateLabel} — হাজিরা "${st}" ${verbBn}`;
      }
      case 'expense': {
        const cat = getExpenseCategoryLabel(proposal.expenseCategory || 'other', 'bn');
        return `${dateLabel} — ${cat} ${formatBDT(proposal.amount || 0, 'bn')} ${verbBn}`;
      }
      case 'income': {
        const lbl = proposal.isOtherIncome
          ? proposal.incomeSource || 'অন্যান্য আয়'
          : 'বেতন পেয়েছি';
        return `${dateLabel} — ${lbl} ${formatBDT(proposal.amount || 0, 'bn')} ${verbBn}`;
      }
      case 'loan': {
        const dir = proposal.loanDirection === 'borrowed' ? 'ধার নিলাম' : 'ধার দিলাম';
        const person = proposal.personName || 'অজানা ব্যক্তি';
        return `${dateLabel} — ${person}: ${dir} ${formatBDT(proposal.amount || 0, 'bn')} ${verbBn}`;
      }
      case 'reminder':
        if (proposal.calendarEventKind === 'birthday') {
          return `${dateLabel} — "${proposal.title || 'জন্মদিন'}" (প্রতি বছর রিপিট) ক্যালেন্ডারে ${verbBn}`;
        }
        return `${dateLabel} — রিমাইন্ডার "${proposal.title || ''}" ${verbBn}`;
      case 'alarm':
        return `অ্যালার্ম ${formatTime12hSimple(proposal.alarmTime || '07:00', 'bn')} (${
          proposal.title || 'ডিউটি অ্যালার্ম'
        }) — ${proposal.operation === 'delete' ? 'মুছে ফেলবো?' : 'সেট করবো?'}`;
      case 'note':
        return `${dateLabel} — নোট "${proposal.title || ''}" ${verbBn}`;
      case 'profile': {
        const firstKey = Object.keys(proposal.profileUpdates || {})[0];
        const lbl = firstKey ? getXonaProfileFieldLabel(firstKey, 'bn') : 'প্রোফাইল তথ্য';
        const val = firstKey
          ? formatXonaProfileValue(firstKey, (proposal.profileUpdates as Record<string, unknown>)[firstKey], 'bn')
          : '';
        return `প্রোফাইলে ${lbl} "${val}" বসিয়ে সেভ করবো?`;
      }
    }
  }

  switch (proposal.kind) {
    case 'overtime': {
      const hrs = formatExactHours(proposal.hours || 0, 'en');
      if (proposal.fridayChoiceNeeded) {
        return `${dateLabel} (Weekly Holiday) — how should I log ${hrs} overtime?`;
      }
      return `${dateLabel} — Overtime ${hrs}, ${verbEn}`;
    }
    case 'attendance': {
      const st = getAttendanceStatusLabel(proposal.attendanceStatus || 'present', 'en');
      return `${dateLabel} — Attendance "${st}", ${verbEn}`;
    }
    case 'expense': {
      const cat = getExpenseCategoryLabel(proposal.expenseCategory || 'other', 'en');
      return `${dateLabel} — ${cat} ${formatBDT(proposal.amount || 0, 'en')}, ${verbEn}`;
    }
    case 'income': {
      const lbl = proposal.isOtherIncome ? proposal.incomeSource || 'Other Income' : 'Salary Received';
      return `${dateLabel} — ${lbl} ${formatBDT(proposal.amount || 0, 'en')}, ${verbEn}`;
    }
    case 'loan': {
      const dir = proposal.loanDirection === 'borrowed' ? 'Borrowed' : 'Lent';
      return `${dateLabel} — ${proposal.personName || 'Unknown'}: ${dir} ${formatBDT(
        proposal.amount || 0,
        'en'
      )}, ${verbEn}`;
    }
    case 'reminder':
      if (proposal.calendarEventKind === 'birthday') {
        return `${dateLabel} — "${proposal.title || 'Birthday'}" (repeats yearly) on calendar, ${verbEn}`;
      }
      return `${dateLabel} — Reminder "${proposal.title || ''}", ${verbEn}`;
    case 'alarm':
      return `Alarm ${formatTime12hSimple(proposal.alarmTime || '07:00', 'en')} (${
        proposal.title || 'Duty Alarm'
      }) — ${proposal.operation === 'delete' ? 'delete?' : 'set?'}`;
    case 'note':
      return `${dateLabel} — Note "${proposal.title || ''}", ${verbEn}`;
    case 'profile': {
      const firstKey = Object.keys(proposal.profileUpdates || {})[0];
      const lbl = firstKey ? getXonaProfileFieldLabel(firstKey, 'en') : 'profile field';
      const val = firstKey
        ? formatXonaProfileValue(firstKey, (proposal.profileUpdates as Record<string, unknown>)[firstKey], 'en')
        : '';
      return `Fill and save ${lbl} as "${val}" in your Profile?`;
    }
  }
}

export function formatSavedSummary(
  proposal: XonaActionProposal,
  lang: Language = 'bn'
): string {
  const isDel = proposal.operation === 'delete';
  if (lang === 'bn') {
    const suffix = isDel ? 'মুছে ফেলা হয়েছে' : proposal.operation === 'update' ? 'আপডেট হয়েছে' : 'যোগ হয়েছে';
    switch (proposal.kind) {
      case 'overtime':
        return `ওভারটাইম ${formatExactHours(proposal.hours || 0, 'bn')} ${suffix}`;
      case 'attendance':
        return `হাজিরা (${getAttendanceStatusLabel(proposal.attendanceStatus || 'present', 'bn')}) ${suffix}`;
      case 'expense':
        return `${getExpenseCategoryLabel(proposal.expenseCategory || 'other', 'bn')} ${formatBDT(
          proposal.amount || 0,
          'bn'
        )} ${suffix}`;
      case 'income':
        return `${proposal.isOtherIncome ? 'আয়' : 'বেতন'} ${formatBDT(
          proposal.amount || 0,
          'bn'
        )} ${suffix}`;
      case 'loan':
        return `ধার (${proposal.personName || 'অজানা'}) ${formatBDT(
          proposal.amount || 0,
          'bn'
        )} ${suffix}`;
      case 'reminder':
        if (proposal.calendarEventKind === 'birthday') {
          return `জন্মদিন "${proposal.title || 'জন্মদিন'}" (প্রতি বছর) ক্যালেন্ডারে ${suffix}`;
        }
        return `রিমাইন্ডার "${proposal.title || ''}" ${suffix}`;
      case 'alarm':
        return `অ্যালার্ম ${formatTime12hSimple(proposal.alarmTime || '07:00', 'bn')} ${
          isDel ? 'মুছে ফেলা হয়েছে' : 'সেট হয়েছে'
        }`;
      case 'note':
        return `নোট ${suffix}`;
      case 'profile': {
        const firstKey = Object.keys(proposal.profileUpdates || {})[0];
        const lbl = firstKey ? getXonaProfileFieldLabel(firstKey, 'bn') : 'প্রোফাইল';
        return `${lbl} ${suffix}`;
      }
    }
  }
  const suffix = isDel ? 'deleted' : proposal.operation === 'update' ? 'updated' : 'added';
  switch (proposal.kind) {
    case 'overtime':
      return `Overtime ${formatExactHours(proposal.hours || 0, 'en')} ${suffix}`;
    case 'attendance':
      return `Attendance (${getAttendanceStatusLabel(proposal.attendanceStatus || 'present', 'en')}) ${suffix}`;
    case 'expense':
      return `${getExpenseCategoryLabel(proposal.expenseCategory || 'other', 'en')} ${formatBDT(
        proposal.amount || 0,
        'en'
      )} ${suffix}`;
    case 'income':
      return `${proposal.isOtherIncome ? 'Income' : 'Salary'} ${formatBDT(
        proposal.amount || 0,
        'en'
      )} ${suffix}`;
    case 'loan':
      return `Loan (${proposal.personName || 'Unknown'}) ${formatBDT(
        proposal.amount || 0,
        'en'
      )} ${suffix}`;
    case 'reminder':
      if (proposal.calendarEventKind === 'birthday') {
        return `Birthday "${proposal.title || 'Birthday'}" (yearly repeat) ${suffix} on calendar`;
      }
      return `Reminder "${proposal.title || ''}" ${suffix}`;
    case 'alarm':
      return `Alarm ${formatTime12hSimple(proposal.alarmTime || '07:00', 'en')} ${
        isDel ? 'deleted' : 'set'
      }`;
    case 'note':
      return `Note ${suffix}`;
    case 'profile': {
      const firstKey = Object.keys(proposal.profileUpdates || {})[0];
      const lbl = firstKey ? getXonaProfileFieldLabel(firstKey, 'en') : 'Profile';
      return `${lbl} ${suffix}`;
    }
  }
}

/**
 * Builds a compact, privacy-safe summary of the worker's real saved data for the active month.
 * Never includes phone numbers, NID, passwords, or private identifiers; never invents figures.
 */
export function buildXonaUserDataSummary(
  snapshot: XonaDataSnapshot,
  panelContext?: XonaPanelContext
): string {
  const month = snapshot.selectedMonth || snapshot.currentMonthISO;
  const firstName = (snapshot.profile?.fullName || '').trim().split(/\s+/)[0] || '';
  const monthAtt = snapshot.attendance.filter((a) => a.month === month);
  const att = summarizeAttendanceForMonth(monthAtt);
  const otRecords = snapshot.overtime.filter((r) => r.month === month);
  const otSum = summarizeOvertimeRecords(snapshot.overtime, month, snapshot.todayISO);
  const monthExp = snapshot.expenses.filter((e) => e.month === month);
  const totalExp = roundCurrency(
    monthExp.reduce((s, e) => s + (Number(e.amount) || 0), 0)
  );
  const monthPayments = snapshot.payments.filter((p) => p.month === month);
  const basic = Number(snapshot.profile?.basicSalary) || 0;
  const gross = Number(snapshot.profile?.grossSalary) || 0;
  const pendingReminders = snapshot.reminders.filter((r) => !r.isCompleted).length;
  const activeAlarms = snapshot.alarms.filter((a) => a.isEnabled).length;
  const loanSum = summarizeAllPersonalLoans(snapshot.loans, snapshot.todayISO);
  const activeLoans = loanSum.lentActiveCount + loanSum.borrowedActiveCount;
  const hasSal = basic > 0 || gross > 0;
  const sal = hasSal
    ? computeMonthlySalarySummary({
        profile: snapshot.profile,
        salaryRecord: snapshot.salaryRecords.find((s) => s.month === month) || null,
        monthAttendance: monthAtt,
        otSummary: { monthlyHours: otSum.monthlyHours, monthlyEarnings: otSum.monthlyEarnings },
      })
    : null;
  const paySummary = sal
    ? summarizeMonthlyPayments(sal.totals.estimatedNetPayable, monthPayments)
    : null;

  const parts: string[] = [];
  if (firstName) parts.push(`Name=${firstName}`);
  parts.push(`Month=${month}`);
  parts.push(`Today=${snapshot.todayISO}`);
  if (monthAtt.length > 0) {
    parts.push(
      `Attendance: present ${att.presentDays}d, late ${att.lateDays}d, absent ${att.absentDays}d, leave ${att.approvedLeaveDays}d`
    );
  } else {
    parts.push('Attendance: 0 entries this month');
  }
  if (otRecords.length > 0) {
    parts.push(`Overtime: ${otSum.monthlyHours}h (est ${otSum.monthlyEarnings} BDT)`);
  } else {
    parts.push('Overtime: 0h');
  }
  parts.push(`Expenses: ${totalExp} BDT (${monthExp.length} entries)`);
  if (sal && paySummary) {
    parts.push(
      `EstNetSalary=${sal.totals.estimatedNetPayable} BDT, Received=${paySummary.totalReceived} BDT`
    );
  } else {
    parts.push('SalarySettings=not set');
  }
  if (activeLoans > 0) {
    parts.push(`ActiveLoans=${activeLoans}`);
  }
  if (pendingReminders > 0) {
    parts.push(`PendingReminders=${pendingReminders}`);
  }
  if (activeAlarms > 0) {
    parts.push(`ActiveAlarms=${activeAlarms}`);
  }
  // Include real saved user profile fields so Xona always knows user context accurately
  // Privacy-safe: never leak raw phone/emergency numbers to the external Worker.
  const p = snapshot.profile;
  if (p?.phone) parts.push('Phone=set');
  if (p?.emergencyContact) parts.push('EmergencyContact=set');
  if (p?.address) parts.push(`Address=${p.address}`);
  if (p?.factoryName) parts.push(`Factory=${p.factoryName}`);
  if (p?.designation) parts.push(`Designation=${p.designation}`);
  if (p?.shiftPattern) parts.push(`Shift=${p.shiftPattern}`);
  if (p?.weeklyHolidayDay) parts.push(`WeeklyHoliday=${p.weeklyHolidayDay}`);
  if (p?.expectedPayDay) parts.push(`PayDay=${p.expectedPayDay}`);
  const livePanel = buildPanelLiveFactsSummary(panelContext);
  if (livePanel) {
    parts.push(livePanel);
  }
  return parts.join('; ').slice(0, 960);
}

/**
 * Recomputes all date-dependent confirmation card metadata cleanly whenever a proposal's date
 * (or attendance status) changes — whether via inline <input type="date"> edit or chat correction.
 * Guarantees zero stale Friday chips, duplicate warnings, old-vs-new boxes, or operation flags.
 */
export function recomputeXonaProposalForDate(
  proposal: XonaActionProposal,
  newDateISO: string,
  snapshot: XonaDataSnapshot
): XonaActionProposal {
  if (!newDateISO || !/^\d{4}-\d{2}-\d{2}$/.test(newDateISO)) {
    return proposal;
  }

  const dateChanged = proposal.date !== newDateISO;
  const isDelete = proposal.operation === 'delete';
  const isFuture = isFutureDate(newDateISO, snapshot.todayISO);
  const isFri = isFridayISO(newDateISO);

  // Start clean: clear ALL date-derived metadata so stale warnings never linger
  const next: XonaActionProposal = {
    ...proposal,
    date: newDateISO,
    fridayChoiceNeeded: false,
    duplicateWarningBn: undefined,
    duplicateWarningEn: undefined,
    oldValueSummaryBn: undefined,
    oldValueSummaryEn: undefined,
    existingId: undefined,
    previousRecord: undefined,
    isFutureRestricted: false,
    plannedFutureConfirmed: dateChanged ? false : Boolean(proposal.plannedFutureConfirmed),
    futureWarningBn: undefined,
    futureWarningEn: undefined,
  };

  if (next.kind === 'overtime') {
    const hrs = roundCurrency(next.hours || 0);
    const profile = snapshot.profile;
    const wageBase = profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;
    const customRate =
      profile.otCalculationMode === 'manual' && Number(profile.otCustomHourlyRate) > 0
        ? Number(profile.otCustomHourlyRate)
        : undefined;
    const est = calculateOvertimeEstimate(
      wageBase,
      profile.otDivisor || 208,
      profile.otMultiplier || 2,
      hrs,
      customRate
    );
    next.hourlyRate = est.hourlyRate > 0 ? est.hourlyRate : getEffectiveHourlyOtRate(profile);
    next.estimatedEarnings =
      est.estimatedEarnings > 0 ? est.estimatedEarnings : roundCurrency((next.hourlyRate || 0) * hrs);

    const existing = snapshot.overtime.find((o) => o.date === newDateISO);
    next.operation = isDelete ? 'delete' : existing ? 'update' : 'create';
    if (existing) {
      next.existingId = existing.id;
      next.previousRecord = { ...existing };
      next.oldValueSummaryBn = `ওভারটাইম ${formatExactHours(existing.approvedHours, 'bn')} (${formatBDT(
        existing.estimatedEarnings,
        'bn'
      )})`;
      next.oldValueSummaryEn = `Overtime ${formatExactHours(existing.approvedHours, 'en')} (${formatBDT(
        existing.estimatedEarnings,
        'en'
      )})`;
      if (!isDelete) {
        next.duplicateWarningBn = buildDuplicateOtReminderText(
          newDateISO,
          snapshot.todayISO,
          existing.approvedHours,
          'bn'
        );
        next.duplicateWarningEn = buildDuplicateOtReminderText(
          newDateISO,
          snapshot.todayISO,
          existing.approvedHours,
          'en'
        );
      }
    }

    if (dateChanged) {
      next.notes = `${formatExactHours(hrs, 'bn')} ওভারটাইম`;
    }

    next.fridayChoiceNeeded = isFri && !isFuture && !isDelete;
    if (isFuture && !isDelete) {
      next.isFutureRestricted = true;
      if (dateChanged) next.plannedFutureConfirmed = false;
      next.futureWarningBn =
        'ভবিষ্যতের তারিখে সাধারণত ওভারটাইম যোগ করা যায় না। তারিখ বদলান, অথবা আগাম/পরিকল্পিত হিসেবে যোগ করতে নিচে সম্মতি দিন।';
      next.futureWarningEn =
        'Overtime cannot normally be logged for a future date. Change the date or explicitly confirm adding it as planned.';
    }
    return next;
  }

  if (next.kind === 'attendance') {
    const status = next.attendanceStatus || 'present';
    const existing = snapshot.attendance.find((a) => a.date === newDateISO);
    next.operation = isDelete ? 'delete' : existing ? 'update' : 'create';
    if (existing) {
      next.existingId = existing.id;
      next.previousRecord = { ...existing };
      const oldAttBn = `হাজিরা: ${getAttendanceStatusLabel(existing.status, 'bn')}`;
      const oldAttEn = `Attendance: ${getAttendanceStatusLabel(existing.status, 'en')}`;
      next.oldValueSummaryBn = oldAttBn;
      next.oldValueSummaryEn = oldAttEn;
      if (!isDelete) {
        next.duplicateWarningBn = `এই তারিখে আগে থেকেই ${oldAttBn} আছে — বদলে নতুন মান সেভ হবে।`;
        next.duplicateWarningEn = `Already recorded as ${oldAttEn} — saving will update it.`;
      }
    }

    if (dateChanged && (!next.notes || next.notes === proposal.rawTranscript)) {
      next.notes = getAttendanceStatusLabel(status, 'bn');
    }

    next.fridayChoiceNeeded = isFri && status === 'present' && !isFuture && !isDelete;
    if (isFuture && !isDelete) {
      next.isFutureRestricted = true;
      if (dateChanged) next.plannedFutureConfirmed = false;
      next.futureWarningBn =
        'ভবিষ্যতের তারিখে সাধারণত হাজিরা দেওয়া যায় না। তারিখ বদলান, অথবা আগাম/পরিকল্পিত হিসেবে যোগ করতে নিচে সম্মতি দিন।';
      next.futureWarningEn =
        'Attendance cannot normally be marked for a future date. Change the date or explicitly confirm adding it as planned.';
    }
    return next;
  }

  if (next.kind === 'expense') {
    next.operation = isDelete ? 'delete' : 'create';
    const cat = next.expenseCategory || 'other';
    const amt = roundCurrency(next.amount || 0);
    const dup = snapshot.expenses.find(
      (e) => e.date === newDateISO && e.category === cat && Math.abs(e.amount - amt) < 0.005
    );
    if (dup && !isDelete) {
      next.duplicateWarningBn = `একই তারিখে ${getExpenseCategoryLabel(cat, 'bn')} ${formatBDT(
        dup.amount,
        'bn'
      )} আগে থেকেই আছে।`;
      next.duplicateWarningEn = `Duplicate ${getExpenseCategoryLabel(cat, 'en')} ${formatBDT(
        dup.amount,
        'en'
      )} already exists on this date.`;
    }
    return next;
  }

  if (next.kind === 'income') {
    next.operation = isDelete ? 'delete' : 'create';
    const amt = roundCurrency(next.amount || 0);
    const isOther = Boolean(next.isOtherIncome);
    const dup = snapshot.payments.find(
      (p) =>
        p.paymentDate === newDateISO &&
        Math.abs(p.amountReceived - amt) < 0.005 &&
        isOtherIncomePayment(p) === isOther
    );
    if (dup && !isDelete) {
      next.duplicateWarningBn = `একই তারিখে ${formatBDT(dup.amountReceived, 'bn')} আয় আগে থেকেই লেখা আছে।`;
      next.duplicateWarningEn = `Income of ${formatBDT(dup.amountReceived, 'en')} already exists on this date.`;
    }
    return next;
  }

  if (next.kind === 'loan') {
    next.operation = isDelete ? 'delete' : 'create';
    const amt = roundCurrency(next.amount || 0);
    const dir = next.loanDirection || 'borrowed';
    const dup = snapshot.loans.find(
      (l) =>
        !l.isArchived &&
        getLoanDirection(l) === dir &&
        Math.abs(getLoanOriginalAmount(l) - amt) < 0.005 &&
        l.transactionDate === newDateISO
    );
    if (dup && !isDelete) {
      next.duplicateWarningBn = `একই তারিখে ${getLoanPersonName(dup)}-এর সাথে ${formatBDT(
        getLoanOriginalAmount(dup),
        'bn'
      )} ধার আগে থেকেই আছে।`;
      next.duplicateWarningEn = `A loan of ${formatBDT(getLoanOriginalAmount(dup), 'en')} with ${getLoanPersonName(
        dup
      )} already exists on this date.`;
    }
    return next;
  }

  return next;
}

export interface XonaDateCorrectionResult {
  correctedProposal: XonaActionProposal;
  replyBn: string;
  replyEn: string;
}

/**
 * Detects conversational date corrections while an active confirmation card is open
 * (e.g. "তারিখ ভুল, গতকাল ছিল", "না, ২৩ ডিসেম্বর", "wrong date, yesterday"),
 * updating the SAME confirmation card without losing hours, amount, or items.
 */
export function parseXonaProposalDateCorrection(
  rawText: string,
  activeProposal: XonaActionProposal,
  snapshot: XonaDataSnapshot
): XonaDateCorrectionResult | null {
  if (!activeProposal || activeProposal.kind === 'alarm') return null;
  const text = (rawText || '').trim();
  if (!text) return null;

  const normalized = normalizeBanglishForIntent(toEnglishDigits(text).toLowerCase().trim());

  // Never hijack guide questions, navigation commands, or data report queries
  if (isXonaGuideQuestion(normalized) || detectNavigationTarget(normalized)) return null;
  if (/(কত|কয়দিন|কয়দিন|কতগুলো|রিপোর্ট|how\s*much|how\s*many|report)/.test(normalized)) {
    return null;
  }

  // First try standard explicit date extraction (allowing future so recompute handles warning)
  let dateInfo = parseExplicitDateFromText(normalized, snapshot.todayISO, true);

  // Also support "তারিখ ২৩ ছিল" / "date 23" / "তারিখ বদলে ২৩ করো" (prefix before day number)
  if (!dateInfo.isExplicit) {
    const prefixDay = normalized.match(/(?:তারিখ(?:টা)?|date)[^\d]{0,12}(\d{1,2})\b/);
    if (prefixDay) {
      const dayVal = Number(prefixDay[1]);
      if (dayVal >= 1 && dayVal <= 31) {
        const candidate = `${snapshot.todayISO.slice(0, 7)}-${String(dayVal).padStart(2, '0')}`;
        dateInfo = {
          dateISO: candidate,
          cleaned: normalized.replace(prefixDay[0], ' ').replace(/\s+/g, ' ').trim(),
          isExplicit: true,
        };
      }
    }
  }

  if (!dateInfo.isExplicit) {
    // Even if user only says "তারিখ ভুল" / "wrong date" without giving a new date yet,
    // keep the active card intact instead of losing it or re-asking hours!
    const bareDateFixCue =
      /^(?:না[,।]?\s*)?(?:তারিখ(?:টা)?\s*(?:ভুল|বদলাও|বদলে\s*দাও|পরিবর্তন\s*করো?|ঠিক\s*নেই)|wrong\s*date|change\s*(?:the\s*)?date|date\s*(?:is\s*)?wrong)[।!?\s]*$/i;
    if (bareDateFixCue.test(normalized)) {
      return {
        correctedProposal: activeProposal,
        replyBn: 'কোন তারিখে বদলাবো বলুন — যেমন "গতকাল", "আজ", বা "২৩ ডিসেম্বর"। আপনার আগের হিসাব ঠিক আছে!',
        replyEn: 'Which date should I change it to (e.g. yesterday or 23 Dec)? Your numbers stay saved on the card below!',
      };
    }
    return null;
  }

  const hasCorrectionCue =
    /(ভুল|বদলে|বদলা|পরিবর্তন|সংশোধন|আসল|আসলে|ছিল|হবে|না\s*[,।]|wrong|change|edit|update|fix|correct|actually|instead|sorry|oops)/.test(
      normalized
    );

  // Check if user introduced a DIFFERENT kind or DIFFERENT numeric amount/hours (that would be a NEW entry)
  const residual = dateInfo.cleaned
    .replace(
      /(?:তারিখ(?:টা)?|ভুল|বদলে|বদলাও|বদলা|পরিবর্তন\s*করো?|সংশোধন\s*করো?|আসলে|আসল|ছিল|হবে|হয়েছে|হয়েছে|করো|করুন|দাও|নিন|না|ওটা|এটা|এইটা|ওটি|ওভারটাইম|হাজিরা|খরচ|বাজার|বেতন|আয়|আয়|ধার|রিমাইন্ডার|নোট|ঘণ্টা|ঘন্টা|টাকা|taka|tk|wrong|date|the|it|was|were|is|be|to|for|from|of|on|in|change|edit|update|fix|correct|actually|instead|make|set|sorry|oops|no|hours?|hrs?|overtime|attendance|expense|income|loan|reminder|note)/gi,
      ' '
    )
    // Strip dangling Bangla case suffixes left after "গতকাল" + "ের" -> "ের", etc.
    .replace(/(?:^|\s)(?:ের|তে|কে|টা|টি|র|ে)(?=$|\s)/g, ' ')
    .replace(/[,।.!?:\-—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Reject if a new different kind keyword appeared (e.g., overtime card open, user says "গতকাল বাজার ৫০০")
  const mentionsExpense = /(বাজার|খরচ|রিকশা|ওষুধ|বাসা\s*ভাড়া|expense|bazar)/.test(normalized);
  const mentionsOvertime = /(ওভারটাইম|ওটি|overtime|\bot\b)/.test(normalized);
  const mentionsAttendance = /(উপস্থিত|অনুপস্থিত|দেরি|ছুটি|present|absent|late|leave)/.test(normalized);
  if (activeProposal.kind === 'overtime' && (mentionsExpense || mentionsAttendance) && !hasCorrectionCue) {
    return null;
  }
  if (activeProposal.kind === 'expense' && (mentionsOvertime || mentionsAttendance) && !hasCorrectionCue) {
    return null;
  }
  if (activeProposal.kind === 'attendance' && (mentionsExpense || mentionsOvertime) && !hasCorrectionCue) {
    return null;
  }

  // If residual contains a leftover number, only allow if it matches the existing card's hours/amount
  const leftoverNum = parseExactMoneyOrNumber(residual);
  if (leftoverNum !== null) {
    const matchesExistingHours =
      activeProposal.hours !== undefined && Math.abs(leftoverNum - activeProposal.hours) < 0.01;
    const matchesExistingAmount =
      activeProposal.amount !== undefined && Math.abs(leftoverNum - activeProposal.amount) < 0.01;
    if (!matchesExistingHours && !matchesExistingAmount) {
      return null;
    }
  } else if (residual.length > 0 && !hasCorrectionCue) {
    // Non-empty non-correction text (e.g. a full unrelated sentence mentioning yesterday) -> don't hijack
    return null;
  }

  const correctedProposal = recomputeXonaProposalForDate(
    activeProposal,
    dateInfo.dateISO,
    snapshot
  );

  const dateLabelBn = formatXonaShortDate(correctedProposal.date, snapshot.todayISO, 'bn');
  const dateLabelEn = formatXonaShortDate(correctedProposal.date, snapshot.todayISO, 'en');

  const summaryTokenBn =
    correctedProposal.kind === 'overtime'
      ? `ওভারটাইম ${formatExactHours(correctedProposal.hours || 0, 'bn')}`
      : correctedProposal.kind === 'attendance'
      ? `হাজিরা (${getAttendanceStatusLabel(correctedProposal.attendanceStatus || 'present', 'bn')})`
      : correctedProposal.kind === 'expense' ||
        correctedProposal.kind === 'income' ||
        correctedProposal.kind === 'loan'
      ? formatBDT(correctedProposal.amount || 0, 'bn')
      : correctedProposal.title || 'এন্ট্রি';

  const summaryTokenEn =
    correctedProposal.kind === 'overtime'
      ? `Overtime ${formatExactHours(correctedProposal.hours || 0, 'en')}`
      : correctedProposal.kind === 'attendance'
      ? `Attendance (${getAttendanceStatusLabel(correctedProposal.attendanceStatus || 'present', 'en')})`
      : correctedProposal.kind === 'expense' ||
        correctedProposal.kind === 'income' ||
        correctedProposal.kind === 'loan'
      ? formatBDT(correctedProposal.amount || 0, 'en')
      : correctedProposal.title || 'entry';

  if (correctedProposal.isFutureRestricted) {
    return {
      correctedProposal,
      replyBn: `তারিখ **${dateLabelBn}** করেছি, তবে ভবিষ্যতের তারিখে সাধারণত এটি যোগ করা যায় না। নিচের কার্ড থেকে তারিখ বদলাতে পারেন অথবা "পরিকল্পিত হিসেবে যোগ করবো" বেছে নিতে পারেন।`,
      replyEn: `Updated the date to **${dateLabelEn}**, though future entries are restricted by default. Pick another date or confirm it as planned on the card below.`,
    };
  }

  return {
    correctedProposal,
    replyBn: `ঠিক আছে! **${summaryTokenBn}** ঠিক রেখে তারিখ বদলে **${dateLabelBn}** করে দিয়েছি — নিচের আপডেট কার্ডটি দেখে নিশ্চিত করুন।`,
    replyEn: `Got it! Kept **${summaryTokenEn}** and updated the date to **${dateLabelEn}** — please confirm on the updated card below.`,
  };
}

/**
 * Parses a short typed/spoken decision while a confirmation or duplicate-OT card is open.
 * Strictly matches standalone cancel/keep/replace/add replies so normal questions
 * (e.g. "না, আমার বেতন কত?") are never swallowed.
 */
export function parseXonaPendingProposalDecision(
  rawText: string
): 'keep' | 'replace' | 'add' | null {
  const cleaned = String(rawText || '')
    .normalize('NFC')
    .replace(/[।?!.,;:"'“”‘’()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned.length > 48) return null;

  // Never swallow a genuine question like "না, আমার বেতন কত?"
  if (/(কত|কেন|কী|কিভাবে|কীভাবে|কোথায়|কবে|কোন|how|what|why|when|where|\?)/i.test(rawText)) {
    return null;
  }

  // Keep / Cancel (না, রাখুন, থাক, বাদ দাও, বাতিল, দরকার নেই, no, cancel, keep)
  if (
    /^(?:না|নাহ|না\s+করো\s+না|না\s+করবেন\s+না|না\s+থাক|না\s+রাখুন|না\s+রাখো|না\s+দরকার\s+নেই|না\s+চাই|চাই\s+না|হবে\s+না|লাগবে\s+না|দরকার\s+নেই|রাখুন|রাখো|রাখি|আগেরটা\s+রাখুন|আগেরটাই\s+রাখুন|আগেরটাই\s+থাক|আগেরটা\s+থাক|থাক|থাকুক|বাদ|বাদ\s+দাও|বাদ\s+দিন|বাতিল|বাতিল\s+করুন|বাতিল\s+করো|ক্যান্সেল|স্কিপ|no|nope|nah|cancel|keep|keep\s+it|leave\s+it|dont\s+change|don't\s+change|skip|na|nah|rakho|rakhun|thak|bad\s+dao|batil|agerta\s+thak)$/i.test(
      cleaned
    )
  ) {
    return 'keep';
  }

  // Add / Combine (যোগ করুন, যোগ করো, যোগ, অ্যাড, একসাথে, add, combine, plus)
  if (
    /^(?:যোগ|যোগ\s+করুন|যোগ\s+করো|যোগ\s+কর|হ্যাঁ\s+যোগ\s+করুন|হ্যাঁ\s+যোগ\s+করো|হ্যাঁ\s+যোগ|অ্যাড\s+করো|অ্যাড\s+করুন|একসাথে\s+করুন|মিলিয়ে\s+দিন|অ্যাড|এড|প্লাস|add|add\s+it|combine|plus|jog|jog\s+korun|jog\s+koro|yes\s+add)$/i.test(
      cleaned
    )
  ) {
    return 'add';
  }

  // Replace / Update / Confirm (বদলান, বদলে দাও, আপডেট, হ্যাঁ, হাঁ, জি, ঠিক আছে, করো, ওকে, yes, ok, confirm)
  if (
    /^(?:বদলান|বদলাও|বদলে\s+দাও|বদলে\s+দিন|হ্যাঁ\s+বদলান|আপডেট|আপডেট\s+করুন|রিপ্লেস|পরিবর্তন\s+করুন|হ্যাঁ|হ্যা|হাঁ|হ্যঁ|হা|হে|জি|জ্বি|হুম|করো|করুন|কর|হ্যাঁ\s+করো|হ্যাঁ\s+করুন|হ্যাঁ\s+ঠিক\s+আছে|হ্যাঁ\s+সেভ\s+করো|হ্যাঁ\s+সেভ\s+করুন|হ্যাঁ\s+কনফার্ম|হ্যাঁ\s+দাও|ঠিক\s+আছে|ঠিক\s+আছে\s+করো|ঠিক\s+আছে\s+করুন|ঠিক\s+আছে\s+সেভ\s+করো|আচ্ছা|আচ্ছা\s+করো|আচ্ছা\s+ঠিক\s+আছে|করে\s+দাও|করে\s+দিন|দিয়ে\s+দাও|দিয়ে\s+দাও|ওকে|ওকে\s+করো|ওকে\s+সেভ\s+করো|কনফার্ম|কনফার্ম\s+করুন|কনফার্ম\s+করো|সেভ|সেভ\s+করুন|সেভ\s+করো|রাখো\s+এটা|replace|update|change|change\s+it|overwrite|yes|yep|yeah|yes\s+confirm|yes\s+do\s+it|yes\s+please|ok|okay|ok\s+confirm|ok\s+save|do\s+it|go\s+ahead|confirm|confirmed|save|save\s+it|sure|bodlan|bodlao|bodle\s+dao|yes\s+replace|ha|hya|ji|koro|korun|thik\s+ache|accha)$/i.test(
      cleaned
    )
  ) {
    return 'replace';
  }

  return null;
}


