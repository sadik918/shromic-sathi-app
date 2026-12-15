import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  AttendanceRecord,
  OvertimeRecord,
  SalaryRecord,
  WorkerProfile,
} from '../types';
import {
  calculateAttendanceBonusEligibility,
  calculateSalaryTotals,
  computeDailyEarnedSalary,
  computeMonthlySalarySummary,
  summarizeOvertimeRecords,
} from './calculations';
import { evaluateBonusRiskWarning } from './featureHelpers';
import {
  buildFactoryComparisonAnalytics,
  buildHomeOverviewAnalytics,
  buildRecentActivityPieAnalytics,
  computeBestPerformanceMonth,
  computeExactPiePercentages,
} from './homeAnalytics';
import {
  buildUniqueSortedMonthOptions,
  formatDateWithWeekday,
  formatMonthLabel,
  formatRelativeTime,
} from './i18n';

const auditProfile: WorkerProfile = {
  userId: 'u_audit',
  fullName: 'সালমা খাতুন',
  photoUrl: '',
  phone: '01711000000',
  address: 'Gazipur',
  emergencyContact: '',
  designation: 'অপারেটর',
  factoryName: 'গাজীপুর নিটওয়্যার',
  factoryBranch: 'Gazipur',
  department: 'Sewing',
  employeeId: 'EMP-42',
  employmentType: 'permanent',
  joiningDate: '2025-01-01',
  grossSalary: 12000,
  basicSalary: 6367,
  houseRentAllowance: 3183,
  medicalAllowance: 750,
  transportAllowance: 450,
  foodAllowance: 1250,
  hasAttendanceBonus: true,
  attendanceBonus: 1000,
  latePenaltyEnabled: true,
  maxLateDaysForBonus: 3,
  maxConsecutiveAbsences: 0,
  otCalculationMode: 'formula',
  otWageBase: 'basic',
  otDivisor: 208,
  otMultiplier: 2,
  expectedPayDay: 7,
  salaryGrade: 'grade_4',
  effectiveFrom: '2025-01-01',
  privacyConsent: true,
  language: 'bn',
};

const mkAtt = (date: string, status: AttendanceRecord['status']): AttendanceRecord => ({
  id: `att_${date}`,
  userId: 'u_audit',
  date,
  month: date.slice(0, 7),
  status,
  leaveCategory: 'none',
  checkIn: status === 'present' || status === 'late' ? '08:00' : '',
  checkOut: status === 'present' || status === 'late' ? '17:00' : '',
  hasAttendanceBonus: true,
  notes: '',
});

const mkOt = (date: string, hours: number, earnings: number): OvertimeRecord => ({
  id: `ot_${date}`,
  userId: 'u_audit',
  date,
  month: date.slice(0, 7),
  startTime: '17:00',
  endTime: '19:00',
  breakMinutes: 0,
  totalMinutes: hours * 60,
  approvedHours: hours,
  basicSalarySnapshot: 6367,
  divisorSnapshot: 208,
  multiplierSnapshot: 2,
  hourlyRateSnapshot: 61.22,
  estimatedEarnings: earnings,
  notes: '',
});

