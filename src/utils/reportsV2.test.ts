import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, OvertimeRecord, SalaryPayment, WorkerProfile } from '../types';
import { computeCanonicalMonthSalaryAndPayments } from './salaryV2';
import { computeUnifiedAttendanceSummary } from './attendanceV2';
import {
  buildAttendanceReportCsv,
  buildAttendanceReportPrintHtml,
  buildCanonicalReportMonth,
  buildCanonicalReportYear,
  buildMonthlyDailyAttendanceReport,
  buildPayslipBundleHtml,
  buildRealReportCsv,
  buildSmartMonthComparison,
  buildYearReviewShareCanvasPayload,
  computeExactPercentages,
} from './reportsV2';

const baseProfile = {
  userId: 'u_secret_uid_999',
  fullName: 'রহিম মিয়া',
  phone: '01711111111',
  factoryName: 'সবুজ গার্মেন্টস',
  designation: 'অপারেটর',
  employeeId: 'EMP-123',
  joiningDate: '2024-01-01',
  basicSalary: 8000,
  houseRentAllowance: 4000,
  medicalAllowance: 750,
  transportAllowance: 450,
  foodAllowance: 1250,
  grossSalary: 14450,
  attendanceBonus: 800,
  attendanceBonusAmount: 800,
  hasAttendanceBonus: true,
  otRateFormula: 'basic_208_2x',
  otCalculationMode: 'auto',
  otCustomHourlyRate: 0,
  salaryPayDay: 7,
  salaryCycleType: 'monthly',
  preferredShift: 'day',
  dayShiftStartTime: '08:00',
  nightShiftStartTime: '20:00',
  dayBonusCutoffTime: '08:00',
  nightBonusCutoffTime: '20:00',
  employmentType: 'permanent',
  language: 'bn',
  theme: 'light',
} as unknown as WorkerProfile;

function makeAtt(date: string, status: AttendanceRecord['status'] = 'present'): AttendanceRecord {
  return {
    id: `att-${date}`,
    userId: 'u_secret_uid_999',
    date,
    month: date.slice(0, 7),
    status,
    leaveCategory: 'none',
    checkIn: status === 'present' ? '08:00' : '',
    checkOut: status === 'present' ? '17:00' : '',
    notes: '',
  };
}

function makeOt(date: string, hours: number, rate: number): OvertimeRecord {
  return {
    id: `ot-${date}`,
    userId: 'u_secret_uid_999',
    date,
    month: date.slice(0, 7),
    startTime: '17:00',
    endTime: '19:00',
    breakMinutes: 0,
    totalMinutes: Math.round(hours * 60),
    approvedHours: hours,
    basicSalarySnapshot: 8000,
    divisorSnapshot: 208,
    multiplierSnapshot: 2,
    hourlyRateSnapshot: rate,
    estimatedEarnings: Math.round(hours * rate * 100) / 100,
    notes: '',
  };
}

