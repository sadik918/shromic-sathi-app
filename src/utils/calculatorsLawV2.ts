import type {
  AttendanceRecord,
  Language,
  OvertimeRecord,
  SalaryPayment,
  SalaryRecord,
  WorkerContact,
  WorkerProfile,
} from '../types';
import {
  calculateOvertimeEstimate,
  formatBDT,
  formatNumber,
  roundCurrency,
  toBengaliDigits,
  toEnglishDigits,
} from './calculations';
import {
  type BenefitCalculatorId,
  type BenefitCalculationOutput,
  type CalculatorCatalogMeta,
  calculateExactServiceDuration,
} from './garmentBenefitsEngine';
import {
  computeCanonicalMonthSalaryAndPayments,
  type SalaryIncrementEntry,
} from './salaryV2';

export type CalculatorFilterCategory = 'all' | 'salary' | 'overtime' | 'leave' | 'other';

export interface CalculatorFilterChip {
  id: CalculatorFilterCategory;
  labelBn: string;
  labelEn: string;
}

export const CALCULATOR_FILTER_CHIPS: ReadonlyArray<CalculatorFilterChip> = [
  { id: 'all', labelBn: 'সব', labelEn: 'All' },
  { id: 'salary', labelBn: 'বেতন', labelEn: 'Salary' },
  { id: 'overtime', labelBn: 'ওভারটাইম', labelEn: 'Overtime' },
  { id: 'leave', labelBn: 'ছুটি', labelEn: 'Leave' },
  { id: 'other', labelBn: 'অন্যান্য', labelEn: 'Others' },
];

export const MAP_CALCULATOR_TO_CATEGORY: Record<
  BenefitCalculatorId,
  Exclude<CalculatorFilterCategory, 'all'>
> = {
  monthly_salary: 'salary',
  daily_wage: 'salary',
  hourly_wage: 'salary',
  increment_calc: 'salary',
  absence_deduction: 'salary',
  festival_bonus: 'salary',
  notice_pay: 'salary',

  overtime_calc: 'overtime',
  special_overtime: 'overtime',
  holiday_work: 'overtime',

  annual_leave: 'leave',
  maternity_benefit: 'leave',
  festival_holiday_wage: 'leave',

  service_benefit: 'other',
  retrenchment_benefit: 'other',
  termination_benefit: 'other',
  death_compensation: 'other',
  final_settlement: 'other',
  layoff_compensation: 'other',
  discharge_benefit: 'other',
  resignation_benefit: 'other',
};

const CALCULATOR_KEYWORDS: Partial<Record<BenefitCalculatorId, string>> = {
  overtime_calc: 'ot overtime 208 2x ঘণ্টা ওভারটাইম ওটি ধারা ১০৮',
  special_overtime: 'night ot টিফিন রাতের ওভারটাইম special overtime',
  holiday_work: 'friday holiday ছুটি দ্বিগুণ শুক্রবার ছুটির দিন',
  annual_leave: 'earned leave encashment 18 days 117 119 অর্জিত ছুটি নগদায়ন',
  maternity_benefit: 'maternity delivery 112 16 weeks 45 46 মাতৃত্ব ডেলিভারি সন্তান',
  festival_holiday_wage: 'eid festival holiday ১১৮ উৎসব ছুটিতে কাজ',
  monthly_salary: 'monthly salary gross net bonus বেতন মাসিক মোট নিট',
  increment_calc: 'increment 5% raise বৃদ্ধি ইনক্রিমেন্ট',
  daily_wage: 'daily wage 30 26 দৈনিক বেতন হাজিরা',
  hourly_wage: 'hourly rate 208 ঘণ্টা বেতন রেট',
  absence_deduction: 'absent cut deduction 125 126 অনুপস্থিত কাটা কর্তন',
  festival_bonus: 'eid bonus festival বোনাস ঈদ উৎসব',
  notice_pay: 'notice pay 120 60 30 নোটিশ পে',
  service_benefit: 'service benefit gratuity 14 30 27 সার্ভিস গ্র্যাচুইটি',
  retrenchment_benefit: 'retrenchment 20 ছাঁটাই ক্ষতিপূরণ',
  termination_benefit: 'termination 26 মালিক অবসান টার্মিনেশন',
  death_compensation: 'death compensation 19 150 মৃত্যু দুর্ঘটনা ক্ষতিপূরণ',
  final_settlement: 'final settlement exit চূড়ান্ত নিষ্পত্তি পাওনা',
  layoff_compensation: 'layoff 16 50% লে-অফ বন্ধ কারখানা',
  discharge_benefit: 'discharge medical 22 ডিসচার্জ অসুস্থতা',
  resignation_benefit: 'resign 27 পদত্যাগ রিজাইন',
};

