import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBDT } from './calculations';
import {
  buildBazarExpenseInputFromCheckedItems,
  cleanExpenseDescriptionForDisplay,
  computeExpenseCategoryBreakdown,
  computeExpensesHeroSummary,
  computeMonthEndForecast,
  formatMoneySafe,
  isInternalTrackerVaultDoc,
  resolveCanonicalMonthlyBudget,
  summarizeAdvances,
  type BazarChecklistItem,
  type SalaryAdvanceEntry,
} from './expensesV2';
import type { ExpenseRecord } from '../types';

test('formatBDT never outputs negative zero (-0 / ৳ -০)', () => {
  assert.equal(formatBDT(-0, 'bn'), '৳ ০');
  assert.equal(formatBDT(-0.001, 'bn'), '৳ ০');
  assert.equal(formatBDT(-0, 'en'), '৳ 0');
  assert.equal(formatMoneySafe(-0, 'bn'), '৳ ০');
  assert.equal(formatMoneySafe(0, 'en'), '৳ 0');
});

test('resolveCanonicalMonthlyBudget returns ONE authoritative budget and never invents 12,000', () => {
  // Demo profile (9000) vs savings legacy field (9500) -> profile wins, single source!
  assert.equal(
    resolveCanonicalMonthlyBudget(
      { monthlyBudgetTarget: 9000 },
      [{ monthlyBudget: 9500 }]
    ),
    9000
  );

  // Explicit 0 (unset) returns 0, NOT 12000 or 9000
  assert.equal(
    resolveCanonicalMonthlyBudget(
      { monthlyBudgetTarget: 0 },
      [{ monthlyBudget: 9500 }]
    ),
    0
  );

  // Legacy profile with undefined budget falls back to savings only if set
  assert.equal(
    resolveCanonicalMonthlyBudget(
      { monthlyBudgetTarget: undefined },
      [{ monthlyBudget: 8500 }]
    ),
    8500
  );

  // Completely unset returns 0
  assert.equal(resolveCanonicalMonthlyBudget({ monthlyBudgetTarget: undefined }, []), 0);
});

test('computeExpensesHeroSummary handles zero, under-budget, and over-budget without negative remaining', () => {
  const unsetSummary = computeExpensesHeroSummary({ expensesForMonth: [], budget: 0 });
  assert.equal(unsetSummary.totalSpent, 0);
  assert.equal(unsetSummary.hasBudget, false);
  assert.equal(unsetSummary.remaining, 0);

  const expenses: ExpenseRecord[] = [
    { id: '1', userId: 'u', date: '2026-11-05', month: '2026-11', category: 'rent', amount: 3600, description: 'ভাড়া' },
    { id: '2', userId: 'u', date: '2026-11-08', month: '2026-11', category: 'food', amount: 6400, description: 'বাজার' },
  ];

  const exactSummary = computeExpensesHeroSummary({ expensesForMonth: expenses, budget: 10000 });
  assert.equal(exactSummary.totalSpent, 10000);
  assert.equal(exactSummary.remaining, 0);
  assert.equal(exactSummary.isOverBudget, false);
  assert.equal(exactSummary.overBudgetBy, 0);

  const overSummary = computeExpensesHeroSummary({ expensesForMonth: expenses, budget: 9000 });
  assert.equal(overSummary.isOverBudget, true);
  assert.equal(overSummary.remaining, 0);
  assert.equal(overSummary.overBudgetBy, 1000);
  assert.equal(overSummary.usagePercent, 111);
});

test('computeExpenseCategoryBreakdown sums percentages strictly to 100% and matches entry totals', () => {
  assert.deepEqual(computeExpenseCategoryBreakdown([]), []);

  const expenses: ExpenseRecord[] = [
    { id: '1', userId: 'u', date: '2026-11-05', month: '2026-11', category: 'rent', amount: 3600, description: 'ভাড়া' },
    { id: '2', userId: 'u', date: '2026-11-08', month: '2026-11', category: 'food', amount: 2150, description: 'বাজার' },
    { id: '3', userId: 'u', date: '2026-11-10', month: '2026-11', category: 'family', amount: 1400, description: 'বাড়ি' },
    { id: '4', userId: 'u', date: '2026-11-12', month: '2026-11', category: 'transport', amount: 450, description: 'বাস' },
    { id: '5', userId: 'u', date: '2026-11-14', month: '2026-11', category: 'medical', amount: 350, description: 'ওষুধ' },
  ];

  const breakdown = computeExpenseCategoryBreakdown(expenses);
  const pctSum = breakdown.reduce((s, b) => s + b.percent, 0);
  const amtSum = breakdown.reduce((s, b) => s + b.amount, 0);
  assert.equal(pctSum, 100);
  assert.equal(amtSum, 7950);
  assert.equal(breakdown[0].category, 'rent');
});

