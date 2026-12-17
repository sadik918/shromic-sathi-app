import type {
  AttendanceRecord,
  AttendanceStatus,
  Language,
  LeaveApplication,
  LeaveApplicationType,
  OvertimeRecord,
  PublicHolidayInfo,
  SalaryPayment,
  SalaryRecord,
  VaultDocument,
  WeeklyHolidayDay,
  WorkerProfile,
} from '../types';
import {
  calculateAttendanceBonusEligibility,
  calculateOvertimeEstimate,
  getEffectiveHourlyOtRate,
  getPublicHolidayForDate,
  isFutureDate,
  isWeeklyOrPublicHoliday,
  roundCurrency,
  summarizeAttendanceForMonth,
  summarizeOvertimeRecords,
  toBengaliDigits,
} from './calculations';
import { stepMonthISO } from './calendarReminders';
import { evaluateBonusRiskWarning, normalizeLeaveStatus } from './featureHelpers';
import { formatDateWithWeekday, formatMonthLabel } from './i18n';
import {
  computeCanonicalMonthSalaryAndPayments,
  dedupeAttendanceForMonth,
  getDaysInMonthCount,
  type SalaryIncrementEntry,
} from './salaryV2';

export const LEAVE_ALLOWANCE_DOC_MIME = 'application/x-shromik-leave-allowance+json';

export interface YearlyLeaveAllowanceConfig {
  year: number;
  casual: number;
  sick: number;
  festival: number;
  earned: number;
  updatedAtISO?: string;
}

export interface UnifiedAttendanceSummary {
  month: string;
  daysInMonth: number;
  presentDays: number;
  purePresentDays: number;
  lateDays: number;
  absentDays: number;
  holidayLeaveDays: number;
  weeklyHolidays: number;
  publicHolidays: number;
  approvedLeaveDays: number;
  plannedLeaveDaysInMonth: number;
  otHours: number;
  otEarnings: number;
  savedHourlyOtRate: number;
  hasConfiguredOtRate: boolean;
  presentPct: number;
  absentPct: number;
  holidayLeavePct: number;
}

export interface UnifiedBonusState {
  isEnabled: boolean;
  bonusAmount: number;
  status: 'disabled' | 'safe' | 'at_risk' | 'lost';
  isEligible: boolean;
  earnedAmount: number;
  activeDays: number;
  requiredDays: number;
  progressPct: number;
  absentDays: number;
  maxAbsentAllowed: number;
  lateDays: number;
  maxLateAllowed: number;
  reasonBn?: string;
  reasonEn?: string;
}

export type CalendarCellVisualStatus =
  | AttendanceStatus
  | 'planned_leave'
  | 'default_weekly_holiday'
  | 'default_public_holiday'
  | 'unmarked';

export interface AttendanceCalendarCell {
  day: number;
  dateISO: string;
  weekdayInitialBn: string;
  weekdayInitialEn: string;
  weekdayDateLabel: string;
  isToday: boolean;
  isFuture: boolean;
  isFriday: boolean;
  isWeeklyHoliday: boolean;
  publicHoliday?: PublicHolidayInfo;
  savedRecord?: AttendanceRecord;
  plannedLeave?: LeaveApplication;
  visualStatus: CalendarCellVisualStatus;
  otHours: number;
  hasNote: boolean;
}

export interface StrictLeaveTypeBreakdown {
  type: LeaveApplicationType;
  labelBn: string;
  labelEn: string;
  allowed: number;
  taken: number;
  planned: number;
  remaining: number;
  isExceeded: boolean;
}

export interface StrictLeaveForecastResult {
  year: number;
  isAllowanceConfigured: boolean;
  totalAllowed: number;
  totalTaken: number;
  totalPlanned: number;
  remainingAfterTaken: number;
  remainingAfterPlanned: number;
  isExceeded: boolean;
  breakdown: StrictLeaveTypeBreakdown[];
  forecastMessageBn: string;
  forecastMessageEn: string;
}

const WEEKDAY_SHORT_BN = ['র', 'সো', 'ম', 'বু', 'বৃ', 'শু', 'শ'];
const WEEKDAY_SHORT_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const WEEKLY_HOLIDAY_JS_DAY: Record<WeeklyHolidayDay, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

/**
 * Single source of truth for Attendance summary strip matching Home & Salary identically:
 * - Uses `dedupeAttendanceForMonth` + `computeCanonicalMonthSalaryAndPayments`
 * - Guarantees present + absent + holiday/leave <= daysInMonth
 * - Guarantees rounded summary percentages never sum above 100%
 */
