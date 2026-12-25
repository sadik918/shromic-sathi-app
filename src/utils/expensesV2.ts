import type {
  ExpenseCategory,
  ExpenseRecord,
  Language,
  SavingsGoal,
  VaultDocument,
  WorkerProfile,
} from '../types';
import {
  formatBDT,
  roundCurrency,
  toEnglishDigits,
} from './calculations';
import { computeExactPiePercentages } from './homeAnalytics';
import { stripXonaSourceMarker } from './xonaSourceTag';

export interface ExpensesHeroSummary {
  totalSpent: number;
  budget: number;
  hasBudget: boolean;
  remaining: number;
  isOverBudget: boolean;
  overBudgetBy: number;
  usagePercent: number;
}

export interface ExpenseCategoryBreakdownSlice {
  category: ExpenseCategory;
  nameBn: string;
  nameEn: string;
  color: string;
  amount: number;
  percent: number;
  count: number;
}

export interface MonthEndForecastResult {
  hasEnoughData: boolean;
  distinctDays: number;
  elapsedDays: number;
  daysInMonth: number;
  projectedTotal: number | null;
}

export interface BazarChecklistItem {
  id: string;
  name: string;
  estimatedAmount: number;
  checked: boolean;
  convertedExpenseId?: string;
  updatedAt: string;
}

export interface SalaryAdvanceEntry {
  id: string;
  date: string;
  amount: number;
  note: string;
  adjusted: boolean;
  adjustedDate?: string;
  linkedSalaryMonth?: string; // YYYY-MM only when user explicitly confirmed linking to Salary
  linkedAtISO?: string;
  updatedAt: string;
}

export interface ExpenseUndoSnapshot {
  id: string;
  action: 'create' | 'update' | 'delete';
  targetId: string;
  previousRecord?: ExpenseRecord;
  labelBn: string;
  labelEn: string;
}

export const EXPENSE_CATEGORIES_META: Array<{
  id: ExpenseCategory;
  nameBn: string;
  nameEn: string;
  color: string;
}> = [
  { id: 'food', nameBn: 'খাবার ও বাজার', nameEn: 'Food & Bazar', color: '#059669' },
  { id: 'rent', nameBn: 'বাসা ভাড়া ও বিল', nameEn: 'Rent & Bills', color: '#0D9488' },
  { id: 'family', nameBn: 'পরিবার', nameEn: 'Family', color: '#2563EB' },
  { id: 'transport', nameBn: 'যাতায়াত', nameEn: 'Transport', color: '#D97706' },
  { id: 'medical', nameBn: 'চিকিৎসা', nameEn: 'Medical', color: '#DC2626' },
  { id: 'education', nameBn: 'পড়াশোনা', nameEn: 'Education', color: '#7C3AED' },
  { id: 'other', nameBn: 'অন্যান্য', nameEn: 'Other', color: '#475569' },
];

export const BAZAR_SYNC_DOC_FILENAME = 'shromik_internal_bazar_v2.json';
export const ADVANCES_SYNC_DOC_FILENAME = 'shromik_internal_advances_v2.json';

export function isInternalTrackerVaultDoc(doc: Pick<VaultDocument, 'fileName' | 'fileType'>): boolean {
  return (
    doc.fileType === 'application/json' &&
    (doc.fileName === BAZAR_SYNC_DOC_FILENAME || doc.fileName === ADVANCES_SYNC_DOC_FILENAME)
  );
}

/**
 * Single canonical source of truth for the user's monthly expense budget.
 * Never falls back to hardcoded defaults (e.g., 12,000 or 9,000) when unset.
 * When `profile.monthlyBudgetTarget` is explicitly saved (> 0 or 0), it is the
 * authoritative value; legacy `savings[].monthlyBudget` is only read when
 * `profile.monthlyBudgetTarget` is undefined (never initialized).
 */
