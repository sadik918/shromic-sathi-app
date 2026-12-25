import type { AlarmItem, Language, ReminderCategory, ReminderItem, WorkerProfile } from '../types';
import {
  encodeCalendarReminderNotes,
  parseCalendarReminderMeta,
  type CalendarReminderMeta,
  type ParsedCalendarReminder,
} from './calendarReminders';
import { resolveWorkerShiftForDate, shiftDateISO, toBengaliDigits } from './calculations';
import { computeSalaryDayCountdown } from './homeDashboardV2';
import { formatDateWithWeekday, getWeekdayName } from './i18n';
import type { AccurateBstTimeInfo } from './networkTime';
import { stripXonaSourceMarker } from './xonaSourceTag';

export type AlarmReminderSubTab = 'alarm' | 'reminders';

export type ReminderRepeatOption = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface AlarmWeekdayMeta {
  day: number; // 0 = Sun ... 6 = Sat
  shortBn: string;
  shortEn: string;
  fullBn: string;
  fullEn: string;
  isFriday: boolean;
}

export const ALARM_WEEKDAYS: ReadonlyArray<AlarmWeekdayMeta> = [
  { day: 6, shortBn: 'শনি', shortEn: 'Sat', fullBn: 'শনিবার', fullEn: 'Saturday', isFriday: false },
  { day: 0, shortBn: 'রবি', shortEn: 'Sun', fullBn: 'রবিবার', fullEn: 'Sunday', isFriday: false },
  { day: 1, shortBn: 'সোম', shortEn: 'Mon', fullBn: 'সোমবার', fullEn: 'Monday', isFriday: false },
  { day: 2, shortBn: 'মঙ্গল', shortEn: 'Tue', fullBn: 'মঙ্গলবার', fullEn: 'Tuesday', isFriday: false },
  { day: 3, shortBn: 'বুধ', shortEn: 'Wed', fullBn: 'বুধবার', fullEn: 'Wednesday', isFriday: false },
  { day: 4, shortBn: 'বৃহঃ', shortEn: 'Thu', fullBn: 'বৃহস্পতিবার', fullEn: 'Thursday', isFriday: false },
  { day: 5, shortBn: 'শুক্র', shortEn: 'Fri', fullBn: 'শুক্রবার', fullEn: 'Friday', isFriday: true },
];

export const REMINDER_REPEAT_OPTIONS: ReadonlyArray<{
  id: ReminderRepeatOption;
  labelBn: string;
  labelEn: string;
}> = [
  { id: 'none', labelBn: 'একবারই', labelEn: 'Once' },
  { id: 'daily', labelBn: 'প্রতিদিন', labelEn: 'Daily' },
  { id: 'weekly', labelBn: 'সাপ্তাহিক', labelEn: 'Weekly' },
  { id: 'monthly', labelBn: 'মাসিক', labelEn: 'Monthly' },
  { id: 'yearly', labelBn: 'বার্ষিক', labelEn: 'Yearly' },
];

const TIME_24_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REPEAT_TAG_RE = /\s*\[REP:(daily|weekly|monthly|yearly)\]\s*/g;
const DOC_EXPIRY_TAG_RE = /\s*\[DOC_EXP\]\s*/g;

export function isValidTime24(value: string | undefined | null): value is string {
  return Boolean(value && TIME_24_RE.test(value.trim()));
}

function getBanglaDayPeriod(hour24: number): string {
  if (hour24 >= 4 && hour24 < 6) return 'ভোর';
  if (hour24 >= 6 && hour24 < 12) return 'সকাল';
  if (hour24 >= 12 && hour24 < 15) return 'দুপুর';
  if (hour24 >= 15 && hour24 < 18) return 'বিকাল';
  if (hour24 >= 18 && hour24 < 20) return 'সন্ধ্যা';
  return 'রাত';
}