export function matchesCalculatorSearch(
  item: CalculatorCatalogMeta,
  query: string
): boolean {
  const q = toEnglishDigits(query).toLowerCase().trim();
  if (!q) return true;
  const hay = toEnglishDigits(
    [
      item.id,
      item.titleBn,
      item.titleEn,
      item.shortDescBn,
      item.shortDescEn,
      item.legalSectionBn,
      item.legalSectionEn,
      item.helpTextBn,
      CALCULATOR_KEYWORDS[item.id] || '',
    ].join(' ')
  ).toLowerCase();
  return q.split(/\s+/).every((tok) => hay.includes(tok));
}

export function createZeroCalculatorInputs(): Record<string, string | number | boolean> {
  return {
    basicSalary: 0,
    houseRentAllowance: 0,
    medicalAllowance: 0,
    transportAllowance: 0,
    foodAllowance: 0,
    otherAllowances: 0,
    attendanceBonus: 0,
    joiningDate: '',
    calculationDate: '',
    expectedDeliveryDate: '',
    employmentType: 'permanent',
    hasGratuityPolicy: false,
    alreadyPaidAdvanceBDT: 0,
    totalDaysWorkedInPeriod: 0,
    manualLeaveEarned: 0,
    leaveUsedDays: 0,
    leaveWageBasisMode: 'statutory_sec119',
    livingChildrenCount: 0,
    priorThreeMonthsTotalWages: 0,
    priorThreeMonthsDaysWorked: 0,
    noticeGivenToEmployer: true,
    noticeProvidedByEmployer: false,
    terminationCategory: 'employer_section_26_permanent',
    deathDuringEmployment: true,
    deathByWorkplaceAccident: false,
    separationModeForFinalSettlement: 'resignation',
    unpaidSalaryDays: 0,
    unpaidOvertimeHours: 0,
    unusedAnnualLeaveDays: 0,
    otherLawfulDuesBDT: 0,
    lawfulAdvanceDeductionBDT: 0,
    overtimeHours: 0,
    overtimeMinutes: 0,
    absentDays: 0,
    incrementPercent: 0,
    incrementFixedBDT: 0,
    specialNightDays: 0,
    specialNightAllowancePerDay: 0,
    holidayWorkDays: 0,
    holidayAllowancePerDay: 0,
    grantCompensatoryLeave: false,
    monthsInCalculationYear: 0,
    bonusPercentage: 0,
    noticeDaysRequired: 0,
    noticeDaysServed: 0,
    layoffDaysTotal: 0,
    layoffReasonIsForceMajeure: false,
    resignationNoticeServedByWorker: false,
  };
}

export interface SavedUserPrefillResult {
  ok: boolean;
  inputs?: Record<string, string | number | boolean>;
  missingReasonBn?: string;
  missingReasonEn?: string;
}

/**
 * Fills calculator fields strictly from the user's OWN saved profile/attendance/OT.
 * Never fabricates Grade-4 demo numbers if saved profile salary is empty.
 */
