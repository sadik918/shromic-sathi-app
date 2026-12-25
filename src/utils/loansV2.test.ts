import test from 'node:test';
import assert from 'node:assert/strict';
import type { PersonalLoan, SalaryRecord } from '../types';
import {
  buildLinkedSalaryRecordPayload,
  filterAndSortLoansV2,
  formatBDTExact,
  getAdvanceLinkStatusLabel,
  getLoanFinancials,
  getRepaymentMethodLabel,
  parseMoneyInput,
  roundPaisa,
  shouldCelebratePayableSettlement,
  summarizeLoansV2,
  validateNewLoanDraft,
  validateRepaymentAmount,
} from './loansV2';

const TODAY = '2026-12-21';

function makeLoan(overrides: Partial<PersonalLoan> = {}): PersonalLoan {
  return {
    id: 'l_1',
    userId: 'u1',
    personName: 'রহিম ভাই',
    direction: 'borrowed',
    originalAmount: 1000,
    transactionDate: '2026-12-10',
    repayments: [],
    status: 'pending',
    ...overrides,
  };
}

test('roundPaisa and parseMoneyInput eliminate floating-point drift and support Bangla digits', () => {
  assert.equal(roundPaisa(0.1 + 0.2), 0.3);
  assert.equal(roundPaisa(-0.001), 0);
  assert.equal(parseMoneyInput('১,২৫০.৫০'), 1250.5);
  assert.equal(parseMoneyInput('৳ 333.33'), 333.33);
  assert.equal(parseMoneyInput('abc'), 0);
  assert.equal(parseMoneyInput('-50'), 0);
  assert.equal(formatBDTExact(1500, 'bn'), '৳ ১,৫০০');
  assert.equal(formatBDTExact(333.5, 'bn'), '৳ ৩৩৩.৫০');
  assert.equal(formatBDTExact(333.5, 'en'), '৳ 333.50');
});

test('partial repayments stay exact to paisa and remaining equals total minus paid', () => {
  const loan = makeLoan({
    originalAmount: 1000,
    repayments: [
      { id: 'r1', userId: 'u1', loanId: 'l_1', amount: 333.33, direction: 'paid', repaymentDate: '2026-12-12' },
      { id: 'r2', userId: 'u1', loanId: 'l_1', amount: 166.67, direction: 'paid', repaymentDate: '2026-12-15' },
    ],
  });
  const fin = getLoanFinancials(loan, TODAY);
  assert.equal(fin.total, 1000);
  assert.equal(fin.paid, 500);
  assert.equal(fin.remaining, 500);
  assert.equal(fin.progressPct, 50);
  assert.equal(fin.isSettled, false);
});

test('overpayment is strictly blocked with clear Bangla message', () => {
  const tooHigh = validateRepaymentAmount('৫০১', 500, 'bn');
  assert.equal(tooHigh.ok, false);
  assert.match(tooHigh.errorMsg || '', /বেশি পরিশোধ করা যাবে না/);

  const fractionalTooHigh = validateRepaymentAmount('100.01', 100, 'bn');
  assert.equal(fractionalTooHigh.ok, false);

  const exactOk = validateRepaymentAmount('৫০০', 500, 'bn');
  assert.equal(exactOk.ok, true);
  assert.equal(exactOk.amount, 500);

  const zeroBad = validateRepaymentAmount('০', 500, 'bn');
  assert.equal(zeroBad.ok, false);
});

test('payable and receivable stay strictly separated and net line appears only when both exist', () => {
  const borrowedOnly = summarizeLoansV2(
    [makeLoan({ id: 'b1', direction: 'borrowed', originalAmount: 2500 })],
    TODAY
  );
  assert.equal(borrowedOnly.totalPayable, 2500);
  assert.equal(borrowedOnly.totalReceivable, 0);
  assert.equal(borrowedOnly.showNetLine, false);

  const both = summarizeLoansV2(
    [
      makeLoan({ id: 'b1', direction: 'borrowed', originalAmount: 2500 }),
      makeLoan({ id: 'l1', direction: 'lent', originalAmount: 4000 }),
      makeLoan({ id: 's1', direction: 'borrowed', originalAmount: 1000, paidAmount: 1000, status: 'fully_settled' }),
    ],
    TODAY
  );
  assert.equal(both.totalPayable, 2500);
  assert.equal(both.totalReceivable, 4000);
  assert.equal(both.showNetLine, true);
  assert.equal(both.netPosition, 1500);
  assert.equal(both.settledCount, 1);
});

test('overdue badge fires ONLY when user set a real due date in the past and loan is unsettled', () => {
  const noDue = getLoanFinancials(makeLoan({ expectedRepaymentDate: '' }), TODAY);
  assert.equal(noDue.dueDate, '');
  assert.equal(noDue.isOverdue, false);

  const pastDue = getLoanFinancials(makeLoan({ expectedRepaymentDate: '2026-12-20' }), TODAY);
  assert.equal(pastDue.isOverdue, true);

  const settledPastDue = getLoanFinancials(
    makeLoan({ expectedRepaymentDate: '2026-12-20', paidAmount: 1000, status: 'fully_settled' }),
    TODAY
  );
  assert.equal(settledPastDue.isSettled, true);
  assert.equal(settledPastDue.isOverdue, false);

  const futureDue = getLoanFinancials(makeLoan({ expectedRepaymentDate: '2026-12-30' }), TODAY);
  assert.equal(futureDue.isOverdue, false);
});

