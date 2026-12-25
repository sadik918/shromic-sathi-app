import type { Language } from '../types';
import { toBengaliDigits } from './calculations';

const BN_MONTHS: Record<string, string> = {
  '01': 'জানুয়ারি',
  '02': 'ফেব্রুয়ারি',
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

const EN_MONTHS: Record<string, string> = {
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

export function formatMonthLabel(monthStr: string, lang: Language): string {
  const [year, month] = monthStr.split('-');
  if (!year || !month) return monthStr;
  if (lang === 'bn') {
    return `${BN_MONTHS[month] || month} ${toBengaliDigits(year)}`;
  }
  return `${EN_MONTHS[month] || month} ${year}`;
}

export function formatShortMonthName(monthStr: string, lang: Language): string {
  const [, month] = monthStr.split('-');
  if (!month) return monthStr;
  if (lang === 'bn') {
    return BN_MONTHS[month] || month;
  }
  return EN_MONTHS[month] || month;
}

export function formatDateReadable(dateStr: string, lang: Language): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  if (lang === 'bn') {
    return `${toBengaliDigits(Number(d))} ${BN_MONTHS[m] || m}, ${toBengaliDigits(y)}`;
  }
  return `${Number(d)} ${EN_MONTHS[m] || m} ${y}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) strictly as Date/Month/Year (DD/MM/YYYY),
 * e.g., ২৭/১০/২০২৬ in Bengali or 27/10/2026 in English.
 */
export function formatDateSlashDMY(dateStr: string, lang: Language = 'bn'): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const dd = d.padStart(2, '0');
  const mm = m.padStart(2, '0');
  const formatted = `${dd}/${mm}/${y}`;
  return lang === 'bn' ? toBengaliDigits(formatted) : formatted;
}

export function formatDateShortBn(dateStr: string, lang: Language = 'bn'): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [, m, d] = parts;
  if (lang === 'bn') {
    return `${toBengaliDigits(Number(d))}ই ${BN_MONTHS[m] || m}`;
  }
  return `${Number(d)} ${EN_MONTHS[m] || m}`;
}

const WEEKDAY_FULL_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const WEEKDAY_FULL_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Returns the localized full weekday name for an ISO date (YYYY-MM-DD).
 */
export function getWeekdayName(dateStr: string, lang: Language = 'bn'): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return '';
  const idx = dt.getUTCDay();
  return lang === 'bn' ? WEEKDAY_FULL_BN[idx] || '' : WEEKDAY_FULL_EN[idx] || '';
}

/**
 * Formats an ISO date (YYYY-MM-DD) with its full weekday name next to it:
 * e.g. '২২ নভেম্বর ২০২৬, রবিবার' (BN) or '22 November 2026, Sunday' (EN).
 */
export function formatDateWithWeekday(dateStr: string, lang: Language = 'bn'): string {
  if (!dateStr) return '';
  const clean = dateStr.trim().slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  const weekday = getWeekdayName(clean, lang);
  const datePart =
    lang === 'bn'
      ? `${toBengaliDigits(Number(d))} ${BN_MONTHS[m] || m} ${toBengaliDigits(y)}`
      : `${Number(d)} ${EN_MONTHS[m] || m} ${y}`;
  return weekday ? `${datePart}, ${weekday}` : datePart;
}

/**
 * Parses Firestore Timestamps, ISO strings, Dates, or epoch ms into epoch milliseconds.
 */
export function parseTimestampMs(ts: unknown): number | null {
  if (ts == null) return null;
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return ts;
  }
  if (ts instanceof Date) {
    const ms = ts.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof ts === 'string') {
    const trimmed = ts.trim();
    if (!trimmed) return null;
    // Plain YYYY-MM-DD without time component should not masquerade as midnight local time
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof ts === 'object') {
    const obj = ts as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.toDate === 'function') {
      const ms = obj.toDate().getTime();
      return Number.isFinite(ms) ? ms : null;
    }
    const secs = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      const nanos = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : obj._nanoseconds || 0;
      return Math.round(secs * 1000 + nanos / 1e6);
    }
  }
  return null;
}

/**
 * Computes human-readable relative time strictly from a real createdAt/updatedAt timestamp.
 * Items created within the last 60 seconds always return 'এইমাত্র' (BN) / 'Just now' (EN).
 */
export function formatRelativeTime(
  ts: unknown,
  lang: Language = 'bn',
  nowMs: number = Date.now()
): string | null {
  const ms = parseTimestampMs(ts);
  if (ms === null) return null;
  const diffSec = Math.floor((nowMs - ms) / 1000);
  // Treat recent items (< 60s) and minor client/server clock skew as "Just now"
  if (diffSec < 60 && diffSec >= -120) {
    return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  }
  if (diffSec < -120) {
    return null;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'bn'
      ? `${toBengaliDigits(diffMin)} মিনিট আগে`
      : `${diffMin} min ago`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return lang === 'bn'
      ? `${toBengaliDigits(diffHours)} ঘণ্টা আগে`
      : `${diffHours} ${diffHours === 1 ? 'hr' : 'hrs'} ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return lang === 'bn'
      ? `${toBengaliDigits(diffDays)} দিন আগে`
      : `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
  }
  const dt = new Date(ms);
  const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
  return formatDateWithWeekday(iso, lang);
}

/**
 * Normalizes a candidate month string into canonical YYYY-MM (rejecting invalid months).
 */
export function normalizeMonthISO(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Builds a deduplicated list of YYYY-MM strings sorted strictly newest first.
 */
export function buildUniqueSortedMonthOptions(params: {
  anchorMonthISO: string;
  selectedMonth?: string;
  extraMonths?: Array<string | undefined | null>;
  recentCount?: number;
}): string[] {
  const { anchorMonthISO, selectedMonth, extraMonths = [], recentCount = 12 } = params;
  const nowFallbackMonth = (() => {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
      })
        .format(new Date())
        .slice(0, 7);
    } catch {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
  })();
  const normAnchor = normalizeMonthISO(anchorMonthISO) || nowFallbackMonth;
  const [yStr, mStr] = normAnchor.split('-');
  const [fbYear, fbMonth] = nowFallbackMonth.split('-').map(Number);
  const baseYear = Number(yStr) || fbYear;
  const baseMonth = Number(mStr) || fbMonth;

  const set = new Set<string>();
  const count = Math.max(1, recentCount);
  for (let i = 0; i < count; i += 1) {
    const d = new Date(Date.UTC(baseYear, baseMonth - 1 - i, 1));
    set.add(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  const normSelected = normalizeMonthISO(selectedMonth);
  if (normSelected) set.add(normSelected);
  for (const raw of extraMonths) {
    const norm = normalizeMonthISO(raw);
    if (norm) set.add(norm);
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}


export const T = {
  bn: {
    appTitle: 'শ্রমিক সাথী',
    appSubtitle: 'বাংলাদেশ গার্মেন্টস শ্রমিক ডিজিটাল সহকারী',
    navDashboard: 'হোম',
    navOvertime: 'ওভারটাইম',
    navSalary: 'বেতন',
    navAttendance: 'হাজিরা',
    navExpenses: 'হিসাব',
    navMore: 'আরও',
    demoBanner: 'ডেমো মোড সক্রিয় — এটি নমুনা তথ্য, আপনার ব্যক্তিগত একাউন্টের তথ্যের সাথে যুক্ত নয়',
    exitDemo: 'ডেমো বন্ধ করুন',
    syncSynced: 'সংরক্ষিত',
    syncPending: 'সিঙ্ক হচ্ছে...',
    syncOffline: 'অফলাইন মোড',
    voiceEntryBtn: 'কণ্ঠস্বর এন্ট্রি',
    expectedSalary: 'সম্ভাব্য মোট বেতন (এই মাস)',
    receivedSalary: 'প্রাপ্ত বেতন (আসল জমা)',
    overtimeSummary: 'ওভারটাইম ঘণ্টা ও আয়',
    attendanceSummary: 'উপস্থিতি ও কর্মদিবস',
    outstandingBalance: 'বকেয়া বেতন স্থিতি',
    monthlySavings: 'ব্যক্তিগত ব্যয় ও সঞ্চয়',
    estimateDisclaimer:
      'বিঃদ্রঃ এই হিসাবটি আপনার প্রদত্ত তথ্যের ভিত্তিতে একটি ব্যক্তিগত আনুমানিক হিসাব (Estimate)। এটি কারখানার অফিসিয়াল পে-রোল স্লিপ নয়।',
    date: 'তারিখ',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    edit: 'এডিট',
    delete: 'মুছুন',
    notes: 'নোট / বিবরণ',
    presentDays: 'উপস্থিত',
    lateDays: 'দেরি',
    approvedLeaveDays: 'ছুটি',
    absentDays: 'অনুপস্থিত',
    targetAmount: 'লক্ষ্যমাত্রা (৳)',
    savedAmount: 'জমানো টাকা (৳)',
    monthlyBudget: 'মাসিক বাজেট (৳)',
  },
  en: {
    appTitle: 'Shromik Sathi',
    appSubtitle: 'Bangladesh Garment Worker Digital Assistant',
    navDashboard: 'Home',
    navOvertime: 'Overtime',
    navSalary: 'Salary',
    navAttendance: 'Attendance',
    navExpenses: 'Finances',
    navMore: 'More',
    demoBanner: 'Demo Environment Active — Sample records isolated from real accounts',
    exitDemo: 'Exit Demo',
    syncSynced: 'Synced',
    syncPending: 'Syncing...',
    syncOffline: 'Offline Mode',
    voiceEntryBtn: 'Voice Entry',
    expectedSalary: 'Expected Salary (This Month)',
    receivedSalary: 'Actual Salary Received',
    overtimeSummary: 'Overtime Hours & Est. Pay',
    attendanceSummary: 'Attendance & Working Days',
    outstandingBalance: 'Outstanding Salary Balance',
    monthlySavings: 'Expenses & Savings',
    estimateDisclaimer:
      'Note: All calculated totals are personal estimates based on your saved settings, not an official factory payroll slip.',
    date: 'Date',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    notes: 'Notes',
    presentDays: 'Present',
    lateDays: 'Late',
    approvedLeaveDays: 'Leave',
    absentDays: 'Absent',
    targetAmount: 'Target (৳)',
    savedAmount: 'Saved (৳)',
    monthlyBudget: 'Budget (৳)',
  },
};
