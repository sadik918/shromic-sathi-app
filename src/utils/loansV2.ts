import type {
  Language,
  LoanRepaymentMethod,
  PersonalLoan,
  PersonalLoanDirection,
  SalaryRecord,
} from '../types';
import { toBengaliDigits } from './subscriptionLogic';
import { toEnglishDigits } from './calculations';
import type { SalaryAdvanceEntry } from './expensesV2';

export type LoansFilterChipId = 'all' | 'borrowed' | 'lent' | 'advance' | 'settled';

export interface LoanFinancials {
  direction: PersonalLoanDirection;
  personName: string;
  total: number;
  paid: number;
  remaining: number;
  progressPct: number;
  isSettled: boolean;
  dueDate: string; // '' if user never set one (never invented)
  isDueToday: boolean;
  isOverdue: boolean;
  repaymentsCount: number;
}

export interface LoansSummaryV2 {
  totalPayable: number; // মোট দেনা (borrowed remaining)
  totalReceivable: number; // মোট পাওনা (lent remaining)
  payableActiveCount: number;
  receivableActiveCount: number;
  settledCount: number;
  overdueCount: number;
  showNetLine: boolean; // strictly true only when BOTH payable and receivable > 0
  netPosition: number; // receivable - payable
}

export interface RepaymentValidationResult {
  ok: boolean;
  amount: number;
  errorMsg?: string;
}

export interface LoanDraftValidationInput {
  personName: string;
  rawAmount: string;
  transactionDate: string;
  dueDate?: string;
}

export interface LoanDraftValidationResult {
  ok: boolean;
  amount: number;
  errorMsg?: string;
}

/** Rounds currency values accurately to paisa (2 decimal places) and eliminates -0. */
export function roundPaisa(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) || Math.abs(rounded) < 0.005 ? 0 : rounded;
}

/** Parses user-typed Bangla or English monetary text safely to paisa. */
export function parseMoneyInput(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? roundPaisa(raw) : 0;
  }
  const normalized = toEnglishDigits(String(raw ?? ''))
    .replace(/[,৳\s]/g, '')
    .trim();
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return 0;
  const val = Number(normalized);
  return Number.isFinite(val) && val > 0 ? roundPaisa(val) : 0;
}

/** Formats BDT showing paisa when fractional and clean integers when whole, localized to BN/EN digits. */
export function formatBDTExact(amount: number, lang: Language = 'bn'): string {
  const clean = roundPaisa(amount);
  const abs = Math.abs(clean);
  const hasFraction = Math.abs(abs - Math.round(abs)) >= 0.005;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(abs);
  const digits = lang === 'bn' ? toBengaliDigits(formatted) : formatted;
  return `${clean < 0 ? '-' : ''}৳ ${digits}`;
}

export function getLoanFinancials(
  loan: PersonalLoan,
  todayISO: string
): LoanFinancials {
  const direction: PersonalLoanDirection = loan.direction === 'lent' ? 'lent' : 'borrowed';
  const personName = (loan.personName || loan.title || 'অজানা ব্যক্তি').trim();
  const total = roundPaisa(Math.max(0, Number(loan.originalAmount ?? loan.totalLoanAmount ?? 0)));
  const repayments = Array.isArray(loan.repayments) ? loan.repayments : [];
  const rawPaid =
    repayments.length > 0
      ? repayments.reduce((sum, r) => sum + Math.max(0, Number(r?.amount) || 0), 0)
      : Math.max(0, Number(loan.paidAmount) || 0);
  const paid = roundPaisa(rawPaid);
  const remaining = Math.max(0, roundPaisa(total - paid));
  const isSettled = (total > 0 && remaining <= 0) || loan.status === 'fully_settled';
  const progressPct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : isSettled ? 100 : 0;

  const rawDue = (loan.expectedRepaymentDate || loan.nextDueDate || '').trim();
  const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : '';
  const isDueToday = Boolean(!isSettled && dueDate && dueDate === todayISO);
  const isOverdue = Boolean(!isSettled && dueDate && dueDate < todayISO);

  return {
    direction,
    personName,
    total,
    paid,
    remaining,
    progressPct,
    isSettled,
    dueDate,
    isDueToday,
    isOverdue,
    repaymentsCount: repayments.length,
  };
}

/**
 * Separates payable (আমি ধার নিয়েছি) and receivable (আমি ধার দিয়েছি) strictly.
 * Net line is flagged visible ONLY when both non-zero totals exist.
 */
