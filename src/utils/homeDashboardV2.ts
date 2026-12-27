import type {
  AttendanceRecord,
  AttendanceStatus,
  OvertimeRecord,
  WorkerProfile,
} from '../types';
import type { PlatformAnnouncement } from './adminLogic';
import { getPublicHolidayForDate, roundCurrency } from './calculations';
import {
  buildWorkerPrefillInputs,
  executeGarmentBenefitCalculation,
} from './garmentBenefitsEngine';

const PAID_ATTENDANCE_STATUSES: ReadonlySet<AttendanceStatus> = new Set([
  'present',
  'late',
  'approved_leave',
  'weekly_holiday',
  'public_holiday',
]);

export interface TodayLiveEarningSummary {
  hasTodayEntry: boolean;
  todayStatus: AttendanceStatus | null;
  isFridayDefault: boolean;
  holidayTitleBn: string | null;
  holidayTitleEn: string | null;
  todayBaseEarned: number;
  todayOtHours: number;
  todayOtEarnings: number;
  todayTotalEarned: number;
  outTime: string;
}

/**
 * Computes today's live earned pay strictly from saved attendance & overtime rows for todayISO.
 * Never invents/fabricates earnings when today has no logged entry.
 */
export function computeTodayLiveEarning(params: {
  todayISO: string;
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  dailyWageRate: number;
}): TodayLiveEarningSummary {
  const { todayISO, attendance, overtime, dailyWageRate } = params;
  const todayAtt = attendance.find((a) => a.date === todayISO) || null;
  const todayOts = overtime.filter((o) => o.date === todayISO);

  const todayOtHours = roundCurrency(
    todayOts.reduce((sum, o) => sum + (Number(o.approvedHours) || 0), 0)
  );
  const todayOtEarnings = roundCurrency(
    todayOts.reduce((sum, o) => sum + (Number(o.estimatedEarnings) || 0), 0)
  );

  const isPaidStatus = todayAtt ? PAID_ATTENDANCE_STATUSES.has(todayAtt.status) : false;
  const todayBaseEarned = isPaidStatus && dailyWageRate > 0 ? roundCurrency(dailyWageRate) : 0;
  const todayTotalEarned = roundCurrency(todayBaseEarned + todayOtEarnings);

  const hasTodayEntry = Boolean(todayAtt || todayOts.length > 0);
  const pubHoliday = getPublicHolidayForDate(todayISO);
  const isFridayDefault =
    /^\d{4}-\d{2}-\d{2}$/.test(todayISO) && new Date(`${todayISO}T00:00:00Z`).getUTCDay() === 5;

  const lastOtWithEnd = [...todayOts].reverse().find((o) => Boolean(o.endTime));
  const outTime = lastOtWithEnd?.endTime || todayAtt?.checkOut || '';

  return {
    hasTodayEntry,
    todayStatus: todayAtt?.status || null,
    isFridayDefault,
    holidayTitleBn: pubHoliday?.titleBn || null,
    holidayTitleEn: pubHoliday?.titleEn || null,
    todayBaseEarned,
    todayOtHours,
    todayOtEarnings,
    todayTotalEarned,
    outTime,
  };
}

export interface SalaryDayCountdownResult {
  hasSavedPayDay: boolean;
  expectedPayDay: number;
  daysRemaining: number;
  isPayDayToday: boolean;
  nextPayDateISO: string;
  salaryForMonthISO: string;
  progressPct: number;
}

/**
 * Computes exact days left until the worker's saved salary pay day relative to todayISO.
 * Never invents a default date when setup is incomplete or no pay day is saved.
 * Early-month pay days (1..15) correspond to the preceding month's salary; 16..31 correspond to the same month.
 */
