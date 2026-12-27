import assert from 'node:assert/strict';
import test from 'node:test';
import type { AttendanceRecord, OvertimeRecord, WorkerProfile } from '../types';
import type { PlatformAnnouncement } from './adminLogic';
import {
  computeHomeEidBonusPlan,
  computeMonthDaysRemaining,
  computeSalaryDayCountdown,
  computeTodayLiveEarning,
  filterVisibleUserAnnouncements,
} from './homeDashboardV2';

const baseProfile: WorkerProfile = {
  userId: 'u_v2',
  fullName: 'রেহানা পারভীন',
  photoUrl: '',
  phone: '01711000001',
  address: 'Gazipur',
  emergencyContact: '',
  designation: 'অপারেটর',
  factoryName: 'গাজীপুর গার্মেন্টস',
  factoryBranch: 'Gazipur',
  department: 'Sewing',
  employeeId: 'EMP-12',
  employmentType: 'permanent',
  joiningDate: '2024-01-01',
  grossSalary: 12000,
  basicSalary: 6367,
  houseRentAllowance: 3183,
  medicalAllowance: 750,
  transportAllowance: 450,
  foodAllowance: 1250,
  hasAttendanceBonus: true,
  attendanceBonus: 1000,
  expectedPayDay: 7,
  salaryGrade: 'grade_4',
  otCalculationMode: 'formula',
  otWageBase: 'basic',
  otDivisor: 208,
  otMultiplier: 2,
  effectiveFrom: '2024-01-01',
  privacyConsent: true,
  language: 'bn',
};

const mkAtt = (date: string, status: AttendanceRecord['status']): AttendanceRecord => ({
  id: `att_${date}`,
  userId: 'u_v2',
  date,
  month: date.slice(0, 7),
  status,
  leaveCategory: 'none',
  checkIn: status === 'present' || status === 'late' ? '08:00' : '',
  checkOut: status === 'present' || status === 'late' ? '17:00' : '',
  notes: '',
});