export function summarizeLoansV2(
  loans: PersonalLoan[],
  todayISO: string
): LoansSummaryV2 {
  let totalPayable = 0;
  let totalReceivable = 0;
  let payableActiveCount = 0;
  let receivableActiveCount = 0;
  let settledCount = 0;
  let overdueCount = 0;

  for (const loan of loans || []) {
    if (!loan || loan.isArchived) continue;
    const fin = getLoanFinancials(loan, todayISO);
    if (fin.isSettled) {
      settledCount += 1;
      continue;
    }
    if (fin.isOverdue) {
      overdueCount += 1;
    }
    if (fin.direction === 'borrowed') {
      totalPayable = roundPaisa(totalPayable + fin.remaining);
      payableActiveCount += 1;
    } else {
      totalReceivable = roundPaisa(totalReceivable + fin.remaining);
      receivableActiveCount += 1;
    }
  }

  const cleanPayable = roundPaisa(totalPayable);
  const cleanReceivable = roundPaisa(totalReceivable);
  const showNetLine = cleanPayable > 0 && cleanReceivable > 0;
  const netPosition = roundPaisa(cleanReceivable - cleanPayable);

  return {
    totalPayable: cleanPayable,
    totalReceivable: cleanReceivable,
    payableActiveCount,
    receivableActiveCount,
    settledCount,
    overdueCount,
    showNetLine,
    netPosition,
  };
}

/** Strictly blocks zero/invalid values and ANY overpayment beyond remaining balance. */
export function validateRepaymentAmount(
  rawAmount: string | number,
  remaining: number,
  lang: Language = 'bn'
): RepaymentValidationResult {
  const amount = parseMoneyInput(rawAmount);
  const cleanRemaining = Math.max(0, roundPaisa(remaining));

  if (amount <= 0) {
    return {
      ok: false,
      amount: 0,
      errorMsg:
        lang === 'bn'
          ? 'সঠিক টাকার পরিমাণ লিখুন (৳ ০-এর বেশি)।'
          : 'Enter a valid amount greater than ৳ 0.',
    };
  }

  if (amount > cleanRemaining + 0.0001) {
    return {
      ok: false,
      amount,
      errorMsg:
        lang === 'bn'
          ? `বাকি টাকার চেয়ে বেশি পরিশোধ করা যাবে না (সর্বোচ্চ ${formatBDTExact(cleanRemaining, 'bn')})।`
          : `Payment cannot exceed the remaining balance (${formatBDTExact(cleanRemaining, 'en')}).`,
    };
  }

  return { ok: true, amount };
}

export function validateNewLoanDraft(
  draft: LoanDraftValidationInput,
  lang: Language = 'bn'
): LoanDraftValidationResult {
  if (!draft.personName.trim()) {
    return {
      ok: false,
      amount: 0,
      errorMsg:
        lang === 'bn'
          ? 'অনুগ্রহ করে ব্যক্তির নাম লিখুন।'
          : 'Please enter the person name.',
    };
  }

  const amount = parseMoneyInput(draft.rawAmount);
  if (amount <= 0 || amount > 10000000) {
    return {
      ok: false,
      amount: 0,
      errorMsg:
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক টাকার পরিমাণ লিখুন।'
          : 'Please enter a valid loan amount.',
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.transactionDate || '')) {
    return {
      ok: false,
      amount,
      errorMsg:
        lang === 'bn'
          ? 'অনুগ্রহ করে লেনদেনের সঠিক তারিখ দিন।'
          : 'Please select a valid date.',
    };
  }

  const due = (draft.dueDate || '').trim();
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) {
    return {
      ok: false,
      amount,
      errorMsg:
        lang === 'bn'
          ? 'ফেরত দেওয়ার তারিখটি সঠিক নয়।'
          : 'Please select a valid due date.',
    };
  }

  return { ok: true, amount };
}

export function filterAndSortLoansV2(
  loans: PersonalLoan[],
  chip: LoansFilterChipId,
  todayISO: string
): PersonalLoan[] {
  if (chip === 'advance') return [];

  const list = (loans || []).filter((loan) => {
    if (!loan || loan.isArchived) return false;
    const fin = getLoanFinancials(loan, todayISO);
    if (chip === 'all') return true;
    if (chip === 'borrowed') return fin.direction === 'borrowed';
    if (chip === 'lent') return fin.direction === 'lent';
    if (chip === 'settled') return fin.isSettled;
    return true;
  });

  return [...list].sort((a, b) => {
    const fa = getLoanFinancials(a, todayISO);
    const fb = getLoanFinancials(b, todayISO);
    // Settled always sink to bottom
    if (fa.isSettled !== fb.isSettled) return fa.isSettled ? 1 : -1;
    // Real overdue floats to top
    if (fa.isOverdue !== fb.isOverdue) return fa.isOverdue ? -1 : 1;
    // Most recent transaction date first
    const da = a.transactionDate || '';
    const db = b.transactionDate || '';
    return db.localeCompare(da);
  });
}