export function computeSalaryDayCountdown(params: {
  expectedPayDay?: number;
  todayISO: string;
  isProfileSetupIncomplete?: boolean;
}): SalaryDayCountdownResult {
  const { expectedPayDay, todayISO, isProfileSetupIncomplete = false } = params;
  const payDayNum = Number(expectedPayDay) || 0;

  if (
    isProfileSetupIncomplete ||
    payDayNum < 1 ||
    payDayNum > 31 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(todayISO)
  ) {
    return {
      hasSavedPayDay: false,
      expectedPayDay: 0,
      daysRemaining: 0,
      isPayDayToday: false,
      nextPayDateISO: '',
      salaryForMonthISO: '',
      progressPct: 0,
    };
  }

  const [yStr, mStr, dStr] = todayISO.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1..12
  const day = Number(dStr);

  const daysInThisMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedThisMonthDay = Math.min(payDayNum, daysInThisMonth);

  let targetYear = year;
  let targetMonth = month;
  let targetDay = clampedThisMonthDay;

  if (day > clampedThisMonthDay) {
    targetMonth += 1;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
    const daysInNextMonth = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
    targetDay = Math.min(payDayNum, daysInNextMonth);
  }

  // Determine which month's earned salary this payout covers (BD payroll standard)
  let salaryForYear = targetYear;
  let salaryForMonth = targetMonth;
  if (payDayNum <= 15) {
    salaryForMonth -= 1;
    if (salaryForMonth < 1) {
      salaryForMonth = 12;
      salaryForYear -= 1;
    }
  }
  const salaryForMonthISO = `${salaryForYear}-${String(salaryForMonth).padStart(2, '0')}`;

  const todayMs = Date.UTC(year, month - 1, day);
  const targetMs = Date.UTC(targetYear, targetMonth - 1, targetDay);
  const daysRemaining = Math.max(0, Math.round((targetMs - todayMs) / 86_400_000));
  const isPayDayToday = daysRemaining === 0;
  const nextPayDateISO = `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(
    targetDay
  ).padStart(2, '0')}`;
  const cycleLength = Math.max(28, daysInThisMonth);
  const progressPct = isPayDayToday
    ? 100
    : Math.max(4, Math.min(98, Math.round(((cycleLength - Math.min(cycleLength, daysRemaining)) / cycleLength) * 100)));

  return {
    hasSavedPayDay: true,
    expectedPayDay: payDayNum,
    daysRemaining,
    isPayDayToday,
    nextPayDateISO,
    salaryForMonthISO,
    progressPct,
  };
}

export interface MonthDaysRemainingResult {
  daysInMonth: number;
  dayOfMonth: number;
  daysLeftInMonth: number;
  isLastDayOfMonth: boolean;
  currentMonthISO: string;
  monthProgressPct: number;
}

/**
 * Computes exact days remaining in the current calendar month relative to todayISO.
 */
export function computeMonthDaysRemaining(todayISO: string): MonthDaysRemainingResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) {
    return {
      daysInMonth: 30,
      dayOfMonth: 0,
      daysLeftInMonth: 0,
      isLastDayOfMonth: false,
      currentMonthISO: '',
      monthProgressPct: 0,
    };
  }
  const [yStr, mStr, dStr] = todayISO.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1..12
  const day = Number(dStr);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.max(1, Math.min(daysInMonth, day));
  const daysLeftInMonth = Math.max(0, daysInMonth - clampedDay);
  const isLastDayOfMonth = daysLeftInMonth === 0;
  const monthProgressPct = isLastDayOfMonth
    ? 100
    : Math.max(4, Math.min(98, Math.round((clampedDay / daysInMonth) * 100)));

  return {
    daysInMonth,
    dayOfMonth: clampedDay,
    daysLeftInMonth,
    isLastDayOfMonth,
    currentMonthISO: `${year}-${String(month).padStart(2, '0')}`,
    monthProgressPct,
  };
}

export interface HomeEidBonusPlanResult {
  hasRequiredData: boolean;
  basicSalary: number;
  bonusPct: number;
  estimatedBonusBDT: number;
  isFullYearService: boolean;
  serviceDurationBn: string;
  serviceDurationEn: string;
  legalNoteBn: string;
  legalNoteEn: string;
}

