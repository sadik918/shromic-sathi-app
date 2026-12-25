import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { WorkerContact, WorkerProfile } from '../types';
import {
  DEFAULT_CALCULATOR_CATALOG,
  executeGarmentBenefitCalculation,
} from './garmentBenefitsEngine';
import {
  answerLabourLawQuestion,
  LABOUR_LAW_DISCLAIMER_BN,
} from './labourLawHelper';
import {
  buildSavedUserPrefill,
  createZeroCalculatorInputs,
  evaluateSalaryChecker,
  formatOneLineFormula,
  isPlaceholderPhoneNumber,
  MAP_CALCULATOR_TO_CATEGORY,
  matchesCalculatorSearch,
  parseBilingualNumericInput,
  resolveRealHelplines,
} from './calculatorsLawV2';

const baseEmptyProfile: WorkerProfile = {
  userId: 'u_test',
  fullName: 'টেস্ট শ্রমিক',
  photoUrl: '',
  phone: '',
  address: '',
  emergencyContact: '',
  factoryName: '',
  factoryBranch: '',
  department: '',
  designation: '',
  employeeId: '',
  employmentType: 'permanent',
  joiningDate: '',
  salaryGrade: '',
  basicSalary: 0,
  houseRentAllowance: 0,
  medicalAllowance: 0,
  transportAllowance: 0,
  foodAllowance: 0,
  attendanceBonus: 0,
  grossSalary: 0,
  otWageBase: 'basic',
  otDivisor: 208,
  otMultiplier: 2,
  effectiveFrom: '2026-01-01',
  language: 'bn',
  privacyConsent: true,
};

