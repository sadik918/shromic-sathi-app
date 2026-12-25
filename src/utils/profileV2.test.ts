import test from 'node:test';
import assert from 'node:assert/strict';
import type { AttendanceRecord, SalaryRecord, SavingsGoal, VaultDocument } from '../types';
import {
  computeRealAchievementBadges,
  getRealAccountEmail,
  getRealWorkerIdDisplay,
  isDefaultProfileJoiningDate,
  isSalaryStructureDefaultUnset,
  maskProfileEmail,
} from './profileV2';

test('maskProfileEmail hides local characters and ignores synthetic shromiksathi.app emails', () => {
  assert.equal(maskProfileEmail('sadikulislam45974@gmail.com'), 'sa***4@gmail.com');
  assert.equal(maskProfileEmail('ab@gmail.com'), 'a***@gmail.com');
  assert.equal(maskProfileEmail('worker@shromiksathi.app'), '');
  assert.equal(getRealAccountEmail('worker@shromiksathi.app'), '');
  assert.equal(getRealAccountEmail('rahima@gmail.com'), 'rahima@gmail.com');
});

test('getRealWorkerIdDisplay prefers saved employeeId and falls back cleanly to real account UID slice', () => {
  assert.deepEqual(getRealWorkerIdDisplay({ employeeId: 'RMG-1042', uid: 'abcdef1234' }), {
    value: 'RMG-1042',
    isFromAccountFallback: false,
  });
  assert.deepEqual(getRealWorkerIdDisplay({ employeeId: '', uid: 'abc987654' }), {
    value: 'ID-ABC987',
    isFromAccountFallback: true,
  });
  assert.deepEqual(getRealWorkerIdDisplay({ employeeId: '', uid: '' }), {
    value: '',
    isFromAccountFallback: false,
  });
});

test('default joining date and unset salary structure are accurately detected', () => {
  assert.equal(
    isDefaultProfileJoiningDate(
      { joiningDate: '2026-12-21', factoryName: '', designation: '', employeeId: '' },
      '2026-12-21'
    ),
    true
  );
  assert.equal(
    isDefaultProfileJoiningDate(
      { joiningDate: '2024-03-01', factoryName: '', designation: '', employeeId: '' },
      '2026-12-21'
    ),
    false
  );
  assert.equal(isSalaryStructureDefaultUnset({ basicSalary: 0, grossSalary: 0, attendanceBonus: 0 }), true);
  assert.equal(isSalaryStructureDefaultUnset({ basicSalary: 6700, grossSalary: 12500, attendanceBonus: 0 }), false);
});

test('computeRealAchievementBadges returns empty when user has no saved data', () => {
  const badges = computeRealAchievementBadges({
    attendance: [],
    overtime: [],
    salaryRecords: [],
    savings: [],
    documents: [],
    expenses: [],
  });
  assert.equal(badges.length, 0);
});

test('computeRealAchievementBadges earns only genuinely completed milestones', () => {
  const attendance: AttendanceRecord[] = Array.from({ length: 22 }, (_, i) => ({
    id: `a_${i}`,
    userId: 'u1',
    date: `2026-10-${String(i + 1).padStart(2, '0')}`,
    month: '2026-10',
    status: 'present',
    leaveCategory: 'none',
    checkIn: '08:00',
    checkOut: '17:00',
    notes: '',
  }));
  attendance.push({
    id: 'a_nov',
    userId: 'u1',
    date: '2026-11-05',
    month: '2026-11',
    status: 'present',
    leaveCategory: 'none',
    checkIn: '08:00',
    checkOut: '17:00',
    notes: '',
  });
  const salaryRecords: SalaryRecord[] = [
    {
      id: 's1',
      userId: 'u1',
      month: '2026-12',
      effectiveDate: '2026-12-01',
      basicSalary: 6700,
      houseRentAllowance: 3350,
      medicalAllowance: 750,
      transportAllowance: 450,
      foodAllowance: 1250,
      attendanceBonus: 1000,
      overtimeHours: 10,
      overtimeEarnings: 500,
      festivalBonus: 0,
      otherAllowances: 0,
      advanceDeduction: 0,
      absenceDeduction: 0,
      otherDeductions: 0,
      adjustments: 0,
      estimatedGross: 12500,
      estimatedNetPayable: 14000,
      notes: '',
    },
  ];
  const savings: SavingsGoal[] = [
    {
      id: 'sv1',
      userId: 'u1',
      title: 'জরুরি ফান্ড',
      targetAmount: 10000,
      savedAmount: 2000,
      monthlyBudget: 1000,
      deadline: '2027-06-01',
      notes: '',
    },
  ];
  const docs: VaultDocument[] = [
    {
      id: 'd1',
      userId: 'u1',
      title: 'আইডি কার্ড',
      category: 'id_card',
      fileName: 'id_card.png',
      fileType: 'image/png',
      fileSize: 1024,
      fileData: 'data:image/png;base64,AA==',
      issueDate: '2026-01-01',
      notes: '',
    },
  ];

  const earned = computeRealAchievementBadges({
    attendance,
    overtime: [],
    salaryRecords,
    savings,
    documents: docs,
    expenses: [],
  });
  const ids = earned.map((b) => b.id);
  assert.deepEqual(ids, [
    'first_attendance',
    'full_month_attendance',
    'three_months_data',
    'first_salary_record',
    'savings_started',
    'vault_started',
  ]);
});