export function buildSavedUserPrefill(params: {
  profile: Partial<WorkerProfile>;
  todayISO: string;
  selectedMonth: string;
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
}): SavedUserPrefillResult {
  const { profile, todayISO, selectedMonth, attendance, overtime } = params;
  const rawBasic = Math.max(0, Number(profile.basicSalary) || 0);
  const rawGross = Math.max(0, Number(profile.grossSalary) || 0);

  if (rawBasic <= 0 && rawGross <= 0) {
    return {
      ok: false,
      missingReasonBn:
        'আপনার প্রোফাইলে এখনো মূল বেতন বা মোট বেতন সংরক্ষণ করা নেই। প্রোফাইল থেকে বেতন যোগ করুন অথবা নিজেই সংখ্যা বসান।',
      missingReasonEn:
        'No Basic or Gross salary is saved in your Profile yet. Please add your salary in Profile or enter numbers manually.',
    };
  }

  const basicSalary =
    rawBasic > 0
      ? roundCurrency(rawBasic)
      : roundCurrency(rawGross > 2450 ? Math.round((rawGross - 2450) / 1.5) : Math.round(rawGross * 0.55));
  const houseRentAllowance = Math.max(0, Number(profile.houseRentAllowance) || 0);
  const medicalAllowance = Math.max(0, Number(profile.medicalAllowance) || 0);
  const transportAllowance = Math.max(0, Number(profile.transportAllowance) || 0);
  const foodAllowance = Math.max(0, Number(profile.foodAllowance) || 0);
  const attendanceBonus =
    profile.hasAttendanceBonus === false
      ? 0
      : Math.max(0, Number(profile.attendanceBonusAmount ?? profile.attendanceBonus) || 0);

  const joiningDate = (profile.joiningDate || '').trim();
  const validAtt = attendance.filter((r) => (!joiningDate || !r.date ? true : r.date >= joiningDate));
  const workedDays = validAtt.filter((r) => r.status === 'present' || r.status === 'late').length;
  const usedLeaveDays = validAtt.filter((r) => r.status === 'approved_leave').length;
  const monthAtt = attendance.filter((r) => r.month === selectedMonth);
  const monthAbsent = monthAtt.filter((r) => r.status === 'absent').length;
  const monthOtHours = roundCurrency(
    overtime
      .filter((o) => o.month === selectedMonth)
      .reduce((sum, o) => sum + (Number(o.approvedHours) || 0), 0)
  );

  const dur =
    joiningDate && todayISO ? calculateExactServiceDuration(joiningDate, todayISO) : null;

  return {
    ok: true,
    inputs: {
      ...createZeroCalculatorInputs(),
      basicSalary,
      houseRentAllowance,
      medicalAllowance,
      transportAllowance,
      foodAllowance,
      attendanceBonus,
      joiningDate,
      calculationDate: todayISO || '',
      employmentType: profile.employmentType === 'probation' ? 'probation' : 'permanent',
      totalDaysWorkedInPeriod: workedDays,
      leaveUsedDays: usedLeaveDays,
      overtimeHours: Math.floor(monthOtHours),
      overtimeMinutes: Math.round((monthOtHours - Math.floor(monthOtHours)) * 60),
      absentDays: monthAbsent,
      monthsInCalculationYear: dur && dur.valid ? (dur.completedYears >= 1 ? 12 : dur.additionalMonths) : 0,
    },
  };
}