export function resolveCanonicalMonthlyBudget(
  profile: Pick<WorkerProfile, 'monthlyBudgetTarget'> | null | undefined,
  savings: Array<Pick<SavingsGoal, 'monthlyBudget'>> = []
): number {
  const rawProfileBudget = profile?.monthlyBudgetTarget;
  if (typeof rawProfileBudget === 'number' && Number.isFinite(rawProfileBudget)) {
    if (rawProfileBudget > 0) {
      return roundCurrency(rawProfileBudget);
    }
    if (rawProfileBudget === 0) {
      return 0;
    }
  }
  const legacySavingsBudget = roundCurrency(
    (savings || []).reduce((sum, g) => sum + Math.max(0, Number(g?.monthlyBudget) || 0), 0)
  );
  return legacySavingsBudget > 0 ? legacySavingsBudget : 0;
}

export function normalizePositiveMoney(value: unknown): number {
  const parsed =
    typeof value === 'string'
      ? Number(toEnglishDigits(value).replace(/[^\d.-]/g, ''))
      : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  const rounded = roundCurrency(parsed);
  return Object.is(rounded, -0) || rounded < 0.005 ? 0 : rounded;
}

export function formatMoneySafe(amount: number, lang: Language): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const clean = Math.abs(safe) < 0.005 ? 0 : roundCurrency(safe);
  return formatBDT(clean, lang);
}

export function computeExpensesHeroSummary(params: {
  expensesForMonth: ExpenseRecord[];
  budget: number;
}): ExpensesHeroSummary {
  const totalSpent = roundCurrency(
    (params.expensesForMonth || []).reduce(
      (sum, e) => sum + Math.max(0, Number(e?.amount) || 0),
      0
    )
  );
  const safeBudget =
    Number.isFinite(params.budget) && params.budget > 0 ? roundCurrency(params.budget) : 0;
  const hasBudget = safeBudget > 0;

  if (!hasBudget) {
    return {
      totalSpent: totalSpent < 0.005 ? 0 : totalSpent,
      budget: 0,
      hasBudget: false,
      remaining: 0,
      isOverBudget: false,
      overBudgetBy: 0,
      usagePercent: 0,
    };
  }

  const diff = roundCurrency(safeBudget - totalSpent);
  const isOverBudget = totalSpent > safeBudget;
  const remaining = isOverBudget ? 0 : Math.max(0, Math.abs(diff) < 0.005 ? 0 : diff);
  const overBudgetBy = isOverBudget ? roundCurrency(totalSpent - safeBudget) : 0;
  const usagePercent = Math.min(999, Math.round((totalSpent / safeBudget) * 100));

  return {
    totalSpent: totalSpent < 0.005 ? 0 : totalSpent,
    budget: safeBudget,
    hasBudget: true,
    remaining,
    isOverBudget,
    overBudgetBy,
    usagePercent,
  };
}

export function computeExpenseCategoryBreakdown(
  expensesForMonth: ExpenseRecord[]
): ExpenseCategoryBreakdownSlice[] {
  if (!expensesForMonth || expensesForMonth.length === 0) return [];

  const totals = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const exp of expensesForMonth) {
    const amt = Math.max(0, Number(exp.amount) || 0);
    if (amt <= 0) continue;
    const cat: ExpenseCategory =
      EXPENSE_CATEGORIES_META.some((m) => m.id === exp.category) ? exp.category : 'other';
    const prev = totals.get(cat) || { amount: 0, count: 0 };
    totals.set(cat, {
      amount: roundCurrency(prev.amount + amt),
      count: prev.count + 1,
    });
  }

  const nonZero = EXPENSE_CATEGORIES_META.map((meta) => {
    const item = totals.get(meta.id);
    return {
      category: meta.id,
      nameBn: meta.nameBn,
      nameEn: meta.nameEn,
      color: meta.color,
      amount: item?.amount || 0,
      count: item?.count || 0,
    };
  })
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  if (nonZero.length === 0) return [];
  const percentages = computeExactPiePercentages(nonZero.map((s) => s.amount));

  return nonZero.map((slice, idx) => ({
    ...slice,
    percent: percentages[idx] ?? 0,
  }));
}

