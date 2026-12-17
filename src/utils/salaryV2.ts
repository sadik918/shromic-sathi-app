import type {
  AttendanceRecord,
  Language,
  OvertimeRecord,
  SalaryPayment,
  SalaryRecord,
  VaultDocument,
  WorkerProfile,
} from '../types';
import {
  computeMonthlySalarySummary,
  deriveBangladeshRMGBreakdownFromGross,
  isOtherIncomePayment,
  roundCurrency,
  summarizeAttendanceForMonth,
  summarizeMonthlyPayments,
  summarizeOvertimeRecords,
  type SharedMonthlySalarySummary,
} from './calculations';

export const INCREMENT_DOC_MIME = 'application/x-shromik-increment+json';

export interface SalaryIncrementEntry {
  id: string;
  effectiveDate: string; // YYYY-MM-DD
  oldBasic: number;
  newBasic: number;
  oldGross: number;
  newGross: number;
  deltaBasic: number;
  note: string;
}

export interface ReceivedSalaryMetrics {
  netPayable: number;
  totalReceived: number;
  outstandingBalance: number;
  overpaidAmount: number;
  hasOverpayment: boolean;
  receivedPct: number;
  isFullyPaid: boolean;
}

export interface CanonicalMonthSalarySnapshot {
  month: string;
  daysInMonth: number;
  hasConfiguredWage: boolean;
  dedupedAttendance: AttendanceRecord[];
  attendanceSummary: ReturnType<typeof summarizeAttendanceForMonth>;
  otSummary: ReturnType<typeof summarizeOvertimeRecords>;
  savedSalaryRecord: SalaryRecord | undefined;
  summary: SharedMonthlySalarySummary;
  monthPayments: SalaryPayment[];
  paymentSummary: ReturnType<typeof summarizeMonthlyPayments>;
  receivedMetrics: ReceivedSalaryMetrics;
  netPayable: number;
  earnedGross: number;
  presentDays: number;
  attendedDays: number;
  isBonusEnabled: boolean;
}

/**
 * Returns the exact number of calendar days in a YYYY-MM month (28, 29, 30, or 31).
 */
