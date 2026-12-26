import type {
  AttendanceRecord,
  AttendanceStatus,
  Language,
  OvertimeRecord,
  SalaryPayment,
  SalaryRecord,
  VaultDocument,
  WeeklyHolidayDay,
  WorkerProfile,
} from '../types';
import {
  getPublicHolidayForDate,
  isOtherIncomePayment,
  roundCurrency,
  summarizeAttendanceForMonth,
  toBengaliDigits,
} from './calculations';
import {
  computeCanonicalMonthSalaryAndPayments,
  dedupeAttendanceForMonth,
  getDaysInMonthCount,
  type CanonicalMonthSalarySnapshot,
  type SalaryIncrementEntry,
} from './salaryV2';
import {
  computeUnifiedAttendanceSummary,
  computeUnifiedBonusState,
  type UnifiedBonusState,
} from './attendanceV2';
import { stepMonthISO } from './calendarReminders';
import { formatDateWithWeekday, formatMonthLabel } from './i18n';

export type ReportPeriodMode = 'this_month' | 'last_month' | 'this_year' | 'custom_range';

export const INCREMENT_DOC_MIME_KEY = 'application/x-shromik-increment+json';

/** Parses saved increment documents safely so past months match Salary tab identically. */
export function parseSalaryIncrementsFromDocs(documents: VaultDocument[]): SalaryIncrementEntry[] {
  const out: SalaryIncrementEntry[] = [];
  for (const doc of documents || []) {
    if (!doc || doc.fileType !== INCREMENT_DOC_MIME_KEY || !doc.notes) continue;
    try {
      const parsed = JSON.parse(doc.notes) as Partial<SalaryIncrementEntry>;
      if (parsed && typeof parsed.effectiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.effectiveDate)) {
        out.push({
          id: String(parsed.id || doc.id),
          effectiveDate: parsed.effectiveDate,
          oldBasic: Number(parsed.oldBasic) || 0,
          newBasic: Number(parsed.newBasic) || 0,
          oldGross: Number(parsed.oldGross) || 0,
          newGross: Number(parsed.newGross) || 0,
          deltaBasic: Number(parsed.deltaBasic) || 0,
          note: String(parsed.note || ''),
        });
      }
    } catch {
      // ignore malformed increment entry
    }
  }
  return out.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
}

/**
 * Largest-remainder integer percentages guaranteeing sum === 100
 * whenever at least one positive value exists. Zero values get 0%.
 */
export function computeExactPercentages(values: number[]): number[] {
  const safe = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = safe.reduce((s, v) => s + v, 0);
  if (total <= 0) return safe.map(() => 0);

  const raw = safe.map((v) => (v / total) * 100);
  const floors = raw.map((r) => Math.floor(r));
  let remainder = 100 - floors.reduce((s, f) => s + f, 0);

  const indices = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r), active: safe[i] > 0 }))
    .filter((x) => x.active)
    .sort((a, b) => b.frac - a.frac || a.i - b.i);

  for (let k = 0; k < indices.length && remainder > 0; k += 1) {
    floors[indices[k].i] += 1;
    remainder -= 1;
  }

  return floors;
}

export interface ReportMonthSnapshot {
  month: string; // YYYY-MM
  hasRealData: boolean;
  daysInMonth: number;
  isFullMonthRecorded: boolean;
  netEarned: number;
  earnedGross: number;
  totalReceived: number;
  outstandingBalance: number;
  overpaidAmount: number;
  basicEarned: number;
  allowancesEarned: number;
  overtimeHours: number;
  overtimeEarnings: number;
  bonusesEarned: number;
  totalDeductions: number;
  presentDays: number;
  absentDays: number;
  approvedLeaveDays: number;
  weeklyHolidays: number;
  publicHolidays: number;
  holidayLeaveDays: number;
  lateDays: number;
  trackedDays: number;
  untrackedDays: number;
  canonical: CanonicalMonthSalarySnapshot | null;
}

export function hasRealDataForMonth(params: {
  month: string;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
}): boolean {
  const { month, salaryRecords, attendance, overtime, payments } = params;
  if ((salaryRecords || []).some((s) => s.month === month)) return true;
  if (dedupeAttendanceForMonth(attendance, month).length > 0) return true;
  if ((overtime || []).some((o) => o.month === month)) return true;
  if ((payments || []).some((p) => p.month === month && !isOtherIncomePayment(p))) return true;
  return false;
}

/**
 * Single canonical monthly snapshot for Reports:
 * Directly delegates to Salary (`computeCanonicalMonthSalaryAndPayments`) and
 * Attendance (`computeUnifiedAttendanceSummary`) so figures NEVER diverge.
 */