export function formatBanglaClockParts(
  time24: string,
  lang: Language = 'bn'
): { period: string; digits: string; full: string } {
  const raw = (time24 || '').trim();
  const match = raw.match(TIME_24_RE);
  if (!match) {
    return { period: '', digits: raw || '--:--', full: raw || '--:--' };
  }
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const mm = String(minute).padStart(2, '0');

  if (lang === 'en') {
    const period = hour24 >= 12 ? 'PM' : 'AM';
    const digits = `${h12}:${mm}`;
    return { period, digits, full: `${digits} ${period}` };
  }

  const period = getBanglaDayPeriod(hour24);
  const digits = `${toBengaliDigits(h12)}:${toBengaliDigits(mm)}`;
  return { period, digits, full: `${period} ${digits}` };
}

/**
 * Formats HH:mm in natural Bangla 12-hour format with zero AM/PM English leak:
 * e.g. '06:00' -> 'সকাল ৬:০০', '17:30' -> 'বিকাল ৫:৩০', '20:00' -> 'রাত ৮:০০'.
 */
export function formatBanglaTime12h(time24: string, lang: Language = 'bn'): string {
  return formatBanglaClockParts(time24, lang).full;
}

export function formatDurationLabel(totalMinutes: number, lang: Language = 'bn'): string {
  const safeMins = Math.max(0, Math.round(totalMinutes));
  const days = Math.floor(safeMins / (24 * 60));
  const remAfterDays = safeMins % (24 * 60);
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;

  const parts: string[] = [];
  if (lang === 'bn') {
    if (days > 0) parts.push(`${toBengaliDigits(days)} দিন`);
    if (hours > 0) parts.push(`${toBengaliDigits(hours)} ঘণ্টা`);
    if (mins > 0 || parts.length === 0) parts.push(`${toBengaliDigits(mins)} মিনিট`);
    return `${parts.join(' ')} পর`;
  }
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return `in ${parts.join(' ')}`;
}

export function formatRepeatDaysSummary(repeatDays: number[], lang: Language = 'bn'): string {
  const validDays = Array.from(
    new Set((Array.isArray(repeatDays) ? repeatDays : []).filter((d) => d >= 0 && d <= 6))
  );
  if (validDays.length === 0) {
    return lang === 'bn' ? 'দিন নির্বাচন করা নেই' : 'No days selected';
  }
  if (validDays.length === 7) {
    return lang === 'bn' ? 'প্রতিদিন' : 'Every day';
  }
  const hasFriday = validDays.includes(5);
  if (validDays.length === 6 && !hasFriday) {
    return lang === 'bn' ? 'শনি–বৃহঃ (শুক্রবার বাদে)' : 'Sat–Thu (excl. Fri)';
  }
  const ordered = ALARM_WEEKDAYS.filter((w) => validDays.includes(w.day));
  return ordered.map((w) => (lang === 'bn' ? w.shortBn : w.shortEn)).join(', ');
}

export function isAlarmTrulyActive(alarm: Pick<AlarmItem, 'isEnabled' | 'time' | 'repeatDays'>): boolean {
  if (!alarm || !alarm.isEnabled) return false;
  if (!isValidTime24(alarm.time)) return false;
  if (!Array.isArray(alarm.repeatDays)) return false;
  return alarm.repeatDays.some((d) => d >= 0 && d <= 6);
}

export interface NextAlarmFireInfo {
  isActive: boolean;
  hasDays: boolean;
  nextDateISO: string;
  nextTime24: string;
  weekdayName: string;
  minutesUntil: number | null;
  nextFireText: string;
  countdownText: string;
}

function toUtcMinutesFromDateAndTime(dateISO: string, time24: string): number | null {
  if (!ISO_DATE_RE.test(dateISO) || !isValidTime24(time24)) return null;
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = time24.split(':').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d, hh, mm, 0, 0) / 60_000);
}