export function getDaysInMonthCount(monthISO: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec((monthISO || '').trim());
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Deduplicates attendance records for a specific YYYY-MM month by date,
 * filters out impossible calendar dates (e.g., Feb 30 or day > daysInMonth),
 * and caps the count at daysInMonth so impossible history (like "33 days") can never occur.
 */
export function dedupeAttendanceForMonth(
  attendance: AttendanceRecord[],
  monthISO: string
): AttendanceRecord[] {
  const daysInMonth = getDaysInMonthCount(monthISO);
  const byDate = new Map<string, AttendanceRecord>();

  for (const rec of attendance || []) {
    if (!rec) continue;
    const dateStr = (rec.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    if (!dateStr.startsWith(`${monthISO}-`)) continue;

    const dayNum = Number(dateStr.slice(8, 10));
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;

    const existing = byDate.get(dateStr);
    if (!existing) {
      byDate.set(dateStr, rec);
      continue;
    }

    const existingTs = Number(existing.updatedAt ?? existing.createdAt ?? 0) || 0;
    const incomingTs = Number(rec.updatedAt ?? rec.createdAt ?? 0) || 0;
    if (incomingTs >= existingTs) {
      byDate.set(dateStr, rec);
    }
  }

  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, daysInMonth);
}

/**
 * Single canonical calculation for received %, due, and overpayment across Home & Salary.
 * - receivedPct = Math.round((totalReceived / netPayable) * 100), clamped to 0..100
 * - overpaidAmount > 0 whenever totalReceived > netPayable (requires explicit overpayment note)
 */
export function computeReceivedSalaryMetrics(params: {
  netPayable: number;
  totalReceived: number;
}): ReceivedSalaryMetrics {
  const netPayable = Math.max(0, roundCurrency(Number(params.netPayable) || 0));
  const totalReceived = Math.max(0, roundCurrency(Number(params.totalReceived) || 0));

  const diff = roundCurrency(netPayable - totalReceived);
  const outstandingBalance = diff > 0 ? diff : 0;
  const overpaidAmount = diff < 0 ? Math.abs(diff) : 0;
  const hasOverpayment = overpaidAmount > 0;

  const rawPct =
    netPayable > 0
      ? Math.round((totalReceived / netPayable) * 100)
      : totalReceived > 0
      ? 100
      : 0;
  const receivedPct = Math.max(0, Math.min(100, rawPct));
  const isFullyPaid = totalReceived > 0 && netPayable > 0 && outstandingBalance <= 0;

  return {
    netPayable,
    totalReceived,
    outstandingBalance,
    overpaidAmount,
    hasOverpayment,
    receivedPct,
    isFullyPaid,
  };
}

/**
 * Resolves the historical WorkerProfile for a past month when no explicit SalaryRecord
 * exists yet, ensuring later basic-salary increments never retroactively rewrite earlier months.
 */
export function resolveHistoricalProfileForMonth(
  profile: WorkerProfile,
  monthISO: string,
  increments: SalaryIncrementEntry[]
): WorkerProfile {
  const sortedAsc = [...increments]
    .filter((inc) => /^\d{4}-\d{2}-\d{2}$/.test(inc.effectiveDate))
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  for (const inc of sortedAsc) {
    const incMonth = inc.effectiveDate.slice(0, 7);
    if (monthISO < incMonth && inc.oldBasic > 0) {
      const oldHouseRent = Math.round(inc.oldBasic * 0.5);
      const med = Number(profile.medicalAllowance) || 0;
      const tr = Number(profile.transportAllowance) || 0;
      const food = Number(profile.foodAllowance) || 0;
      const computedOldGross =
        inc.oldGross > 0
          ? inc.oldGross
          : roundCurrency(inc.oldBasic + oldHouseRent + med + tr + food);
      return {
        ...profile,
        basicSalary: inc.oldBasic,
        houseRentAllowance: oldHouseRent,
        grossSalary: computedOldGross,
      };
    }
  }

  return profile;
}

/**
 * Computes the single canonical salary + payment snapshot for a month,
 * matching Home's exact computeMonthlySalarySummary & summarizeMonthlyPayments basis,
 * while preventing fabricated 12,500 defaults on unconfigured accounts and clamping days <= daysInMonth.
 */
export function computeCanonicalMonthSalaryAndPayments(params: {
  month: string;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): CanonicalMonthSalarySnapshot {
  const { month, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;
  const daysInMonth = getDaysInMonthCount(month);
  const savedSalaryRecord = salaryRecords.find((s) => s.month === month);
  const effectiveProfile = savedSalaryRecord
    ? profile
    : resolveHistoricalProfileForMonth(profile, month, increments);

  const dedupedAttendance = dedupeAttendanceForMonth(attendance, month);
  const attendanceSummary = summarizeAttendanceForMonth(dedupedAttendance);
  const otSummary = summarizeOvertimeRecords(overtime, month);

  const hasConfiguredWage = Boolean(
    savedSalaryRecord ||
      (Number(effectiveProfile.basicSalary) || 0) > 0 ||
      (Number(effectiveProfile.grossSalary) || 0) > 0
  );

  let summary: SharedMonthlySalarySummary;
  if (!hasConfiguredWage) {
    const zeroProfile: WorkerProfile = {
      ...effectiveProfile,
      basicSalary: 0,
      houseRentAllowance: 0,
      medicalAllowance: 0,
      transportAllowance: 0,
      foodAllowance: 0,
      grossSalary: 0,
      attendanceBonus: 0,
      attendanceBonusAmount: 0,
      hasAttendanceBonus: false,
    };
    const zeroSalaryRec: SalaryRecord = {
      id: 'empty_unset',
      userId: effectiveProfile.userId || '',
      month,
      effectiveDate: `${month}-01`,
      basicSalary: 0,
      houseRentAllowance: 0,
      medicalAllowance: 0,
      transportAllowance: 0,
      foodAllowance: 0,
      attendanceBonus: 0,
      overtimeHours: otSummary.monthlyHours,
      overtimeEarnings: otSummary.monthlyEarnings,
      festivalBonus: 0,
      otherAllowances: 0,
      advanceDeduction: 0,
      absenceDeduction: 0,
      otherDeductions: 0,
      adjustments: 0,
      estimatedGross: otSummary.monthlyEarnings,
      estimatedNetPayable: otSummary.monthlyEarnings,
      notes: '',
    };
    summary = computeMonthlySalarySummary({
      profile: zeroProfile,
      salaryRecord: zeroSalaryRec,
      monthAttendance: dedupedAttendance,
      otSummary,
    });
    summary = {
      ...summary,
      wageBase: 0,
      dailyWageRate: 0,
      earnedSalaryBreakdown: {
        ...summary.earnedSalaryBreakdown,
        monthlyWage: 0,
        dailyWageRate: 0,
        earnedBaseSalary: 0,
        totalEarnedGross: otSummary.monthlyEarnings,
        totalEarnedSalary: otSummary.monthlyEarnings,
        fullExpectedMonthlySalary: otSummary.monthlyEarnings,
      },
    };
  } else {
    summary = computeMonthlySalarySummary({
      profile: effectiveProfile,
      salaryRecord: savedSalaryRecord,
      monthAttendance: dedupedAttendance,
      otSummary,
    });
  }

  const netPayable = summary.earnedSalaryBreakdown.totalEarnedSalary;
  const earnedGross = summary.earnedSalaryBreakdown.totalEarnedGross;
  const monthPayments = (payments || [])
    .filter((p) => p.month === month && !isOtherIncomePayment(p))
    .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));

  const paymentSummary = summarizeMonthlyPayments(netPayable, monthPayments);
  const receivedMetrics = computeReceivedSalaryMetrics({
    netPayable,
    totalReceived: paymentSummary.totalReceived,
  });

  const presentDays = Math.min(daysInMonth, attendanceSummary.presentDays + attendanceSummary.lateDays);
  const attendedDays = Math.min(daysInMonth, summary.earnedSalaryBreakdown.attendedDaysCount);

  const isBonusEnabled =
    effectiveProfile.hasAttendanceBonus !== false && summary.attendanceBonusConfigured > 0;

  return {
    month,
    daysInMonth,
    hasConfiguredWage,
    dedupedAttendance,
    attendanceSummary,
    otSummary,
    savedSalaryRecord,
    summary,
    monthPayments,
    paymentSummary,
    receivedMetrics,
    netPayable,
    earnedGross,
    presentDays,
    attendedDays,
    isBonusEnabled,
  };
}

// ============================================================================
// MANUAL PAYSLIP CHECKER (Pure Manual Entry — No Fake OCR / AI Claim)
// ============================================================================

export type ManualPayslipFieldKey =
  | 'basicSalary'
  | 'houseRentAllowance'
  | 'medicalAllowance'
  | 'transportAllowance'
  | 'foodAllowance'
  | 'overtimeEarnings'
  | 'attendanceBonus'
  | 'otherAllowances'
  | 'totalDeductions'
  | 'netPayable';

export interface ManualPayslipInputs {
  basicSalary?: string;
  houseRentAllowance?: string;
  medicalAllowance?: string;
  transportAllowance?: string;
  foodAllowance?: string;
  overtimeEarnings?: string;
  attendanceBonus?: string;
  otherAllowances?: string;
  totalDeductions?: string;
  netPayable?: string;
}

export interface ManualPayslipCheckRow {
  key: ManualPayslipFieldKey;
  labelBn: string;
  labelEn: string;
  payslipVal: number | null;
  appVal: number;
  diff: number | null;
  status: 'match' | 'mismatch' | 'empty';
}

export interface ManualPayslipCheckResult {
  rows: ManualPayslipCheckRow[];
  enteredCount: number;
  matchedCount: number;
  mismatchCount: number;
  isOverallMatch: boolean | null;
}

export function compareManualPayslipLineByLine(params: {
  inputs: ManualPayslipInputs;
  appValues: Record<ManualPayslipFieldKey, number>;
}): ManualPayslipCheckResult {
  const { inputs, appValues } = params;

  const fieldDefs: Array<{ key: ManualPayslipFieldKey; labelBn: string; labelEn: string }> = [
    { key: 'basicSalary', labelBn: 'মূল বেতন', labelEn: 'Basic Salary' },
    { key: 'houseRentAllowance', labelBn: 'বাড়ি ভাড়া ভাতা', labelEn: 'House Rent' },
    { key: 'medicalAllowance', labelBn: 'চিকিৎসা ভাতা', labelEn: 'Medical Allowance' },
    { key: 'transportAllowance', labelBn: 'যাতায়াত ভাতা', labelEn: 'Transport Allowance' },
    { key: 'foodAllowance', labelBn: 'খাদ্য ভাতা', labelEn: 'Food Allowance' },
    { key: 'overtimeEarnings', labelBn: 'ওভারটাইম টাকা', labelEn: 'Overtime Pay' },
    { key: 'attendanceBonus', labelBn: 'হাজিরা বোনাস', labelEn: 'Attendance Bonus' },
    { key: 'otherAllowances', labelBn: 'উৎসব ও অন্যান্য ভাতা', labelEn: 'Other Allowances' },
    { key: 'totalDeductions', labelBn: 'মোট কর্তন', labelEn: 'Total Deductions' },
    { key: 'netPayable', labelBn: 'মোট প্রদেয় নিট বেতন', labelEn: 'Net Payable' },
  ];

  let enteredCount = 0;
  let matchedCount = 0;
  let mismatchCount = 0;

  const rows: ManualPayslipCheckRow[] = fieldDefs.map((def) => {
    const rawStr = (inputs[def.key] ?? '').trim();
    const appVal = roundCurrency(Number(appValues[def.key]) || 0);

    if (rawStr === '') {
      return {
        ...def,
        payslipVal: null,
        appVal,
        diff: null,
        status: 'empty',
      };
    }

    const parsed = Number(rawStr);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return {
        ...def,
        payslipVal: null,
        appVal,
        diff: null,
        status: 'empty',
      };
    }

    enteredCount += 1;
    const payslipVal = roundCurrency(parsed);
    const diff = roundCurrency(payslipVal - appVal);
    const isMatch = Math.abs(diff) <= 1;

    if (isMatch) {
      matchedCount += 1;
    } else {
      mismatchCount += 1;
    }

    return {
      ...def,
      payslipVal,
      appVal,
      diff,
      status: isMatch ? 'match' : 'mismatch',
    };
  });

  const isOverallMatch = enteredCount > 0 ? mismatchCount === 0 : null;

  return {
    rows,
    enteredCount,
    matchedCount,
    mismatchCount,
    isOverallMatch,
  };
}