export function buildCanonicalReportMonth(params: {
  month: string;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): ReportMonthSnapshot {
  const { month, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;
  const daysInMonth = getDaysInMonthCount(month);
  const hasRealData = hasRealDataForMonth({ month, salaryRecords, attendance, overtime, payments });

  if (!hasRealData) {
    return {
      month,
      hasRealData: false,
      daysInMonth,
      isFullMonthRecorded: false,
      netEarned: 0,
      earnedGross: 0,
      totalReceived: 0,
      outstandingBalance: 0,
      overpaidAmount: 0,
      basicEarned: 0,
      allowancesEarned: 0,
      overtimeHours: 0,
      overtimeEarnings: 0,
      bonusesEarned: 0,
      totalDeductions: 0,
      presentDays: 0,
      absentDays: 0,
      approvedLeaveDays: 0,
      weeklyHolidays: 0,
      publicHolidays: 0,
      holidayLeaveDays: 0,
      lateDays: 0,
      trackedDays: 0,
      untrackedDays: daysInMonth,
      canonical: null,
    };
  }

  const snap = computeCanonicalMonthSalaryAndPayments({
    month,
    profile,
    salaryRecords,
    attendance,
    overtime,
    payments,
    increments,
  });

  const att = computeUnifiedAttendanceSummary({
    month,
    profile,
    attendance,
    overtime,
    salaryRecords,
    payments,
    increments,
  });

  const trackedDays = Math.min(daysInMonth, att.presentDays + att.absentDays + att.holidayLeaveDays);
  const untrackedDays = Math.max(0, daysInMonth - trackedDays);
  const isFullMonthRecorded =
    Boolean(snap.savedSalaryRecord) || trackedDays >= Math.max(20, daysInMonth - 5);

  const s = snap.summary;
  const earnedBreak = s.earnedSalaryBreakdown;

  const fullMonthlyWage =
    (Number(s.basicSalary) || 0) +
    (Number(s.houseRentAllowance) || 0) +
    (Number(s.medicalAllowance) || 0) +
    (Number(s.transportAllowance) || 0) +
    (Number(s.foodAllowance) || 0);

  const earnedBaseTotal = Math.max(0, roundCurrency(earnedBreak.earnedBaseSalary));
  const basicRatio =
    fullMonthlyWage > 0 ? Math.min(1, Math.max(0, (Number(s.basicSalary) || 0) / fullMonthlyWage)) : 0;
  const basicEarned = roundCurrency(earnedBaseTotal * basicRatio);
  const allowancesEarned = Math.max(0, roundCurrency(earnedBaseTotal - basicEarned));
  const bonusesEarned = roundCurrency(
    (Number(earnedBreak.earnedAttendanceBonus) || 0) +
      (Number(s.festivalBonus) || 0) +
      (Number(s.otherAllowances) || 0)
  );
  const totalDeductions = roundCurrency(Number(s.deductionsTotal) || 0);

  return {
    month,
    hasRealData: true,
    daysInMonth,
    isFullMonthRecorded,
    netEarned: snap.netPayable,
    earnedGross: snap.earnedGross,
    totalReceived: snap.receivedMetrics.totalReceived,
    outstandingBalance: snap.receivedMetrics.outstandingBalance,
    overpaidAmount: snap.receivedMetrics.overpaidAmount,
    basicEarned,
    allowancesEarned,
    overtimeHours: att.otHours,
    overtimeEarnings: roundCurrency(Number(s.overtimeEarnings) || 0),
    bonusesEarned,
    totalDeductions,
    presentDays: att.presentDays,
    absentDays: att.absentDays,
    approvedLeaveDays: att.approvedLeaveDays,
    weeklyHolidays: att.weeklyHolidays,
    publicHolidays: att.publicHolidays,
    holidayLeaveDays: att.holidayLeaveDays,
    lateDays: att.lateDays,
    trackedDays,
    untrackedDays,
    canonical: snap,
  };
}

export interface ReportYearSummary {
  year: number;
  months: ReportMonthSnapshot[]; // always length 12 (01..12)
  realMonthsCount: number;
  fullRealMonthsCount: number;
  hasRealData: boolean;
  totalEarned: number;
  totalReceived: number;
  totalOutstanding: number;
  totalOverpaid: number;
  basicEarned: number;
  allowancesEarned: number;
  overtimeHours: number;
  overtimeEarnings: number;
  bonusesEarned: number;
  totalDeductions: number;
  presentDays: number;
  absentDays: number;
  approvedLeaveDays: number;
  weeklyHolidays: number;
  publicHolidays: number;
  holidayLeaveDays: number;
  bestMonth: ReportMonthSnapshot | null; // ONLY non-null when >= 2 full real months exist
}

export function buildCanonicalReportYear(params: {
  year: number;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): ReportYearSummary {
  const { year, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;
  const months: ReportMonthSnapshot[] = [];

  for (let m = 1; m <= 12; m += 1) {
    const monthISO = `${year}-${String(m).padStart(2, '0')}`;
    months.push(
      buildCanonicalReportMonth({
        month: monthISO,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      })
    );
  }

  const realMonths = months.filter((x) => x.hasRealData);
  const fullRealMonths = realMonths.filter((x) => x.isFullMonthRecorded);

  let bestMonth: ReportMonthSnapshot | null = null;
  if (fullRealMonths.length >= 2) {
    bestMonth = [...fullRealMonths].sort(
      (a, b) =>
        b.netEarned - a.netEarned ||
        b.presentDays - a.presentDays ||
        b.overtimeHours - a.overtimeHours ||
        b.month.localeCompare(a.month)
    )[0];
  }

  const sum = (fn: (m: ReportMonthSnapshot) => number) =>
    roundCurrency(realMonths.reduce((acc, m) => acc + fn(m), 0));

  const totalEarned = sum((m) => m.netEarned);
  const totalReceived = sum((m) => m.totalReceived);
  const netDiff = roundCurrency(totalEarned - totalReceived);

  return {
    year,
    months,
    realMonthsCount: realMonths.length,
    fullRealMonthsCount: fullRealMonths.length,
    hasRealData: realMonths.length > 0,
    totalEarned,
    totalReceived,
    totalOutstanding: netDiff > 0 ? netDiff : 0,
    totalOverpaid: netDiff < 0 ? Math.abs(netDiff) : 0,
    basicEarned: sum((m) => m.basicEarned),
    allowancesEarned: sum((m) => m.allowancesEarned),
    overtimeHours: sum((m) => m.overtimeHours),
    overtimeEarnings: sum((m) => m.overtimeEarnings),
    bonusesEarned: sum((m) => m.bonusesEarned),
    totalDeductions: sum((m) => m.totalDeductions),
    presentDays: realMonths.reduce((acc, m) => acc + m.presentDays, 0),
    absentDays: realMonths.reduce((acc, m) => acc + m.absentDays, 0),
    approvedLeaveDays: realMonths.reduce((acc, m) => acc + m.approvedLeaveDays, 0),
    weeklyHolidays: realMonths.reduce((acc, m) => acc + m.weeklyHolidays, 0),
    publicHolidays: realMonths.reduce((acc, m) => acc + m.publicHolidays, 0),
    holidayLeaveDays: realMonths.reduce((acc, m) => acc + m.holidayLeaveDays, 0),
    bestMonth,
  };
}

export interface CustomRangeSummary {
  startDate: string;
  endDate: string;
  hasRealData: boolean;
  totalDaysInRange: number;
  trackedDays: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  approvedLeaveDays: number;
  weeklyHolidays: number;
  publicHolidays: number;
  holidayLeaveDays: number;
  overtimeHours: number;
  overtimeEarnings: number;
  netEarned: number;
  totalReceived: number;
  outstandingBalance: number;
  overpaidAmount: number;
  basicEarned: number;
  allowancesEarned: number;
  bonusesEarned: number;
  totalDeductions: number;
}

/**
 * Computes custom date-range totals directly from real records inside [startDate, endDate]
 * without carrying/inventing values from outside the range.
 */
export function buildCustomRangeReportSummary(params: {
  startDate: string;
  endDate: string;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): CustomRangeSummary {
  const { startDate, endDate, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;
  const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : endDate;
  const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDate) && endDate >= safeStart ? endDate : safeStart;

  const sMs = Date.UTC(
    Number(safeStart.slice(0, 4)),
    Number(safeStart.slice(5, 7)) - 1,
    Number(safeStart.slice(8, 10))
  );
  const eMs = Date.UTC(
    Number(safeEnd.slice(0, 4)),
    Number(safeEnd.slice(5, 7)) - 1,
    Number(safeEnd.slice(8, 10))
  );
  const totalDaysInRange = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);

  // Deduplicate attendance by date inside range
  const attMap = new Map<string, AttendanceRecord>();
  for (const r of attendance || []) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (r.date < safeStart || r.date > safeEnd) continue;
    const prev = attMap.get(r.date);
    if (!prev || (Number(r.updatedAt ?? r.createdAt ?? 0) >= Number(prev.updatedAt ?? prev.createdAt ?? 0))) {
      attMap.set(r.date, r);
    }
  }
  const rangeAtt = Array.from(attMap.values());
  const rangeOt = (overtime || []).filter(
    (o) => o && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && o.date >= safeStart && o.date <= safeEnd
  );
  const rangePay = (payments || []).filter(
    (p) =>
      p &&
      !isOtherIncomePayment(p) &&
      /^\d{4}-\d{2}-\d{2}$/.test(p.paymentDate) &&
      p.paymentDate >= safeStart &&
      p.paymentDate <= safeEnd
  );

  const hasRealData = rangeAtt.length > 0 || rangeOt.length > 0 || rangePay.length > 0;
  if (!hasRealData) {
    return {
      startDate: safeStart,
      endDate: safeEnd,
      hasRealData: false,
      totalDaysInRange,
      trackedDays: 0,
      presentDays: 0,
      lateDays: 0,
      absentDays: 0,
      approvedLeaveDays: 0,
      weeklyHolidays: 0,
      publicHolidays: 0,
      holidayLeaveDays: 0,
      overtimeHours: 0,
      overtimeEarnings: 0,
      netEarned: 0,
      totalReceived: 0,
      outstandingBalance: 0,
      overpaidAmount: 0,
      basicEarned: 0,
      allowancesEarned: 0,
      bonusesEarned: 0,
      totalDeductions: 0,
    };
  }

  // Group attendance & OT by month inside range and delegate to canonical month calculator
  const monthSet = new Set<string>();
  for (const r of rangeAtt) monthSet.add(r.date.slice(0, 7));
  for (const o of rangeOt) monthSet.add(o.date.slice(0, 7));

  let basicEarned = 0;
  let allowancesEarned = 0;
  let bonusesEarned = 0;
  let totalDeductions = 0;
  let netEarned = 0;

  for (const month of monthSet) {
    const mAtt = rangeAtt.filter((r) => r.date.startsWith(`${month}-`));
    const mOt = rangeOt.filter((o) => o.date.startsWith(`${month}-`));
    const fullSnap = buildCanonicalReportMonth({
      month,
      profile,
      salaryRecords,
      attendance: mAtt,
      overtime: mOt,
      payments: [],
      increments,
    });
    basicEarned = roundCurrency(basicEarned + fullSnap.basicEarned);
    allowancesEarned = roundCurrency(allowancesEarned + fullSnap.allowancesEarned);
    bonusesEarned = roundCurrency(bonusesEarned + fullSnap.bonusesEarned);
    totalDeductions = roundCurrency(totalDeductions + fullSnap.totalDeductions);
    netEarned = roundCurrency(netEarned + fullSnap.netEarned);
  }

  const attSummary = summarizeAttendanceForMonth(rangeAtt);
  const rangeOtHours = roundCurrency(
    rangeOt.reduce((acc, o) => acc + (Number(o.approvedHours) || 0), 0)
  );
  const rangeOtEarnings = roundCurrency(
    rangeOt.reduce((acc, o) => acc + (Number(o.estimatedEarnings) || 0), 0)
  );
  const totalReceived = roundCurrency(
    rangePay.reduce((acc, p) => acc + (Number(p.amountReceived) || 0), 0)
  );
  const diff = roundCurrency(netEarned - totalReceived);

  const presentDays = attSummary.presentDays + attSummary.lateDays;
  const holidayLeaveDays =
    attSummary.weeklyHolidays + attSummary.publicHolidays + attSummary.approvedLeaveDays;

  return {
    startDate: safeStart,
    endDate: safeEnd,
    hasRealData: true,
    totalDaysInRange,
    trackedDays: presentDays + attSummary.absentDays + holidayLeaveDays,
    presentDays,
    lateDays: attSummary.lateDays,
    absentDays: attSummary.absentDays,
    approvedLeaveDays: attSummary.approvedLeaveDays,
    weeklyHolidays: attSummary.weeklyHolidays,
    publicHolidays: attSummary.publicHolidays,
    holidayLeaveDays,
    overtimeHours: rangeOtHours,
    overtimeEarnings: rangeOtEarnings,
    netEarned,
    totalReceived,
    outstandingBalance: diff > 0 ? diff : 0,
    overpaidAmount: diff < 0 ? Math.abs(diff) : 0,
    basicEarned,
    allowancesEarned,
    bonusesEarned,
    totalDeductions,
  };
}

export interface ComparisonDelta {
  current: number;
  previous: number;
  diff: number;
  direction: 'up' | 'down' | 'flat';
}

export interface SmartComparisonResult {
  hasPreviousData: boolean;
  hasCurrentData: boolean;
  currentMonth: string;
  previousMonth: string;
  netEarned: ComparisonDelta | null;
  overtimeHours: ComparisonDelta | null;
  presentDays: ComparisonDelta | null;
}

function makeDelta(current: number, previous: number): ComparisonDelta {
  const diff = roundCurrency(current - previous);
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
  return { current, previous, diff, direction };
}

/**
 * Compares selected month against PREVIOUS month REAL data only.
 * Never fabricates or extrapolates missing previous month data.
 */
export function buildSmartMonthComparison(params: {
  month: string;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): SmartComparisonResult {
  const { month, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;
  const previousMonth = stepMonthISO(month, -1);

  const cur = buildCanonicalReportMonth({
    month,
    profile,
    salaryRecords,
    attendance,
    overtime,
    payments,
    increments,
  });
  const prev = buildCanonicalReportMonth({
    month: previousMonth,
    profile,
    salaryRecords,
    attendance,
    overtime,
    payments,
    increments,
  });

  if (!prev.hasRealData || !cur.hasRealData) {
    return {
      hasPreviousData: prev.hasRealData,
      hasCurrentData: cur.hasRealData,
      currentMonth: month,
      previousMonth,
      netEarned: null,
      overtimeHours: null,
      presentDays: null,
    };
  }

  return {
    hasPreviousData: true,
    hasCurrentData: true,
    currentMonth: month,
    previousMonth,
    netEarned: makeDelta(cur.netEarned, prev.netEarned),
    overtimeHours: makeDelta(cur.overtimeHours, prev.overtimeHours),
    presentDays: makeDelta(cur.presentDays, prev.presentDays),
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Generates a real UTF-8 CSV report with BOM so Bangla displays correctly in Excel/Sheets. */
export function buildRealReportCsv(params: {
  title: string;
  lang: Language;
  months: ReportMonthSnapshot[];
}): string {
  const { lang, months } = params;
  const isBn = lang === 'bn';
  const headers = isBn
    ? [
        'মাস',
        'তথ্যের অবস্থা',
        'নিট আয় (টাকা)',
        'গৃহীত (টাকা)',
        'বাকি (টাকা)',
        'মূল বেতন (টাকা)',
        'ভাতা (টাকা)',
        'ওটি ঘণ্টা',
        'ওটি আয় (টাকা)',
        'বোনাস (টাকা)',
        'কর্তন (টাকা)',
        'উপস্থিত দিন',
        'অনুপস্থিত দিন',
        'ছুটি ও বন্ধ দিন',
      ]
    : [
        'Month',
        'Data Status',
        'Net Earned (BDT)',
        'Received (BDT)',
        'Due (BDT)',
        'Basic (BDT)',
        'Allowances (BDT)',
        'OT Hours',
        'OT Earnings (BDT)',
        'Bonus (BDT)',
        'Deductions (BDT)',
        'Present Days',
        'Absent Days',
        'Leave & Holidays',
      ];

  const rows = months.map((m) => {
    const label = formatMonthLabel(m.month, lang);
    if (!m.hasRealData) {
      return [
        label,
        isBn ? 'তথ্য নেই' : 'No data',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ]
        .map(escapeCsvCell)
        .join(',');
    }
    return [
      label,
      isBn ? 'বাস্তব তথ্য' : 'Recorded',
      m.netEarned,
      m.totalReceived,
      m.outstandingBalance,
      m.basicEarned,
      m.allowancesEarned,
      m.overtimeHours,
      m.overtimeEarnings,
      m.bonusesEarned,
      m.totalDeductions,
      m.presentDays,
      m.absentDays,
      m.holidayLeaveDays,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

function escHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates clean A4 HTML for the multi-month Payslip Bundle PDF.
 * Months without real data are explicitly marked "তথ্য নেই" / "No data" — NEVER fabricated.
 */
export function buildPayslipBundleHtml(params: {
  months: ReportMonthSnapshot[];
  lang: Language;
  factoryName?: string;
}): string {
  const { months, lang, factoryName } = params;
  const isBn = lang === 'bn';
  const fmt = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));
  const money = (v: number) =>
    isBn
      ? `৳${toBengaliDigits(Math.round(v).toLocaleString('en-US'))}`
      : `৳${Math.round(v).toLocaleString('en-US')}`;

  const sections = months.map((m) => {
    const label = escHtml(formatMonthLabel(m.month, lang));
    if (!m.hasRealData) {
      return `<div style="border:1px solid #cbd5e1;border-radius:12px;padding:16px;margin-bottom:14px;page-break-inside:avoid;">
        <h2 style="font-size:16px;margin:0 0 6px 0;color:#064E3B;">${label}</h2>
        <p style="margin:0;color:#475569;font-size:13px;">${isBn ? 'তথ্য নেই — এই মাসের জন্য কোনো হাজিরা, ওভারটাইম বা বেতন এন্ট্রি সংরক্ষিত নেই।' : 'No data — no attendance, overtime, or salary records saved for this month.'}</p>
      </div>`;
    }

    return `<div style="border:1px solid #a7f3d0;border-radius:12px;padding:16px;margin-bottom:14px;page-break-inside:avoid;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #d1fae5;padding-bottom:8px;margin-bottom:10px;">
        <h2 style="font-size:16px;margin:0;color:#064E3B;">${label}</h2>
        <strong style="font-size:15px;color:#064E3B;">${isBn ? 'নিট আয়' : 'Net Earned'}: ${escHtml(money(m.netEarned))}</strong>
      </div>
      <table>
        <thead>
          <tr>
            <th>${isBn ? 'খাত' : 'Item'}</th>
            <th class="text-right">${isBn ? 'পরিমাণ' : 'Amount'}</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>${isBn ? 'মূল বেতন (অর্জিত)' : 'Basic Earned'}</td><td class="text-right">${escHtml(money(m.basicEarned))}</td></tr>
          <tr><td>${isBn ? 'ভাতা (অর্জিত)' : 'Allowances Earned'}</td><td class="text-right">${escHtml(money(m.allowancesEarned))}</td></tr>
          <tr><td>${isBn ? `ওভারটাইম (${fmt(m.overtimeHours)} ঘণ্টা)` : `Overtime (${m.overtimeHours} hrs)`}</td><td class="text-right">${escHtml(money(m.overtimeEarnings))}</td></tr>
          <tr><td>${isBn ? 'বোনাস ও অন্যান্য' : 'Bonuses & Other'}</td><td class="text-right">${escHtml(money(m.bonusesEarned))}</td></tr>
          <tr><td>${isBn ? 'কর্তন' : 'Deductions'}</td><td class="text-right">-${escHtml(money(m.totalDeductions))}</td></tr>
          <tr><td><strong>${isBn ? 'মোট গৃহীত' : 'Total Received'}</strong></td><td class="text-right"><strong>${escHtml(money(m.totalReceived))}</strong></td></tr>
          <tr><td><strong>${m.overpaidAmount > 0 ? (isBn ? 'অতিরিক্ত প্রাপ্ত' : 'Overpaid') : (isBn ? 'বাকি' : 'Due')}</strong></td><td class="text-right"><strong>${escHtml(money(m.overpaidAmount > 0 ? m.overpaidAmount : m.outstandingBalance))}</strong></td></tr>
        </tbody>
      </table>
      <p style="margin:8px 0 0 0;font-size:12px;color:#374151;">
        ${
          isBn
            ? `উপস্থিত: ${fmt(m.presentDays)} দিন · অনুপস্থিত: ${fmt(m.absentDays)} দিন · ছুটি ও বন্ধ: ${fmt(m.holidayLeaveDays)} দিন`
            : `Present: ${m.presentDays}d · Absent: ${m.absentDays}d · Leave & Holidays: ${m.holidayLeaveDays}d`
        }
      </p>
    </div>`;
  });

  const heading = isBn ? 'পে-স্লিপ বান্ডেল' : 'Payslip Bundle';
  const sub = factoryName ? `<p style="margin:2px 0 14px 0;color:#475569;font-size:13px;">${escHtml(factoryName)}</p>` : '';
  return `<div>
    <h1 style="font-size:20px;color:#064E3B;margin:0 0 4px 0;">${heading}</h1>
    ${sub}
    ${sections.join('\n')}
  </div>`;
}

/**
 * Generates a privacy-safe Year-in-Review PNG Data URL via HTML5 Canvas.
 * NEVER includes account email, UID, NID, phone number, or private identifiers.
 */
export function buildYearReviewShareCanvasPayload(summary: ReportYearSummary, lang: Language): {
  lines: Array<{ label: string; value: string }>;
  title: string;
  subtitle: string;
  footer: string;
} {
  const isBn = lang === 'bn';
  const fmtNum = (n: number | string) => (isBn ? toBengaliDigits(n) : String(n));
  const money = (n: number) =>
    isBn
      ? `৳${toBengaliDigits(Math.round(n).toLocaleString('en-US'))}`
      : `৳${Math.round(n).toLocaleString('en-US')}`;

  const lines: Array<{ label: string; value: string }> = [
    {
      label: isBn ? 'মোট অর্জিত আয়' : 'Total Earned',
      value: money(summary.totalEarned),
    },
    {
      label: isBn ? 'মোট ওভারটাইম' : 'Total Overtime',
      value: isBn ? `${fmtNum(summary.overtimeHours)} ঘণ্টা` : `${summary.overtimeHours} hrs`,
    },
    {
      label: isBn ? 'মোট উপস্থিত দিন' : 'Total Present Days',
      value: isBn ? `${fmtNum(summary.presentDays)} দিন` : `${summary.presentDays} days`,
    },
  ];

  if (summary.bestMonth) {
    lines.push({
      label: isBn ? 'সেরা মাস' : 'Best Month',
      value: `${formatMonthLabel(summary.bestMonth.month, lang)} · ${money(summary.bestMonth.netEarned)}`,
    });
  }

  return {
    title: isBn ? `${fmtNum(summary.year)} সালের সারাংশ` : `${summary.year} Year in Review`,
    subtitle: isBn
      ? `${fmtNum(summary.realMonthsCount)} মাসের বাস্তব হিসাব`
      : `Based on ${summary.realMonthsCount} recorded month${summary.realMonthsCount === 1 ? '' : 's'}`,
    lines,
    footer: isBn ? 'শ্রমিক সাথী' : 'Shromik Sathi',
  };
}

export async function renderShareCardPngBlob(
  payload: ReturnType<typeof buildYearReviewShareCanvasPayload>
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Ivory background
  ctx.fillStyle = '#FFFBF2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Emerald header gradient panel
  const grad = ctx.createLinearGradient(0, 0, 1080, 320);
  grad.addColorStop(0, '#064E3B');
  grad.addColorStop(1, '#059669');
  ctx.fillStyle = grad;
  ctx.fillRect(56, 56, 968, 250);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 58px sans-serif';
  ctx.fillText(payload.title, 108, 168);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 32px sans-serif';
  ctx.fillText(payload.subtitle, 108, 232);

  // Metric cards
  let y = 356;
  for (const item of payload.lines) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#D1FAE5';
    ctx.lineWidth = 4;
    ctx.fillRect(56, y, 968, 132);
    ctx.strokeRect(56, y, 968, 132);

    ctx.fillStyle = '#374151';
    ctx.font = '600 30px sans-serif';
    ctx.fillText(item.label, 104, y + 52);

    ctx.fillStyle = '#064E3B';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(item.value, 104, y + 106);

    y += 154;
  }

  // Footer
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(payload.footer, 56, 1020);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed'));
    }, 'image/png');
  });
}

export function getShortMonthLabel(monthISO: string, lang: Language): string {
  const m = monthISO.slice(5, 7);
  const bn: Record<string, string> = {
    '01': 'জানু',
    '02': 'ফেব্রু',
    '03': 'মার্চ',
    '04': 'এপ্রি',
    '05': 'মে',
    '06': 'জুন',
    '07': 'জুলাই',
    '08': 'আগস্ট',
    '09': 'সেপ্টে',
    '10': 'অক্টো',
    '11': 'নভে',
    '12': 'ডিসে',
  };
  const en: Record<string, string> = {
    '01': 'Jan',
    '02': 'Feb',
    '03': 'Mar',
    '04': 'Apr',
    '05': 'May',
    '06': 'Jun',
    '07': 'Jul',
    '08': 'Aug',
    '09': 'Sep',
    '10': 'Oct',
    '11': 'Nov',
    '12': 'Dec',
  };
  return lang === 'bn' ? bn[m] || m : en[m] || m;
}

export type DailyAttendanceReportStatus =
  | AttendanceStatus
  | 'default_weekly_holiday'
  | 'no_data';

export interface DailyAttendanceReportRow {
  dateISO: string;
  dayNumber: number;
  dateLabel: string;
  shortDateLabel: string;
  weekdayLabel: string;
  isWeeklyHolidayDay: boolean;
  isDefaultWeeklyHoliday: boolean;
  hasSavedEntry: boolean;
  status: DailyAttendanceReportStatus;
  statusLabelBn: string;
  statusLabelEn: string;
  checkIn24: string;
  checkOut24: string;
  checkInDisplay: string;
  checkOutDisplay: string;
  otHours: number;
  otDisplay: string;
  notes: string;
}

export interface MonthlyDailyAttendanceReport {
  month: string;
  daysInMonth: number;
  hasAnySavedData: boolean;
  weeklyHolidayDay: WeeklyHolidayDay;
  rows: DailyAttendanceReportRow[];
  summary: {
    presentDays: number; // present + late (matches Attendance tab 1:1)
    purePresentDays: number;
    lateDays: number;
    absentDays: number;
    approvedLeaveDays: number;
    weeklyHolidays: number; // saved weekly_holiday rows
    publicHolidays: number; // saved public_holiday rows
    holidayLeaveDays: number;
    defaultWeeklyHolidayDays: number; // unsaved Fridays / weekly holidays
    noDataDays: number; // unsaved non-weekly-holiday days
    trackedDays: number; // saved attendance days
    otHours: number;
    otEarnings: number;
  };
  percentages: {
    present: number;
    absent: number;
    leave: number;
    weeklyHoliday: number;
    publicHoliday: number;
    noData: number;
  };
  bonusState: UnifiedBonusState;
}

const WEEKLY_HOLIDAY_JS_DAY_MAP: Record<WeeklyHolidayDay, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const BN_FULL_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];
const EN_FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
const BN_SHORT_WEEKDAYS_COMPACT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const EN_SHORT_WEEKDAYS_COMPACT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DAILY_STATUS_LABELS: Record<
  DailyAttendanceReportStatus,
  { bn: string; en: string }
> = {
  present: { bn: 'উপস্থিত', en: 'Present' },
  late: { bn: 'দেরি', en: 'Late' },
  absent: { bn: 'অনুপস্থিত', en: 'Absent' },
  approved_leave: { bn: 'ছুটি', en: 'Leave' },
  weekly_holiday: { bn: 'সাপ্তাহিক ছুটি', en: 'Weekly Holiday' },
  public_holiday: { bn: 'সরকারি ছুটি', en: 'Public Holiday' },
  default_weekly_holiday: { bn: 'সাপ্তাহিক ছুটি', en: 'Weekly Holiday' },
  no_data: { bn: 'তথ্য নেই', en: 'No data' },
};

function formatRealTime12h(time24: string, lang: Language): string {
  const clean = (time24 || '').trim();
  if (!/^\d{1,2}:\d{2}$/.test(clean)) return '';
  const [hRaw, mRaw] = clean.split(':').map(Number);
  if (
    Number.isNaN(hRaw) ||
    Number.isNaN(mRaw) ||
    hRaw < 0 ||
    hRaw > 23 ||
    mRaw < 0 ||
    mRaw > 59
  ) {
    return '';
  }
  const period = hRaw >= 12 ? (lang === 'bn' ? 'PM' : 'PM') : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const raw = `${String(h12).padStart(2, '0')}:${String(mRaw).padStart(2, '0')} ${period}`;
  return lang === 'bn' ? toBengaliDigits(raw) : raw;
}

function formatDayOtHours(hours: number, lang: Language): string {
  const rounded = roundCurrency(hours);
  if (rounded <= 0) return '—';
  const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return lang === 'bn' ? `${toBengaliDigits(formatted)} ঘণ্টা` : `${formatted} hrs`;
}

/**
 * Single source of truth daily attendance report for Reports view:
 * - Produces one row per calendar day of `month` (1..daysInMonth)
 * - Uses ONLY real saved values (never invents check-in/check-out times)
 * - Unsaved weekly holiday (default Friday) shows as `default_weekly_holiday`
 *   without inflating saved `weeklyHolidays` counts so summary === Attendance tab 1:1
 * - Saved present + OT on Friday always renders as the saved status + OT
 */
export function buildMonthlyDailyAttendanceReport(params: {
  month: string;
  profile: WorkerProfile;
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  salaryRecords?: SalaryRecord[];
  payments?: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
  lang: Language;
}): MonthlyDailyAttendanceReport {
  const {
    month,
    profile,
    attendance,
    overtime,
    salaryRecords = [],
    payments = [],
    increments = [],
    lang,
  } = params;

  const isBn = lang === 'bn';
  const daysInMonth = getDaysInMonthCount(month);
  const weeklyHolidayDay: WeeklyHolidayDay = profile.weeklyHolidayDay || 'friday';
  const weeklyDayIdx = WEEKLY_HOLIDAY_JS_DAY_MAP[weeklyHolidayDay] ?? 5;
  const [yNum, mNum] = month.split('-').map(Number);

  const deduped = dedupeAttendanceForMonth(attendance, month);
  const attByDate = new Map<string, AttendanceRecord>();
  for (const r of deduped) {
    if (r?.date) attByDate.set(r.date, r);
  }

  const otByDate = new Map<string, OvertimeRecord[]>();
  for (const o of overtime || []) {
    if (!o?.date || !o.date.startsWith(`${month}-`)) continue;
    const list = otByDate.get(o.date) || [];
    list.push(o);
    otByDate.set(o.date, list);
  }

  const hasAnySavedData = attByDate.size > 0 || otByDate.size > 0;

  const unifiedSummary = computeUnifiedAttendanceSummary({
    month,
    profile,
    attendance,
    overtime,
    salaryRecords,
    payments,
    increments,
  });

  const bonusState = computeUnifiedBonusState({
    month,
    profile,
    attendance,
  });

  let defaultWeeklyHolidayDays = 0;
  let noDataDays = 0;

  const rows: DailyAttendanceReportRow[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateISO = `${month}-${String(day).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(yNum || 2026, (mNum || 1) - 1, day));
    const jsDay = dt.getUTCDay();
    const isWeeklyHolidayDay = jsDay === weeklyDayIdx;
    const weekdayLabel = isBn
      ? BN_FULL_WEEKDAYS[jsDay] || ''
      : EN_FULL_WEEKDAYS[jsDay] || '';

    const rec = attByDate.get(dateISO);
    const dayOts = otByDate.get(dateISO) || [];
    const otHours = roundCurrency(
      dayOts.reduce((acc, item) => acc + (Number(item.approvedHours) || 0), 0)
    );
    const pubHoliday = getPublicHolidayForDate(dateISO);

    let status: DailyAttendanceReportStatus;
    let isDefaultWeeklyHoliday = false;

    if (rec) {
      status = rec.status;
    } else if (isWeeklyHolidayDay) {
      status = 'default_weekly_holiday';
      isDefaultWeeklyHoliday = true;
      defaultWeeklyHolidayDays += 1;
    } else {
      status = 'no_data';
      noDataDays += 1;
    }

    const statusMeta = DAILY_STATUS_LABELS[status];

    // Strictly real saved timestamps ONLY — never invent shift defaults
    const checkIn24 = (rec?.checkIn || '').trim();
    const otEndTime =
      dayOts.length > 0 ? String(dayOts[dayOts.length - 1].endTime || '').trim() : '';
    const checkOut24 = (rec?.checkOut || otEndTime || '').trim();

    const realInFormatted = formatRealTime12h(checkIn24, lang);
    const realOutFormatted = formatRealTime12h(checkOut24, lang);

    const noDataLabel = isBn ? 'তথ্য নেই' : 'No data';
    const checkInDisplay = realInFormatted
      ? realInFormatted
      : status === 'no_data'
        ? noDataLabel
        : '—';
    const checkOutDisplay = realOutFormatted
      ? realOutFormatted
      : status === 'no_data'
        ? noDataLabel
        : '—';

    const savedNote = (rec?.notes || '').trim();
    const notes = savedNote
      ? savedNote
      : pubHoliday && (status === 'public_holiday' || status === 'no_data')
        ? isBn
          ? pubHoliday.titleBn
          : pubHoliday.titleEn
        : '';

    const shortWk = isBn
      ? BN_SHORT_WEEKDAYS_COMPACT[jsDay] || ''
      : EN_SHORT_WEEKDAYS_COMPACT[jsDay] || '';
    const shortMonth = getShortMonthLabel(month, lang);
    const dayStr = isBn ? toBengaliDigits(String(day).padStart(2, '0')) : String(day).padStart(2, '0');
    const shortDateLabel = `${dayStr} ${shortMonth}, ${shortWk}`;

    rows.push({
      dateISO,
      dayNumber: day,
      dateLabel: formatDateWithWeekday(dateISO, lang),
      shortDateLabel,
      weekdayLabel,
      isWeeklyHolidayDay,
      isDefaultWeeklyHoliday,
      hasSavedEntry: Boolean(rec) || dayOts.length > 0,
      status,
      statusLabelBn: statusMeta.bn,
      statusLabelEn: statusMeta.en,
      checkIn24,
      checkOut24,
      checkInDisplay,
      checkOutDisplay,
      otHours,
      otDisplay: formatDayOtHours(otHours, lang),
      notes,
    });
  }

  const trackedDays = Math.min(
    daysInMonth,
    unifiedSummary.presentDays +
      unifiedSummary.absentDays +
      unifiedSummary.approvedLeaveDays +
      unifiedSummary.weeklyHolidays +
      unifiedSummary.publicHolidays
  );

  // Unsaved non-present/absent/leave/holiday days for strict 100% chart sum
  const pctValues = computeExactPercentages([
    unifiedSummary.presentDays,
    unifiedSummary.absentDays,
    unifiedSummary.approvedLeaveDays,
    unifiedSummary.weeklyHolidays,
    unifiedSummary.publicHolidays,
    Math.max(0, daysInMonth - trackedDays),
  ]);

  return {
    month,
    daysInMonth,
    hasAnySavedData,
    weeklyHolidayDay,
    rows,
    summary: {
      presentDays: unifiedSummary.presentDays,
      purePresentDays: unifiedSummary.purePresentDays,
      lateDays: unifiedSummary.lateDays,
      absentDays: unifiedSummary.absentDays,
      approvedLeaveDays: unifiedSummary.approvedLeaveDays,
      weeklyHolidays: unifiedSummary.weeklyHolidays,
      publicHolidays: unifiedSummary.publicHolidays,
      holidayLeaveDays: unifiedSummary.holidayLeaveDays,
      defaultWeeklyHolidayDays,
      noDataDays,
      trackedDays,
      otHours: unifiedSummary.otHours,
      otEarnings: unifiedSummary.otEarnings,
    },
    percentages: {
      present: pctValues[0],
      absent: pctValues[1],
      leave: pctValues[2],
      weeklyHoliday: pctValues[3],
      publicHoliday: pctValues[4],
      noData: pctValues[5],
    },
    bonusState,
  };
}

function escapeSafeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Generates real UTF-8 BOM CSV for the daily attendance report.
 * Only exports real saved data; missing days explicitly show "তথ্য নেই" / "No data" with blank times.
 */
export function buildAttendanceReportCsv(
  report: MonthlyDailyAttendanceReport,
  lang: Language
): string {
  const isBn = lang === 'bn';
  const headers = isBn
    ? ['তারিখ', 'বার', 'অবস্থা', 'ঢোকার সময়', 'বেরোনোর সময়', 'ওভারটাইম (ঘণ্টা)', 'মন্তব্য']
    : ['Date', 'Weekday', 'Status', 'Check In', 'Check Out', 'Overtime (hrs)', 'Notes'];

  const lines = report.rows.map((row) => {
    const statusText = isBn
      ? row.isDefaultWeeklyHoliday
        ? `${row.statusLabelBn} (ডিফল্ট)`
        : row.statusLabelBn
      : row.isDefaultWeeklyHoliday
        ? `${row.statusLabelEn} (Default)`
        : row.statusLabelEn;
    return [
      row.dateISO,
      row.weekdayLabel,
      statusText,
      row.checkIn24 ? formatRealTime12h(row.checkIn24, lang) : row.status === 'no_data' ? (isBn ? 'তথ্য নেই' : 'No data') : '',
      row.checkOut24 ? formatRealTime12h(row.checkOut24, lang) : row.status === 'no_data' ? (isBn ? 'তথ্য নেই' : 'No data') : '',
      row.otHours > 0 ? row.otHours : '',
      row.notes,
    ]
      .map(escapeSafeCsvCell)
      .join(',');
  });

  return `\uFEFF${[headers.map(escapeSafeCsvCell).join(','), ...lines].join('\r\n')}`;
}

/** Generates safe, escaped A4 print HTML for the monthly attendance report. */
export function buildAttendanceReportPrintHtml(params: {
  report: MonthlyDailyAttendanceReport;
  lang: Language;
  factoryName?: string;
  workerName?: string;
}): string {
  const { report, lang, factoryName, workerName } = params;
  const isBn = lang === 'bn';
  const fmt = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));
  const monthLabel = escHtml(formatMonthLabel(report.month, lang));

  const title = isBn ? `হাজিরা রিপোর্ট — ${monthLabel}` : `Attendance Report — ${monthLabel}`;
  const subtitleParts: string[] = [];
  if (workerName) subtitleParts.push(escHtml(workerName));
  if (factoryName) subtitleParts.push(escHtml(factoryName));

  const summaryHtml = report.hasAnySavedData
    ? `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:12px 0;">
        <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:8px;padding:8px;">
          <div style="font-size:11px;color:#374151;">${isBn ? 'উপস্থিত' : 'Present'}</div>
          <div style="font-size:15px;font-weight:700;color:#064e3b;">${fmt(report.summary.presentDays)} ${isBn ? 'দিন' : 'd'}</div>
        </div>
        <div style="border:1px solid #fecaca;background:#fef2f2;border-radius:8px;padding:8px;">
          <div style="font-size:11px;color:#374151;">${isBn ? 'অনুপস্থিত' : 'Absent'}</div>
          <div style="font-size:15px;font-weight:700;color:#dc2626;">${fmt(report.summary.absentDays)} ${isBn ? 'দিন' : 'd'}</div>
        </div>
        <div style="border:1px solid #fde68a;background:#fffbeb;border-radius:8px;padding:8px;">
          <div style="font-size:11px;color:#374151;">${isBn ? 'ছুটি' : 'Leave'}</div>
          <div style="font-size:15px;font-weight:700;color:#b45309;">${fmt(report.summary.approvedLeaveDays)} ${isBn ? 'দিন' : 'd'}</div>
        </div>
        <div style="border:1px solid #cbd5e1;background:#f1f5f9;border-radius:8px;padding:8px;">
          <div style="font-size:11px;color:#374151;">${isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Off'}</div>
          <div style="font-size:15px;font-weight:700;color:#334155;">${fmt(report.summary.weeklyHolidays)} ${isBn ? 'দিন' : 'd'}</div>
        </div>
        <div style="border:1px solid #a7f3d0;background:#fffbf2;border-radius:8px;padding:8px;">
          <div style="font-size:11px;color:#374151;">${isBn ? 'ওভারটাইম' : 'Overtime'}</div>
          <div style="font-size:15px;font-weight:700;color:#064e3b;">${fmt(report.summary.otHours)} ${isBn ? 'ঘণ্টা' : 'hrs'}</div>
        </div>
      </div>`
    : `<p style="margin:10px 0;padding:10px;border:1px solid #cbd5e1;border-radius:8px;color:#374151;">${
        isBn
          ? 'তথ্য নেই — এই মাসে কোনো হাজিরা বা ওভারটাইম সংরক্ষিত নেই।'
          : 'No data — no attendance or overtime entries saved for this month.'
      }</p>`;

  const rowsHtml = report.rows
    .map((r) => {
      const statusText = isBn
        ? r.isDefaultWeeklyHoliday
          ? `${r.statusLabelBn} (ডিফল্ট)`
          : r.statusLabelBn
        : r.isDefaultWeeklyHoliday
          ? `${r.statusLabelEn} (Default)`
          : r.statusLabelEn;
      return `<tr>
        <td>${escHtml(r.dateLabel)}</td>
        <td>${escHtml(statusText)}</td>
        <td>${escHtml(r.checkInDisplay)}</td>
        <td>${escHtml(r.checkOutDisplay)}</td>
        <td class="text-right">${escHtml(r.otDisplay)}</td>
      </tr>`;
    })
    .join('\n');

  return `<div>
    <h1 style="font-size:19px;color:#064e3b;margin:0 0 2px 0;">${title}</h1>
    ${subtitleParts.length > 0 ? `<p style="margin:0 0 8px 0;color:#475569;font-size:12px;">${subtitleParts.join(' · ')}</p>` : ''}
    ${summaryHtml}
    <table>
      <thead>
        <tr>
          <th>${isBn ? 'তারিখ' : 'Date'}</th>
          <th>${isBn ? 'অবস্থা' : 'Status'}</th>
          <th>${isBn ? 'ঢোকার সময়' : 'Check In'}</th>
          <th>${isBn ? 'বেরোনোর সময়' : 'Check Out'}</th>
          <th class="text-right">${isBn ? 'ওভারটাইম' : 'Overtime'}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
  </div>`;
}