function getDayOfWeekUtc(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function computeNextAlarmFire(
  alarm: Pick<AlarmItem, 'isEnabled' | 'time' | 'repeatDays'>,
  nowBst: Pick<AccurateBstTimeInfo, 'dateISO' | 'time24'>,
  lang: Language = 'bn'
): NextAlarmFireInfo {
  const validDays = Array.from(
    new Set((Array.isArray(alarm.repeatDays) ? alarm.repeatDays : []).filter((d) => d >= 0 && d <= 6))
  );

  if (!alarm.isEnabled) {
    return {
      isActive: false,
      hasDays: validDays.length > 0,
      nextDateISO: '',
      nextTime24: alarm.time,
      weekdayName: '',
      minutesUntil: null,
      nextFireText: lang === 'bn' ? 'বন্ধ আছে' : 'Turned off',
      countdownText: '',
    };
  }

  if (validDays.length === 0 || !isValidTime24(alarm.time)) {
    return {
      isActive: false,
      hasDays: false,
      nextDateISO: '',
      nextTime24: alarm.time,
      weekdayName: '',
      minutesUntil: null,
      nextFireText: lang === 'bn' ? 'দিন নির্বাচন করা নেই' : 'No repeat days selected',
      countdownText: '',
    };
  }

  const nowMins = toUtcMinutesFromDateAndTime(nowBst.dateISO, nowBst.time24);
  if (nowMins === null) {
    return {
      isActive: false,
      hasDays: true,
      nextDateISO: '',
      nextTime24: alarm.time,
      weekdayName: '',
      minutesUntil: null,
      nextFireText: lang === 'bn' ? 'সময় নির্ধারণ করা যায়নি' : 'Could not calculate next time',
      countdownText: '',
    };
  }

  for (let offset = 0; offset <= 7; offset += 1) {
    const candidateDate = shiftDateISO(nowBst.dateISO, offset);
    const dow = getDayOfWeekUtc(candidateDate);
    if (!validDays.includes(dow)) continue;
    const candidateMins = toUtcMinutesFromDateAndTime(candidateDate, alarm.time);
    if (candidateMins === null || candidateMins <= nowMins) continue;

    const diffMins = candidateMins - nowMins;
    const weekdayName = getWeekdayName(candidateDate, lang);
    const formattedTime = formatBanglaTime12h(alarm.time, lang);
    const dayPrefix =
      offset === 0
        ? lang === 'bn'
          ? 'আজ'
          : 'Today'
        : offset === 1
        ? lang === 'bn'
          ? 'আগামীকাল'
          : 'Tomorrow'
        : weekdayName;

    const nextFireText =
      offset === 0 || offset === 1
        ? `${dayPrefix} ${formattedTime} (${weekdayName})`
        : `${dayPrefix} ${formattedTime}`;

    return {
      isActive: true,
      hasDays: true,
      nextDateISO: candidateDate,
      nextTime24: alarm.time,
      weekdayName,
      minutesUntil: diffMins,
      nextFireText,
      countdownText: formatDurationLabel(diffMins, lang),
    };
  }

  return {
    isActive: false,
    hasDays: false,
    nextDateISO: '',
    nextTime24: alarm.time,
    weekdayName: '',
    minutesUntil: null,
    nextFireText: lang === 'bn' ? 'দিন নির্বাচন করা নেই' : 'No repeat days selected',
    countdownText: '',
  };
}

export interface SortedAlarmEntry {
  alarm: AlarmItem;
  nextFire: NextAlarmFireInfo;
}

export function sortAlarmsByNextFire(
  alarms: AlarmItem[],
  nowBst: Pick<AccurateBstTimeInfo, 'dateISO' | 'time24'>,
  lang: Language = 'bn'
): SortedAlarmEntry[] {
  return alarms
    .map((alarm) => ({ alarm, nextFire: computeNextAlarmFire(alarm, nowBst, lang) }))
    .sort((a, b) => {
      const aActive = a.nextFire.isActive && a.nextFire.minutesUntil !== null;
      const bActive = b.nextFire.isActive && b.nextFire.minutesUntil !== null;
      if (aActive && bActive) {
        return (a.nextFire.minutesUntil as number) - (b.nextFire.minutesUntil as number);
      }
      if (aActive !== bActive) return aActive ? -1 : 1;

      if (a.alarm.isEnabled !== b.alarm.isEnabled) {
        return a.alarm.isEnabled ? -1 : 1;
      }
      return (a.alarm.time || '99:99').localeCompare(b.alarm.time || '99:99');
    });
}

export interface DutyCountdownInfo {
  hasSavedShift: boolean;
  shiftType: 'day' | 'night' | 'general';
  shiftLabel: string;
  startTime24: string;
  startTimeFormatted: string;
  nextDateISO: string;
  nextDateLabel: string;
  isToday: boolean;
  minutesUntil: number;
  countdownText: string;
}

/**
 * Computes duty countdown strictly from the worker's saved factory/shift time.
 * Never invents a shift time when profile setup is incomplete or no valid shift time is saved.
 */
export function computeDutyCountdown(params: {
  profile: Partial<WorkerProfile>;
  nowBst: Pick<AccurateBstTimeInfo, 'dateISO' | 'time24'>;
  isProfileSetupIncomplete?: boolean;
  lang?: Language;
}): DutyCountdownInfo {
  const { profile, nowBst, isProfileSetupIncomplete = false, lang = 'bn' } = params;
  const empty: DutyCountdownInfo = {
    hasSavedShift: false,
    shiftType: 'day',
    shiftLabel: '',
    startTime24: '',
    startTimeFormatted: '',
    nextDateISO: '',
    nextDateLabel: '',
    isToday: false,
    minutesUntil: 0,
    countdownText: '',
  };

  if (isProfileSetupIncomplete || !ISO_DATE_RE.test(nowBst.dateISO) || !isValidTime24(nowBst.time24)) {
    return empty;
  }

  const pattern = profile.shiftPattern || 'day';
  const hasDayTime = isValidTime24(profile.dayShiftStartTime);
  const hasNightTime = isValidTime24(profile.nightShiftStartTime);

  if (pattern === 'night' && !hasNightTime) return empty;
  if ((pattern === 'day' || pattern === 'general') && !hasDayTime) return empty;
  if (pattern === 'weekly_rotation' && !hasDayTime && !hasNightTime) return empty;

  const nowMins = toUtcMinutesFromDateAndTime(nowBst.dateISO, nowBst.time24);
  if (nowMins === null) return empty;

  for (let offset = 0; offset <= 2; offset += 1) {
    const candidateDate = shiftDateISO(nowBst.dateISO, offset);
    const shiftInfo = resolveWorkerShiftForDate(profile, candidateDate, 0);
    const startTime24 =
      shiftInfo.activeShift === 'general' && hasDayTime
        ? profile.dayShiftStartTime!.trim()
        : shiftInfo.activeShift === 'night' && hasNightTime
        ? profile.nightShiftStartTime!.trim()
        : shiftInfo.activeShift === 'day' && hasDayTime
        ? profile.dayShiftStartTime!.trim()
        : '';

    if (!isValidTime24(startTime24)) continue;

    // Weekly holiday check: Friday is holiday by default, still note it cleanly if next shift lands there
    const candidateMins = toUtcMinutesFromDateAndTime(candidateDate, startTime24);
    if (candidateMins === null || candidateMins <= nowMins) continue;

    const diffMins = candidateMins - nowMins;
    const isToday = offset === 0;
    const shiftLabel =
      shiftInfo.activeShift === 'night'
        ? lang === 'bn'
          ? 'নাইট শিফট'
          : 'Night Shift'
        : shiftInfo.activeShift === 'general'
        ? lang === 'bn'
          ? 'জেনারেল শিফট'
          : 'General Shift'
        : lang === 'bn'
        ? 'ডে শিফট'
        : 'Day Shift';

    const weekday = getWeekdayName(candidateDate, lang);
    const dayPrefix = isToday
      ? lang === 'bn'
        ? 'আজ'
        : 'Today'
      : offset === 1
      ? lang === 'bn'
        ? 'আগামীকাল'
        : 'Tomorrow'
      : formatDateWithWeekday(candidateDate, lang);

    return {
      hasSavedShift: true,
      shiftType: shiftInfo.activeShift,
      shiftLabel,
      startTime24,
      startTimeFormatted: formatBanglaTime12h(startTime24, lang),
      nextDateISO: candidateDate,
      nextDateLabel:
        offset <= 1 ? `${dayPrefix} (${weekday})` : dayPrefix,
      isToday,
      minutesUntil: diffMins,
      countdownText: formatDurationLabel(diffMins, lang),
    };
  }

  return empty;
}

/**
 * Returns a sensible upcoming date (today or tomorrow) for a new reminder — never a past date.
 */
export function getDefaultUpcomingReminderDate(
  todayISO: string,
  time24?: string,
  nowTime24?: string
): string {
  const safeToday = ISO_DATE_RE.test(todayISO) ? todayISO : new Date().toISOString().slice(0, 10);
  if (isValidTime24(time24) && isValidTime24(nowTime24) && time24 <= nowTime24) {
    return shiftDateISO(safeToday, 1);
  }
  if (!time24 && isValidTime24(nowTime24) && nowTime24 >= '20:00') {
    return shiftDateISO(safeToday, 1);
  }
  return safeToday;
}

export interface ParsedReminderV2 extends ParsedCalendarReminder {
  repeat: ReminderRepeatOption;
  isDocExpiry: boolean;
}

export function encodeReminderWithRepeat(params: {
  category: ReminderCategory;
  eventTime: string;
  userNotes: string;
  repeat: ReminderRepeatOption;
  isDocExpiry?: boolean;
  alarmEnabled?: boolean;
}): string {
  const {
    category,
    eventTime,
    userNotes,
    repeat,
    isDocExpiry = false,
    alarmEnabled = false,
  } = params;

  const cleanUser = (userNotes || '')
    .replace(REPEAT_TAG_RE, ' ')
    .replace(DOC_EXPIRY_TAG_RE, ' ')
    .trim();

  const suffixParts: string[] = [];
  if (isDocExpiry) suffixParts.push('[DOC_EXP]');
  if (repeat !== 'none') suffixParts.push(`[REP:${repeat}]`);
  const suffix = suffixParts.join(' ');

  const meta: Omit<CalendarReminderMeta, 'cleanNotes'> = {
    eventKind: category,
    eventTime: isValidTime24(eventTime) ? eventTime.trim() : '',
    hasTime: isValidTime24(eventTime),
    offsetType: 'on_time',
    offsetValue: 0,
    alarmEnabled,
    reminderEnabled: false,
    reminderHoursBefore: 0,
    toneId: 'gentle_chime',
  };

  // Reserve room for suffix so encoded prefix + tags never truncate off the repeat/doc tags
  const maxNoteBody = Math.max(0, 190 - suffix.length);
  const trimmedBody = cleanUser.slice(0, maxNoteBody);
  const noteWithTags = [trimmedBody, suffix].filter(Boolean).join(' ');
  return encodeCalendarReminderNotes(meta, noteWithTags);
}

export function parseReminderWithRepeat(
  reminder: Pick<ReminderItem, 'category' | 'dueDate' | 'notes'>
): ParsedReminderV2 {
  const parsed = parseCalendarReminderMeta(reminder);
  const raw = parsed.cleanNotes || '';
  const repeatMatch = raw.match(/\[REP:(daily|weekly|monthly|yearly)\]/);
  const repeat: ReminderRepeatOption = repeatMatch
    ? (repeatMatch[1] as ReminderRepeatOption)
    : 'none';
  const isDocExpiry = /\[DOC_EXP\]/.test(raw);
  const cleanNotes = stripXonaSourceMarker(
    raw.replace(REPEAT_TAG_RE, ' ').replace(DOC_EXPIRY_TAG_RE, ' ')
  );

  return {
    ...parsed,
    cleanNotes,
    repeat,
    isDocExpiry,
  };
}

export interface GroupedRemindersV2 {
  overdue: ReminderItem[];
  today: ReminderItem[];
  upcoming: ReminderItem[];
  completed: ReminderItem[];
  totalIncomplete: number;
}

function compareByTimeAndTitle(a: ReminderItem, b: ReminderItem): number {
  const pa = parseReminderWithRepeat(a);
  const pb = parseReminderWithRepeat(b);
  const ta = pa.hasTime ? pa.eventTime : '99:99';
  const tb = pb.hasTime ? pb.eventTime : '99:99';
  if (ta !== tb) return ta.localeCompare(tb);
  return (a.title || '').localeCompare(b.title || '');
}

/**
 * Groups reminders honestly into Overdue, Today, Upcoming, and Completed.
 * Never silently deletes overdue items.
 */
export function groupRemindersForV2(reminders: ReminderItem[], todayISO: string): GroupedRemindersV2 {
  const overdue: ReminderItem[] = [];
  const today: ReminderItem[] = [];
  const upcoming: ReminderItem[] = [];
  const completed: ReminderItem[] = [];

  for (const item of reminders) {
    if (item.isCompleted) {
      completed.push(item);
      continue;
    }
    const due = (item.dueDate || '').slice(0, 10);
    if (!ISO_DATE_RE.test(due) || due > todayISO) {
      upcoming.push(item);
    } else if (due < todayISO) {
      overdue.push(item);
    } else {
      today.push(item);
    }
  }

  overdue.sort((a, b) => {
    const cmp = (a.dueDate || '').localeCompare(b.dueDate || '');
    return cmp !== 0 ? cmp : compareByTimeAndTitle(a, b);
  });
  today.sort(compareByTimeAndTitle);
  upcoming.sort((a, b) => {
    const cmp = (a.dueDate || '').localeCompare(b.dueDate || '');
    return cmp !== 0 ? cmp : compareByTimeAndTitle(a, b);
  });
  completed.sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));

  return {
    overdue,
    today,
    upcoming,
    completed,
    totalIncomplete: overdue.length + today.length + upcoming.length,
  };
}

