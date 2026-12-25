import assert from 'node:assert/strict';
import test from 'node:test';
import type { AlarmItem, ReminderItem } from '../types';
import {
  computeDutyCountdown,
  computeNextAlarmFire,
  encodeReminderWithRepeat,
  formatBanglaTime12h,
  formatRepeatDaysSummary,
  getDefaultUpcomingReminderDate,
  getSalaryDayReminderSuggestion,
  groupRemindersForV2,
  isAlarmTrulyActive,
  parseReminderWithRepeat,
  sortAlarmsByNextFire,
} from './alarmReminderV2';

const SAMPLE_NOW = {
  dateISO: '2026-12-21', // Monday
  time24: '07:30',
};

test('formatBanglaTime12h outputs pure Bangla periods without AM/PM leak', () => {
  assert.equal(formatBanglaTime12h('04:30', 'bn'), 'ভোর ৪:৩০');
  assert.equal(formatBanglaTime12h('06:00', 'bn'), 'সকাল ৬:০০');
  assert.equal(formatBanglaTime12h('12:00', 'bn'), 'দুপুর ১২:০০');
  assert.equal(formatBanglaTime12h('17:15', 'bn'), 'বিকাল ৫:১৫');
  assert.equal(formatBanglaTime12h('19:00', 'bn'), 'সন্ধ্যা ৭:০০');
  assert.equal(formatBanglaTime12h('21:45', 'bn'), 'রাত ৯:৪৫');
  assert.equal(formatBanglaTime12h('00:10', 'bn'), 'রাত ১২:১০');

  // Verify no English AM/PM leaks in BN mode
  for (const t of ['00:00', '05:59', '08:00', '12:30', '16:00', '20:00', '23:59']) {
    const out = formatBanglaTime12h(t, 'bn');
    assert.ok(!/AM|PM/i.test(out), `Unexpected AM/PM in ${out}`);
  }

  // EN mode uses 12h AM/PM
  assert.equal(formatBanglaTime12h('06:00', 'en'), '6:00 AM');
  assert.equal(formatBanglaTime12h('12:00', 'en'), '12:00 PM');
  assert.equal(formatBanglaTime12h('20:30', 'en'), '8:30 PM');
});

test('isAlarmTrulyActive returns true only when enabled, valid time, and repeat days exist', () => {
  assert.equal(
    isAlarmTrulyActive({ isEnabled: false, time: '06:00', repeatDays: [0, 1] }),
    false
  );
  assert.equal(
    isAlarmTrulyActive({ isEnabled: true, time: '06:00', repeatDays: [] }),
    false
  );
  assert.equal(
    isAlarmTrulyActive({ isEnabled: true, time: 'bad', repeatDays: [1] }),
    false
  );
  assert.equal(
    isAlarmTrulyActive({ isEnabled: true, time: '06:00', repeatDays: [5] }),
    true
  );
});

test('computeNextAlarmFire computes real next fire with Friday selectable and sorts soonest first', () => {
  const alarms: AlarmItem[] = [
    {
      id: 'off',
      time: '05:00',
      label: 'Off alarm',
      isEnabled: false,
      repeatDays: [0, 1, 2, 3, 4, 5, 6],
      toneId: 'custom_device',
    },
    {
      id: 'friday-only',
      time: '09:00',
      label: 'Friday shift',
      isEnabled: true,
      repeatDays: [5], // Friday = 5
      toneId: 'custom_device',
    },
    {
      id: 'today-soon',
      time: '08:00',
      label: 'Duty start',
      isEnabled: true,
      repeatDays: [1], // Monday = 1
      toneId: 'custom_device',
    },
    {
      id: 'no-days',
      time: '07:45',
      label: 'Empty repeat',
      isEnabled: true,
      repeatDays: [],
      toneId: 'custom_device',
    },
  ];

  const sorted = sortAlarmsByNextFire(alarms, SAMPLE_NOW, 'bn');
  assert.deepEqual(
    sorted.map((s) => s.alarm.id),
    ['today-soon', 'friday-only', 'no-days', 'off']
  );

  const soonFire = computeNextAlarmFire(alarms[2], SAMPLE_NOW, 'bn');
  assert.equal(soonFire.isActive, true);
  assert.equal(soonFire.nextDateISO, '2026-12-21');
  assert.equal(soonFire.minutesUntil, 30);
  assert.match(soonFire.nextFireText, /আজ সকাল ৮:০০/);
  assert.match(soonFire.nextFireText, /সোমবার/);

  const fridayFire = computeNextAlarmFire(alarms[1], SAMPLE_NOW, 'bn');
  assert.equal(fridayFire.isActive, true);
  assert.equal(fridayFire.nextDateISO, '2026-12-25');
  assert.match(fridayFire.nextFireText, /শুক্রবার/);

  const disabledFire = computeNextAlarmFire(alarms[0], SAMPLE_NOW, 'bn');
  assert.equal(disabledFire.isActive, false);
  assert.equal(disabledFire.nextFireText, 'বন্ধ আছে');
});

test('formatRepeatDaysSummary respects Sat–Fri ordering and Friday label', () => {
  assert.equal(formatRepeatDaysSummary([], 'bn'), 'দিন নির্বাচন করা নেই');
  assert.equal(formatRepeatDaysSummary([0, 1, 2, 3, 4, 5, 6], 'bn'), 'প্রতিদিন');
  assert.equal(formatRepeatDaysSummary([6, 0, 1, 2, 3, 4], 'bn'), 'শনি–বৃহঃ (শুক্রবার বাদে)');
  assert.equal(formatRepeatDaysSummary([5, 6], 'bn'), 'শনি, শুক্র');
});

