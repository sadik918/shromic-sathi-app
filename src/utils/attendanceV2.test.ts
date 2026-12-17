import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  AttendanceRecord,
  LeaveApplication,
  OvertimeRecord,
  WorkerProfile,
} from '../types';
import {
  buildAttendanceCalendarGrid,
  buildOvertimeMonthHeatmap,
  buildOvertimeRateFormulaLine,
  buildOtGoalDocumentPayload,
  computeOtEntryCalculation,
  computeOtGoalProgress,
  computePreviousMonthOtComparison,
  computeStrictLeaveForecast,
  computeUnifiedAttendanceSummary,
  computeUnifiedBonusState,
  evaluateFridayWorkNote,
  parseOtGoalFromDocuments,
} from './attendanceV2';
import { computeCanonicalMonthSalaryAndPayments } from './salaryV2';

function makeProfile(overrides: Partial<WorkerProfile> = {}): WorkerProfile {
  return {
    userId: 'u_test',
    fullName: 'রহিম উদ্দিন',
    photoUrl: '',
    phone: '',
    address: '',
    emergencyContact: '',
    factoryName: 'গাজীপুর নিট',
    factoryBranch: 'গাজীপুর',
    department: 'সুইং',
    designation: 'অপারেটর',
    employeeId: 'E-101',
    employmentType: 'permanent',
    joiningDate: '2025-01-01',
    salaryGrade: 'গ্রেড ৪',
    basicSalary: 8000,
    houseRentAllowance: 4000,
    medicalAllowance: 750,
    transportAllowance: 450,
    foodAllowance: 1250,
    attendanceBonus: 500,
    hasAttendanceBonus: true,
    attendanceBonusAmount: 500,
    attendanceBonusDays: 26,
    maxConsecutiveAbsences: 0,
    grossSalary: 14450,
    otWageBase: 'basic',
    otDivisor: 208,
    otMultiplier: 2,
    weeklyHolidayDay: 'friday',
    effectiveFrom: '2026-01-01',
    language: 'bn',
    privacyConsent: true,
    ...overrides,
  };
}

function makeAtt(date: string, status: AttendanceRecord['status'], extra: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: `att_${date.replace(/-/g, '')}`,
    userId: 'u_test',
    date,
    month: date.slice(0, 7),
    status,
    leaveCategory: status === 'approved_leave' ? 'casual' : 'none',
    checkIn: status === 'present' || status === 'late' ? '08:00' : '',
    checkOut: status === 'present' || status === 'late' ? '17:00' : '',
    notes: '',
    ...extra,
  };
}

function makeOt(date: string, hours: number, rate: number): OvertimeRecord {
  return {
    id: `ot_${date}`,
    userId: 'u_test',
    date,
    month: date.slice(0, 7),
    startTime: '17:00',
    endTime: '19:00',
    breakMinutes: 0,
    totalMinutes: hours * 60,
    approvedHours: hours,
    basicSalarySnapshot: 8000,
    divisorSnapshot: 208,
    multiplierSnapshot: 2,
    hourlyRateSnapshot: rate,
    estimatedEarnings: Math.round(hours * rate * 100) / 100,
    notes: '',
  };
}

test('computeUnifiedAttendanceSummary matches Home/Salary canonical snapshot & caps counts <= daysInMonth', () => {
  const profile = makeProfile();
  // Feb 2026 has 28 days. Include duplicates and an invalid Feb 30 date.
  const attendance: AttendanceRecord[] = [
    makeAtt('2026-02-01', 'present'),
    makeAtt('2026-02-01', 'present', { id: 'dup_1' }),
    makeAtt('2026-02-02', 'late'),
    makeAtt('2026-02-05', 'absent'),
    makeAtt('2026-02-06', 'weekly_holiday'),
    makeAtt('2026-02-21', 'public_holiday'),
    makeAtt('2026-02-22', 'approved_leave'),
    makeAtt('2026-02-30', 'present', { id: 'bad_date' }),
  ];
  const overtime: OvertimeRecord[] = [
    makeOt('2026-02-01', 2, 76.92),
    makeOt('2026-02-02', 3, 76.92),
  ];

  const attSummary = computeUnifiedAttendanceSummary({
    month: '2026-02',
    profile,
    attendance,
    overtime,
  });
  const canonical = computeCanonicalMonthSalaryAndPayments({
    month: '2026-02',
    profile,
    salaryRecords: [],
    attendance,
    overtime,
    payments: [],
  });

  assert.equal(attSummary.daysInMonth, 28);
  assert.equal(attSummary.presentDays, canonical.presentDays);
  assert.equal(attSummary.presentDays, 2); // 1 present + 1 late, duplicate + Feb 30 ignored
  assert.equal(attSummary.absentDays, canonical.attendanceSummary.absentDays);
  assert.equal(attSummary.absentDays, 1);
  assert.equal(attSummary.holidayLeaveDays, 3); // 1 weekly + 1 public + 1 leave
  assert.equal(attSummary.otHours, canonical.otSummary.monthlyHours);
  assert.equal(attSummary.otHours, 5);
  assert.equal(attSummary.otEarnings, canonical.summary.overtimeEarnings);
  assert.ok(attSummary.presentDays + attSummary.absentDays + attSummary.holidayLeaveDays <= 28);
  assert.ok(attSummary.presentPct + attSummary.absentPct + attSummary.holidayLeavePct <= 100);
});

