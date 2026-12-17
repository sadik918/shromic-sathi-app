import { toBengaliDigits } from './calculations';

const BN_MONTHS_FULL = [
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
] as const;

const BN_MONTHS_SHORT = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রি',
  'মে',
  'জুন',
  'জুলাই',
  'আগ',
  'সেপ্টে',
  'অক্টো',
  'নভে',
  'ডিসে',
] as const;

const EN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const BN_WEEKDAYS_FULL = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
] as const;

const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface DemoCalendarCell {
  dBn: string;
  dEn: string;
  type: 'present' | 'holiday' | 'today' | 'blank';
}

export interface LoginDemoDateBundle {
  year: number;
  yearBn: string;
  monthIndex: number; // 0-11
  monthYearBn: string;
  monthYearEn: string;
  shortMonthBn: string;
  shortMonthEn: string;
  todayWithWeekdayBn: string;
  todayWithWeekdayEn: string;
  recentFridayWithWeekdayBn: string;
  recentFridayWithWeekdayEn: string;
  recentWorkdayWithWeekdayBn: string;
  recentWorkdayWithWeekdayEn: string;
  searchDateSampleBn: string;
  searchDateSampleEn: string;
  upcomingDueDateWithWeekdayBn: string;
  upcomingDueDateWithWeekdayEn: string;
  trendMonthsBn: [string, string, string, string];
  trendMonthsEn: [string, string, string, string];
  payslipFileBn: string;
  payslipFileEn: string;
  calendarDays: DemoCalendarCell[];
  presentDaysCountBn: string;
  presentDaysCountEn: string;
}

/**
 * Extracts year, monthIndex (0-11), day-of-month (1-31) in Asia/Dhaka timezone.
 */
function getDhakaCalendarParts(now: Date): {
  year: number;
  monthIndex: number;
  day: number;
  weekday: number;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(now);
    const year = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear());
    const monthIndex =
      Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1) - 1;
    const day = Number(parts.find((p) => p.type === 'day')?.value ?? now.getDate());
    const utcDate = new Date(Date.UTC(year, monthIndex, day));
    return { year, monthIndex, day, weekday: utcDate.getUTCDay() };
  } catch {
    return {
      year: now.getFullYear(),
      monthIndex: now.getMonth(),
      day: now.getDate(),
      weekday: now.getDay(),
    };
  }
}

function formatDayMonthWeekday(
  utcDate: Date,
  isShortMonth = true
): { bn: string; en: string } {
  const m = utcDate.getUTCMonth();
  const d = utcDate.getUTCDate();
  const w = utcDate.getUTCDay();
  const monthBn = isShortMonth ? BN_MONTHS_SHORT[m] : BN_MONTHS_FULL[m];
  return {
    bn: `${toBengaliDigits(d)} ${monthBn} (${BN_WEEKDAYS_FULL[w]})`,
    en: `${d} ${EN_MONTHS_SHORT[m]} (${EN_WEEKDAYS_SHORT[w]})`,
  };
}

/**
 * Computes consistent, real-time demo labels anchored to the current Asia/Dhaka month
 * with explicit weekday names on every calendar/log date.
 */