test('filter chips separate borrowed, lent, settled, and advance cleanly and sort overdue first', () => {
  const items: PersonalLoan[] = [
    makeLoan({ id: 'settled', direction: 'borrowed', originalAmount: 500, paidAmount: 500, status: 'fully_settled', transactionDate: '2026-12-19' }),
    makeLoan({ id: 'active_new', direction: 'borrowed', originalAmount: 500, transactionDate: '2026-12-20' }),
    makeLoan({ id: 'overdue', direction: 'lent', originalAmount: 700, expectedRepaymentDate: '2026-12-10', transactionDate: '2026-12-01' }),
  ];

  const allSorted = filterAndSortLoansV2(items, 'all', TODAY);
  assert.deepEqual(allSorted.map((x) => x.id), ['overdue', 'active_new', 'settled']);

  assert.deepEqual(filterAndSortLoansV2(items, 'borrowed', TODAY).map((x) => x.id), ['active_new', 'settled']);
  assert.deepEqual(filterAndSortLoansV2(items, 'lent', TODAY).map((x) => x.id), ['overdue']);
  assert.deepEqual(filterAndSortLoansV2(items, 'settled', TODAY).map((x) => x.id), ['settled']);
  assert.deepEqual(filterAndSortLoansV2(items, 'advance', TODAY), []);
});

test('new loan draft validation enforces Bangla errors and accepts valid drafts', () => {
  assert.equal(validateNewLoanDraft({ personName: '', rawAmount: '500', transactionDate: TODAY }, 'bn').ok, false);
  assert.equal(validateNewLoanDraft({ personName: 'করিম', rawAmount: '0', transactionDate: TODAY }, 'bn').ok, false);
  assert.equal(validateNewLoanDraft({ personName: 'করিম', rawAmount: '১০০০.৫০', transactionDate: TODAY }, 'bn').ok, true);
});

test('explicit salary advance link adds/subtracts advanceDeduction cleanly without losing fields', () => {
  const existing: SalaryRecord = {
    id: 'sal_202612',
    userId: 'u1',
    month: '2026-12',
    effectiveDate: '2026-12-01',
    basicSalary: 8000,
    houseRentAllowance: 4000,
    medicalAllowance: 750,
    transportAllowance: 450,
    foodAllowance: 1250,
    attendanceBonus: 600,
    overtimeHours: 10,
    overtimeEarnings: 769.23,
    festivalBonus: 0,
    otherAllowances: 0,
    advanceDeduction: 0,
    absenceDeduction: 0,
    otherDeductions: 0,
    adjustments: 0,
    estimatedGross: 15819.23,
    estimatedNetPayable: 15819.23,
    notes: 'saved',
  };

  const linked = buildLinkedSalaryRecordPayload({
    existingRecord: existing,
    month: '2026-12',
    advanceDelta: 1500,
  });
  assert.equal(linked.advanceDeduction, 1500);
  assert.equal(linked.estimatedNetPayable, 14319.23);
  assert.equal(linked.overtimeEarnings, 769.23);
  assert.equal(linked.notes, 'saved');

  const unlinked = buildLinkedSalaryRecordPayload({
    existingRecord: { ...existing, ...linked },
    month: '2026-12',
    advanceDelta: -1500,
  });
  assert.equal(unlinked.advanceDeduction, 0);
  assert.equal(unlinked.estimatedNetPayable, 15819.23);

  assert.equal(getAdvanceLinkStatusLabel({ linkedSalaryMonth: undefined }, 'bn').label, 'সংযুক্ত নয়');
  assert.equal(getAdvanceLinkStatusLabel({ linkedSalaryMonth: '2026-12' }, 'bn').label, 'সংযুক্ত');
});

test('confetti triggers only once when a payable (borrowed) loan finishes full settlement', () => {
  assert.equal(shouldCelebratePayableSettlement({ direction: 'borrowed', previousRemaining: 500, newRemaining: 0 }), true);
  assert.equal(shouldCelebratePayableSettlement({ direction: 'borrowed', previousRemaining: 0, newRemaining: 0 }), false);
  assert.equal(shouldCelebratePayableSettlement({ direction: 'lent', previousRemaining: 500, newRemaining: 0 }), false);
  assert.equal(shouldCelebratePayableSettlement({ direction: 'borrowed', previousRemaining: 500, newRemaining: 100 }), false);
});

test('repayment method labels contain zero English leaks in BN mode', () => {
  assert.equal(getRepaymentMethodLabel('cash', 'bn'), 'নগদ');
  assert.equal(getRepaymentMethodLabel('bkash', 'bn'), 'বিকাশ');
  assert.equal(getRepaymentMethodLabel('nagad', 'bn'), 'নগদ অ্যাপ');
  assert.equal(getRepaymentMethodLabel('rocket', 'bn'), 'রকেট');
  assert.equal(getRepaymentMethodLabel('bank', 'bn'), 'ব্যাংক');
  assert.equal(getRepaymentMethodLabel('other', 'bn'), 'অন্যান্য');
});