test('computeUnifiedBonusState returns disabled when bonus is off or amount is zero', () => {
  const attendance = [makeAtt('2026-12-01', 'present')];

  const offByToggle = computeUnifiedBonusState({
    month: '2026-12',
    profile: makeProfile({ hasAttendanceBonus: false, attendanceBonus: 500, attendanceBonusAmount: 500 }),
    attendance,
  });
  assert.equal(offByToggle.isEnabled, false);
  assert.equal(offByToggle.status, 'disabled');
  assert.equal(offByToggle.isEligible, false);

  const offByZero = computeUnifiedBonusState({
    month: '2026-12',
    profile: makeProfile({ hasAttendanceBonus: true, attendanceBonus: 0, attendanceBonusAmount: 0 }),
    attendance,
  });
  assert.equal(offByZero.isEnabled, false);
  assert.equal(offByZero.status, 'disabled');

  const enabledSafe = computeUnifiedBonusState({
    month: '2026-12',
    profile: makeProfile({ hasAttendanceBonus: true, attendanceBonusAmount: 600, attendanceBonusDays: 26 }),
    attendance,
  });
  assert.equal(enabledSafe.isEnabled, true);
  assert.equal(enabledSafe.activeDays, 1);
  assert.equal(enabledSafe.requiredDays, 26);
  assert.equal(enabledSafe.earnedAmount, 600);
});

test('buildAttendanceCalendarGrid marks Fridays weekly_holiday by default, respects Present on Friday, and isolates future planned leaves', () => {
  // Dec 2026: Dec 4 is Friday, Dec 11 is Friday, Dec 16 is Victory Day (today), Dec 20 is future
  const attendance: AttendanceRecord[] = [
    makeAtt('2026-12-11', 'present', { notes: 'শুক্রবারে অতিরিক্ত ডিউটি' }),
    // Even if rogue future attendance existed, it must NOT count as present in calendar grid
    makeAtt('2026-12-22', 'present'),
  ];
  const leaveApps: LeaveApplication[] = [
    {
      id: 'leave_plan_1',
      userId: 'u_test',
      startDate: '2026-12-20',
      endDate: '2026-12-20',
      totalDays: 1,
      leaveType: 'casual',
      reason: 'পারিবারিক অনুষ্ঠান',
      status: 'planned',
      createdAt: '2026-12-10T00:00:00Z',
    },
  ];
  const overtime: OvertimeRecord[] = [makeOt('2026-12-11', 4, 76.92)];

  const grid = buildAttendanceCalendarGrid({
    month: '2026-12',
    todayISO: '2026-12-16',
    lang: 'bn',
    attendance,
    overtime,
    leaveApplications: leaveApps,
    weeklyHolidayDay: 'friday',
  });

  // Dec 1, 2026 is Tuesday -> Saturday-first index: Sat=0, Sun=1, Mon=2, Tue=3 -> 3 leading empty days
  assert.equal(grid.leadingEmptyDays, 3);
  assert.equal(grid.cells.length, 31);

  const dec4 = grid.cells.find((c) => c.dateISO === '2026-12-04')!;
  assert.equal(dec4.isFriday, true);
  assert.equal(dec4.visualStatus, 'default_weekly_holiday');

  const dec11 = grid.cells.find((c) => c.dateISO === '2026-12-11')!;
  assert.equal(dec11.isFriday, true);
  assert.equal(dec11.visualStatus, 'present');
  assert.equal(dec11.otHours, 4);
  assert.equal(dec11.hasNote, true);

  const dec16 = grid.cells.find((c) => c.dateISO === '2026-12-16')!;
  assert.equal(dec16.isToday, true);
  assert.ok(dec16.weekdayDateLabel.includes('বুধবার'));

  const dec20 = grid.cells.find((c) => c.dateISO === '2026-12-20')!;
  assert.equal(dec20.isFuture, true);
  assert.equal(dec20.visualStatus, 'planned_leave');

  const dec22 = grid.cells.find((c) => c.dateISO === '2026-12-22')!;
  assert.equal(dec22.isFuture, true);
  assert.equal(dec22.savedRecord, undefined);
  assert.notEqual(dec22.visualStatus, 'present');

  const fridayNote = evaluateFridayWorkNote({
    dateISO: '2026-12-04',
    status: 'present',
    weeklyHolidayDay: 'friday',
    lang: 'bn',
  });
  assert.equal(fridayNote.isWorkingOnWeeklyHoliday, true);
  assert.ok(fridayNote.softNote && fridayNote.softNote.includes('শুক্রবার'));
});