// ============================================================================
// INCREMENT TRACKER (Non-Retroactive Basic Salary Change History)
// ============================================================================

export function parseIncrementEntriesFromDocuments(
  documents: VaultDocument[]
): SalaryIncrementEntry[] {
  const entries: SalaryIncrementEntry[] = [];

  for (const doc of documents || []) {
    if (!doc) continue;
    if (doc.category !== 'increment_letter' || doc.fileType !== INCREMENT_DOC_MIME) continue;
    try {
      const parsed = JSON.parse(doc.fileData || '{}') as {
        kind?: string;
        effectiveDate?: string;
        oldBasic?: number;
        newBasic?: number;
        oldGross?: number;
        newGross?: number;
        note?: string;
      };
      if (parsed.kind !== 'salary_increment_v1') continue;
      const oldBasic = Math.max(0, roundCurrency(Number(parsed.oldBasic) || 0));
      const newBasic = Math.max(0, roundCurrency(Number(parsed.newBasic) || 0));
      entries.push({
        id: doc.id,
        effectiveDate: (parsed.effectiveDate || doc.issueDate || '').slice(0, 10),
        oldBasic,
        newBasic,
        oldGross: Math.max(0, roundCurrency(Number(parsed.oldGross) || 0)),
        newGross: Math.max(0, roundCurrency(Number(parsed.newGross) || 0)),
        deltaBasic: roundCurrency(newBasic - oldBasic),
        note: (parsed.note ?? doc.notes ?? '').trim(),
      });
    } catch {
      // ignore malformed document
    }
  }

  return entries.sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
}