const mkOt = (date: string, hours: number, earnings: number): OvertimeRecord => ({
  id: `ot_${date}`,
  userId: 'u_v2',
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

test('computeTodayLiveEarning returns 0 and hasTodayEntry=false when nothing is logged today', () => {
  const res = computeTodayLiveEarning({
    todayISO: '2026-12-16',
    attendance: [mkAtt('2026-12-15', 'present')],
    overtime: [mkOt('2026-12-15', 2, 122.44)],
    dailyWageRate: 400,
  });
  assert.equal(res.hasTodayEntry, false);
  assert.equal(res.todayTotalEarned, 0);
  assert.equal(res.todayBaseEarned, 0);
  assert.equal(res.todayOtEarnings, 0);
});

test('computeTodayLiveEarning sums paid attendance daily rate + today overtime accurately', () => {
  const res = computeTodayLiveEarning({
    todayISO: '2026-12-16',
    attendance: [mkAtt('2026-12-16', 'present')],
    overtime: [mkOt('2026-12-16', 2, 122.44)],
    dailyWageRate: 400,
  });
  assert.equal(res.hasTodayEntry, true);
  assert.equal(res.todayStatus, 'present');
  assert.equal(res.todayBaseEarned, 400);
  assert.equal(res.todayOtHours, 2);
  assert.equal(res.todayOtEarnings, 122.44);
  assert.equal(res.todayTotalEarned, 522.44);
});

test('computeTodayLiveEarning yields 0 base pay on absent day', () => {
  const res = computeTodayLiveEarning({
    todayISO: '2026-12-16',
    attendance: [mkAtt('2026-12-16', 'absent')],
    overtime: [],
    dailyWageRate: 400,
  });
  assert.equal(res.hasTodayEntry, true);
  assert.equal(res.todayBaseEarned, 0);
  assert.equal(res.todayTotalEarned, 0);
});

test('computeSalaryDayCountdown calculates exact days remaining and never invents a date when setup is incomplete', () => {
  const incomplete = computeSalaryDayCountdown({
    expectedPayDay: 7,
    todayISO: '2026-12-16',
    isProfileSetupIncomplete: true,
  });
  assert.equal(incomplete.hasSavedPayDay, false);

  const missing = computeSalaryDayCountdown({
    expectedPayDay: 0,
    todayISO: '2026-12-16',
    isProfileSetupIncomplete: false,
  });
  assert.equal(missing.hasSavedPayDay, false);

  // Today is 2026-12-16, expectedPayDay is 7 -> next pay date is 2027-01-07 (22 days remaining)
  const nextMonth = computeSalaryDayCountdown({
    expectedPayDay: 7,
    todayISO: '2026-12-16',
    isProfileSetupIncomplete: false,
  });
  assert.equal(nextMonth.hasSavedPayDay, true);
  assert.equal(nextMonth.nextPayDateISO, '2027-01-07');
  assert.equal(nextMonth.daysRemaining, 22);
  assert.equal(nextMonth.isPayDayToday, false);

  // Same day
  const payDay = computeSalaryDayCountdown({
    expectedPayDay: 7,
    todayISO: '2026-12-07',
    isProfileSetupIncomplete: false,
  });
  assert.equal(payDay.isPayDayToday, true);
  assert.equal(payDay.daysRemaining, 0);
  assert.equal(payDay.salaryForMonthISO, '2026-11');
  assert.equal(payDay.progressPct, 100);

  // Prompt 110: Today 2026-12-27, pay day 7 -> 2027-01-07 (11 days, Thursday), pays December 2026 salary
  const dec27ToJan7 = computeSalaryDayCountdown({
    expectedPayDay: 7,
    todayISO: '2026-12-27',
    isProfileSetupIncomplete: false,
  });
  assert.equal(dec27ToJan7.nextPayDateISO, '2027-01-07');
  assert.equal(dec27ToJan7.daysRemaining, 11);
  assert.equal(dec27ToJan7.salaryForMonthISO, '2026-12');

  // Late-month pay day (2026-12-20 -> 2026-12-30) pays same month (December 2026)
  const lateMonth = computeSalaryDayCountdown({
    expectedPayDay: 30,
    todayISO: '2026-12-20',
    isProfileSetupIncomplete: false,
  });
  assert.equal(lateMonth.nextPayDateISO, '2026-12-30');
  assert.equal(lateMonth.daysRemaining, 10);
  assert.equal(lateMonth.salaryForMonthISO, '2026-12');
});

test('computeMonthDaysRemaining calculates exact days left in the current month', () => {
  const dec27 = computeMonthDaysRemaining('2026-12-27');
  assert.equal(dec27.daysInMonth, 31);
  assert.equal(dec27.dayOfMonth, 27);
  assert.equal(dec27.daysLeftInMonth, 4);
  assert.equal(dec27.isLastDayOfMonth, false);
  assert.equal(dec27.currentMonthISO, '2026-12');
  assert.equal(dec27.monthProgressPct, 87);

  const dec31 = computeMonthDaysRemaining('2026-12-31');
  assert.equal(dec31.daysLeftInMonth, 0);
  assert.equal(dec31.isLastDayOfMonth, true);
  assert.equal(dec31.monthProgressPct, 100);

  const feb2026 = computeMonthDaysRemaining('2026-02-20');
  assert.equal(feb2026.daysInMonth, 28);
  assert.equal(feb2026.daysLeftInMonth, 8);
});

test('computeHomeEidBonusPlan uses only saved basicSalary and never fabricates values when unset', () => {
  const unset = computeHomeEidBonusPlan({
    profile: { ...baseProfile, basicSalary: 0, grossSalary: 0 },
    todayISO: '2026-12-16',
    isProfileSetupIncomplete: true,
  });
  assert.equal(unset.hasRequiredData, false);
  assert.equal(unset.estimatedBonusBDT, 0);

  const savedFull = computeHomeEidBonusPlan({
    profile: baseProfile,
    todayISO: '2026-12-16',
    isProfileSetupIncomplete: false,
  });
  assert.equal(savedFull.hasRequiredData, true);
  assert.equal(savedFull.isFullYearService, true);
  assert.equal(savedFull.bonusPct, 100);
  assert.equal(savedFull.estimatedBonusBDT, 6367);
});

test('filterVisibleUserAnnouncements hides test notices from regular users while keeping genuine notices', () => {
  const sampleAnns: PlatformAnnouncement[] = [
    {
      id: 'ann_real',
      titleBn: 'ন্যূনতম মজুরি আপডেট',
      titleEn: 'Minimum Wage Update',
      messageBn: 'মূল বেতন অনুযায়ী ওভারটাইম হিসাব করুন।',
      messageEn: 'Calculate overtime based on basic pay.',
      category: 'important_update',
      status: 'published',
      audience: 'all',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      publishedBy: 'admin@example.com',
      publishedAt: '2026-12-01',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    {
      id: 'ann_test_1',
      titleBn: 'টেস্ট নোটিশ',
      titleEn: 'Test Admin Notice',
      messageBn: 'এটি একটি টেস্ট',
      messageEn: 'Test only',
      category: 'general',
      status: 'published',
      audience: 'all',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      publishedBy: 'admin@example.com',
      publishedAt: '2026-12-01',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
  ];

  const userVisible = filterVisibleUserAnnouncements(sampleAnns, false);
  assert.equal(userVisible.length, 1);
  assert.equal(userVisible[0].id, 'ann_real');

  const adminVisible = filterVisibleUserAnnouncements(sampleAnns, true);
  assert.equal(adminVisible.length, 2);
});