test('Req 1: Home computeMonthlySalarySummary matches Salary tab exact daily rate & earned salary even with legacy salaryRecord', () => {
  const monthAttendance: AttendanceRecord[] = [
    mkAtt('2026-11-01', 'present'),
    mkAtt('2026-11-02', 'present'),
    mkAtt('2026-11-03', 'present'),
    mkAtt('2026-11-04', 'present'),
    mkAtt('2026-11-05', 'present'),
  ];
  const otRecords: OvertimeRecord[] = [mkOt('2026-11-02', 2, 122.44)];
  const otSummary = summarizeOvertimeRecords(otRecords, '2026-11');

  // Case A: Legacy SalaryRecord where houseRentAllowance = 0 -> 6367 + 0 + 750 + 450 + 1250 = 8817 -> 293.90/day
  const legacySalaryRecord: SalaryRecord = {
    id: 'sal_2026-11',
    userId: 'u_audit',
    month: '2026-11',
    effectiveDate: '2026-11-01',
    basicSalary: 6367,
    houseRentAllowance: 0,
    medicalAllowance: 750,
    transportAllowance: 450,
    foodAllowance: 1250,
    attendanceBonus: 1000,
    overtimeHours: 2,
    overtimeEarnings: 122.44,
    festivalBonus: 0,
    otherAllowances: 0,
    advanceDeduction: 0,
    absenceDeduction: 0,
    otherDeductions: 0,
    adjustments: 0,
    estimatedGross: 8817,
    estimatedNetPayable: 9939.44,
    notes: '',
  };

  // Replicate SalaryView.tsx exact formula for parity verification
  const salaryTabTotals = calculateSalaryTotals({
    basicSalary: legacySalaryRecord.basicSalary,
    houseRentAllowance: legacySalaryRecord.houseRentAllowance,
    medicalAllowance: legacySalaryRecord.medicalAllowance,
    transportAllowance: legacySalaryRecord.transportAllowance,
    foodAllowance: legacySalaryRecord.foodAllowance,
    attendanceBonus: legacySalaryRecord.attendanceBonus,
    overtimeEarnings: legacySalaryRecord.overtimeEarnings,
    festivalBonus: legacySalaryRecord.festivalBonus,
    otherAllowances: legacySalaryRecord.otherAllowances,
    advanceDeduction: legacySalaryRecord.advanceDeduction,
    absenceDeduction: legacySalaryRecord.absenceDeduction,
    otherDeductions: legacySalaryRecord.otherDeductions,
    adjustments: legacySalaryRecord.adjustments,
  });
  const salaryTabBonus = calculateAttendanceBonusEligibility({
    recordsForMonth: monthAttendance,
    profile: auditProfile,
  });
  const salaryTabEarned = computeDailyEarnedSalary({
    monthlyWage: salaryTabTotals.baseGross,
    attendanceRecords: monthAttendance,
    overtimeEarnings: legacySalaryRecord.overtimeEarnings,
    attendanceBonus: legacySalaryRecord.attendanceBonus,
    isAttendanceBonusEligible: salaryTabBonus.isEligible,
    otherAllowances: legacySalaryRecord.festivalBonus + legacySalaryRecord.otherAllowances,
    deductions: salaryTabTotals.totalDeductions,
    adjustments: legacySalaryRecord.adjustments,
  });

  const homeSummary = computeMonthlySalarySummary({
    profile: auditProfile,
    salaryRecord: legacySalaryRecord,
    monthAttendance,
    otSummary,
  });

  assert.equal(homeSummary.dailyWageRate, 293.9);
  assert.equal(homeSummary.dailyWageRate, salaryTabEarned.dailyWageRate);
  assert.equal(
    homeSummary.earnedSalaryBreakdown.totalEarnedSalary,
    salaryTabEarned.totalEarnedSalary
  );

  // Case B: No saved SalaryRecord -> uses canonical profile structure (12000 / 30 = 400)
  const freshSummary = computeMonthlySalarySummary({
    profile: auditProfile,
    salaryRecord: undefined,
    monthAttendance,
    otSummary,
  });
  assert.equal(freshSummary.dailyWageRate, 400);
  assert.equal(freshSummary.earnedSalaryBreakdown.earnedBaseSalary, 2000);
});

test('Req 2: computeExactPiePercentages computes exact slice/total*100 percentages summing to 100%', () => {
  // Exact regression case from audit: 2000 out of 2122.44 must be 94% (not 84%)
  const pcts = computeExactPiePercentages([2000, 122.44]);
  assert.deepEqual(pcts, [94, 6]);
  assert.equal(pcts.reduce((a, b) => a + b, 0), 100);

  // Multi-slice rounding always sums to exactly 100%
  const tri = computeExactPiePercentages([1, 1, 1]);
  assert.equal(tri.reduce((a, b) => a + b, 0), 100);

  const overview = buildHomeOverviewAnalytics({
    selectedMonth: '2026-11',
    lang: 'bn',
    profile: auditProfile,
    attendance: [mkAtt('2026-11-01', 'present'), mkAtt('2026-11-02', 'present')],
    overtime: [mkOt('2026-11-01', 2, 122.44)],
    salaryRecords: [],
    payments: [],
    expenses: [],
    savings: [],
    loans: [],
  });
  const salarySumPct = overview.salarySlices.reduce((s, sl) => s + sl.percent, 0);
  assert.equal(salarySumPct, 100);

  const recentPie = buildRecentActivityPieAnalytics({
    selectedMonth: '2026-11',
    overtime: [mkOt('2026-11-01', 2, 122.44)],
    payments: [
      {
        id: 'p1',
        userId: 'u_audit',
        month: '2026-11',
        paymentDate: '2026-11-05',
        amountReceived: 2000,
        paymentMethod: 'cash',
        isPartial: true,
        referenceNote: '',
      },
    ],
    expenses: [],
  });
  assert.equal(recentPie.slices.reduce((s, sl) => s + sl.percent, 0), 100);
  assert.equal(recentPie.slices[0].percent, 94);
  assert.equal(recentPie.slices[1].percent, 6);
});