export function getLoginDemoDateBundle(now: Date = new Date()): LoginDemoDateBundle {
  const { year, monthIndex, day } = getDhakaCalendarParts(now);
  const yearBn = toBengaliDigits(year);
  const fullMonthBn = BN_MONTHS_FULL[monthIndex];
  const shortMonthBn = BN_MONTHS_SHORT[monthIndex];
  const shortMonthEn = EN_MONTHS_SHORT[monthIndex];

  const todayUtc = new Date(Date.UTC(year, monthIndex, day));
  const todayFormatted = formatDayMonthWeekday(todayUtc, false);

  // Pick a recent Friday within the past 7 days so Friday 2x OT demo is realistic and includes weekday
  const daysSinceFriday = (todayUtc.getUTCDay() - 5 + 7) % 7 || 7;
  const recentFridayUtc = new Date(todayUtc.getTime() - daysSinceFriday * 86400000);
  const fridayFormatted = formatDayMonthWeekday(recentFridayUtc, true);

  // Pick a recent non-Friday workday (2 days ago, or 3 days ago if 2 days ago was Friday)
  let workdayOffset = 2;
  const candidateWorkday = new Date(todayUtc.getTime() - workdayOffset * 86400000);
  if (candidateWorkday.getUTCDay() === 5) {
    workdayOffset = 3;
  }
  const recentWorkdayUtc = new Date(todayUtc.getTime() - workdayOffset * 86400000);
  const workdayFormatted = formatDayMonthWeekday(recentWorkdayUtc, true);

  // Upcoming loan due date: 7 days from today with explicit weekday
  const upcomingUtc = new Date(todayUtc.getTime() + 7 * 86400000);
  const upcomingFormatted = formatDayMonthWeekday(upcomingUtc, false);

  // Build 4-month trend ending at current month
  const mIdx = (offset: number) => (monthIndex + offset + 12) % 12;
  const trendMonthsBn: [string, string, string, string] = [
    BN_MONTHS_SHORT[mIdx(-3)],
    BN_MONTHS_SHORT[mIdx(-2)],
    BN_MONTHS_SHORT[mIdx(-1)],
    shortMonthBn,
  ];
  const trendMonthsEn: [string, string, string, string] = [
    EN_MONTHS_SHORT[mIdx(-3)],
    EN_MONTHS_SHORT[mIdx(-2)],
    EN_MONTHS_SHORT[mIdx(-1)],
    shortMonthEn,
  ];

  // Build a Saturday-first calendar preview aligned accurately to real weekday columns (Sat=0..Fri=6)
  const previewEndDay = Math.min(21, Math.max(14, day));
  const startDay = Math.max(1, previewEndDay - 20);
  const firstPreviewUtc = new Date(Date.UTC(year, monthIndex, startDay));
  const leadingBlanks = (firstPreviewUtc.getUTCDay() + 1) % 7;
  const calendarDays: DemoCalendarCell[] = [];
  for (let b = 0; b < leadingBlanks; b++) {
    calendarDays.push({ dBn: '', dEn: '', type: 'blank' });
  }
  for (let d = startDay; d <= previewEndDay; d++) {
    const cellUtc = new Date(Date.UTC(year, monthIndex, d));
    const isFriday = cellUtc.getUTCDay() === 5;
    const isToday = d === day;
    calendarDays.push({
      dBn: toBengaliDigits(d),
      dEn: String(d),
      type: isToday ? 'today' : isFriday ? 'holiday' : 'present',
    });
  }

  return {
    year,
    yearBn,
    monthIndex,
    monthYearBn: `${fullMonthBn} ${yearBn}`,
    monthYearEn: `${shortMonthEn} ${year}`,
    shortMonthBn: fullMonthBn,
    shortMonthEn,
    todayWithWeekdayBn: todayFormatted.bn,
    todayWithWeekdayEn: todayFormatted.en,
    recentFridayWithWeekdayBn: fridayFormatted.bn,
    recentFridayWithWeekdayEn: fridayFormatted.en,
    recentWorkdayWithWeekdayBn: workdayFormatted.bn,
    recentWorkdayWithWeekdayEn: workdayFormatted.en,
    searchDateSampleBn: `${workdayFormatted.bn} → ৩ ঘণ্টা ওটি`,
    searchDateSampleEn: `${workdayFormatted.en} → 3 hrs OT`,
    upcomingDueDateWithWeekdayBn: upcomingFormatted.bn,
    upcomingDueDateWithWeekdayEn: upcomingFormatted.en,
    trendMonthsBn,
    trendMonthsEn,
    payslipFileBn: `${shortMonthBn}_পে-স্লিপ.pdf`,
    payslipFileEn: `${shortMonthEn}_Payslip.pdf`,
    calendarDays,
    presentDaysCountBn: `${toBengaliDigits(calendarDays.filter((c) => c.type === 'present').length)} দিন`,
    presentDaysCountEn: `${calendarDays.filter((c) => c.type === 'present').length} days`,
  };
}