test('computeStrictLeaveForecast never invents allowances when unset and computes real remaining when set', () => {
  const attendance: AttendanceRecord[] = [
    makeAtt('2026-12-03', 'approved_leave', { leaveCategory: 'casual' }),
  ];
  const leaveApps: LeaveApplication[] = [
    // Overlaps Dec 3 as taken — should NOT double-count Dec 3!
    {
      id: 'l1',
      userId: 'u_test',
      startDate: '2026-12-03',
      endDate: '2026-12-03',
      totalDays: 1,
      leaveType: 'casual',
      reason: '',
      status: 'taken',
      createdAt: '2026-12-03T00:00:00Z',
    },
    {
      id: 'l2',
      userId: 'u_test',
      startDate: '2026-12-24',
      endDate: '2026-12-25',
      totalDays: 2,
      leaveType: 'casual',
      reason: 'বাড়ি যাওয়া',
      status: 'planned',
      createdAt: '2026-12-10T00:00:00Z',
    },
  ];

  const unsetForecast = computeStrictLeaveForecast({
    year: 2026,
    allowanceConfig: null,
    attendance,
    leaveApplications: leaveApps,
  });
  assert.equal(unsetForecast.isAllowanceConfigured, false);
  assert.equal(unsetForecast.totalAllowed, 0);
  assert.equal(unsetForecast.totalTaken, 1);
  assert.equal(unsetForecast.totalPlanned, 2);
  assert.ok(unsetForecast.forecastMessageBn.includes('কোটা সেট'));

  const setForecast = computeStrictLeaveForecast({
    year: 2026,
    allowanceConfig: { year: 2026, casual: 10, sick: 14, festival: 11, earned: 5 },
    attendance,
    leaveApplications: leaveApps,
  });
  assert.equal(setForecast.isAllowanceConfigured, true);
  assert.equal(setForecast.totalAllowed, 40);
  assert.equal(setForecast.totalTaken, 1);
  assert.equal(setForecast.totalPlanned, 2);
  assert.equal(setForecast.remainingAfterTaken, 39);
  assert.equal(setForecast.remainingAfterPlanned, 37);
});

test('computeOtEntryCalculation matches Salary & Home exact-to-paisa without rounded rate drift (6700 basic x 40h = 2576.92)', () => {
  const profile = makeProfile({
    basicSalary: 6700,
    grossSalary: 12500,
    otWageBase: 'basic',
    otDivisor: 208,
    otMultiplier: 2,
    otCalculationMode: 'formula',
  });

  const calc = computeOtEntryCalculation({
    profile,
    hours: 40,
    isHolidayDouble: false,
  });

  assert.equal(calc.hasConfiguredRate, true);
  assert.equal(calc.hourlyRate, 64.42);
  // Must NOT be 64.42 * 40 = 2576.80; must match (6700 / 208) * 2 * 40 = 2576.92
  assert.equal(calc.estimatedEarnings, 2576.92);

  // When saved into canonical salary snapshot, Summary matches identically
  const otRec = makeOt('2026-12-10', 40, calc.hourlyRate);
  otRec.estimatedEarnings = calc.estimatedEarnings;
  const canonical = computeCanonicalMonthSalaryAndPayments({
    month: '2026-12',
    profile,
    salaryRecords: [],
    attendance: [],
    overtime: [otRec],
    payments: [],
  });
  const unified = computeUnifiedAttendanceSummary({
    month: '2026-12',
    profile,
    attendance: [],
    overtime: [otRec],
  });
  assert.equal(unified.otEarnings, 2576.92);
  assert.equal(canonical.summary.overtimeEarnings, 2576.92);
});