/**
 * Computes collapsible Eid / Festival bonus estimate strictly from saved basicSalary & joiningDate.
 * Never invents Eid dates or fabricated BDT values if user hasn't saved salary details.
 */
export function computeHomeEidBonusPlan(params: {
  profile: WorkerProfile;
  todayISO: string;
  isProfileSetupIncomplete?: boolean;
}): HomeEidBonusPlanResult {
  const { profile, todayISO, isProfileSetupIncomplete = false } = params;
  const savedBasic = Math.max(0, Number(profile.basicSalary) || 0);

  if (isProfileSetupIncomplete || savedBasic <= 0) {
    return {
      hasRequiredData: false,
      basicSalary: 0,
      bonusPct: 0,
      estimatedBonusBDT: 0,
      isFullYearService: false,
      serviceDurationBn: '',
      serviceDurationEn: '',
      legalNoteBn: '',
      legalNoteEn: '',
    };
  }

  const prefill = buildWorkerPrefillInputs(profile, todayISO, []);
  const output = executeGarmentBenefitCalculation('festival_bonus', {
    ...prefill,
    basicSalary: savedBasic,
    calculationDate: todayISO,
  });

  const isFullYearService = Boolean(
    output.serviceDuration?.valid && output.serviceDuration.completedYears >= 1
  );
  const bonusPct = isFullYearService ? 100 : 50;

  return {
    hasRequiredData: true,
    basicSalary: roundCurrency(output.wageBasisAmountBDT),
    bonusPct,
    estimatedBonusBDT: roundCurrency(output.totalEstimatedPayableBDT),
    isFullYearService,
    serviceDurationBn: output.serviceDuration?.valid ? output.serviceDuration.formattedBn : '',
    serviceDurationEn: output.serviceDuration?.valid ? output.serviceDuration.formattedEn : '',
    legalNoteBn:
      'বাংলাদেশ শ্রম বিধিমালা ২০১৫ (বিধি ১১১(৫)) অনুযায়ী ১ বছর পূর্ণ হলে ১০০% মূল বেতন; ১ বছরের কম হলে কারখানার আনুপাতিক নীতিমালা প্রযোজ্য।',
    legalNoteEn:
      'Per Bangladesh Labour Rules 2015 Rule 111(5), 100% of basic salary after 1 full year of service; pro-rata policy under 1 year.',
  };
}

const TEST_NOTICE_PATTERNS = [
  /^\s*\[?\s*test\s*\]?\b/i,
  /\btest\s+(?:admin\s+)?notice\b/i,
  /\btest\s+announcement\b/i,
  /টেস্ট\s*(?:অ্যাডমিন\s*)?নোটিশ/i,
  /টেস্ট\s*ঘোষণা/i,
  /^test$/i,
  /hkkkxbn/i,
  /lorem\s+ipsum/i,
];

/**
 * Excludes test-only or non-published admin notices from regular users' visible notice feed
 * while preserving all saved admin records untouched.
 */
export function isTestAnnouncementArtifact(ann: PlatformAnnouncement): boolean {
  const id = (ann.id || '').toLowerCase();
  if (id.startsWith('test_') || id.includes('test_notice') || id.includes('draft_test')) {
    return true;
  }
  const texts = [ann.titleBn, ann.titleEn, ann.messageBn, ann.messageEn]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  return texts.some((txt) => TEST_NOTICE_PATTERNS.some((re) => re.test(txt)));
}

export function filterVisibleUserAnnouncements(
  announcements: PlatformAnnouncement[],
  isAdminUser = false
): PlatformAnnouncement[] {
  if (isAdminUser) return announcements;
  return announcements.filter((ann) => {
    if (!ann) return false;
    // Only published notices are ever visible to regular users (draft/archived stay admin-only)
    if (ann.status && ann.status !== 'published') return false;
    const hasContent = Boolean(
      (ann.titleBn || ann.titleEn || '').trim() ||
        (ann.messageBn || ann.messageEn || '').trim()
    );
    if (!hasContent) return false;
    return !isTestAnnouncementArtifact(ann);
  });
}