test('Req 3: Smart Comparison & Best Performance Month never invent data and require >= 2 full months', () => {
  // Brand-new account with only 3 days in current month -> Best Performance Month MUST be null
  const newAccountBest = computeBestPerformanceMonth({
    profile: auditProfile,
    attendance: [mkAtt('2026-11-01', 'present'), mkAtt('2026-11-02', 'present')],
    overtime: [mkOt('2026-11-01', 2, 122.44)],
    salaryRecords: [],
    payments: [],
    expenses: [],
    currentMonthISO: '2026-11',
  });
  assert.equal(newAccountBest, null);

  // Factory comparison with no past workplace must NOT fabricate previous salary
  const factoryNoPast = buildFactoryComparisonAnalytics({
    profile: auditProfile,
    workplaces: [],
    salaryRecords: [],
    payments: [],
    overtime: [],
    attendance: [],
    todayISO: '2026-11-22',
  });
  assert.equal(factoryNoPast.hasPastFactory, false);
  assert.equal(factoryNoPast.comparisonBars[0].previousVal, 0);

  // Once user enters 2 full months of real salary records -> returns exact top month
  const salSep: SalaryRecord = {
    id: 'sal_2026-09',
    userId: 'u_audit',
    month: '2026-09',
    effectiveDate: '2026-09-01',
    basicSalary: 6367,
    houseRentAllowance: 3183,
    medicalAllowance: 750,
    transportAllowance: 450,
    foodAllowance: 1250,
    attendanceBonus: 1000,
    overtimeHours: 20,
    overtimeEarnings: 1224,
    festivalBonus: 0,
    otherAllowances: 0,
    advanceDeduction: 0,
    absenceDeduction: 0,
    otherDeductions: 0,
    adjustments: 0,
    estimatedGross: 12000,
    estimatedNetPayable: 14224,
    notes: '',
  };
  const salOct: SalaryRecord = {
    ...salSep,
    id: 'sal_2026-10',
    month: '2026-10',
    overtimeHours: 35,
    overtimeEarnings: 2142,
    estimatedNetPayable: 15142,
  };
  const bestWithTwoFull = computeBestPerformanceMonth({
    profile: auditProfile,
    attendance: [],
    overtime: [],
    salaryRecords: [salSep, salOct],
    payments: [],
    expenses: [],
    currentMonthISO: '2026-11',
  });
  assert.ok(bestWithTwoFull !== null);
  assert.equal(bestWithTwoFull?.monthISO, '2026-10');
  assert.equal(bestWithTwoFull?.netSalary, 15142);
  assert.equal(bestWithTwoFull?.qualifiedMonthsCount, 2);
});

test('Req 4: Month selector deduplicates months, sorts newest first, and formats month with year', () => {
  const months = buildUniqueSortedMonthOptions({
    anchorMonthISO: '2026-11',
    selectedMonth: '2026-11',
    extraMonths: ['2026-11', ' 2026-10 ', '2026-1', '2026-01', '2025-12', 'invalid', '2026-10'],
    recentCount: 6,
  });

  // No duplicates
  assert.equal(new Set(months).size, months.length);
  // Strictly sorted newest first
  for (let i = 1; i < months.length; i += 1) {
    assert.ok(months[i - 1] > months[i], `Expected ${months[i - 1]} > ${months[i]}`);
  }
  assert.equal(months[0], '2026-11');
  assert.equal(formatMonthLabel('2026-11', 'bn'), 'নভেম্বর ২০২৬');
  assert.equal(formatMonthLabel('2026-11', 'en'), 'November 2026');
});

test('Req 5: formatRelativeTime uses real timestamps and shows Just now / এইমাত্র for recent entries', () => {
  const now = Date.parse('2026-11-22T12:00:00.000Z');
  assert.equal(formatRelativeTime(now - 5_000, 'bn', now), 'এইমাত্র');
  assert.equal(formatRelativeTime(now - 5_000, 'en', now), 'Just now');
  assert.equal(formatRelativeTime(new Date(now - 5 * 60_000).toISOString(), 'bn', now), '৫ মিনিট আগে');
  assert.equal(formatRelativeTime({ seconds: Math.floor((now - 2 * 3600_000) / 1000) }, 'bn', now), '২ ঘণ্টা আগে');
  assert.equal(formatRelativeTime({ toMillis: () => now - 3 * 86400_000 }, 'en', now), '3 days ago');
  assert.equal(formatRelativeTime(undefined, 'bn', now), null);
});