test('buildOvertimeRateFormulaLine formats BN/EN formula, custom manual rate, and unset state', () => {
  const formulaProfile = makeProfile({
    basicSalary: 10400,
    otWageBase: 'basic',
    otDivisor: 208,
    otMultiplier: 2,
    otCalculationMode: 'formula',
  });
  const bnLine = buildOvertimeRateFormulaLine({ profile: formulaProfile, lang: 'bn' });
  assert.equal(bnLine.hasRate, true);
  assert.equal(bnLine.hourlyRate, 100);
  assert.equal(bnLine.text, 'রেট: ৳ ১০০/ঘণ্টা (বেসিক ১০,৪০০ ÷ ২০৮ × ২)');

  const manualLine = buildOvertimeRateFormulaLine({
    profile: makeProfile({ otCalculationMode: 'manual', otCustomHourlyRate: 85 }),
    lang: 'bn',
  });
  assert.equal(manualLine.isManual, true);
  assert.ok(manualLine.text.includes('৳ ৮৫/ঘণ্টা'));

  const unsetLine = buildOvertimeRateFormulaLine({
    profile: makeProfile({ basicSalary: 0, grossSalary: 0, otCustomHourlyRate: 0 }),
    lang: 'bn',
  });
  assert.equal(unsetLine.hasRate, false);
  assert.equal(unsetLine.text, 'ওটি হার সেট করা নেই');
});

test('OT goal parser & progress never invent default targets and detect completion accurately', () => {
  const unset = parseOtGoalFromDocuments({
    documents: [],
    month: '2026-12',
    uid: 'u_test',
  });
  assert.equal(unset, null);

  const unsetProgress = computeOtGoalProgress({ currentHours: 18, targetHours: null });
  assert.equal(unsetProgress.hasGoal, false);

  const payload = buildOtGoalDocumentPayload({ month: '2026-12', targetHours: 40 });
  const parsed = parseOtGoalFromDocuments({
    documents: [{ ...payload, id: 'doc_1', userId: 'u_test' }],
    month: '2026-12',
    uid: 'u_test',
  });
  assert.ok(parsed);
  assert.equal(parsed?.targetHours, 40);

  const half = computeOtGoalProgress({ currentHours: 20, targetHours: parsed?.targetHours });
  assert.equal(half.hasGoal, true);
  assert.equal(half.progressPct, 50);
  assert.equal(half.remainingHours, 20);
  assert.equal(half.isCompleted, false);

  const done = computeOtGoalProgress({ currentHours: 42, targetHours: parsed?.targetHours });
  assert.equal(done.progressPct, 100);
  assert.equal(done.remainingHours, 0);
  assert.equal(done.isCompleted, true);
});

test('buildOvertimeMonthHeatmap & computePreviousMonthOtComparison reflect real data only', () => {
  const decOt: OvertimeRecord[] = [
    makeOt('2026-12-05', 2, 76.92),
    makeOt('2026-12-11', 5, 76.92),
  ];

  const heatmap = buildOvertimeMonthHeatmap({
    month: '2026-12',
    todayISO: '2026-12-16',
    overtime: decOt,
  });
  assert.equal(heatmap.hasAnyOt, true);
  assert.equal(heatmap.otDaysCount, 2);
  assert.equal(heatmap.maxDailyHours, 5);
  assert.equal(heatmap.peakDateISO, '2026-12-11');
  assert.equal(heatmap.cells.find((c) => c.dateISO === '2026-12-05')?.intensity, 1);
  assert.equal(heatmap.cells.find((c) => c.dateISO === '2026-12-11')?.intensity, 3);

  const noPrev = computePreviousMonthOtComparison({
    month: '2026-12',
    currentHours: 7,
    currentEarnings: 538.44,
    overtime: decOt,
  });
  assert.equal(noPrev.hasPreviousData, false);

  const withPrev = computePreviousMonthOtComparison({
    month: '2026-12',
    currentHours: 7,
    currentEarnings: 538.44,
    overtime: [...decOt, makeOt('2026-11-18', 4, 76.92)],
  });
  assert.equal(withPrev.hasPreviousData, true);
  assert.equal(withPrev.prevHours, 4);
  assert.equal(withPrev.deltaHours, 3);
  assert.ok(withPrev.lineBn.includes('৩ ঘণ্টা বেশি'));
  assert.ok(withPrev.lineEn.includes('3 hrs more'));
});