export interface SalaryDayReminderSuggestion {
  expectedPayDay: number;
  nextPayDateISO: string;
  daysRemaining: number;
  isPayDayToday: boolean;
  alreadyAdded: boolean;
}

/**
 * Offers a salary-day reminder suggestion strictly from the user's real saved expectedPayDay.
 * Returns null if setup is incomplete or no pay day is saved.
 */
export function getSalaryDayReminderSuggestion(params: {
  profile: Partial<WorkerProfile>;
  todayISO: string;
  isProfileSetupIncomplete?: boolean;
  reminders: ReminderItem[];
}): SalaryDayReminderSuggestion | null {
  const { profile, todayISO, isProfileSetupIncomplete = false, reminders } = params;
  const countdown = computeSalaryDayCountdown({
    expectedPayDay: profile.expectedPayDay,
    todayISO,
    isProfileSetupIncomplete,
  });
  if (!countdown.hasSavedPayDay || !countdown.nextPayDateISO) {
    return null;
  }

  const alreadyAdded = reminders.some(
    (r) => !r.isCompleted && r.category === 'salary_date' && r.dueDate === countdown.nextPayDateISO
  );

  return {
    expectedPayDay: countdown.expectedPayDay,
    nextPayDateISO: countdown.nextPayDateISO,
    daysRemaining: countdown.daysRemaining,
    isPayDayToday: countdown.isPayDayToday,
    alreadyAdded,
  };
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'granted' || perm === 'denied' || perm === 'default') {
    return perm;
  }
  return 'unsupported';
}
