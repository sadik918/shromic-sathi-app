import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorkerContact } from '../types';
import {
  buildAvailableCategoryChips,
  buildFactoryHolidaysForMonth,
  computeVirtualWindow,
  filterAndSortContacts,
  getCanonicalAttendanceBonus,
  getCanonicalFactorySalarySummary,
  getContactAvatarInitial,
  resolveCompactEmergencyNumbers,
  resolveSosContact,
  resolveSupervisorQuickCall,
} from './contactsFactoryV2';

function makeContact(overrides: Partial<WorkerContact> & { id: string; fullName: string; phone: string }): WorkerContact {
  return {
    userId: 'u1',
    category: 'coworker',
    isFavorite: false,
    isEmergency: false,
    ...overrides,
  };
}

test('buildAvailableCategoryChips only shows existing categories plus সব (All)', () => {
  const empty = buildAvailableCategoryChips([], 'bn');
  assert.deepEqual(empty.map((c) => c.id), ['all']);

  const contacts = [
    makeContact({ id: '1', fullName: 'রহিম ভাই', phone: '01711111112', category: 'supervisor' }),
    makeContact({ id: '2', fullName: 'আম্মা', phone: '01822222223', category: 'other', customCategory: 'পরিবার' }),
  ];
  const chips = buildAvailableCategoryChips(contacts, 'bn');
  assert.deepEqual(chips.map((c) => c.id), ['all', 'factory', 'family']);
  assert.equal(chips[0].count, 2);
});

test('filterAndSortContacts handles 164+ contacts, search by digits, chip filter, and SOS-first ordering', () => {
  const many: WorkerContact[] = Array.from({ length: 164 }, (_, i) =>
    makeContact({
      id: `c_${i}`,
      fullName: `কর্মী ${i + 1}`,
      phone: `017${String(10000000 + i).slice(0, 8)}`,
      category: i % 3 === 0 ? 'supervisor' : i % 3 === 1 ? 'other' : 'coworker',
      isEmergency: i === 50,
    })
  );

  const sosSorted = filterAndSortContacts({
    contacts: many,
    searchQuery: '',
    selectedChip: 'all',
    sosContactId: 'c_120',
  });
  assert.equal(sosSorted.length, 164);
  assert.equal(sosSorted[0].id, 'c_120');

  const digitFiltered = filterAndSortContacts({
    contacts: many,
    searchQuery: '0171000012',
    selectedChip: 'all',
  });
  assert.ok(digitFiltered.some((c) => c.id === 'c_120'));
  assert.ok(digitFiltered.length >= 1 && digitFiltered.length <= 15);

  const emFiltered = filterAndSortContacts({
    contacts: many,
    searchQuery: '',
    selectedChip: 'emergency',
  });
  assert.deepEqual(emFiltered.map((c) => c.id), ['c_50']);
});

test('computeVirtualWindow smoothly windows 164 rows with bounded DOM count', () => {
  const win = computeVirtualWindow({
    totalCount: 164,
    scrollTop: 1280,
    viewportHeight: 500,
    rowHeight: 64,
    overscan: 4,
  });
  assert.equal(win.totalHeight, 164 * 64);
  assert.equal(win.startIndex, 16); // 20 - 4
  assert.equal(win.endIndex, 32); // 20 + 8 + 4
  assert.equal(win.offsetTop, 16 * 64);
  assert.equal(win.visibleCount, 16);

  const empty = computeVirtualWindow({ totalCount: 0, scrollTop: 0, viewportHeight: 500, rowHeight: 64 });
  assert.equal(empty.visibleCount, 0);
  assert.equal(empty.totalHeight, 0);
});

test('resolveCompactEmergencyNumbers hides placeholder admin numbers and includes verified real numbers', () => {
  const items = resolveCompactEmergencyNumbers({
    adminSupportPhone: '+880 1700-000000 (হেল্পলাইন: ১৬৩৫৭ সরকারি শ্রম কল সেন্টার)',
    profileEmergencyContact: '01700000000',
  });
  assert.ok(items.some((i) => i.numberDisplay === '999'));
  assert.ok(items.some((i) => i.numberDisplay === '16357'));
  assert.equal(items.some((i) => i.numberDisplay.includes('1700')), false);

  const withReal = resolveCompactEmergencyNumbers({
    adminSupportPhone: '01712345678',
  });
  assert.ok(withReal.some((i) => i.source === 'admin' && i.numberDisplay === '01712345678'));
});

test('resolveSosContact and resolveSupervisorQuickCall never return fake numbers', () => {
  const contacts = [
    makeContact({ id: 'sup1', fullName: 'করিম স্যার', phone: '01912345678', category: 'supervisor' }),
    makeContact({ id: 'fake', fullName: 'Placeholder', phone: '01700000000', category: 'emergency' }),
  ];
  assert.equal(resolveSosContact(contacts, null), null);
  assert.equal(resolveSosContact(contacts, 'deleted_id'), null);
  assert.equal(resolveSosContact(contacts, 'fake'), null);
  assert.equal(resolveSosContact(contacts, 'sup1')?.id, 'sup1');

  assert.equal(resolveSupervisorQuickCall([]), null);
  assert.equal(resolveSupervisorQuickCall(contacts)?.id, 'sup1');
});

test('getCanonicalFactorySalarySummary never produces false-zero beside fake 12500', () => {
  const zero = getCanonicalFactorySalarySummary({
    grossSalary: 0,
    basicSalary: 0,
    attendanceBonus: 600,
    attendanceBonusAmount: 600,
    hasAttendanceBonus: true,
  });
  assert.equal(zero.hasSalarySet, false);
  assert.equal(zero.grossSalary, 0);
  assert.equal(zero.basicSalary, 0);
  assert.equal(zero.attendanceBonus, 600);

  const real = getCanonicalFactorySalarySummary({
    grossSalary: 12500,
    attendanceBonus: 500,
    attendanceBonusAmount: 750,
    hasAttendanceBonus: true,
  });
  assert.equal(real.hasSalarySet, true);
  assert.equal(real.grossSalary, 12500);
  assert.equal(real.attendanceBonus, 750);
  assert.equal(real.totalWithBonus, 13250);
  assert.equal(
    getCanonicalAttendanceBonus({ hasAttendanceBonus: false, attendanceBonus: 600, attendanceBonusAmount: 600 }),
    0
  );
});

test('buildFactoryHolidaysForMonth includes Fridays, real govt holidays, and user-added factory holidays', () => {
  const rows = buildFactoryHolidaysForMonth({
    month: '2026-12',
    userHolidays: [
      { id: 'u1', date: '2026-12-28', title: 'কারখানা বার্ষিক রক্ষণাবেক্ষণ' },
      { id: 'other', date: '2027-01-05', title: 'অন্য মাস' },
    ],
  });
  const fridays = rows.filter((r) => r.kind === 'friday');
  const govt = rows.filter((r) => r.kind === 'govt');
  const factory = rows.filter((r) => r.kind === 'factory');

  assert.equal(fridays.length, 4); // Dec 2026 has 4 Fridays: 4, 11, 18, 25
  assert.ok(govt.some((g) => g.date === '2026-12-16' || g.date === '2026-12-25'));
  assert.deepEqual(factory.map((f) => f.id), ['u1']);
});

test('getContactAvatarInitial safely returns first character for Bangla and English names', () => {
  assert.equal(getContactAvatarInitial('রহিম'), 'র');
  assert.equal(getContactAvatarInitial('karim'), 'K');
  assert.equal(getContactAvatarInitial('   '), '?');
});