describe('Calculators + Labour Law WOW v2 Engine & Rules', () => {
  it('Zero-start rule: all numeric calculator inputs start at 0 with zero prefilled demo numbers', () => {
    const zeroInputs = createZeroCalculatorInputs();
    assert.equal(zeroInputs.basicSalary, 0);
    assert.equal(zeroInputs.grossSalary ?? 0, 0);
    assert.equal(zeroInputs.overtimeHours, 0);
    assert.equal(zeroInputs.leaveUsedDays, 0);
    assert.equal(zeroInputs.absentDays, 0);
    assert.equal(zeroInputs.attendanceBonus, 0);
    assert.equal(zeroInputs.joiningDate, '');
    assert.equal(zeroInputs.calculationDate, '');

    // buildSavedUserPrefill returns ok:false cleanly if user has no saved profile salary
    const noSaved = buildSavedUserPrefill({
      profile: baseEmptyProfile,
      todayISO: '2026-10-28',
      selectedMonth: '2026-10',
      attendance: [],
      overtime: [],
    });
    assert.equal(noSaved.ok, false);
    assert.ok(noSaved.missingReasonBn && noSaved.missingReasonBn.length > 10);

    // When profile HAS real saved salary, explicit "আমার তথ্য বসান" populates ONLY user's own numbers
    const withSaved = buildSavedUserPrefill({
      profile: {
        ...baseEmptyProfile,
        basicSalary: 8000,
        houseRentAllowance: 4000,
        medicalAllowance: 750,
        transportAllowance: 450,
        foodAllowance: 1250,
        grossSalary: 14450,
        attendanceBonusAmount: 900,
      },
      todayISO: '2026-10-28',
      selectedMonth: '2026-10',
      attendance: [],
      overtime: [],
    });
    assert.equal(withSaved.ok, true);
    assert.equal(withSaved.inputs?.basicSalary, 8000);
    assert.equal(withSaved.inputs?.attendanceBonus, 900);
  });

  it('OT rounding matches Salary & Attendance exact to paisa: 6700 basic + 40h = 2576.92 (NOT 2576.80)', () => {
    const otCalc = executeGarmentBenefitCalculation('overtime_calc', {
      basicSalary: 6700,
      overtimeHours: 40,
      overtimeMinutes: 0,
    });
    assert.equal(otCalc.isComplete, true);
    assert.equal(otCalc.totalEstimatedPayableBDT, 2576.92);

    const monthlyCalc = executeGarmentBenefitCalculation('monthly_salary', {
      basicSalary: 6700,
      houseRentAllowance: 3350,
      medicalAllowance: 750,
      transportAllowance: 450,
      foodAllowance: 1250,
      overtimeHours: 40,
      absentDays: 0,
      attendanceBonus: 0,
    });
    // 12500 + 2576.92 = 15076.92
    assert.equal(monthlyCalc.totalEstimatedPayableBDT, 15076.92);

    const oneLine = formatOneLineFormula(
      'overtime_calc',
      { basicSalary: 6700, overtimeHours: 40, overtimeMinutes: 0 },
      otCalc,
      'bn'
    );
    assert.ok(oneLine.includes('২,৫৭৬.৯২'));
  });

  it('Maps all 21 calculators cleanly into categories and supports Bangla & English search', () => {
    assert.equal(DEFAULT_CALCULATOR_CATALOG.length, 21);
    for (const item of DEFAULT_CALCULATOR_CATALOG) {
      assert.ok(MAP_CALCULATOR_TO_CATEGORY[item.id]);
    }

    const otItem = DEFAULT_CALCULATOR_CATALOG.find((c) => c.id === 'overtime_calc')!;
    assert.equal(matchesCalculatorSearch(otItem, 'ওভারটাইম'), true);
    assert.equal(matchesCalculatorSearch(otItem, 'overtime'), true);
    assert.equal(matchesCalculatorSearch(otItem, '108'), true);
    assert.equal(matchesCalculatorSearch(otItem, 'মাতৃত্ব'), false);
  });

  it('Salary checker ("আমার বেতন ঠিক আছে?") reports missing saved data honestly and evaluates exact paisa diff', () => {
    // Missing salary & missing attendance -> status missing_data (never guesses!)
    const missing = evaluateSalaryChecker({
      selectedMonth: '2026-10',
      profile: baseEmptyProfile,
      salaryRecords: [],
      attendance: [],
      overtime: [],
      payments: [],
      receivedAmountInput: 12500,
      hasTypedReceived: true,
    });
    assert.equal(missing.status, 'missing_data');
    assert.equal(missing.missingItems.length, 2);

    // With saved profile & attendance -> compares accurately
    const profileWithSalary: WorkerProfile = {
      ...baseEmptyProfile,
      basicSalary: 6700,
      houseRentAllowance: 3350,
      medicalAllowance: 750,
      transportAllowance: 450,
      foodAllowance: 1250,
      grossSalary: 12500,
      hasAttendanceBonus: false,
    };
    const fullOctAttendance = Array.from({ length: 31 }, (_, i) => ({
      id: `a${i + 1}`,
      userId: 'u_test',
      date: `2026-10-${String(i + 1).padStart(2, '0')}`,
      month: '2026-10',
      status: 'present' as const,
      checkIn: '',
      checkOut: '',
      leaveCategory: 'none' as const,
      isWeeklyHoliday: false,
      isPublicHoliday: false,
      notes: '',
    }));

    const exactMatch = evaluateSalaryChecker({
      selectedMonth: '2026-10',
      profile: profileWithSalary,
      salaryRecords: [
        {
          id: 'sr1',
          userId: 'u_test',
          month: '2026-10',
          effectiveDate: '2026-10-31',
          basicSalary: 6700,
          houseRentAllowance: 3350,
          medicalAllowance: 750,
          transportAllowance: 450,
          foodAllowance: 1250,
          attendanceBonus: 0,
          overtimeHours: 40,
          overtimeEarnings: 2576.92,
          festivalBonus: 0,
          otherAllowances: 0,
          advanceDeduction: 0,
          absenceDeduction: 0,
          otherDeductions: 0,
          adjustments: 0,
          estimatedGross: 15076.92,
          estimatedNetPayable: 15076.92,
          notes: '',
        },
      ],
      attendance: fullOctAttendance,
      overtime: [
        {
          id: 'ot1',
          userId: 'u_test',
          date: '2026-10-01',
          month: '2026-10',
          startTime: '17:00',
          endTime: '19:00',
          breakMinutes: 0,
          totalMinutes: 120,
          approvedHours: 40,
          basicSalarySnapshot: 6700,
          divisorSnapshot: 208,
          multiplierSnapshot: 2,
          hourlyRateSnapshot: 64.42,
          estimatedEarnings: 2576.92,
          notes: '',
        },
      ],
      payments: [],
      receivedAmountInput: 15076.92,
      hasTypedReceived: true,
    });
    assert.equal(exactMatch.expectedNetPayable, 15076.92);
    assert.equal(exactMatch.status, 'match');
  });

  it('Labour Law helper calculates exact basic 8000 + 10 hours (76.92 / 769.23) and admits unknown honestly', () => {
    const otRes = answerLabourLawQuestion('basic 8000 + 10 hours', baseEmptyProfile, 'bn');
    assert.equal(otRes.isKnownAnswer, true);
    assert.equal(otRes.hourlyRateBDT, 76.92);
    assert.equal(otRes.computedTotalBDT, 769.23);
    assert.ok(otRes.answerBn.includes('৭৬.৯২'));
    assert.ok(otRes.answerBn.includes('৭৬৯.২৩'));
    assert.equal(otRes.disclaimerBn, LABOUR_LAW_DISCLAIMER_BN);

    const unknownRes = answerLabourLawQuestion('আমেরিকান ভিসা ও আয়কর আইন কি?', baseEmptyProfile, 'bn');
    assert.equal(unknownRes.isKnownAnswer, false);
    assert.ok(unknownRes.answerBn.includes('নির্দিষ্ট উত্তর পাওয়া যায়নি'));
    assert.equal(unknownRes.disclaimerBn, LABOUR_LAW_DISCLAIMER_BN);
  });

  it('Helpline resolver returns empty for unset/placeholder numbers and returns real saved numbers only', () => {
    assert.equal(isPlaceholderPhoneNumber('+880 1700-000000 (হেল্পলাইন: ১৬৩৫৭ সরকারি শ্রম কল সেন্টার)'), true);
    assert.equal(isPlaceholderPhoneNumber('01700000000'), true);
    assert.equal(isPlaceholderPhoneNumber('01712345678'), false);

    const empty = resolveRealHelplines({
      profile: baseEmptyProfile,
      contacts: [],
      adminSupportPhone: '+880 1700-000000 (হেল্পলাইন: ১৬৩৫৭ সরকারি শ্রম কল সেন্টার)',
    });
    assert.equal(empty.length, 0);

    const realContacts: WorkerContact[] = [
      {
        id: 'c1',
        userId: 'u_test',
        fullName: 'কারখানা ওয়েলফেয়ার অফিসার',
        phone: '01711-223344',
        category: 'emergency',
        isFavorite: false,
        isEmergency: true,
      },
    ];
    const resolved = resolveRealHelplines({
      profile: { ...baseEmptyProfile, emergencyContact: '01819-556677' },
      contacts: realContacts,
      adminSupportPhone: '+8801911-009988',
    });
    assert.equal(resolved.length, 3);
    assert.equal(resolved[0].source, 'admin');
    assert.equal(resolved[1].source, 'profile');
    assert.equal(resolved[2].source, 'contacts');
  });

  it('Parses bilingual Bangla and English numeric input cleanly', () => {
    assert.equal(parseBilingualNumericInput('৳ ৬,৭০০.৫০'), 6700.5);
    assert.equal(parseBilingualNumericInput('৮০০০'), 8000);
    assert.equal(parseBilingualNumericInput('abc'), 0);
  });
});
