import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AttendanceRecord,
  OvertimeRecord,
  SalaryPayment,
  SalaryRecord,
  VaultDocument,
  WorkerProfile,
} from '../types';
import {
  computeMonthlySalarySummary,
  summarizeMonthlyPayments,
  summarizeOvertimeRecords,
} from './calculations';
import {
  compareManualPayslipLineByLine,
  computeCanonicalMonthSalaryAndPayments,
  computeReceivedSalaryMetrics,
  computeYearlyEarnedAndReceivedSummary,
  dedupeAttendanceForMonth,
  getDaysInMonthCount,
  parseIncrementEntriesFromDocuments,
  prepareIncrementApplication,
} from './salaryV2';

const baseProfile: WorkerProfile = {
  userId: 'u_sal_test',
  fullName: 'রাবেয়া খাতুন',
  photoUrl: '',
  phone: '01700000000',
  address: 'গাজীপুর',
  emergencyContact: '',
  factoryName: 'পদ্মা নিটওয়্যার',
  factoryBranch: 'ইউনিট ১',
  department: 'সুইং',
  designation: 'অপারেটর',
  employeeId: 'EMP-99',
  employmentType: 'permanent',
  joiningDate: '2026-01-01',
  salaryGrade: 'গ্রেড ৪',
  basicSalary: 6700,
  houseRentAllowance: 3350,
  medicalAllowance: 750,
  transportAllowance: 450,
  foodAllowance: 1250,
  attendanceBonus: 800,
  hasAttendanceBonus: true,
  attendanceBonusAmount: 800,
  attendanceBonusDays: 26,
  maxConsecutiveAbsences: 0,
  grossSalary: 12500,
  otWageBase: 'basic',
  otDivisor: 208,
  otMultiplier: 2,
  effectiveFrom: '2026-01-01',
  language: 'bn',
  privacyConsent: true,
};

const emptyProfile: WorkerProfile = {
  ...baseProfile,
  basicSalary: 0,
  houseRentAllowance: 0,
  medicalAllowance: 0,
  transportAllowance: 0,
  foodAllowance: 0,
  attendanceBonus: 0,
  attendanceBonusAmount: 0,
  hasAttendanceBonus: false,
  grossSalary: 0,
};

function mkAtt(date: string, status: AttendanceRecord['status'] = 'present', updatedAt = 100): AttendanceRecord {
  return {
    id: `att_${date}`,
    userId: 'u_sal_test',
    date,
    month: date.slice(0, 7),
    status,
    leaveCategory: 'none',
    checkIn: '08:00',
    checkOut: '17:00',
    notes: '',
    updatedAt,
  };
}

function mkOt(date: string, hours: number, earnings: number): OvertimeRecord {
  return {
    id: `ot_${date}`,
    userId: 'u_sal_test',
    date,
    month: date.slice(0, 7),
    startTime: '17:00',
    endTime: '19:00',
    breakMinutes: 0,
    totalMinutes: hours * 60,
    approvedHours: hours,
    basicSalarySnapshot: 6700,
    divisorSnapshot: 208,
    multiplierSnapshot: 2,
    hourlyRateSnapshot: 64.42,
    estimatedEarnings: earnings,
    notes: '',
  };
}

function mkPay(id: string, month: string, amount: number, note = ''): SalaryPayment {
  return {
    id,
    userId: 'u_sal_test',
    month,
    paymentDate: `${month}-10`,
    amountReceived: amount,
    paymentMethod: 'bkash',
    isPartial: false,
    referenceNote: note,
  };
}

test('Salary & Home parity: computeCanonicalMonthSalaryAndPayments matches DashboardView computeMonthlySalarySummary and received % basis', () => {
  const monthAttendance = [
    mkAtt('2026-11-01', 'present'),
    mkAtt('2026-11-02', 'present'),
    mkAtt('2026-11-03', 'present'),
    mkAtt('2026-11-04', 'present'),
    mkAtt('2026-11-05', 'present'),
    mkAtt('2026-11-06', 'weekly_holiday'),
  ];
  const otRecords = [mkOt('2026-11-02', 3, 193.26)];
  const payments = [
    mkPay('p1', '2026-11', 2000),
    mkPay('p2', '2026-11', 500, '[অন্যান্য আয়: টিফিন]'), // excluded from salary received
  ];

  const homeSummary = computeMonthlySalarySummary({
    profile: baseProfile,
    salaryRecord: undefined,
    monthAttendance,
    otSummary: summarizeOvertimeRecords(otRecords, '2026-11'),
  });
  const homePaymentSum = summarizeMonthlyPayments(
    homeSummary.earnedSalaryBreakdown.totalEarnedSalary,
    payments
  );

  const salarySnap = computeCanonicalMonthSalaryAndPayments({
    month: '2026-11',
    profile: baseProfile,
    salaryRecords: [],
    attendance: monthAttendance,
    overtime: otRecords,
    payments,
  });

  assert.equal(salarySnap.netPayable, homeSummary.earnedSalaryBreakdown.totalEarnedSalary);
  assert.equal(salarySnap.receivedMetrics.totalReceived, homePaymentSum.totalReceived);
  assert.equal(salarySnap.receivedMetrics.totalReceived, 2000);
  const expectedPct = Math.round(
    (homePaymentSum.totalReceived / homeSummary.earnedSalaryBreakdown.totalEarnedSalary) * 100
  );
  assert.equal(salarySnap.receivedMetrics.receivedPct, expectedPct);
});