test('computeMonthEndForecast hides when < 5 distinct days or inactive month, projects from real pace at >= 5 days', () => {
  const fourDays: ExpenseRecord[] = [
    { id: '1', userId: 'u', date: '2026-11-05', month: '2026-11', category: 'rent', amount: 3600, description: '' },
    { id: '2', userId: 'u', date: '2026-11-05', month: '2026-11', category: 'food', amount: 500, description: '' },
    { id: '3', userId: 'u', date: '2026-11-08', month: '2026-11', category: 'food', amount: 1500, description: '' },
    { id: '4', userId: 'u', date: '2026-11-10', month: '2026-11', category: 'family', amount: 1400, description: '' },
    { id: '5', userId: 'u', date: '2026-11-12', month: '2026-11', category: 'transport', amount: 450, description: '' },
  ];

  // 5 entries across only 4 distinct days -> must return null
  const res4 = computeMonthEndForecast({
    expensesForMonth: fourDays,
    selectedMonth: '2026-11',
    todayISO: '2026-11-15',
  });
  assert.equal(res4.hasEnoughData, false);
  assert.equal(res4.projectedTotal, null);

  // 5th distinct day -> valid pace projection
  const fiveDays: ExpenseRecord[] = [
    ...fourDays,
    { id: '6', userId: 'u', date: '2026-11-14', month: '2026-11', category: 'medical', amount: 50, description: '' },
  ];
  const res5 = computeMonthEndForecast({
    expensesForMonth: fiveDays,
    selectedMonth: '2026-11',
    todayISO: '2026-11-15',
  });
  assert.equal(res5.hasEnoughData, true);
  assert.equal(res5.projectedTotal, 15000); // 7500 / 15 * 30 = 15000

  // Past month -> hidden
  const resPast = computeMonthEndForecast({
    expensesForMonth: fiveDays,
    selectedMonth: '2026-11',
    todayISO: '2026-12-02',
  });
  assert.equal(resPast.hasEnoughData, false);
});

test('cleanExpenseDescriptionForDisplay strips raw legacy metadata keys', () => {
  assert.equal(
    cleanExpenseDescriptionForDisplay('বাসা ভাড়া মাস:2026-11 অবস্থা:running', 'rent', 'bn'),
    'বাসা ভাড়া'
  );
  assert.equal(
    cleanExpenseDescriptionForDisplay('মাস:2026-11 অবস্থা:due বকেয়া:500', 'rent', 'bn'),
    'বাসা ভাড়া ও বিল'
  );
});

test('bazar checklist only creates expense input when ticked items are explicitly converted', () => {
  const items: BazarChecklistItem[] = [
    { id: 'b1', name: 'চাল ৫ কেজি', estimatedAmount: 350, checked: true, updatedAt: '2026-11-15' },
    { id: 'b2', name: 'তেল', estimatedAmount: 200, checked: false, updatedAt: '2026-11-15' },
    { id: 'b3', name: 'মাছ', estimatedAmount: 450, checked: true, updatedAt: '2026-11-15' },
  ];
  const input = buildBazarExpenseInputFromCheckedItems({
    items,
    date: '2026-11-15',
  });
  assert.ok(input);
  assert.equal(input.category, 'food');
  assert.equal(input.amount, 800);
  assert.deepEqual(input.convertedItemIds, ['b1', 'b3']);
  assert.equal(
    buildBazarExpenseInputFromCheckedItems({
      items: items.map((i) => ({ ...i, checked: false })),
      date: '2026-11-15',
    }),
    null
  );
});

test('summarizeAdvances tracks pending vs adjusted totals cleanly', () => {
  const entries: SalaryAdvanceEntry[] = [
    { id: 'a1', date: '2026-11-03', amount: 1500, note: 'বাসা ভাড়া', adjusted: false, updatedAt: '' },
    { id: 'a2', date: '2026-10-12', amount: 1000, note: 'ওষুধ', adjusted: true, adjustedDate: '2026-11-07', updatedAt: '' },
  ];
  const sum = summarizeAdvances(entries);
  assert.equal(sum.totalTaken, 2500);
  assert.equal(sum.totalAdjusted, 1000);
  assert.equal(sum.remainingToAdjust, 1500);
  assert.equal(sum.pendingCount, 1);
});

test('isInternalTrackerVaultDoc identifies internal tracker JSON docs without touching real vault docs', () => {
  assert.equal(
    isInternalTrackerVaultDoc({ fileName: 'shromik_internal_bazar_v2.json', fileType: 'application/json' }),
    true
  );
  assert.equal(
    isInternalTrackerVaultDoc({ fileName: 'factory_id.png', fileType: 'image/png' }),
    false
  );
});