/**
 * Computes a month-end spending projection strictly from this month's real pace.
 * Returns `hasEnoughData: false` (`projectedTotal: null`) whenever:
 * - fewer than 5 distinct calendar days have expense entries in `selectedMonth`, OR
 * - `selectedMonth` is in the past (already finished) or in the future.
 */
export function computeMonthEndForecast(params: {
  expensesForMonth: ExpenseRecord[];
  selectedMonth: string;
  todayISO: string;
}): MonthEndForecastResult {
  const { expensesForMonth, selectedMonth, todayISO } = params;
  const distinctDates = new Set(
    (expensesForMonth || [])
      .filter((e) => (Number(e.amount) || 0) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(e.date || ''))
      .map((e) => e.date)
  );
  const distinctDays = distinctDates.size;

  const [yStr, mStr] = (selectedMonth || '').split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  const currentMonth = (todayISO || '').slice(0, 7);

  if (distinctDays < 5 || !currentMonth || selectedMonth !== currentMonth) {
    return {
      hasEnoughData: false,
      distinctDays,
      elapsedDays: 0,
      daysInMonth,
      projectedTotal: null,
    };
  }

  const todayDay = Math.max(1, Math.min(daysInMonth, Number(todayISO.slice(8, 10)) || 1));
  const totalSpent = roundCurrency(
    expensesForMonth.reduce((sum, e) => sum + Math.max(0, Number(e.amount) || 0), 0)
  );
  if (totalSpent <= 0) {
    return {
      hasEnoughData: false,
      distinctDays,
      elapsedDays: todayDay,
      daysInMonth,
      projectedTotal: null,
    };
  }

  const projectedTotal = Math.round((totalSpent / todayDay) * daysInMonth);
  return {
    hasEnoughData: true,
    distinctDays,
    elapsedDays: todayDay,
    daysInMonth,
    projectedTotal,
  };
}

/**
 * Strips legacy internal metadata key-value tags (e.g. `মাস:2026-11 অবস্থা:running`)
 * so BN mode never leaks raw keys or English status flags.
 */
export function cleanExpenseDescriptionForDisplay(
  description: string | undefined,
  category: ExpenseCategory,
  lang: Language
): string {
  const raw = stripXonaSourceMarker(description);
  if (!raw) {
    const meta = EXPENSE_CATEGORIES_META.find((m) => m.id === category);
    return lang === 'bn' ? meta?.nameBn || 'খরচ' : meta?.nameEn || 'Expense';
  }

  // Strip JSON payloads or structured tags created by legacy rent metadata forms
  if (raw.includes('[RENT_ADV_V2]')) {
    const cleaned = stripXonaSourceMarker(raw.replace(/\[RENT_ADV_V2\][\s\S]*$/, ''));
    if (cleaned) return cleaned;
    return lang === 'bn' ? 'অগ্রিম বাসা ভাড়া' : 'Advance House Rent';
  }

  const stripped = stripXonaSourceMarker(
    raw
      .replace(/(?:^|\s)মাস:\d{4}-\d{2}/g, '')
      .replace(/(?:^|\s)সংশ্লিষ্টমাস:\d{4}-\d{2}/g, '')
      .replace(/(?:^|\s)অবস্থা:(running|due|advance)/g, '')
      .replace(/(?:^|\s)বকেয়া:\d+/g, '')
      .replace(/(?:^|\s)অগ্রিম:\d+/g, '')
      .replace(/\s*\|\s*/g, ' · ')
      .replace(/\s{2,}/g, ' ')
  );

  if (!stripped) {
    const meta = EXPENSE_CATEGORIES_META.find((m) => m.id === category);
    return lang === 'bn' ? meta?.nameBn || 'খরচ' : meta?.nameEn || 'Expense';
  }
  return stripped;
}