export function computeUnifiedAttendanceSummary(params: {
  month: string;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  leaveApplications?: LeaveApplication[];
  salaryRecords?: SalaryRecord[];
  payments?: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): UnifiedAttendanceSummary {
  const {
    month,
    profile,
    attendance,
    overtime,
    leaveApplications = [],
    salaryRecords = [],
    payments = [],
    increments = [],
  } = params;

  const snap = computeCanonicalMonthSalaryAndPayments({
    month,
    profile,
    salaryRecords,
    attendance,
    overtime,
    payments,
    increments,
  });

  const daysInMonth = snap.daysInMonth;
  const att = snap.attendanceSummary;

  const presentDays = Math.min(daysInMonth, att.presentDays + att.lateDays);
  const purePresentDays = Math.min(presentDays, att.presentDays);
  const lateDays = Math.min(presentDays, att.lateDays);
  const absentDays = Math.min(Math.max(0, daysInMonth - presentDays), att.absentDays);
  const rawHolidayLeave = att.weeklyHolidays + att.publicHolidays + att.approvedLeaveDays;
  const holidayLeaveDays = Math.min(
    Math.max(0, daysInMonth - presentDays - absentDays),
    rawHolidayLeave
  );

  // Count distinct planned leave days inside this month (never counted as present)
  const plannedDatesSet = new Set<string>();
  for (const app of leaveApplications) {
    if (!app || app.status === 'rejected') continue;
    if (normalizeLeaveStatus(app.status) !== 'planned') continue;
    if (!app.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(app.startDate)) continue;
    const endStr =
      app.endDate && /^\d{4}-\d{2}-\d{2}$/.test(app.endDate) && app.endDate >= app.startDate
        ? app.endDate
        : app.startDate;
    const cursor = new Date(`${app.startDate}T00:00:00Z`);
    const endDt = new Date(`${endStr}T00:00:00Z`);
    let guard = 0;
    while (cursor <= endDt && guard < 120) {
      const iso = cursor.toISOString().slice(0, 10);
      if (iso.startsWith(`${month}-`)) {
        plannedDatesSet.add(iso);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
  }

  const hasConfiguredOtRate = Boolean(
    (profile.otCalculationMode === 'manual' && (Number(profile.otCustomHourlyRate) || 0) > 0) ||
      (Number(profile.basicSalary) || 0) > 0 ||
      (Number(profile.grossSalary) || 0) > 0
  );
  const savedHourlyOtRate = hasConfiguredOtRate ? getEffectiveHourlyOtRate(profile) : 0;

  // Bounded percentages over daysInMonth, guaranteed <= 100 sum
  let presentPct = daysInMonth > 0 ? Math.floor((presentDays / daysInMonth) * 100) : 0;
  let absentPct = daysInMonth > 0 ? Math.floor((absentDays / daysInMonth) * 100) : 0;
  let holidayLeavePct = daysInMonth > 0 ? Math.floor((holidayLeaveDays / daysInMonth) * 100) : 0;
  const sumPct = presentPct + absentPct + holidayLeavePct;
  if (sumPct > 100) {
    holidayLeavePct = Math.max(0, 100 - presentPct - absentPct);
  }

  return {
    month,
    daysInMonth,
    presentDays,
    purePresentDays,
    lateDays,
    absentDays,
    holidayLeaveDays,
    weeklyHolidays: att.weeklyHolidays,
    publicHolidays: att.publicHolidays,
    approvedLeaveDays: att.approvedLeaveDays,
    plannedLeaveDaysInMonth: plannedDatesSet.size,
    otHours: snap.summary.overtimeHours,
    otEarnings: snap.summary.overtimeEarnings,
    savedHourlyOtRate,
    hasConfiguredOtRate,
    presentPct,
    absentPct,
    holidayLeavePct,
  };
}

/**
 * Single canonical bonus status aligned identically with Home, Salary, and Profile:
 * - If bonus is disabled (`hasAttendanceBonus === false` or configured amount <= 0):
 *   returns `isEnabled: false` (`disabled`), never marked eligible/checked.
 */
export function computeUnifiedBonusState(params: {
  month: string;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
}): UnifiedBonusState {
  const { month, profile, attendance } = params;
  const configuredBonusAmount =
    profile.hasAttendanceBonus === false
      ? 0
      : Number(profile.attendanceBonusAmount) > 0
      ? Number(profile.attendanceBonusAmount)
      : Math.max(0, Number(profile.attendanceBonus) || 0);

  const isEnabled = profile.hasAttendanceBonus !== false && configuredBonusAmount > 0;
  if (!isEnabled) {
    return {
      isEnabled: false,
      bonusAmount: 0,
      status: 'disabled',
      isEligible: false,
      earnedAmount: 0,
      activeDays: 0,
      requiredDays: 0,
      progressPct: 0,
      absentDays: 0,
      maxAbsentAllowed: 0,
      lateDays: 0,
      maxLateAllowed: 0,
    };
  }

  const deduped = dedupeAttendanceForMonth(attendance, month);
  const evalResult = calculateAttendanceBonusEligibility({
    recordsForMonth: deduped,
    profile,
  });
  const risk = evaluateBonusRiskWarning({
    profile,
    attendanceForMonth: deduped,
  });

  const requiredDays = Math.max(1, evalResult.requiredDays || 30);
  const progressPct = Math.max(
    0,
    Math.min(100, Math.round((evalResult.activeDaysCount / requiredDays) * 100))
  );

  return {
    isEnabled: true,
    bonusAmount: configuredBonusAmount,
    status: risk.status,
    isEligible: evalResult.isEligible,
    earnedAmount: evalResult.earnedAmount,
    activeDays: evalResult.activeDaysCount,
    requiredDays,
    progressPct,
    absentDays: evalResult.absentDaysCount,
    maxAbsentAllowed: evalResult.maxConsecutiveAbsencesAllowed,
    lateDays: risk.lateDays,
    maxLateAllowed: risk.maxLateAllowed,
    reasonBn: evalResult.reasonBn,
    reasonEn: evalResult.reasonEn,
  };
}

/**
 * Generates Saturday-first calendar cells for `month` without mutating cloud records.
 * Unmarked Fridays render visually as default weekly holidays while staying freely selectable
 * for Present + Overtime. Future dates show planned leave status and are never counted as present.
 */
export function buildAttendanceCalendarGrid(params: {
  month: string;
  todayISO: string;
  lang: Language;
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  leaveApplications?: LeaveApplication[];
  weeklyHolidayDay?: WeeklyHolidayDay;
}): {
  leadingEmptyDays: number;
  cells: AttendanceCalendarCell[];
} {
  const {
    month,
    todayISO,
    lang,
    attendance,
    overtime,
    leaveApplications = [],
    weeklyHolidayDay = 'friday',
  } = params;

  const [yNum, mNum] = month.split('-').map(Number);
  const daysInMonth = getDaysInMonthCount(month);
  const firstDayJs = yNum && mNum ? new Date(Date.UTC(yNum, mNum - 1, 1)).getUTCDay() : 0;
  // Saturday-first alignment (Sat=0, Sun=1, ..., Fri=6)
  const leadingEmptyDays = (firstDayJs + 1) % 7;

  const deduped = dedupeAttendanceForMonth(attendance, month);
  const attByDate = new Map<string, AttendanceRecord>();
  for (const r of deduped) attByDate.set(r.date, r);

  const otHoursByDate = new Map<string, number>();
  for (const o of overtime || []) {
    if (!o.date || !o.date.startsWith(`${month}-`)) continue;
    otHoursByDate.set(
      o.date,
      roundCurrency((otHoursByDate.get(o.date) || 0) + (Number(o.approvedHours) || 0))
    );
  }

  const plannedByDate = new Map<string, LeaveApplication>();
  for (const app of leaveApplications) {
    if (!app || app.status === 'rejected') continue;
    if (normalizeLeaveStatus(app.status) !== 'planned') continue;
    if (!app.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(app.startDate)) continue;
    const endStr =
      app.endDate && /^\d{4}-\d{2}-\d{2}$/.test(app.endDate) && app.endDate >= app.startDate
        ? app.endDate
        : app.startDate;
    const cursor = new Date(`${app.startDate}T00:00:00Z`);
    const endDt = new Date(`${endStr}T00:00:00Z`);
    let guard = 0;
    while (cursor <= endDt && guard < 120) {
      const iso = cursor.toISOString().slice(0, 10);
      if (iso.startsWith(`${month}-`) && !plannedByDate.has(iso)) {
        plannedByDate.set(iso, app);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      guard += 1;
    }
  }

  const weeklyDayIdx = WEEKLY_HOLIDAY_JS_DAY[weeklyHolidayDay] ?? 5;
  const cells: AttendanceCalendarCell[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateISO = `${month}-${String(day).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(yNum, mNum - 1, day));
    const jsDay = dt.getUTCDay();
    const isFriday = jsDay === 5;
    const isWeeklyHoliday = jsDay === weeklyDayIdx;
    const publicHoliday = getPublicHolidayForDate(dateISO);
    const savedRecord = attByDate.get(dateISO);
    const plannedLeave = plannedByDate.get(dateISO);
    const isFuture = isFutureDate(dateISO, todayISO);
    const isToday = dateISO === todayISO;

    let visualStatus: CalendarCellVisualStatus = 'unmarked';
    if (savedRecord && !isFuture) {
      visualStatus = savedRecord.status;
    } else if (plannedLeave) {
      visualStatus = 'planned_leave';
    } else if (publicHoliday) {
      visualStatus = 'default_public_holiday';
    } else if (isWeeklyHoliday) {
      visualStatus = 'default_weekly_holiday';
    }

    cells.push({
      day,
      dateISO,
      weekdayInitialBn: WEEKDAY_SHORT_BN[jsDay] || '',
      weekdayInitialEn: WEEKDAY_SHORT_EN[jsDay] || '',
      weekdayDateLabel: formatDateWithWeekday(dateISO, lang),
      isToday,
      isFuture,
      isFriday,
      isWeeklyHoliday,
      publicHoliday,
      savedRecord: isFuture ? undefined : savedRecord,
      plannedLeave,
      visualStatus,
      otHours: isFuture ? 0 : otHoursByDate.get(dateISO) || 0,
      hasNote: Boolean(
        (!isFuture && savedRecord?.notes?.trim()) || plannedLeave?.reason?.trim()
      ),
    });
  }

  return { leadingEmptyDays, cells };
}

/**
 * Checks whether selecting `status` on `dateISO` represents working on Friday (default weekly holiday).
 * Friday is NEVER blocked — returns a soft informational note instead of an error.
 */
export function evaluateFridayWorkNote(params: {
  dateISO: string;
  status: AttendanceStatus;
  weeklyHolidayDay?: WeeklyHolidayDay;
  lang: Language;
}): {
  isWorkingOnWeeklyHoliday: boolean;
  softNote: string | null;
} {
  const { dateISO, status, weeklyHolidayDay = 'friday', lang } = params;
  const holidayCheck = isWeeklyOrPublicHoliday(dateISO, weeklyHolidayDay);
  const isWorking = status === 'present' || status === 'late';
  if (!isWorking || (!holidayCheck.isWeeklyHoliday && !holidayCheck.isPublicHoliday)) {
    return { isWorkingOnWeeklyHoliday: false, softNote: null };
  }
  const dayLabel = holidayCheck.isWeeklyHoliday
    ? lang === 'bn'
      ? 'শুক্রবার সাপ্তাহিক ছুটির দিনে ডিউটি'
      : 'Working on weekly holiday (Friday)'
    : lang === 'bn'
    ? `${holidayCheck.holidayTitleBn || 'সরকারি ছুটির দিনে'} ডিউটি`
    : `Working on ${holidayCheck.holidayTitleEn || 'public holiday'}`;

  return {
    isWorkingOnWeeklyHoliday: true,
    softNote:
      lang === 'bn'
        ? `${dayLabel} — উপস্থিত ও ওভারটাইম স্বাভাবিকভাবে সংরক্ষণ করা যাবে।`
        : `${dayLabel} — present & overtime can be saved normally.`,
  };
}

export function getLeaveAllowanceStorageKey(uid: string | undefined, year: number): string {
  return `shromik_sathi_leave_allowance_${uid || 'local'}_${year}`;
}

/**
 * Reads explicit user-configured leave allowance ONLY from saved documents or local user store.
 * Returns null if the user has NEVER set leave allowance (never invents a default balance).
 */
export function parseLeaveAllowanceFromDocuments(params: {
  documents: VaultDocument[];
  year: number;
  uid?: string;
}): YearlyLeaveAllowanceConfig | null {
  const { documents, year, uid } = params;

  for (const doc of documents || []) {
    if (!doc) continue;
    if (doc.fileType !== LEAVE_ALLOWANCE_DOC_MIME) continue;
    try {
      const parsed = JSON.parse(doc.fileData || '{}') as Partial<YearlyLeaveAllowanceConfig> & {
        kind?: string;
      };
      if (parsed.kind !== 'leave_allowance_v1' || Number(parsed.year) !== year) continue;
      return {
        year,
        casual: Math.max(0, Math.round(Number(parsed.casual) || 0)),
        sick: Math.max(0, Math.round(Number(parsed.sick) || 0)),
        festival: Math.max(0, Math.round(Number(parsed.festival) || 0)),
        earned: Math.max(0, Math.round(Number(parsed.earned) || 0)),
        updatedAtISO: parsed.updatedAtISO,
      };
    } catch {
      // ignore malformed doc
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(getLeaveAllowanceStorageKey(uid, year));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<YearlyLeaveAllowanceConfig>;
        if (Number(parsed.year) === year) {
          return {
            year,
            casual: Math.max(0, Math.round(Number(parsed.casual) || 0)),
            sick: Math.max(0, Math.round(Number(parsed.sick) || 0)),
            festival: Math.max(0, Math.round(Number(parsed.festival) || 0)),
            earned: Math.max(0, Math.round(Number(parsed.earned) || 0)),
            updatedAtISO: parsed.updatedAtISO,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  return null;
}

export function buildLeaveAllowanceDocumentPayload(
  config: YearlyLeaveAllowanceConfig
): Omit<VaultDocument, 'id' | 'userId'> {
  const payload = {
    kind: 'leave_allowance_v1',
    year: config.year,
    casual: Math.max(0, Math.round(config.casual)),
    sick: Math.max(0, Math.round(config.sick)),
    festival: Math.max(0, Math.round(config.festival)),
    earned: Math.max(0, Math.round(config.earned)),
    updatedAtISO: config.updatedAtISO || new Date().toISOString(),
  };
  const fileData = JSON.stringify(payload);
  return {
    title: `Leave Allowance ${config.year}`.slice(0, 120),
    category: 'leave_approval',
    fileName: `leave_allowance_${config.year}.json`,
    fileType: LEAVE_ALLOWANCE_DOC_MIME,
    fileSize: Math.min(524288, fileData.length),
    fileData,
    issueDate: `${config.year}-01-01`,
    notes: `Annual leave quota for ${config.year}`,
  };
}

/**
 * Computes annual leave forecast STRICTLY from saved allowance + saved taken/planned leaves.
 * Never fabricates default balances (like 10/14/11) when `allowanceConfig` is null!
 */
export function computeStrictLeaveForecast(params: {
  year: number;
  allowanceConfig: YearlyLeaveAllowanceConfig | null;
  attendance: AttendanceRecord[];
  leaveApplications: LeaveApplication[];
}): StrictLeaveForecastResult {
  const { year, allowanceConfig, attendance, leaveApplications } = params;
  const yearPrefix = `${year}-`;

  const types: Array<{ type: LeaveApplicationType; labelBn: string; labelEn: string }> = [
    { type: 'casual', labelBn: 'নৈমিত্তিক', labelEn: 'Casual' },
    { type: 'sick', labelBn: 'অসুস্থতা', labelEn: 'Sick' },
    { type: 'festival', labelBn: 'উৎসব', labelEn: 'Festival' },
    { type: 'earned', labelBn: 'অর্জিত', labelEn: 'Earned' },
  ];

  // Collect taken leave dates from saved attendance (`approved_leave`) to avoid double counting
  const takenDatesByType: Record<LeaveApplicationType, Set<string>> = {
    casual: new Set(),
    sick: new Set(),
    festival: new Set(),
    earned: new Set(),
    maternity: new Set(),
  };
  const takenExtraCountByType: Record<LeaveApplicationType, number> = {
    casual: 0,
    sick: 0,
    festival: 0,
    earned: 0,
    maternity: 0,
  };

  for (const att of attendance || []) {
    if (!att || att.status !== 'approved_leave') continue;
    if (!att.date || !att.date.startsWith(yearPrefix)) continue;
    const cat =
      att.leaveCategory === 'casual' ||
      att.leaveCategory === 'sick' ||
      att.leaveCategory === 'festival' ||
      att.leaveCategory === 'earned' ||
      att.leaveCategory === 'maternity'
        ? att.leaveCategory
        : 'casual';
    takenDatesByType[cat].add(att.date);
  }

  const plannedDatesByType: Record<LeaveApplicationType, Set<string>> = {
    casual: new Set(),
    sick: new Set(),
    festival: new Set(),
    earned: new Set(),
    maternity: new Set(),
  };

  for (const app of leaveApplications || []) {
    if (!app || app.status === 'rejected') continue;
    if (!app.startDate || !app.startDate.startsWith(yearPrefix)) continue;
    const normStatus = normalizeLeaveStatus(app.status);
    const lType: LeaveApplicationType =
      app.leaveType === 'casual' ||
      app.leaveType === 'sick' ||
      app.leaveType === 'festival' ||
      app.leaveType === 'earned' ||
      app.leaveType === 'maternity'
        ? app.leaveType
        : 'casual';

    const startDt = new Date(`${app.startDate}T00:00:00Z`);
    const endStr =
      app.endDate && /^\d{4}-\d{2}-\d{2}$/.test(app.endDate) && app.endDate >= app.startDate
        ? app.endDate
        : app.startDate;
    const endDt = new Date(`${endStr}T00:00:00Z`);

    if (!Number.isNaN(startDt.getTime()) && !Number.isNaN(endDt.getTime())) {
      const cursor = new Date(startDt);
      let guard = 0;
      while (cursor <= endDt && guard < 120) {
        const iso = cursor.toISOString().slice(0, 10);
        if (iso.startsWith(yearPrefix)) {
          if (normStatus === 'planned') {
            plannedDatesByType[lType].add(iso);
          } else {
            takenDatesByType[lType].add(iso);
          }
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        guard += 1;
      }
    } else if (normStatus === 'taken') {
      takenExtraCountByType[lType] += Math.max(0, Number(app.totalDays) || 0);
    }
  }

  const isAllowanceConfigured = Boolean(allowanceConfig);
  const breakdown: StrictLeaveTypeBreakdown[] = types.map((t) => {
    const allowed = allowanceConfig
      ? Math.max(0, Number(allowanceConfig[t.type as keyof YearlyLeaveAllowanceConfig]) || 0)
      : 0;
    const taken = takenDatesByType[t.type].size + takenExtraCountByType[t.type];
    const planned = plannedDatesByType[t.type].size;
    const remaining = isAllowanceConfigured ? allowed - taken : 0;
    return {
      type: t.type,
      labelBn: t.labelBn,
      labelEn: t.labelEn,
      allowed,
      taken,
      planned,
      remaining,
      isExceeded: isAllowanceConfigured && remaining < 0,
    };
  });

  const totalAllowed = breakdown.reduce((s, r) => s + r.allowed, 0);
  const totalTaken = breakdown.reduce((s, r) => s + r.taken, 0);
  const totalPlanned = breakdown.reduce((s, r) => s + r.planned, 0);
  const remainingAfterTaken = isAllowanceConfigured ? totalAllowed - totalTaken : 0;
  const remainingAfterPlanned = isAllowanceConfigured
    ? totalAllowed - totalTaken - totalPlanned
    : 0;
  const isExceeded = isAllowanceConfigured && remainingAfterPlanned < 0;

  let forecastMessageBn = '';
  let forecastMessageEn = '';

  if (!isAllowanceConfigured) {
    forecastMessageBn =
      totalTaken > 0 || totalPlanned > 0
        ? `নেওয়া ছুটি ${toBengaliDigits(totalTaken)} দিন${
            totalPlanned > 0 ? `, পরিকল্পিত ${toBengaliDigits(totalPlanned)} দিন` : ''
          } — ব্যালেন্স জানতে ছুটির কোটা সেট করুন।`
        : 'কারখানার বাৎসরিক ছুটির কোটা সেট করলে এখানে অবশিষ্ট ছুটির হিসাব দেখাবে।';
    forecastMessageEn =
      totalTaken > 0 || totalPlanned > 0
        ? `Taken ${totalTaken}d${plannedSummaryEn(totalPlanned)} — set your annual leave quota to see remaining balance.`
        : 'Set your factory annual leave quota to view your remaining leave forecast.';
  } else if (remainingAfterTaken < 0) {
    forecastMessageBn = `মোট ${toBengaliDigits(totalAllowed)} দিনের কোটার মধ্যে ${toBengaliDigits(
      totalTaken
    )} দিন নেওয়া হয়েছে (${toBengaliDigits(Math.abs(remainingAfterTaken))} দিন অতিরিক্ত)।`;
    forecastMessageEn = `Taken ${totalTaken} days out of ${totalAllowed} allowed (${Math.abs(
      remainingAfterTaken
    )} days over quota).`;
  } else if (totalPlanned > 0) {
    forecastMessageBn =
      remainingAfterPlanned < 0
        ? `${toBengaliDigits(totalTaken)} দিন নেওয়ার পর ${toBengaliDigits(
            remainingAfterTaken
          )} দিন বাকি; ${toBengaliDigits(totalPlanned)} দিন পরিকল্পিত ছুটি যোগ করলে ${toBengaliDigits(
            Math.abs(remainingAfterPlanned)
          )} দিন বেশি হবে।`
        : `${toBengaliDigits(totalTaken)} দিন নেওয়া হয়েছে, ${toBengaliDigits(
            totalPlanned
          )} দিন পরিকল্পিত — এরপরও ${toBengaliDigits(remainingAfterPlanned)} দিন বাকি থাকবে।`;
    forecastMessageEn =
      remainingAfterPlanned < 0
        ? `${remainingAfterTaken} days left after ${totalTaken}d taken; ${totalPlanned}d planned would exceed quota by ${Math.abs(
            remainingAfterPlanned
          )}d.`
        : `${totalTaken}d taken, ${totalPlanned}d planned — ${remainingAfterPlanned}d will remain.`;
  } else {
    forecastMessageBn = `${toBengaliDigits(totalAllowed)} দিনের মধ্যে ${toBengaliDigits(
      totalTaken
    )} দিন নেওয়া হয়েছে — বাকি ${toBengaliDigits(remainingAfterTaken)} দিন।`;
    forecastMessageEn = `${totalTaken} of ${totalAllowed} days taken — ${remainingAfterTaken} days remaining.`;
  }

  return {
    year,
    isAllowanceConfigured,
    totalAllowed,
    totalTaken,
    totalPlanned,
    remainingAfterTaken,
    remainingAfterPlanned,
    isExceeded,
    breakdown,
    forecastMessageBn,
    forecastMessageEn,
  };
}

function plannedSummaryEn(planned: number): string {
  return planned > 0 ? `, planned ${planned}d` : '';
}

// ==================== OVERTIME SUB-TAB WOW v2 HELPERS ====================

export const OT_GOAL_DOC_MIME = 'application/x-shromik-ot-goal+json';

export interface MonthlyOtGoalConfig {
  month: string;
  targetHours: number;
  updatedAtISO?: string;
}

export interface OtEntryCalculationResult {
  hasConfiguredRate: boolean;
  isManualRate: boolean;
  wageBase: number;
  divisor: number;
  multiplier: number;
  hourlyRate: number;
  estimatedEarnings: number;
}

export interface OtRateFormulaLine {
  hasRate: boolean;
  isManual: boolean;
  hourlyRate: number;
  text: string;
}

export interface OtGoalProgress {
  hasGoal: boolean;
  currentHours: number;
  targetHours: number;
  remainingHours: number;
  progressPct: number;
  isCompleted: boolean;
}

export interface OtHeatmapCell {
  day: number;
  dateISO: string;
  hours: number;
  earnings: number;
  intensity: 0 | 1 | 2 | 3;
  isToday: boolean;
  isFuture: boolean;
  isFriday: boolean;
}

export interface OtMonthHeatmapResult {
  month: string;
  leadingEmptyDays: number;
  cells: OtHeatmapCell[];
  hasAnyOt: boolean;
  otDaysCount: number;
  maxDailyHours: number;
  peakDateISO: string | null;
}

export interface PreviousMonthOtComparison {
  hasPreviousData: boolean;
  prevMonth: string;
  currentHours: number;
  currentEarnings: number;
  prevHours: number;
  prevEarnings: number;
  deltaHours: number;
  deltaEarnings: number;
  lineBn: string;
  lineEn: string;
}

/**
 * Computes exact-to-paisa OT rate & earnings matching Salary and Home (`calculateOvertimeEstimate`).
 * Never uses the 2-decimal-rounded hourly rate when in formula mode, avoiding 64.42 * 40 = 2576.80 vs 2576.92 drift.
 */
export function computeOtEntryCalculation(params: {
  profile: WorkerProfile;
  hours: number;
  isHolidayDouble?: boolean;
}): OtEntryCalculationResult {
  const { profile, hours, isHolidayDouble = false } = params;
  const safeHours = Math.max(0, Number(hours) || 0);
  const wageBase =
    profile.otWageBase === 'gross'
      ? Math.max(0, Number(profile.grossSalary) || 0)
      : Math.max(0, Number(profile.basicSalary) || 0);
  const divisor = Number(profile.otDivisor) > 0 ? Number(profile.otDivisor) : 208;
  const baseMultiplier = Number(profile.otMultiplier) > 0 ? Number(profile.otMultiplier) : 2;
  const multiplier = isHolidayDouble ? baseMultiplier * 2 : baseMultiplier;

  const rawCustomRate = Number(profile.otCustomHourlyRate) || 0;
  const isManualRate = profile.otCalculationMode === 'manual' && rawCustomRate > 0;
  const hasConfiguredRate = isManualRate || wageBase > 0;

  if (!hasConfiguredRate) {
    return {
      hasConfiguredRate: false,
      isManualRate: false,
      wageBase: 0,
      divisor,
      multiplier,
      hourlyRate: 0,
      estimatedEarnings: 0,
    };
  }

  const manualRateArg = isManualRate
    ? isHolidayDouble
      ? roundCurrency(rawCustomRate * 2)
      : rawCustomRate
    : undefined;

  const est = calculateOvertimeEstimate(wageBase, divisor, multiplier, safeHours, manualRateArg);

  return {
    hasConfiguredRate: true,
    isManualRate,
    wageBase,
    divisor,
    multiplier,
    hourlyRate: est.hourlyRate,
    estimatedEarnings: est.estimatedEarnings,
  };
}

/**
 * Formats the single-line read-only OT rate formula caption under the Hero ticker.
 */
export function buildOvertimeRateFormulaLine(params: {
  profile: WorkerProfile;
  lang: Language;
}): OtRateFormulaLine {
  const { profile, lang } = params;
  const calc = computeOtEntryCalculation({ profile, hours: 1, isHolidayDouble: false });

  if (!calc.hasConfiguredRate || calc.hourlyRate <= 0) {
    return {
      hasRate: false,
      isManual: false,
      hourlyRate: 0,
      text: lang === 'bn' ? 'ওটি হার সেট করা নেই' : 'OT rate not set',
    };
  }

  const hasPaisa = Math.abs(calc.hourlyRate - Math.trunc(calc.hourlyRate)) > 0.0001;
  const rateFormattedEn = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasPaisa ? 2 : 0,
    maximumFractionDigits: hasPaisa ? 2 : 0,
  }).format(calc.hourlyRate);

  if (calc.isManualRate) {
    return {
      hasRate: true,
      isManual: true,
      hourlyRate: calc.hourlyRate,
      text:
        lang === 'bn'
          ? `রেট: ৳ ${toBengaliDigits(rateFormattedEn)}/ঘণ্টা (কাস্টম সেটিংস হার)`
          : `Rate: ৳ ${rateFormattedEn}/hr (custom rate)`,
    };
  }

  const wageFormattedEn = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(calc.wageBase));

  if (lang === 'bn') {
    const baseLabel = profile.otWageBase === 'gross' ? 'মোট বেতন' : 'বেসিক';
    return {
      hasRate: true,
      isManual: false,
      hourlyRate: calc.hourlyRate,
      text: `রেট: ৳ ${toBengaliDigits(rateFormattedEn)}/ঘণ্টা (${baseLabel} ${toBengaliDigits(
        wageFormattedEn
      )} ÷ ${toBengaliDigits(calc.divisor)} × ${toBengaliDigits(calc.multiplier)})`,
    };
  }

  const baseLabel = profile.otWageBase === 'gross' ? 'Gross' : 'Basic';
  return {
    hasRate: true,
    isManual: false,
    hourlyRate: calc.hourlyRate,
    text: `Rate: ৳ ${rateFormattedEn}/hr (${baseLabel} ${wageFormattedEn} ÷ ${calc.divisor} × ${calc.multiplier})`,
  };
}

export function getOtGoalStorageKey(uid: string | undefined, month: string): string {
  return `shromik_sathi_ot_goal_${uid || 'local'}_${month}`;
}

/**
 * Reads user-set monthly OT goal from VaultDocuments or user-scoped localStorage.
 * Returns null if unset — never invents a default target.
 */
export function parseOtGoalFromDocuments(params: {
  documents: VaultDocument[];
  month: string;
  uid?: string;
}): MonthlyOtGoalConfig | null {
  const { documents, month, uid } = params;

  for (const doc of documents || []) {
    if (!doc || doc.fileType !== OT_GOAL_DOC_MIME) continue;
    try {
      const parsed = JSON.parse(doc.fileData || '{}') as Partial<MonthlyOtGoalConfig> & {
        kind?: string;
      };
      if (parsed.kind !== 'ot_goal_v1' || parsed.month !== month) continue;
      const targetHours = roundCurrency(Number(parsed.targetHours) || 0);
      if (targetHours <= 0) continue;
      return {
        month,
        targetHours,
        updatedAtISO: parsed.updatedAtISO,
      };
    } catch {
      // ignore malformed doc
    }
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(getOtGoalStorageKey(uid, month));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<MonthlyOtGoalConfig>;
        const targetHours = roundCurrency(Number(parsed.targetHours) || 0);
        if (parsed.month === month && targetHours > 0) {
          return {
            month,
            targetHours,
            updatedAtISO: parsed.updatedAtISO,
          };
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  return null;
}

export function buildOtGoalDocumentPayload(
  config: MonthlyOtGoalConfig
): Omit<VaultDocument, 'id' | 'userId'> {
  const safeHours = Math.max(0.5, Math.min(400, roundCurrency(Number(config.targetHours) || 0)));
  const payload = {
    kind: 'ot_goal_v1',
    month: config.month,
    targetHours: safeHours,
    updatedAtISO: config.updatedAtISO || new Date().toISOString(),
  };
  const fileData = JSON.stringify(payload);
  return {
    title: `OT Goal ${config.month}`.slice(0, 120),
    category: 'other',
    fileName: `ot_goal_${config.month}.json`,
    fileType: OT_GOAL_DOC_MIME,
    fileSize: Math.min(524288, fileData.length),
    fileData,
    issueDate: `${config.month}-01`,
    notes: `Monthly OT hours goal for ${config.month}`,
  };
}

export function computeOtGoalProgress(params: {
  currentHours: number;
  targetHours: number | null | undefined;
}): OtGoalProgress {
  const currentHours = Math.max(0, roundCurrency(Number(params.currentHours) || 0));
  const targetHours = Math.max(0, roundCurrency(Number(params.targetHours) || 0));
  if (targetHours <= 0) {
    return {
      hasGoal: false,
      currentHours,
      targetHours: 0,
      remainingHours: 0,
      progressPct: 0,
      isCompleted: false,
    };
  }
  const progressPct = Math.max(0, Math.min(100, Math.round((currentHours / targetHours) * 100)));
  const remainingHours = Math.max(0, roundCurrency(targetHours - currentHours));
  return {
    hasGoal: true,
    currentHours,
    targetHours,
    remainingHours,
    progressPct,
    isCompleted: currentHours >= targetHours,
  };
}

/**
 * Builds Saturday-first OT heatmap cells strictly from real saved OvertimeRecords in `month`.
 */
export function buildOvertimeMonthHeatmap(params: {
  month: string;
  todayISO: string;
  overtime: OvertimeRecord[];
}): OtMonthHeatmapResult {
  const { month, todayISO, overtime } = params;
  const [yNum, mNum] = month.split('-').map(Number);
  const daysInMonth = getDaysInMonthCount(month);
  const firstDayJs = yNum && mNum ? new Date(Date.UTC(yNum, mNum - 1, 1)).getUTCDay() : 0;
  const leadingEmptyDays = (firstDayJs + 1) % 7;

  const hoursByDate = new Map<string, number>();
  const earningsByDate = new Map<string, number>();
  for (const rec of overtime || []) {
    if (!rec?.date || (rec.month || rec.date.slice(0, 7)) !== month) continue;
    hoursByDate.set(
      rec.date,
      roundCurrency((hoursByDate.get(rec.date) || 0) + (Number(rec.approvedHours) || 0))
    );
    earningsByDate.set(
      rec.date,
      roundCurrency((earningsByDate.get(rec.date) || 0) + (Number(rec.estimatedEarnings) || 0))
    );
  }

  let maxDailyHours = 0;
  let peakDateISO: string | null = null;
  let otDaysCount = 0;
  const cells: OtHeatmapCell[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateISO = `${month}-${String(day).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(yNum, mNum - 1, day));
    const isFriday = dt.getUTCDay() === 5;
    const hours = hoursByDate.get(dateISO) || 0;
    const earnings = earningsByDate.get(dateISO) || 0;

    if (hours > 0) {
      otDaysCount += 1;
      if (hours > maxDailyHours) {
        maxDailyHours = hours;
        peakDateISO = dateISO;
      }
    }

    const intensity: 0 | 1 | 2 | 3 =
      hours <= 0 ? 0 : hours <= 2 ? 1 : hours <= 4 ? 2 : 3;

    cells.push({
      day,
      dateISO,
      hours,
      earnings,
      intensity,
      isToday: dateISO === todayISO,
      isFuture: isFutureDate(dateISO, todayISO),
      isFriday,
    });
  }

  return {
    month,
    leadingEmptyDays,
    cells,
    hasAnyOt: otDaysCount > 0,
    otDaysCount,
    maxDailyHours,
    peakDateISO,
  };
}

/**
 * Compares the selected month's OT hours/earnings with the immediately preceding month.
 * Returns `hasPreviousData: false` whenever the previous month has no real OT data so the UI stays hidden.
 */
export function computePreviousMonthOtComparison(params: {
  month: string;
  currentHours: number;
  currentEarnings: number;
  overtime: OvertimeRecord[];
  salaryRecords?: SalaryRecord[];
}): PreviousMonthOtComparison {
  const { month, currentHours, currentEarnings, overtime, salaryRecords = [] } = params;
  const prevMonth = stepMonthISO(month, -1);

  const prevRecords = (overtime || []).filter(
    (r) => (r.month || r.date?.slice(0, 7)) === prevMonth
  );
  const prevOtSum = summarizeOvertimeRecords(overtime || [], prevMonth);
  const prevSalaryRec = salaryRecords.find((s) => s.month === prevMonth);

  const prevHours =
    prevRecords.length > 0
      ? prevOtSum.monthlyHours
      : roundCurrency(Number(prevSalaryRec?.overtimeHours) || 0);
  const prevEarnings =
    prevRecords.length > 0
      ? prevOtSum.monthlyEarnings
      : roundCurrency(Number(prevSalaryRec?.overtimeEarnings) || 0);

  const hasPreviousData = prevRecords.length > 0 || prevHours > 0 || prevEarnings > 0;
  const safeCurH = roundCurrency(Number(currentHours) || 0);
  const safeCurE = roundCurrency(Number(currentEarnings) || 0);
  const deltaHours = roundCurrency(safeCurH - prevHours);
  const deltaEarnings = roundCurrency(safeCurE - prevEarnings);

  if (!hasPreviousData) {
    return {
      hasPreviousData: false,
      prevMonth,
      currentHours: safeCurH,
      currentEarnings: safeCurE,
      prevHours: 0,
      prevEarnings: 0,
      deltaHours: safeCurH,
      deltaEarnings: safeCurE,
      lineBn: '',
      lineEn: '',
    };
  }

  const prevLabelBn = formatMonthLabel(prevMonth, 'bn');
  const prevLabelEn = formatMonthLabel(prevMonth, 'en');
  const absH = Math.abs(deltaHours);
  const absHBn = toBengaliDigits(Number.isInteger(absH) ? String(absH) : absH.toFixed(1).replace(/\.0$/, ''));
  const absHEn = Number.isInteger(absH) ? String(absH) : absH.toFixed(1).replace(/\.0$/, '');
  const prevHBn = toBengaliDigits(
    Number.isInteger(prevHours) ? String(prevHours) : prevHours.toFixed(1).replace(/\.0$/, '')
  );
  const prevHEn = Number.isInteger(prevHours)
    ? String(prevHours)
    : prevHours.toFixed(1).replace(/\.0$/, '');

  const lineBn =
    deltaHours === 0
      ? `${prevLabelBn}-এর সমান ওভারটাইম (${prevHBn} ঘণ্টা)।`
      : deltaHours > 0
      ? `${prevLabelBn} (${prevHBn} ঘণ্টা)-এর চেয়ে ${absHBn} ঘণ্টা বেশি ওভারটাইম।`
      : `${prevLabelBn} (${prevHBn} ঘণ্টা)-এর চেয়ে ${absHBn} ঘণ্টা কম ওভারটাইম।`;

  const lineEn =
    deltaHours === 0
      ? `Same overtime as ${prevLabelEn} (${prevHEn} hrs).`
      : deltaHours > 0
      ? `${absHEn} hrs more OT than ${prevLabelEn} (${prevHEn} hrs).`
      : `${absHEn} hrs less OT than ${prevLabelEn} (${prevHEn} hrs).`;

  return {
    hasPreviousData: true,
    prevMonth,
    currentHours: safeCurH,
    currentEarnings: safeCurE,
    prevHours,
    prevEarnings,
    deltaHours,
    deltaEarnings,
    lineBn,
    lineEn,
  };
}