test('computeExactPercentages always sums to 100 when positive values exist', () => {
  const pct = computeExactPercentages([1, 1, 1]);
  assert.equal(pct.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(computeExactPercentages([0, 0, 0]), [0, 0, 0]);
  const mixed = computeExactPercentages([8000, 4000, 1250, 750, 450]);
  assert.equal(mixed.reduce((a, b) => a + b, 0), 100);
});

test('buildCanonicalReportMonth equals Salary and Attendance single source of truth identically', () => {
  const att = [
    makeAtt('2026-12-01', 'present'),
    makeAtt('2026-12-02', 'present'),
    makeAtt('2026-12-03', 'absent'),
    makeAtt('2026-12-04', 'weekly_holiday'),
    makeAtt('2026-12-05', 'approved_leave'),
  ];
  const ot = [makeOt('2026-12-01', 2, 76.92)];
  const pay: SalaryPayment[] = [
    {
      id: 'p1',
      userId: 'u_secret_uid_999',
      month: '2026-12',
      paymentDate: '2026-12-07',
      amountReceived: 1000,
      paymentMethod: 'bkash',
      isPartial: true,
      referenceNote: '',
    },
  ];

  const report = buildCanonicalReportMonth({
    month: '2026-12',
    profile: baseProfile,
    salaryRecords: [],
    attendance: att,
    overtime: ot,
    payments: pay,
  });

  const salarySnap = computeCanonicalMonthSalaryAndPayments({
    month: '2026-12',
    profile: baseProfile,
    salaryRecords: [],
    attendance: att,
    overtime: ot,
    payments: pay,
  });

  const attSnap = computeUnifiedAttendanceSummary({
    month: '2026-12',
    profile: baseProfile,
    attendance: att,
    overtime: ot,
    salaryRecords: [],
    payments: pay,
  });

  assert.equal(report.hasRealData, true);
  assert.equal(report.netEarned, salarySnap.netPayable);
  assert.equal(report.totalReceived, salarySnap.receivedMetrics.totalReceived);
  assert.equal(report.outstandingBalance, salarySnap.receivedMetrics.outstandingBalance);
  assert.equal(report.presentDays, attSnap.presentDays);
  assert.equal(report.absentDays, attSnap.absentDays);
  assert.equal(report.overtimeHours, attSnap.otHours);
  assert.equal(report.trackedDays + report.untrackedDays, report.daysInMonth);
});

test('missing month reports hasRealData=false and never invents zeros in CSV or Payslip PDF', () => {
  const empty = buildCanonicalReportMonth({
    month: '2026-03',
    profile: baseProfile,
    salaryRecords: [],
    attendance: [],
    overtime: [],
    payments: [],
  });
  assert.equal(empty.hasRealData, false);
  assert.equal(empty.netEarned, 0);

  const csv = buildRealReportCsv({ title: 'Test', lang: 'bn', months: [empty] });
  assert.ok(csv.includes('তথ্য নেই'));

  const bundleHtml = buildPayslipBundleHtml({ months: [empty], lang: 'bn' });
  assert.ok(bundleHtml.includes('তথ্য নেই'));
  assert.ok(!bundleHtml.includes('14,450'));
});

test('smart comparison uses REAL previous month only and reports exact direction arrows', () => {
  const noPrev = buildSmartMonthComparison({
    month: '2026-12',
    profile: baseProfile,
    salaryRecords: [],
    attendance: [makeAtt('2026-12-01', 'present')],
    overtime: [],
    payments: [],
  });
  assert.equal(noPrev.hasPreviousData, false);
  assert.equal(noPrev.netEarned, null);

  const comp = buildSmartMonthComparison({
    month: '2026-12',
    profile: baseProfile,
    salaryRecords: [],
    attendance: [
      makeAtt('2026-11-01', 'present'),
      makeAtt('2026-11-02', 'present'),
      makeAtt('2026-12-01', 'present'),
      makeAtt('2026-12-02', 'present'),
      makeAtt('2026-12-03', 'present'),
      makeAtt('2026-12-04', 'present'),
    ],
    overtime: [makeOt('2026-11-01', 1, 76.92), makeOt('2026-12-01', 3, 76.92)],
    payments: [],
  });

  assert.equal(comp.hasPreviousData, true);
  assert.equal(comp.presentDays?.direction, 'up');
  assert.equal(comp.presentDays?.diff, 2);
  assert.equal(comp.overtimeHours?.direction, 'up');
  assert.equal(comp.overtimeHours?.diff, 2);
  assert.equal(comp.netEarned?.direction, 'up');
});

test('year summary requires >=2 full real months for bestMonth and share card leaks NO private IDs', () => {
  const onlyOneMonth = buildCanonicalReportYear({
    year: 2026,
    profile: baseProfile,
    salaryRecords: [
      {
        id: 'sr-1',
        userId: 'u_secret_uid_999',
        month: '2026-11',
        effectiveDate: '2026-11-01',
        basicSalary: 8000,
        houseRentAllowance: 4000,
        medicalAllowance: 750,
        transportAllowance: 450,
        foodAllowance: 1250,
        attendanceBonus: 800,
        overtimeHours: 5,
        overtimeEarnings: 384.6,
        festivalBonus: 0,
        otherAllowances: 0,
        advanceDeduction: 0,
        absenceDeduction: 0,
        otherDeductions: 0,
        adjustments: 0,
        estimatedGross: 15634.6,
        estimatedNetPayable: 15634.6,
        notes: '',
      },
    ],
    attendance: [],
    overtime: [],
    payments: [],
  });
  assert.equal(onlyOneMonth.fullRealMonthsCount, 1);
  assert.equal(onlyOneMonth.bestMonth, null);

  const twoMonths = buildCanonicalReportYear({
    year: 2026,
    profile: baseProfile,
    salaryRecords: [
      {
        id: 'sr-1',
        userId: 'u_secret_uid_999',
        month: '2026-10',
        effectiveDate: '2026-10-01',
        basicSalary: 8000,
        houseRentAllowance: 4000,
        medicalAllowance: 750,
        transportAllowance: 450,
        foodAllowance: 1250,
        attendanceBonus: 800,
        overtimeHours: 2,
        overtimeEarnings: 153.84,
        festivalBonus: 0,
        otherAllowances: 0,
        advanceDeduction: 0,
        absenceDeduction: 0,
        otherDeductions: 0,
        adjustments: 0,
        estimatedGross: 15403.84,
        estimatedNetPayable: 15403.84,
        notes: '',
      },
      {
        id: 'sr-2',
        userId: 'u_secret_uid_999',
        month: '2026-11',
        effectiveDate: '2026-11-01',
        basicSalary: 8000,
        houseRentAllowance: 4000,
        medicalAllowance: 750,
        transportAllowance: 450,
        foodAllowance: 1250,
        attendanceBonus: 800,
        overtimeHours: 10,
        overtimeEarnings: 769.2,
        festivalBonus: 0,
        otherAllowances: 0,
        advanceDeduction: 0,
        absenceDeduction: 0,
        otherDeductions: 0,
        adjustments: 0,
        estimatedGross: 16019.2,
        estimatedNetPayable: 16019.2,
        notes: '',
      },
    ],
    attendance: [],
    overtime: [],
    payments: [],
  });
  assert.equal(twoMonths.fullRealMonthsCount, 2);
  assert.equal(twoMonths.bestMonth?.month, '2026-11');

  const payload = buildYearReviewShareCanvasPayload(twoMonths, 'bn');
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes('u_secret_uid_999'));
  assert.ok(!serialized.includes('01711111111'));
  assert.ok(!serialized.includes('EMP-123'));
  assert.ok(!serialized.includes('@'));
});