export function getRepaymentMethodLabel(
  method: LoanRepaymentMethod | string | undefined,
  lang: Language = 'bn'
): string {
  switch (method) {
    case 'bkash':
      return lang === 'bn' ? 'বিকাশ' : 'bKash';
    case 'nagad':
      return lang === 'bn' ? 'নগদ অ্যাপ' : 'Nagad';
    case 'rocket':
      return lang === 'bn' ? 'রকেট' : 'Rocket';
    case 'bank':
      return lang === 'bn' ? 'ব্যাংক' : 'Bank';
    case 'other':
      return lang === 'bn' ? 'অন্যান্য' : 'Other';
    case 'cash':
    default:
      return lang === 'bn' ? 'নগদ' : 'Cash';
  }
}

export function shouldCelebratePayableSettlement(params: {
  direction: PersonalLoanDirection;
  previousRemaining: number;
  newRemaining: number;
}): boolean {
  return (
    params.direction === 'borrowed' &&
    params.previousRemaining > 0 &&
    params.newRemaining <= 0
  );
}

/**
 * Pure calculation for updating a SalaryRecord ONLY when the user explicitly
 * confirms linking (+amount) or unlinking (-amount) a factory advance.
 * Never invents missing salary numbers — preserves all existing fields untouched.
 */
export function buildLinkedSalaryRecordPayload(params: {
  existingRecord?: SalaryRecord | null;
  month: string;
  advanceDelta: number; // +amount on link, -amount on unlink
  fallbackGross?: number;
  fallbackBasic?: number;
}): Omit<SalaryRecord, 'id' | 'userId'> {
  const existing = params.existingRecord;
  const oldAdv = Math.max(0, Number(existing?.advanceDeduction) || 0);
  const newAdv = roundPaisa(Math.max(0, oldAdv + params.advanceDelta));
  const actualDelta = roundPaisa(newAdv - oldAdv);

  const basicSalary = existing ? Number(existing.basicSalary) || 0 : Math.max(0, Number(params.fallbackBasic) || 0);
  const houseRentAllowance = existing ? Number(existing.houseRentAllowance) || 0 : 0;
  const medicalAllowance = existing ? Number(existing.medicalAllowance) || 0 : 0;
  const transportAllowance = existing ? Number(existing.transportAllowance) || 0 : 0;
  const foodAllowance = existing ? Number(existing.foodAllowance) || 0 : 0;
  const attendanceBonus = existing ? Number(existing.attendanceBonus) || 0 : 0;
  const overtimeHours = existing ? Number(existing.overtimeHours) || 0 : 0;
  const overtimeEarnings = existing ? Number(existing.overtimeEarnings) || 0 : 0;
  const festivalBonus = existing ? Number(existing.festivalBonus) || 0 : 0;
  const otherAllowances = existing ? Number(existing.otherAllowances) || 0 : 0;
  const absenceDeduction = existing ? Number(existing.absenceDeduction) || 0 : 0;
  const otherDeductions = existing ? Number(existing.otherDeductions) || 0 : 0;
  const adjustments = existing ? Number(existing.adjustments) || 0 : 0;

  const estimatedGross = existing
    ? roundPaisa(Number(existing.estimatedGross) || 0)
    : roundPaisa(Math.max(0, Number(params.fallbackGross) || basicSalary));

  const baseNet = existing
    ? roundPaisa(Number(existing.estimatedNetPayable) || 0)
    : roundPaisa(estimatedGross - oldAdv - absenceDeduction - otherDeductions + adjustments);

  const estimatedNetPayable = roundPaisa(Math.max(0, baseNet - actualDelta));

  return {
    month: params.month,
    effectiveDate: existing?.effectiveDate || `${params.month}-01`,
    basicSalary,
    houseRentAllowance,
    medicalAllowance,
    transportAllowance,
    foodAllowance,
    attendanceBonus,
    overtimeHours,
    overtimeEarnings,
    festivalBonus,
    otherAllowances,
    advanceDeduction: newAdv,
    absenceDeduction,
    otherDeductions,
    adjustments,
    estimatedGross,
    estimatedNetPayable,
    notes: existing?.notes || '',
  };
}

export function getAdvanceLinkStatusLabel(
  entry: Pick<SalaryAdvanceEntry, 'linkedSalaryMonth'>,
  lang: Language = 'bn'
): { isLinked: boolean; label: string } {
  const month = (entry.linkedSalaryMonth || '').trim();
  const isLinked = /^\d{4}-\d{2}$/.test(month);
  if (isLinked) {
    return {
      isLinked: true,
      label: lang === 'bn' ? 'সংযুক্ত' : 'Linked',
    };
  }
  return {
    isLinked: false,
    label: lang === 'bn' ? 'সংযুক্ত নয়' : 'Not linked',
  };
}