export function parseBilingualNumericInput(raw: string): number {
  const cleaned = toEnglishDigits(String(raw ?? '')).replace(/[,৳\s]/g, '').trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export interface SalaryCheckerMissingItem {
  key: 'wage' | 'activity';
  labelBn: string;
  labelEn: string;
}

export interface SalaryCheckerEvaluation {
  status: 'missing_data' | 'awaiting_input' | 'match' | 'underpaid' | 'overpaid';
  missingItems: SalaryCheckerMissingItem[];
  expectedNetPayable: number;
  expectedBaseGross: number;
  expectedOtEarnings: number;
  expectedOtHours: number;
  expectedAttendanceBonus: number;
  expectedDeductions: number;
  loggedReceivedInApp: number;
  receivedEntered: number;
  differenceBDT: number; // receivedEntered - expectedNetPayable
  absDifferenceBDT: number;
}

/**
 * Evaluates "আমার বেতন ঠিক আছে?" using canonical Salary/Home monthly calculations.
 * Never guesses missing saved basic/gross salary or missing attendance/OT activity.
 */
export function evaluateSalaryChecker(params: {
  selectedMonth: string;
  profile: WorkerProfile;
  salaryRecords: SalaryRecord[];
  attendance: AttendanceRecord[];
  overtime: OvertimeRecord[];
  payments: SalaryPayment[];
  increments?: SalaryIncrementEntry[];
  receivedAmountInput: number;
  hasTypedReceived: boolean;
}): SalaryCheckerEvaluation {
  const canonical = computeCanonicalMonthSalaryAndPayments({
    month: params.selectedMonth,
    profile: params.profile,
    salaryRecords: params.salaryRecords,
    attendance: params.attendance,
    overtime: params.overtime,
    payments: params.payments,
    increments: params.increments,
  });

  const missingItems: SalaryCheckerMissingItem[] = [];
  const hasSavedSalaryRecord = Boolean(canonical.savedSalaryRecord);
  const hasPositiveProfileWage =
    (Number(params.profile.basicSalary) || 0) > 0 ||
    (Number(params.profile.grossSalary) || 0) > 0;

  if (!hasSavedSalaryRecord && !hasPositiveProfileWage) {
    missingItems.push({
      key: 'wage',
      labelBn: 'মূল বেতন বা মোট বেতন (প্রোফাইলে সেট করা নেই)',
      labelEn: 'Basic or Gross salary (not saved in Profile)',
    });
  }

  const monthOtRecords = params.overtime.filter((o) => o.month === params.selectedMonth);
  const hasMonthActivity =
    hasSavedSalaryRecord ||
    canonical.dedupedAttendance.length > 0 ||
    monthOtRecords.length > 0;

  if (!hasMonthActivity) {
    missingItems.push({
      key: 'activity',
      labelBn: 'এই মাসের হাজিরা বা ওভারটাইম রেকর্ড নেই',
      labelEn: 'No attendance or overtime records for this month',
    });
  }

  const expectedNetPayable = roundCurrency(canonical.netPayable);
  const loggedReceivedInApp = roundCurrency(canonical.receivedMetrics.totalReceived);
  const receivedEntered = roundCurrency(Math.max(0, Number(params.receivedAmountInput) || 0));
  const differenceBDT = roundCurrency(receivedEntered - expectedNetPayable);
  const absDifferenceBDT = roundCurrency(Math.abs(differenceBDT));

  if (missingItems.length > 0) {
    return {
      status: 'missing_data',
      missingItems,
      expectedNetPayable,
      expectedBaseGross: canonical.summary.wageBase,
      expectedOtEarnings: canonical.summary.overtimeEarnings,
      expectedOtHours: canonical.otSummary.monthlyHours,
      expectedAttendanceBonus: canonical.summary.effectiveAttendanceBonus,
      expectedDeductions: canonical.summary.deductionsTotal,
      loggedReceivedInApp,
      receivedEntered,
      differenceBDT,
      absDifferenceBDT,
    };
  }

  if (!params.hasTypedReceived && receivedEntered <= 0) {
    return {
      status: 'awaiting_input',
      missingItems: [],
      expectedNetPayable,
      expectedBaseGross: canonical.summary.wageBase,
      expectedOtEarnings: canonical.summary.overtimeEarnings,
      expectedOtHours: canonical.otSummary.monthlyHours,
      expectedAttendanceBonus: canonical.summary.effectiveAttendanceBonus,
      expectedDeductions: canonical.summary.deductionsTotal,
      loggedReceivedInApp,
      receivedEntered,
      differenceBDT,
      absDifferenceBDT,
    };
  }

  let status: SalaryCheckerEvaluation['status'] = 'match';
  if (absDifferenceBDT < 0.01) {
    status = 'match';
  } else if (differenceBDT < 0) {
    status = 'underpaid';
  } else {
    status = 'overpaid';
  }

  return {
    status,
    missingItems: [],
    expectedNetPayable,
    expectedBaseGross: canonical.summary.wageBase,
    expectedOtEarnings: canonical.summary.overtimeEarnings,
    expectedOtHours: canonical.otSummary.monthlyHours,
    expectedAttendanceBonus: canonical.summary.effectiveAttendanceBonus,
    expectedDeductions: canonical.summary.deductionsTotal,
    loggedReceivedInApp,
    receivedEntered,
    differenceBDT,
    absDifferenceBDT,
  };
}

export function formatOneLineFormula(
  calculatorId: BenefitCalculatorId,
  inputs: Record<string, string | number | boolean>,
  output: BenefitCalculationOutput,
  lang: Language
): string {
  const basic = Math.max(0, Number(inputs.basicSalary) || 0);
  const gross = roundCurrency(
    basic +
      Math.max(0, Number(inputs.houseRentAllowance) || 0) +
      Math.max(0, Number(inputs.medicalAllowance) || 0) +
      Math.max(0, Number(inputs.transportAllowance) || 0) +
      Math.max(0, Number(inputs.foodAllowance) || 0) +
      Math.max(0, Number(inputs.otherAllowances) || 0)
  );
  const otHours = Math.max(0, Number(inputs.overtimeHours) || 0);
  const otMinutes = Math.max(0, Math.min(59, Number(inputs.overtimeMinutes) || 0));
  const exactHours = otHours + otMinutes / 60;
  const totalLabel = formatBDT(output.totalEstimatedPayableBDT, lang);

  if (calculatorId === 'overtime_calc' || calculatorId === 'special_overtime') {
    const otEst = calculateOvertimeEstimate(basic, 208, 2, exactHours);
    const hrsLabel = formatNumber(roundCurrency(exactHours), lang, 2);
    if (lang === 'bn') {
      return `(৳ ${toBengaliDigits(basic)} ÷ ২০৮) × ২ × ${hrsLabel} ঘণ্টা = ${formatBDT(otEst.estimatedEarnings, 'bn')}`;
    }
    return `(৳ ${basic} ÷ 208) × 2 × ${hrsLabel} hrs = ${formatBDT(otEst.estimatedEarnings, 'en')}`;
  }

  if (calculatorId === 'hourly_wage') {
    if (lang === 'bn') {
      return `(৳ ${toBengaliDigits(basic)} ÷ ২০৮) × ২ = ${totalLabel}/ঘণ্টা`;
    }
    return `(৳ ${basic} ÷ 208) × 2 = ${totalLabel}/hr`;
  }

  if (calculatorId === 'daily_wage') {
    if (lang === 'bn') {
      return `মোট ৳ ${toBengaliDigits(gross)} ÷ ৩০ দিন = ${totalLabel}/দিন`;
    }
    return `Gross ৳ ${gross} ÷ 30 days = ${totalLabel}/day`;
  }

  if (calculatorId === 'absence_deduction') {
    const absDays = Math.max(0, Number(inputs.absentDays) || 0);
    if (lang === 'bn') {
      return `(মূল ৳ ${toBengaliDigits(basic)} ÷ ৩০) × ${toBengaliDigits(absDays)} দিন = ${totalLabel}`;
    }
    return `(Basic ৳ ${basic} ÷ 30) × ${absDays} days = ${totalLabel}`;
  }

  if (calculatorId === 'maternity_benefit') {
    if (lang === 'bn') {
      return `দৈনিক গড় মজুরি × ১১২ দিন (১৬ সপ্তাহ) = ${totalLabel}`;
    }
    return `Daily average wage × 112 days (16 wks) = ${totalLabel}`;
  }

  if (output.breakdownItems.length > 0 && output.breakdownItems[0].formulaBn) {
    return lang === 'bn'
      ? `${output.breakdownItems[0].formulaBn} → মোট ${totalLabel}`
      : `${output.breakdownItems[0].labelEn}: ${totalLabel}`;
  }

  return lang === 'bn' ? `চূড়ান্ত হিসাব = ${totalLabel}` : `Final Estimate = ${totalLabel}`;
}

const RECENT_CALC_STORAGE_PREFIX = 'shromik_sathi_recent_calcs_v2_';

function getRecentCalcStorageKey(userId?: string | null): string {
  const safeUid = (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${RECENT_CALC_STORAGE_PREFIX}${safeUid}`;
}

export function loadRecentCalculators(
  userId?: string | null,
  validIds?: ReadonlySet<string>
): BenefitCalculatorId[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getRecentCalcStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is BenefitCalculatorId => typeof id === 'string' && (!validIds || validIds.has(id)))
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function recordRecentCalculator(
  userId: string | null | undefined,
  calcId: BenefitCalculatorId,
  validIds?: ReadonlySet<string>
): BenefitCalculatorId[] {
  const existing = loadRecentCalculators(userId, validIds).filter((id) => id !== calcId);
  const next = [calcId, ...existing].slice(0, 6);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getRecentCalcStorageKey(userId), JSON.stringify(next));
    } catch {
      // ignore storage failure
    }
  }
  return next;
}

export interface RealHelplineEntry {
  id: string;
  labelBn: string;
  labelEn: string;
  numberDisplayBn: string;
  numberDisplayEn: string;
  telHref: string;
  source: 'profile' | 'contacts' | 'admin';
}

const PLACEHOLDER_PHONE_DIGITS = new Set([
  '000000',
  '123456',
  '1234567',
  '12345678',
  '1234567890',
  '01234567890',
  '01700000000',
  '8801700000000',
  '1700000000',
  '01800000000',
  '01900000000',
  '01600000000',
  '01500000000',
]);

export function isPlaceholderPhoneNumber(raw: string): boolean {
  const eng = toEnglishDigits(raw || '');
  if (/1700[-\s]?000000/.test(eng)) return true;
  const digits = eng.replace(/\D/g, '');
  if (digits.length < 3) return true;
  if (PLACEHOLDER_PHONE_DIGITS.has(digits)) return true;
  // All identical digits (e.g. 00000000, 11111111) except verified emergency shortcodes like 999
  if (/^(\d)\1{3,}$/.test(digits)) return true;
  return false;
}

function extractCleanPhoneToken(raw: string): string {
  const eng = toEnglishDigits(raw || '').trim();
  const match = eng.match(/(\+?\d[\d\s-]{2,16}\d|\d{3,6})/);
  if (!match) return '';
  return match[1].replace(/\s+/g, ' ').trim();
}

/**
 * Resolves ONLY real saved or admin-set helpline numbers.
 * Never returns placeholder numbers (+880 1700-000000, 01700000000, etc.)
 * and returns [] when unset so the UI can hide the Helpline Card cleanly.
 */
export function resolveRealHelplines(params: {
  profile: Partial<WorkerProfile>;
  contacts: WorkerContact[];
  adminSupportPhone?: string;
}): RealHelplineEntry[] {
  const results: RealHelplineEntry[] = [];
  const seenDigits = new Set<string>();

  const pushCandidate = (
    id: string,
    rawPhone: string,
    labelBn: string,
    labelEn: string,
    source: RealHelplineEntry['source']
  ) => {
    if (!rawPhone || isPlaceholderPhoneNumber(rawPhone)) return;
    const token = extractCleanPhoneToken(rawPhone);
    if (!token || isPlaceholderPhoneNumber(token)) return;
    const digits = token.replace(/\D/g, '');
    if (!digits || seenDigits.has(digits)) return;
    seenDigits.add(digits);
    results.push({
      id,
      labelBn,
      labelEn,
      numberDisplayBn: toBengaliDigits(token),
      numberDisplayEn: token,
      telHref: `tel:${token.replace(/[^\d+]/g, '')}`,
      source,
    });
  };

  if (params.adminSupportPhone && !isPlaceholderPhoneNumber(params.adminSupportPhone)) {
    pushCandidate(
      'admin-support-phone',
      params.adminSupportPhone,
      'অ্যাডমিন নির্ধারিত সহায়তা নম্বর',
      'Admin Support Helpline',
      'admin'
    );
  }

  if (params.profile.emergencyContact) {
    pushCandidate(
      'profile-emergency',
      params.profile.emergencyContact,
      'সংরক্ষিত জরুরি যোগাযোগ (প্রোফাইল)',
      'Saved Emergency Contact (Profile)',
      'profile'
    );
  }

  for (const c of params.contacts || []) {
    if (c.isEmergency || c.category === 'emergency') {
      pushCandidate(
        `contact-${c.id}`,
        c.phone,
        c.fullName || 'জরুরি যোগাযোগ',
        c.fullName || 'Emergency Contact',
        'contacts'
      );
    }
  }

  return results;
}

export interface LabourLawTopicItem {
  id: string;
  sectionBn: string;
  sectionEn: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  detailsBn: string[];
  detailsEn: string[];
}

export const VERIFIED_LABOUR_LAW_TOPICS: ReadonlyArray<LabourLawTopicItem> = [
  {
    id: 'overtime_108',
    sectionBn: 'ধারা ১০৮',
    sectionEn: 'Sec 108',
    titleBn: 'ওভারটাইম ভাতা (দ্বিগুণ হার)',
    titleEn: 'Overtime Pay (2x Basic)',
    summaryBn: 'স্বাভাবিক ৮ ঘণ্টা/দিন বা ৪৮ ঘণ্টা/সপ্তাহের অতিরিক্ত কাজে মূল বেতনের দ্বিগুণ হার প্রাপ্য।',
    summaryEn: 'Work beyond 8 hrs/day or 48 hrs/week pays twice your ordinary basic hourly rate.',
    detailsBn: [
      'সূত্র: প্রতি ঘণ্টার ওটি হার = (মূল বেতন ÷ ২০৮) × ২।',
      'পয়সা পর্যন্ত সঠিক হিসাব: মোট ওটি = [(মূল বেতন ÷ ২০৮) × ২] × মোট ঘণ্টা।',
      'যেমন মূল বেতন ৳ ৬,৭০০ ও ৪০ ঘণ্টা ওটি হলে মোট ৳ ২,৫৭৬.৯২।',
    ],
    detailsEn: [
      'Formula: Hourly OT rate = (Basic Salary ÷ 208) × 2.',
      'Exact paisa rounding: Total OT = [(Basic ÷ 208) × 2] × Hours.',
      'Example: Basic ৳ 6,700 for 40 hrs = ৳ 2,576.92.',
    ],
  },
  {
    id: 'payday_123',
    sectionBn: 'ধারা ১২৩',
    sectionEn: 'Sec 123',
    titleBn: 'বেতন পরিশোধের সময়সীমা',
    titleEn: 'Wage Payment Deadline',
    summaryBn: 'মাস শেষ হওয়ার পরবর্তী ৭ কর্মদিবসের মধ্যে মাসিক বেতন পরিশোধ বাধ্যতামূলক।',
    summaryEn: 'Monthly salary must be paid within 7 working days after the wage month ends.',
    detailsBn: [
      'মাসিক বেতন: মাস শেষের ৭ কর্মদিবসের মধ্যে পরিশোধ করতে হবে।',
      'চাকরি অবসানের চূড়ান্ত পাওনা: ৩০ কর্মদিবসের মধ্যে পরিশোধ বাধ্যতামূলক।',
      'অবৈধ কর্তন বা বকেয়ার ক্ষেত্রে ধারা ১২৫-১২৬ অনুযায়ী শুধু অনুমোদিত খাত ছাড়া টাকা কাটা যায় না।',
    ],
    detailsEn: [
      'Monthly wages: Must be paid within 7 working days after month-end.',
      'Final settlement: All dues must be cleared within 30 working days of separation.',
      'Only lawful deductions (such as unauthorized absence at Basic ÷ 30) are permitted.',
    ],
  },
  {
    id: 'leave_115_118',
    sectionBn: 'ধারা ১১৫–১১৮',
    sectionEn: 'Sec 115–118',
    titleBn: 'নৈমিত্তিক, অসুস্থতা, উৎসব ও অর্জিত ছুটি',
    titleEn: 'Casual, Sick, Festival & Earned Leave',
    summaryBn: 'বছরে ১০ দিন নৈমিত্তিক, ১৪ দিন অসুস্থতা, ১১+ দিন উৎসব ও প্রতি ১৮ কাজে ১ দিন অর্জিত ছুটি।',
    summaryEn: '10 Casual, 14 Sick, 11+ Festival days/year, plus 1 Earned Leave per 18 work days.',
    detailsBn: [
      'নৈমিত্তিক ছুটি (ধারা ১১৫): বছরে ১০ দিন পূর্ণ বেতনে (পরের বছরে জমা থাকে না)।',
      'অসুস্থতাজনিত ছুটি (ধারা ১১৬): বছরে ১৪ দিন পূর্ণ বেতনে (ডাক্তারি সনদ সাপেক্ষে)।',
      'অর্জিত ছুটি (ধারা ১১৭): প্রতি ১৮ কার্যদিবসে ১ দিন (কারখানায় সর্বোচ্চ ৪০ দিন পর্যন্ত জমা ও নগদায়নযোগ্য)।',
      'উৎসব ছুটি (ধারা ১১৮): বছরে কমপক্ষে ১১ দিন পূর্ণ বেতনে।',
    ],
    detailsEn: [
      'Casual Leave (Sec 115): 10 paid days per year (non-cumulative).',
      'Sick Leave (Sec 116): 14 paid days per year with medical certificate.',
      'Earned Leave (Sec 117): 1 day per 18 worked days (accumulates up to 40 days in factories).',
      'Festival Holidays (Sec 118): Minimum 11 paid days per year.',
    ],
  },
  {
    id: 'maternity_45_50',
    sectionBn: 'ধারা ৪৫–৫০',
    sectionEn: 'Sec 45–50',
    titleBn: 'সবেতন মাতৃত্বকালীন ছুটি ও ভাতা',
    titleEn: 'Paid Maternity Leave & Benefit',
    summaryBn: '৬ মাস চাকরি ও ২টির কম জীবিত সন্তান থাকলে ১৬ সপ্তাহ (১১২ দিন) সবেতন ছুটি প্রাপ্য।',
    summaryEn: '16 weeks (112 days) paid maternity leave with 6+ months service and <2 living children.',
    detailsBn: [
      'প্রসবের আগে ৮ সপ্তাহ ও প্রসবের পরে ৮ সপ্তাহ মিলিয়ে মোট ১৬ সপ্তাহ (১১২ দিন)।',
      'শর্ত: প্রসবের পূর্বে অন্তত ৬ মাস একই মালিকের অধীনে চাকরি ও ২টির কম জীবিত সন্তান থাকা।',
      'পূর্ববর্তী ৩ মাসের গড় দৈনিক মজুরি হারে ভাতা পরিশোধ হয়।',
    ],
    detailsEn: [
      'Total 16 weeks (112 days): 8 weeks before and 8 weeks after delivery.',
      'Eligibility: At least 6 months service before delivery and fewer than 2 surviving children.',
      'Paid based on prior 3 months average daily earnings.',
    ],
  },
  {
    id: 'separation_20_27',
    sectionBn: 'ধারা ২০, ২৬, ২৭',
    sectionEn: 'Sec 20, 26, 27',
    titleBn: 'পদত্যাগ, ছাঁটাই ও সার্ভিস বেনিফিট',
    titleEn: 'Resignation, Retrenchment & Service Benefit',
    summaryBn: '৫-৯ বছরে প্রতি বছর ১৪ দিন, ১০+ বছরে ৩০ দিনের মূল বেতন; ছাঁটাইয়ে ১+ বছরে ৩০ দিন/বছর।',
    summaryEn: 'Resignation: 14 days/yr (5–9 yrs), 30 days/yr (10+ yrs). Retrenchment: 30 days/yr (1+ yr).',
    detailsBn: [
      'স্বেচ্ছায় পদত্যাগ (ধারা ২৭): ৬০ দিনের নোটিশ (বা মূল বেতন সমন্বয়); ৫–৯ বছরে ১৪ দিন/বছর এবং ১০+ বছরে ৩০ দিন/বছর।',
      'ছাঁটাই (ধারা ২০): ১+ বছর চাকরিতে ৩০ দিনের নোটিশ (বা বেতন) + প্রতি পূর্ণ বছরের জন্য ৩০ দিনের মূল বেতন।',
      'মালিক কর্তৃক অবসান (ধারা ২৬): স্থায়ী শ্রমিককে ১২০ দিনের নোটিশ/বেতন + প্রতি পূর্ণ বছরের জন্য ৩০ দিনের মূল বেতন।',
    ],
    detailsEn: [
      'Resignation (Sec 27): 60 days notice; 14 days basic/yr (5–9 yrs) or 30 days basic/yr (10+ yrs).',
      'Retrenchment (Sec 20): 1 month notice/pay + 30 days basic per completed year (1+ yr service).',
      'Termination by Employer (Sec 26): 120 days notice/pay (permanent) + 30 days basic per completed year.',
    ],
  },
  {
    id: 'weekly_holiday_103',
    sectionBn: 'ধারা ১০০–১০৪',
    sectionEn: 'Sec 100–104',
    titleBn: 'কর্মঘণ্টা ও সাপ্তাহিক ছুটি (শুক্রবার)',
    titleEn: 'Working Hours & Weekly Holiday (Friday)',
    summaryBn: 'সপ্তাহে ১ দিন পূর্ণ সাপ্তাহিক ছুটি; ছুটির দিনে কাজ করলে বিকল্প ছুটি ও/অথবা দ্বিগুণ হার।',
    summaryEn: '1 full paid weekly holiday per week; holiday duty carries compensatory holiday and/or double pay.',
    detailsBn: [
      'স্বাভাবিক কর্মঘণ্টা: দৈনিক ৮ ঘণ্টা, সপ্তাহে ৪৮ ঘণ্টা।',
      'সাপ্তাহিক ছুটি সাধারণত শুক্রবার নির্ধারিত থাকে, তবে সাপ্তাহিক ছুটির দিনে কাজ করলে ওভারটাইম প্রযোজ্য।',
      'কারখানার বয়স, স্বাস্থ্য ও অগ্নিনিরাপত্তা ব্যবস্থা বাধ্যতামূলক।',
    ],
    detailsEn: [
      'Standard duty: 8 hours/day, 48 hours/week.',
      'Weekly holiday is commonly Friday; working on a weekly holiday earns holiday overtime/compensatory leave.',
      'Workplace safety, drinking water, and fire exits are mandatory under the Act.',
    ],
  },
];