test('buildMonthlyDailyAttendanceReport reconciles 1:1 with Attendance tab and never invents times', () => {
  // Dec 2026 Fridays: 2026-12-04, 2026-12-11, 2026-12-18, 2026-12-25
  const att: AttendanceRecord[] = [
    { ...makeAtt('2026-12-01', 'present'), checkIn: '08:05', checkOut: '17:00' },
    { ...makeAtt('2026-12-02', 'late'), checkIn: '08:25', checkOut: '17:10' },
    { ...makeAtt('2026-12-03', 'absent'), checkIn: '', checkOut: '' },
    // Saved present + OT on Friday (2026-12-04)
    { ...makeAtt('2026-12-04', 'present'), checkIn: '08:00', checkOut: '19:00', notes: '=SUM(1,2)' },
    { ...makeAtt('2026-12-05', 'approved_leave'), checkIn: '', checkOut: '' },
    // Saved weekly holiday on Friday (2026-12-11)
    { ...makeAtt('2026-12-11', 'weekly_holiday'), checkIn: '', checkOut: '' },
    // Present without saved timestamps — must NOT invent 08:00/17:00
    { ...makeAtt('2026-12-06', 'present'), checkIn: '', checkOut: '' },
  ];
  const ot: OvertimeRecord[] = [makeOt('2026-12-04', 2, 76.92)];

  const report = buildMonthlyDailyAttendanceReport({
    month: '2026-12',
    profile: baseProfile,
    attendance: att,
    overtime: ot,
    lang: 'bn',
  });
  const unified = computeUnifiedAttendanceSummary({
    month: '2026-12',
    profile: baseProfile,
    attendance: att,
    overtime: ot,
  });

  // 1 row per day of December (31)
  assert.equal(report.rows.length, 31);
  assert.equal(report.hasAnySavedData, true);

  // Summary === Attendance tab unified source
  assert.equal(report.summary.presentDays, unified.presentDays);
  assert.equal(report.summary.absentDays, unified.absentDays);
  assert.equal(report.summary.approvedLeaveDays, unified.approvedLeaveDays);
  assert.equal(report.summary.weeklyHolidays, unified.weeklyHolidays);
  assert.equal(report.summary.otHours, unified.otHours);

  // Summary === saved table row counts
  assert.equal(
    report.rows.filter((r) => r.status === 'present' || r.status === 'late').length,
    report.summary.presentDays
  );
  assert.equal(
    report.rows.filter((r) => r.status === 'absent').length,
    report.summary.absentDays
  );
  assert.equal(
    report.rows.filter((r) => r.status === 'approved_leave').length,
    report.summary.approvedLeaveDays
  );
  assert.equal(
    report.rows.filter((r) => r.status === 'weekly_holiday').length,
    report.summary.weeklyHolidays
  );

  // Friday both states:
  // 2026-12-04 saved present + OT
  const friWorked = report.rows.find((r) => r.dateISO === '2026-12-04')!;
  assert.equal(friWorked.status, 'present');
  assert.equal(friWorked.isDefaultWeeklyHoliday, false);
  assert.equal(friWorked.otHours, 2);
  // 2026-12-11 saved weekly holiday
  const friSavedOff = report.rows.find((r) => r.dateISO === '2026-12-11')!;
  assert.equal(friSavedOff.status, 'weekly_holiday');
  assert.equal(friSavedOff.isDefaultWeeklyHoliday, false);
  // 2026-12-18 unsaved Friday -> default weekly holiday
  const friDefaultOff = report.rows.find((r) => r.dateISO === '2026-12-18')!;
  assert.equal(friDefaultOff.status, 'default_weekly_holiday');
  assert.equal(friDefaultOff.isDefaultWeeklyHoliday, true);

  // Unmarked weekday -> তথ্য নেই with no invented times
  const unmarked = report.rows.find((r) => r.dateISO === '2026-12-07')!;
  assert.equal(unmarked.status, 'no_data');
  assert.equal(unmarked.checkInDisplay, 'তথ্য নেই');
  assert.equal(unmarked.checkOutDisplay, 'তথ্য নেই');

  // Saved present with blank times must NOT invent 08:00 AM / 05:00 PM
  const blankTimes = report.rows.find((r) => r.dateISO === '2026-12-06')!;
  assert.equal(blankTimes.checkInDisplay, '—');
  assert.equal(blankTimes.checkOutDisplay, '—');

  // Percentages sum strictly to 100
  const pctSum =
    report.percentages.present +
    report.percentages.absent +
    report.percentages.leave +
    report.percentages.weeklyHoliday +
    report.percentages.publicHoliday +
    report.percentages.noData;
  assert.equal(pctSum, 100);

  // CSV export has BOM, formula neutralization, and real rows
  const csv = buildAttendanceReportCsv(report, 'bn');
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=SUM(1,2)"));
  assert.ok(csv.includes('তথ্য নেই'));

  // Print HTML escapes XSS/formulas safely
  const html = buildAttendanceReportPrintHtml({
    report,
    lang: 'bn',
    factoryName: '<script>bad</script>সবুজ',
  });
  assert.ok(!html.includes('<script>bad</script>'));
  assert.ok(html.includes('&lt;script&gt;bad&lt;/script&gt;'));
  assert.ok(html.includes('হাজিরা রিপোর্ট'));
});

test('buildMonthlyDailyAttendanceReport empty month is honest with default Fridays and no_data weekdays', () => {
  const empty = buildMonthlyDailyAttendanceReport({
    month: '2026-12',
    profile: baseProfile,
    attendance: [],
    overtime: [],
    lang: 'bn',
  });
  assert.equal(empty.hasAnySavedData, false);
  assert.equal(empty.rows.length, 31);
  assert.equal(empty.summary.presentDays, 0);
  assert.equal(empty.summary.weeklyHolidays, 0); // unsaved Fridays never inflate saved count
  assert.equal(empty.summary.defaultWeeklyHolidayDays, 4); // Dec 4, 11, 18, 25
  assert.equal(empty.summary.noDataDays, 27);
  assert.equal(empty.percentages.noData, 100);
});