test('Req 6: formatDateWithWeekday formats all 7 weekdays accurately and Friday supports both weekly_holiday and present+OT', () => {
  // 2026-11-16 is Monday .. 2026-11-22 is Sunday
  assert.equal(formatDateWithWeekday('2026-11-16', 'en'), '16 November 2026, Monday');
  assert.equal(formatDateWithWeekday('2026-11-17', 'en'), '17 November 2026, Tuesday');
  assert.equal(formatDateWithWeekday('2026-11-18', 'en'), '18 November 2026, Wednesday');
  assert.equal(formatDateWithWeekday('2026-11-19', 'en'), '19 November 2026, Thursday');
  assert.equal(formatDateWithWeekday('2026-11-20', 'en'), '20 November 2026, Friday');
  assert.equal(formatDateWithWeekday('2026-11-21', 'en'), '21 November 2026, Saturday');
  assert.equal(formatDateWithWeekday('2026-11-22', 'en'), '22 November 2026, Sunday');

  assert.equal(formatDateWithWeekday('2026-11-20', 'bn'), '২০ নভেম্বর ২০২৬, শুক্রবার');
  assert.equal(formatDateWithWeekday('2026-11-21', 'bn'), '২১ নভেম্বর ২০২৬, শনিবার');
  assert.equal(formatDateWithWeekday('2026-11-22', 'bn'), '২২ নভেম্বর ২০২৬, রবিবার');

  // Friday flexibility: Friday 2026-11-06 as weekly_holiday AND Friday 2026-11-13 as present + 4h OT
  const att: AttendanceRecord[] = [
    mkAtt('2026-11-06', 'weekly_holiday'),
    mkAtt('2026-11-13', 'present'),
  ];
  const ot: OvertimeRecord[] = [mkOt('2026-11-13', 4, 244.88)];
  const otSummary = summarizeOvertimeRecords(ot, '2026-11');
  const summary = computeMonthlySalarySummary({
    profile: auditProfile,
    salaryRecord: undefined,
    monthAttendance: att,
    otSummary,
  });
  // Both Fridays count as paid days (weekly_holiday + present) AND the 4h OT on Friday is included!
  assert.equal(summary.earnedSalaryBreakdown.attendedDaysCount, 2);
  assert.equal(summary.overtimeHours, 4);
  assert.equal(summary.overtimeEarnings, 244.88);
});

test('Req 8: evaluateBonusRiskWarning detects 1-absence-away risk in addition to 1-late-day-away risk', () => {
  // Policy: 0 absences allowed (default RMG strict policy) -> 0 absences so far means 1 absence away!
  // Also verifies attendanceBonusAmount: 0 safely falls back to attendanceBonus: 1000
  const strictZeroRisk = evaluateBonusRiskWarning({
    profile: {
      ...auditProfile,
      attendanceBonusAmount: 0,
      attendanceBonus: 1000,
      maxConsecutiveAbsences: 0,
      maxLateDaysForBonus: 3,
      latePenaltyEnabled: true,
    },
    attendanceForMonth: [mkAtt('2026-11-01', 'present')],
  });
  assert.equal(strictZeroRisk.status, 'at_risk');
  assert.equal(strictZeroRisk.bonusAmount, 1000);
  assert.equal(strictZeroRisk.isOneAbsenceAway, true);
  assert.equal(strictZeroRisk.riskType, 'absence');

  // Policy: 1 absence allowed -> once user has 1 absence, 1 more absence cancels bonus -> status = 'at_risk'
  const oneAllowedRisk = evaluateBonusRiskWarning({
    profile: { ...auditProfile, maxConsecutiveAbsences: 1, maxLateDaysForBonus: 3, latePenaltyEnabled: true },
    attendanceForMonth: [mkAtt('2026-11-01', 'absent')],
  });
  assert.equal(oneAllowedRisk.status, 'at_risk');
  assert.equal(oneAllowedRisk.isOneAbsenceAway, true);
  assert.equal(oneAllowedRisk.riskType, 'absence');

  // Both 1 absence away AND 1 late away simultaneously
  const bothRisk = evaluateBonusRiskWarning({
    profile: { ...auditProfile, maxConsecutiveAbsences: 0, maxLateDaysForBonus: 3, latePenaltyEnabled: true },
    attendanceForMonth: [mkAtt('2026-11-01', 'present'), mkAtt('2026-11-02', 'late'), mkAtt('2026-11-03', 'late')],
  });
  assert.equal(bothRisk.status, 'at_risk');
  assert.equal(bothRisk.isOneAbsenceAway, true);
  assert.equal(bothRisk.isOneLateAway, true);
  assert.equal(bothRisk.riskType, 'both');
});