export function buildIncrementVaultDocumentPayload(params: {
  effectiveDate: string;
  oldBasic: number;
  newBasic: number;
  oldGross: number;
  newGross: number;
  note: string;
}): Omit<VaultDocument, 'id' | 'userId'> {
  const cleanDate = params.effectiveDate.slice(0, 10);
  const oldBasic = Math.max(0, roundCurrency(params.oldBasic));
  const newBasic = Math.max(0, roundCurrency(params.newBasic));
  const oldGross = Math.max(0, roundCurrency(params.oldGross));
  const newGross = Math.max(0, roundCurrency(params.newGross));
  const cleanNote = params.note.trim().slice(0, 300);

  const fileData = JSON.stringify({
    kind: 'salary_increment_v1',
    effectiveDate: cleanDate,
    oldBasic,
    newBasic,
    oldGross,
    newGross,
    note: cleanNote,
  });

  return {
    title: `Increment ${oldBasic} -> ${newBasic}`.slice(0, 120),
    category: 'increment_letter',
    fileName: `increment_${cleanDate}.json`,
    fileType: INCREMENT_DOC_MIME,
    fileSize: Math.min(524288, fileData.length),
    fileData,
    issueDate: cleanDate,
    notes: cleanNote,
  };
}

/**
 * Builds frozen historical SalaryRecords for any past active month (< effectiveDate.slice(0, 7))
 * that lacks an explicit SalaryRecord before applying a new basic salary increment,
 * plus calculates the new profile patch. Guarantees past months NEVER change.
 */