export function getExpenseCategoryLabelLocal(category: ExpenseCategory, lang: Language): string {
  const meta = EXPENSE_CATEGORIES_META.find((m) => m.id === category);
  if (!meta) return lang === 'bn' ? 'অন্যান্য' : 'Other';
  return lang === 'bn' ? meta.nameBn : meta.nameEn;
}

export function buildBazarExpenseInputFromCheckedItems(params: {
  items: BazarChecklistItem[];
  date: string;
  overrideAmount?: number;
  note?: string;
}): {
  month: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  convertedItemIds: string[];
} | null {
  const selected = (params.items || []).filter((i) => i.checked);
  if (selected.length === 0) return null;

  const summed = roundCurrency(
    selected.reduce((sum, i) => sum + Math.max(0, Number(i.estimatedAmount) || 0), 0)
  );
  const finalAmount =
    params.overrideAmount !== undefined && params.overrideAmount > 0
      ? roundCurrency(params.overrideAmount)
      : summed;

  if (finalAmount <= 0) return null;

  const namesSummary = selected
    .map((i) => i.name.trim())
    .filter(Boolean)
    .slice(0, 5)
    .join(', ');

  const customNote = (params.note || '').trim();
  const description = (customNote || `বাজার: ${namesSummary}`).slice(0, 240);
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : new Date().toISOString().slice(0, 10);

  return {
    month: cleanDate.slice(0, 7),
    date: cleanDate,
    category: 'food',
    amount: finalAmount,
    description,
    convertedItemIds: selected.map((i) => i.id),
  };
}

export function summarizeAdvances(entries: SalaryAdvanceEntry[]): {
  totalTaken: number;
  totalAdjusted: number;
  remainingToAdjust: number;
  pendingCount: number;
} {
  let totalTaken = 0;
  let totalAdjusted = 0;
  let pendingCount = 0;

  for (const e of entries || []) {
    const amt = Math.max(0, Number(e?.amount) || 0);
    if (amt <= 0) continue;
    totalTaken += amt;
    if (e.adjusted) {
      totalAdjusted += amt;
    } else {
      pendingCount += 1;
    }
  }

  return {
    totalTaken: roundCurrency(totalTaken),
    totalAdjusted: roundCurrency(totalAdjusted),
    remainingToAdjust: roundCurrency(Math.max(0, totalTaken - totalAdjusted)),
    pendingCount,
  };
}

export function getBazarStorageKey(uid: string): string {
  return `shromik_sathi_bazar_v2_${uid || 'guest'}`;
}

export function getAdvancesStorageKey(uid: string): string {
  return `shromik_sathi_advances_v2_${uid || 'guest'}`;
}

export function parseBazarJsonSafe(raw: string | null | undefined): BazarChecklistItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string')
      .map((x) => ({
        id: x.id,
        name: String(x.name).slice(0, 100),
        estimatedAmount: Math.max(0, Number(x.estimatedAmount) || 0),
        checked: Boolean(x.checked),
        convertedExpenseId: typeof x.convertedExpenseId === 'string' ? x.convertedExpenseId : undefined,
        updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : '',
      }));
  } catch {
    return [];
  }
}

export function parseAdvancesJsonSafe(raw: string | null | undefined): SalaryAdvanceEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.id === 'string' && typeof x.date === 'string')
      .map((x) => ({
        id: x.id,
        date: String(x.date).slice(0, 10),
        amount: Math.max(0, Number(x.amount) || 0),
        note: typeof x.note === 'string' ? x.note.slice(0, 200) : '',
        adjusted: Boolean(x.adjusted),
        adjustedDate: typeof x.adjustedDate === 'string' ? x.adjustedDate.slice(0, 10) : undefined,
        linkedSalaryMonth:
          typeof x.linkedSalaryMonth === 'string' && /^\d{4}-\d{2}$/.test(x.linkedSalaryMonth)
            ? x.linkedSalaryMonth
            : undefined,
        linkedAtISO: typeof x.linkedAtISO === 'string' ? x.linkedAtISO.slice(0, 10) : undefined,
        updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : '',
      }));
  } catch {
    return [];
  }
}