test('Impossible history blocked: duplicate dates and out-of-range dates never exceed calendar days in month', () => {
  assert.equal(getDaysInMonthCount('2026-02'), 28);
  assert.equal(getDaysInMonthCount('2024-02'), 29);
  assert.equal(getDaysInMonthCount('2026-11'), 30);
  assert.equal(getDaysInMonthCount('2026-12'), 31);

  // Simulate 33 attendance rows in November (30-day month) with duplicates + invalid Nov 31/32/33
  const polluted: AttendanceRecord[] = [
    ...Array.from({ length: 30 }, (_, i) =>
      mkAtt(`2026-11-${String(i + 1).padStart(2, '0')}`, 'present', 100)
    ),
    { ...mkAtt('2026-11-01', 'present', 200), id: 'dup_1' },
    { ...mkAtt('2026-11-02', 'present', 200), id: 'dup_2' },
    { ...mkAtt('2026-11-31', 'present', 200), id: 'invalid_31' },
  ];

  const deduped = dedupeAttendanceForMonth(polluted, '2026-11');
  assert.equal(deduped.length, 30);

  const snap = computeCanonicalMonthSalaryAndPayments({
    month: '2026-11',
    profile: baseProfile,
    salaryRecords: [],
    attendance: polluted,
    overtime: [],
    payments: [],
  });
  assert.ok(snap.presentDays <= 30);
  assert.ok(snap.attendedDays <= 30);
});

test('Received exceeding net payable caps percentage at 100 and surfaces explicit overpayment note metrics', () => {
  const metrics = computeReceivedSalaryMetrics({
    netPayable: 5000,
    totalReceived: 6200,
  });
  assert.equal(metrics.receivedPct, 100);
  assert.equal(metrics.outstandingBalance, 0);
  assert.equal(metrics.hasOverpayment, true);
  assert.equal(metrics.overpaidAmount, 1200);
  assert.equal(metrics.isFullyPaid, true);
});

test('Unconfigured account never fabricates 12500 default salary', () => {
  const snap = computeCanonicalMonthSalaryAndPayments({
    month: '2026-12',
    profile: emptyProfile,
    salaryRecords: [],
    attendance: [mkAtt('2026-12-01', 'present')],
    overtime: [],
    payments: [],
  });
  assert.equal(snap.hasConfiguredWage, false);
  assert.equal(snap.summary.basicSalary, 0);
  assert.equal(snap.summary.wageBase, 0);
  assert.equal(snap.netPayable, 0);
});

test('Manual payslip checker evaluates match vs mismatch line-by-line cleanly and leaves blank inputs as empty', () => {
  const res = compareManualPayslipLineByLine({
    inputs: {
      basicSalary: '6700',
      houseRentAllowance: '3000', // mismatch by -350
      overtimeEarnings: '644',
      netPayable: '13000',
    },
    appValues: {
      basicSalary: 6700,
      houseRentAllowance: 3350,
      medicalAllowance: 750,
      transportAllowance: 450,
      foodAllowance: 1250,
      overtimeEarnings: 644,
      attendanceBonus: 800,
      otherAllowances: 0,
      totalDeductions: 0,
      netPayable: 13350,
    },
  });

  const basicRow = res.rows.find((r) => r.key === 'basicSalary');
  const rentRow = res.rows.find((r) => r.key === 'houseRentAllowance');
  const medRow = res.rows.find((r) => r.key === 'medicalAllowance');
  assert.equal(basicRow?.status, 'match');
  assert.equal(rentRow?.status, 'mismatch');
  assert.equal(rentRow?.diff, -350);
  assert.equal(medRow?.status, 'empty');
  assert.equal(res.enteredCount, 4);
  assert.equal(res.matchedCount, 2);
  assert.equal(res.mismatchCount, 2);
  assert.equal(res.isOverallMatch, false);
});