test('computeDutyCountdown never invents shift times when unset or setup incomplete', () => {
  const incomplete = computeDutyCountdown({
    profile: { shiftPattern: 'day', dayShiftStartTime: '08:00' },
    nowBst: SAMPLE_NOW,
    isProfileSetupIncomplete: true,
    lang: 'bn',
  });
  assert.equal(incomplete.hasSavedShift, false);

  const unset = computeDutyCountdown({
    profile: { shiftPattern: 'day', dayShiftStartTime: '' },
    nowBst: SAMPLE_NOW,
    isProfileSetupIncomplete: false,
    lang: 'bn',
  });
  assert.equal(unset.hasSavedShift, false);

  const validDay = computeDutyCountdown({
    profile: { shiftPattern: 'day', dayShiftStartTime: '08:00' },
    nowBst: SAMPLE_NOW,
    isProfileSetupIncomplete: false,
    lang: 'bn',
  });
  assert.equal(validDay.hasSavedShift, true);
  assert.equal(validDay.isToday, true);
  assert.equal(validDay.minutesUntil, 30);
  assert.equal(validDay.startTimeFormatted, 'সকাল ৮:০০');
  assert.equal(validDay.countdownText, '৩০ মিনিট পর');

  const validPassed = computeDutyCountdown({
    profile: { shiftPattern: 'day', dayShiftStartTime: '07:00' },
    nowBst: SAMPLE_NOW,
    isProfileSetupIncomplete: false,
    lang: 'bn',
  });
  assert.equal(validPassed.hasSavedShift, true);
  assert.equal(validPassed.isToday, false);
  assert.equal(validPassed.nextDateISO, '2026-12-22');
});

test('getDefaultUpcomingReminderDate always returns today or tomorrow, never past', () => {
  assert.equal(getDefaultUpcomingReminderDate('2026-12-21', undefined, '09:00'), '2026-12-21');
  assert.equal(getDefaultUpcomingReminderDate('2026-12-21', undefined, '21:00'), '2026-12-22');
  assert.equal(getDefaultUpcomingReminderDate('2026-12-21', '18:00', '09:00'), '2026-12-21');
  assert.equal(getDefaultUpcomingReminderDate('2026-12-21', '08:00', '09:00'), '2026-12-22');
});

test('encodeReminderWithRepeat and parseReminderWithRepeat round-trip repeat and doc expiry cleanly', () => {
  const encoded = encodeReminderWithRepeat({
    category: 'other',
    eventTime: '10:30',
    userNotes: 'এনআইডি কার্ড নবায়ন',
    repeat: 'yearly',
    isDocExpiry: true,
  });
  const parsed = parseReminderWithRepeat({
    category: 'other',
    dueDate: '2027-01-15',
    notes: encoded,
  });
  assert.equal(parsed.hasTime, true);
  assert.equal(parsed.eventTime, '10:30');
  assert.equal(parsed.repeat, 'yearly');
  assert.equal(parsed.isDocExpiry, true);
  assert.equal(parsed.cleanNotes, 'এনআইডি কার্ড নবায়ন');
});

test('groupRemindersForV2 preserves overdue reminders without deleting them', () => {
  const items: ReminderItem[] = [
    { id: '1', userId: 'u', title: 'Overdue bill', category: 'bill_payment', dueDate: '2026-12-19', isCompleted: false, notes: '' },
    { id: '2', userId: 'u', title: 'Today task', category: 'other', dueDate: '2026-12-21', isCompleted: false, notes: '' },
    { id: '3', userId: 'u', title: 'Future rent', category: 'bill_payment', dueDate: '2026-12-30', isCompleted: false, notes: '' },
    { id: '4', userId: 'u', title: 'Done item', category: 'other', dueDate: '2026-12-18', isCompleted: true, notes: '' },
  ];

  const grouped = groupRemindersForV2(items, '2026-12-21');
  assert.deepEqual(grouped.overdue.map((i) => i.id), ['1']);
  assert.deepEqual(grouped.today.map((i) => i.id), ['2']);
  assert.deepEqual(grouped.upcoming.map((i) => i.id), ['3']);
  assert.deepEqual(grouped.completed.map((i) => i.id), ['4']);
  assert.equal(grouped.totalIncomplete, 3);
});

test('getSalaryDayReminderSuggestion hides when setup incomplete or pay day unset', () => {
  assert.equal(
    getSalaryDayReminderSuggestion({
      profile: { expectedPayDay: 7 },
      todayISO: '2026-12-21',
      isProfileSetupIncomplete: true,
      reminders: [],
    }),
    null
  );
  assert.equal(
    getSalaryDayReminderSuggestion({
      profile: { expectedPayDay: 0 },
      todayISO: '2026-12-21',
      isProfileSetupIncomplete: false,
      reminders: [],
    }),
    null
  );
  const suggestion = getSalaryDayReminderSuggestion({
    profile: { expectedPayDay: 7 },
    todayISO: '2026-12-21',
    isProfileSetupIncomplete: false,
    reminders: [],
  });
  assert.ok(suggestion);
  assert.equal(suggestion.nextPayDateISO, '2027-01-07');
  assert.equal(suggestion.alreadyAdded, false);
});