export function prepareIncrementApplication(params: {
  profile: WorkerProfile;
  effectiveDate: string;
  newBasicSalary: number;
  note: string;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
}): {
  oldBasic: number;
  newBasic: number;
  oldGross: number;
  newGross: number;
  newHouseRent: number;
  pastMonthsToFreeze: Array<Omit<SalaryRecord, 'id' | 'userId'>>;
  profilePatch: Partial<WorkerProfile>;
  vaultDocPayload: Omit<VaultDocument, 'id' | 'userId'>;
} {
  const {
    profile,
    effectiveDate,
    newBasicSalary,
    note,
    salaryRecords,
    attendance,
    overtime,
    payments,
  } = params;

  const oldBasic = Math.max(0, roundCurrency(Number(profile.basicSalary) || 0));
  const newBasic = Math.max(0, roundCurrency(Number(newBasicSalary) || 0));

  const oldHouseRent = Math.max(0, roundCurrency(Number(profile.houseRentAllowance) || 0));
  const med = Math.max(0, roundCurrency(Number(profile.medicalAllowance) || 0));
  const tr = Math.max(0, roundCurrency(Number(profile.transportAllowance) || 0));
  const food = Math.max(0, roundCurrency(Number(profile.foodAllowance) || 0));

  const oldGross =
    Number(profile.grossSalary) > 0
      ? roundCurrency(Number(profile.grossSalary))
      : roundCurrency(oldBasic + oldHouseRent + med + tr + food);

  const newHouseRent = Math.round(newBasic * 0.5);
  const fixedNonBasicAllowances =
    med + tr + food > 0
      ? med + tr + food
      : oldBasic === 0 && newBasic > 0
      ? deriveBangladeshRMGBreakdownFromGross(newBasic + newHouseRent + 2450).medicalAllowance +
        450 +
        1250
      : 0;
  const resolvedMed = med > 0 ? med : fixedNonBasicAllowances > 0 ? 750 : 0;
  const resolvedTr = tr > 0 ? tr : fixedNonBasicAllowances > 0 ? 450 : 0;
  const resolvedFood = food > 0 ? food : fixedNonBasicAllowances > 0 ? 1250 : 0;
  const newGross = roundCurrency(newBasic + newHouseRent + resolvedMed + resolvedTr + resolvedFood);

  const incrementMonth = effectiveDate.slice(0, 7);
  const recordedMonths = new Set((salaryRecords || []).map((s) => s.month));

  const activePastMonths = new Set<string>();
  for (const a of attendance || []) {
    if (a.month && a.month < incrementMonth && !recordedMonths.has(a.month)) {
      activePastMonths.add(a.month);
    }
  }
  for (const o of overtime || []) {
    if (o.month && o.month < incrementMonth && !recordedMonths.has(o.month)) {
      activePastMonths.add(o.month);
    }
  }
  for (const p of payments || []) {
    if (p.month && p.month < incrementMonth && !recordedMonths.has(p.month) && !isOtherIncomePayment(p)) {
      activePastMonths.add(p.month);
    }
  }

  const pastMonthsToFreeze: Array<Omit<SalaryRecord, 'id' | 'userId'>> = [];
  for (const m of Array.from(activePastMonths).sort()) {
    const dedupedAtt = dedupeAttendanceForMonth(attendance, m);
    const otSum = summarizeOvertimeRecords(overtime, m);
    const summary = computeMonthlySalarySummary({
      profile,
      salaryRecord: undefined,
      monthAttendance: dedupedAtt,
      otSummary: otSum,
    });
    pastMonthsToFreeze.push({
      month: m,
      effectiveDate: `${m}-01`,
      basicSalary: oldBasic > 0 ? summary.basicSalary : 0,
      houseRentAllowance: oldBasic > 0 ? summary.houseRentAllowance : 0,
      medicalAllowance: oldBasic > 0 ? summary.medicalAllowance : 0,
      transportAllowance: oldBasic > 0 ? summary.transportAllowance : 0,
      foodAllowance: oldBasic > 0 ? summary.foodAllowance : 0,
      attendanceBonus: oldBasic > 0 ? summary.attendanceBonusConfigured : 0,
      overtimeHours: summary.overtimeHours,
      overtimeEarnings: summary.overtimeEarnings,
      festivalBonus: 0,
      otherAllowances: 0,
      advanceDeduction: 0,
      absenceDeduction: 0,
      otherDeductions: 0,
      adjustments: 0,
      estimatedGross: oldBasic > 0 ? summary.earnedSalaryBreakdown.totalEarnedGross : summary.overtimeEarnings,
      estimatedNetPayable:
        oldBasic > 0 ? summary.earnedSalaryBreakdown.totalEarnedSalary : summary.overtimeEarnings,
      notes: 'Historical rate preserved prior to increment',
    });
  }

  const profilePatch: Partial<WorkerProfile> = {
    basicSalary: newBasic,
    houseRentAllowance: newHouseRent,
    medicalAllowance: resolvedMed,
    transportAllowance: resolvedTr,
    foodAllowance: resolvedFood,
    grossSalary: newGross,
  };

  const vaultDocPayload = buildIncrementVaultDocumentPayload({
    effectiveDate,
    oldBasic,
    newBasic,
    oldGross,
    newGross,
    note,
  });

  return {
    oldBasic,
    newBasic,
    oldGross,
    newGross,
    newHouseRent,
    pastMonthsToFreeze,
    profilePatch,
    vaultDocPayload,
  };
}