test('Increment tracker freezes past active months and preserves historical salary calculations untouched', () => {
  const octAttendance = [mkAtt('2026-10-01', 'present'), mkAtt('2026-10-02', 'present')];
  const beforeSnap = computeCanonicalMonthSalaryAndPayments({
    month: '2026-10',
    profile: baseProfile,
    salaryRecords: [],
    attendance: octAttendance,
    overtime: [],
    payments: [],
  });

  const prep = prepareIncrementApplication({
    profile: baseProfile,
    effectiveDate: '2026-12-01',
    newBasicSalary: 8000,
    note: 'বার্ষিক ইনক্রিমেন্ট',
    salaryRecords: [],
    attendance: octAttendance,
    overtime: [],
    payments: [],
  });

  assert.equal(prep.oldBasic, 6700);
  assert.equal(prep.newBasic, 8000);
  assert.equal(prep.pastMonthsToFreeze.length, 1);
  assert.equal(prep.pastMonthsToFreeze[0].month, '2026-10');
  assert.equal(prep.pastMonthsToFreeze[0].basicSalary, 6700);

  const frozenOctRecord: SalaryRecord = {
    id: 'sal_202610',
    userId: 'u_sal_test',
    ...prep.pastMonthsToFreeze[0],
  };

  const fakeDoc: VaultDocument = {
    id: 'doc_inc_1',
    userId: 'u_sal_test',
    ...prep.vaultDocPayload,
  };
  const parsedIncrements = parseIncrementEntriesFromDocuments([fakeDoc]);
  assert.equal(parsedIncrements.length, 1);
  assert.equal(parsedIncrements[0].oldBasic, 6700);
  assert.equal(parsedIncrements[0].newBasic, 8000);

  const updatedProfile: WorkerProfile = {
    ...baseProfile,
    ...prep.profilePatch,
  };

  // Even after updating profile basic to 8000, October remains identical!
  const afterSnapWithFreeze = computeCanonicalMonthSalaryAndPayments({
    month: '2026-10',
    profile: updatedProfile,
    salaryRecords: [frozenOctRecord],
    attendance: octAttendance,
    overtime: [],
    payments: [],
    increments: parsedIncrements,
  });
  assert.equal(afterSnapWithFreeze.netPayable, beforeSnap.netPayable);

  // Even a past month with NO frozen SalaryRecord falls back to pre-increment oldBasic!
  const afterSnapHistoricalFallback = computeCanonicalMonthSalaryAndPayments({
    month: '2026-09',
    profile: updatedProfile,
    salaryRecords: [],
    attendance: [mkAtt('2026-09-01', 'present')],
    overtime: [],
    payments: [],
    increments: parsedIncrements,
  });
  assert.equal(afterSnapHistoricalFallback.summary.basicSalary, 6700);
});

test('Year summary uses real entered data only, shows no data for empty months, and unlocks 12-month celebration strictly at 12 months', () => {
  const partialSummary = computeYearlyEarnedAndReceivedSummary({
    year: 2026,
    profile: baseProfile,
    salaryRecords: [],
    attendance: [mkAtt('2026-11-01', 'present')],
    overtime: [],
    payments: [mkPay('p_nov', '2026-11', 500)],
  });

  assert.equal(partialSummary.rows.length, 12);
  assert.equal(partialSummary.realMonthsCount, 1);
  assert.equal(partialSummary.hasFull12MonthsData, false);
  const janRow = partialSummary.rows.find((r) => r.month === '2026-01');
  assert.equal(janRow?.hasRealData, false);
  assert.equal(janRow?.earned, 0);
  assert.equal(janRow?.received, 0);

  // Full 12 months
  const all12Payments = Array.from({ length: 12 }, (_, i) =>
    mkPay(`p_${i}`, `2026-${String(i + 1).padStart(2, '0')}`, 12500)
  );
  const all12Att = Array.from({ length: 12 }, (_, i) =>
    mkAtt(`2026-${String(i + 1).padStart(2, '0')}-01`, 'present')
  );
  const fullSummary = computeYearlyEarnedAndReceivedSummary({
    year: 2026,
    profile: baseProfile,
    salaryRecords: [],
    attendance: all12Att,
    overtime: [],
    payments: all12Payments,
  });

  assert.equal(fullSummary.realMonthsCount, 12);
  assert.equal(fullSummary.hasFull12MonthsData, true);
  assert.equal(fullSummary.totalReceivedYear, 150000);
});