// ============================================================================
// YEAR SUMMARY (Real Data Only, Never Invented Figures, 12-Month Celebration)
// ============================================================================

export interface YearlyMonthRow {
  month: string; // YYYY-MM
  hasRealData: boolean;
  earned: number;
  received: number;
  overtimeEarnings: number;
  presentDays: number;
}

export interface YearlySalaryOverviewSummary {
  year: number;
  rows: YearlyMonthRow[];
  realMonthsCount: number;
  hasFull12MonthsData: boolean;
  totalEarnedYear: number;
  totalReceivedYear: number;
  totalOvertimeYear: number;
}

export function computeYearlyEarnedAndReceivedSummary(params: {
  year: number;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
}): YearlySalaryOverviewSummary {
  const { year, profile, salaryRecords, attendance, overtime, payments, increments = [] } = params;

  const rows: YearlyMonthRow[] = [];
  let realMonthsCount = 0;
  let totalEarnedYear = 0;
  let totalReceivedYear = 0;
  let totalOvertimeYear = 0;

  for (let m = 1; m <= 12; m += 1) {
    const monthISO = `${year}-${String(m).padStart(2, '0')}`;
    const hasSalaryRec = salaryRecords.some((s) => s.month === monthISO);
    const dedupedAtt = dedupeAttendanceForMonth(attendance, monthISO);
    const hasOt = overtime.some((o) => o.month === monthISO);
    const hasPay = payments.some((p) => p.month === monthISO && !isOtherIncomePayment(p));
    const hasRealData = hasSalaryRec || dedupedAtt.length > 0 || hasOt || hasPay;

    if (!hasRealData) {
      rows.push({
        month: monthISO,
        hasRealData: false,
        earned: 0,
        received: 0,
        overtimeEarnings: 0,
        presentDays: 0,
      });
      continue;
    }

    realMonthsCount += 1;
    const snap = computeCanonicalMonthSalaryAndPayments({
      month: monthISO,
      profile,
      salaryRecords,
      attendance,
      overtime,
      payments,
      increments,
    });

    const earned = snap.netPayable;
    const received = snap.receivedMetrics.totalReceived;
    const overtimeEarnings = snap.summary.overtimeEarnings;

    totalEarnedYear = roundCurrency(totalEarnedYear + earned);
    totalReceivedYear = roundCurrency(totalReceivedYear + received);
    totalOvertimeYear = roundCurrency(totalOvertimeYear + overtimeEarnings);

    rows.push({
      month: monthISO,
      hasRealData: true,
      earned,
      received,
      overtimeEarnings,
      presentDays: snap.presentDays,
    });
  }

  return {
    year,
    rows,
    realMonthsCount,
    hasFull12MonthsData: realMonthsCount === 12,
    totalEarnedYear,
    totalReceivedYear,
    totalOvertimeYear,
  };
}

export function formatShortSignedDiff(
  diff: number,
  lang: Language,
  formatBDTFn: (n: number, l: Language) => string
): string {
  const abs = Math.abs(roundCurrency(diff));
  if (diff > 0) {
    return lang === 'bn' ? `+${formatBDTFn(abs, 'bn')}` : `+${formatBDTFn(abs, 'en')}`;
  }
  return lang === 'bn' ? `-${formatBDTFn(abs, 'bn')}` : `-${formatBDTFn(abs, 'en')}`;
}
