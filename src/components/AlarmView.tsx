import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { AlarmItem, Language, ReminderCategory, ReminderItem } from '../types';
import { useData } from '../context/DataContext';
import {
  getCustomToneFromStorage,
  LATEST_CUSTOM_TONE_KEY,
  playAlarmTone,
  saveCustomToneToStorage,
  stopAlarmSound,
} from '../utils/alarmAudio';
import {
  requestAlarmNotificationPermission,
  startBackgroundAlarmGuard,
  syncAlarmsWithServiceWorker,
} from '../utils/alarmKeepAlive';
import {
  ALARM_WEEKDAYS,
  computeDutyCountdown,
  encodeReminderWithRepeat,
  formatBanglaClockParts,
  formatBanglaTime12h,
  formatRepeatDaysSummary,
  getDefaultUpcomingReminderDate,
  getNotificationPermissionState,
  getSalaryDayReminderSuggestion,
  groupRemindersForV2,
  parseReminderWithRepeat,
  REMINDER_REPEAT_OPTIONS,
  sortAlarmsByNextFire,
  type AlarmReminderSubTab,
  type NotificationPermissionState,
  type ReminderRepeatOption,
} from '../utils/alarmReminderV2';
import { shiftDateISO, toBengaliDigits } from '../utils/calculations';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import { getAccurateBstNow, syncOnlineAccurateTime } from '../utils/networkTime';
import { DateInputDMY } from './DateInputDMY';
import {
  isRecordAddedByXona,
  preserveXonaSourceMarkerOnEdit,
  stripXonaSourceMarker,
  XONA_SOURCE_BADGE_BN,
  XONA_SOURCE_BADGE_EN,
  type XonaHighlightTarget,
} from '../utils/xonaSourceTag';

const STORAGE_KEY = 'shromik_sathi_alarms_v1';

const ALARM_QUICK_LABELS_BN = [
  'সকাল শিফট শুরু',
  'ওভারটাইম শুরু',
  'টিফিন ও লাঞ্চ টাইম',
  'ছুটি ও বাসায় ফেরা',
  'ঔষধ খাওয়ার সময়',
  'ঘুম থেকে ওঠা',
];

const ALARM_QUICK_LABELS_EN = [
  'Morning shift start',
  'Overtime start',
  'Lunch / break time',
  'Leave for home',
  'Medicine time',
  'Wake up',
];

const REMINDER_CATEGORY_OPTIONS: ReadonlyArray<{
  id: ReminderCategory | 'doc_expiry';
  firestoreCategory: ReminderCategory;
  isDocExpiry: boolean;
  labelBn: string;
  labelEn: string;
}> = [
  { id: 'salary_date', firestoreCategory: 'salary_date', isDocExpiry: false, labelBn: 'বেতন তারিখ', labelEn: 'Salary Day' },
  { id: 'bill_payment', firestoreCategory: 'bill_payment', isDocExpiry: false, labelBn: 'বিল ও ভাড়া', labelEn: 'Bill & Rent' },
  { id: 'doc_expiry', firestoreCategory: 'other', isDocExpiry: true, labelBn: 'কাগজপত্রের মেয়াদ', labelEn: 'Doc Expiry' },
  { id: 'monthly_review', firestoreCategory: 'monthly_review', isDocExpiry: false, labelBn: 'মাসিক হিসাব', labelEn: 'Monthly Review' },
  { id: 'other', firestoreCategory: 'other', isDocExpiry: false, labelBn: 'অন্যান্য', labelEn: 'Other' },
];

function getAlarmStorageKey(uid?: string): string {
  return uid ? `${STORAGE_KEY}_${uid}` : STORAGE_KEY;
}

// Preserved export: Load alarms strictly scoped by UID when authenticated
export function loadSavedAlarms(uid?: string): AlarmItem[] {
  try {
    const raw = localStorage.getItem(getAlarmStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (a) => a && typeof a.id === 'string' && (!uid || !a.userId || a.userId === uid)
      );
    }
    return [];
  } catch {
    return [];
  }
}

// Preserved export: Save alarms to local storage
export function persistAlarms(alarms: AlarmItem[], uid?: string): void {
  try {
    localStorage.setItem(getAlarmStorageKey(uid), JSON.stringify(alarms));
  } catch {
    // Ignore storage quota errors
  }
}

// Preserved export: Convert 24hr HH:mm to natural Bangla 12hr format (zero AM/PM leak in BN mode)
export function formatBengaliTime(time24: string, lang: Language = 'bn'): string {
  return formatBanglaTime12h(time24, lang);
}

function getCategoryLabel(
  category: ReminderCategory,
  isDocExpiry: boolean,
  lang: Language
): string {
  if (isDocExpiry) return lang === 'bn' ? 'কাগজপত্রের মেয়াদ' : 'Document Expiry';
  switch (category) {
    case 'salary_date':
      return lang === 'bn' ? 'বেতন তারিখ' : 'Salary Day';
    case 'bill_payment':
      return lang === 'bn' ? 'বিল ও ভাড়া' : 'Bill & Rent';
    case 'monthly_review':
      return lang === 'bn' ? 'মাসিক হিসাব' : 'Monthly Review';
    default:
      return lang === 'bn' ? 'অন্যান্য' : 'Other';
  }
}

function getRepeatLabel(repeat: ReminderRepeatOption, lang: Language): string {
  const found = REMINDER_REPEAT_OPTIONS.find((r) => r.id === repeat);
  if (!found || repeat === 'none') return '';
  return lang === 'bn' ? found.labelBn : found.labelEn;
}

function subtractMinutesFromTime24(time24: string, minsBefore: number): string {
  const match = (time24 || '').match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return '07:00';
  const total = Number(match[1]) * 60 + Number(match[2]) - minsBefore;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const hh = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const mm = String(wrapped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface AlarmViewProps {
  initialSubTab?: AlarmReminderSubTab;
  onSubTabChange?: (sub: AlarmReminderSubTab) => void;
  onOpenFactoryShift?: () => void;
  onOpenCalculatorLaw?: () => void;
  onTriggerAlarmModal?: (alarm: AlarmItem) => void;
  highlightTarget?: XonaHighlightTarget | null;
}

export const AlarmView: React.FC<AlarmViewProps> = ({
  initialSubTab = 'alarm',
  onSubTabChange,
  onOpenFactoryShift,
  onTriggerAlarmModal,
  highlightTarget,
}) => {
  const {
    user,
    profile,
    lang,
    todayISO,
    isDemoMode,
    isReadOnlyDemo,
    isProfileSetupIncomplete,
    triggerReadOnlyBlock,
    alarms: syncedAlarms,
    saveAlarm,
    deleteAlarm,
    reminders,
    saveReminder,
    toggleReminder,
    deleteReminder,
  } = useData();

  const isBn = lang === 'bn';
  const [activeSubTab, setActiveSubTab] = useState<AlarmReminderSubTab>(initialSubTab);

  // Sync sub-tab when parent navigates via old entry points (?tab=reminders, SmartSearch, header popover)
  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleSelectSubTab = (sub: AlarmReminderSubTab) => {
    setActiveSubTab(sub);
    onSubTabChange?.(sub);
  };

  // Live BST Clock
  const [nowBst, setNowBst] = useState(() => getAccurateBstNow());
  const [isSyncingClock, setIsSyncingClock] = useState(false);

  useEffect(() => {
    let mounted = true;
    const tick = () => {
      if (mounted) setNowBst(getAccurateBstNow());
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleManualSyncClock = async () => {
    setIsSyncingClock(true);
    try {
      await syncOnlineAccurateTime();
      setNowBst(getAccurateBstNow());
    } finally {
      setIsSyncingClock(false);
    }
  };

  // Alarms source (synced from Firestore DataContext when authenticated; local UID-scoped mirror in demo/offline mode)
  const useCloudAlarms = Boolean(user?.uid) && !isDemoMode;
  const [localAlarms, setLocalAlarms] = useState<AlarmItem[]>(() => loadSavedAlarms(user?.uid));
  useEffect(() => {
    if (useCloudAlarms) {
      setLocalAlarms(syncedAlarms);
      persistAlarms(syncedAlarms, user?.uid);
    }
  }, [syncedAlarms, user?.uid, useCloudAlarms]);

  const alarms = useCloudAlarms ? syncedAlarms : localAlarms;

  // Notification permission state (honest, never faked)
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [permBusy, setPermBusy] = useState(false);

  useEffect(() => {
    const refreshPerm = () => setNotifPerm(getNotificationPermissionState());
    document.addEventListener('visibilitychange', refreshPerm);
    return () => document.removeEventListener('visibilitychange', refreshPerm);
  }, []);

  const handleRequestNotificationPermission = async () => {
    setPermBusy(true);
    try {
      await requestAlarmNotificationPermission();
      setNotifPerm(getNotificationPermissionState());
    } finally {
      setPermBusy(false);
    }
  };

  // Sync enabled alarms to SW quietly only when permission is granted and list actually has alarms
  useEffect(() => {
    if (notifPerm === 'granted') {
      syncAlarmsWithServiceWorker(alarms);
      startBackgroundAlarmGuard(() => alarms);
    }
  }, [alarms, notifPerm]);

  // Sorted alarms + counts (honest active count!)
  const sortedAlarms = useMemo(
    () => sortAlarmsByNextFire(alarms, nowBst, lang),
    [alarms, nowBst, lang]
  );
  const activeAlarmsCount = useMemo(
    () => sortedAlarms.filter((entry) => entry.nextFire.isActive).length,
    [sortedAlarms]
  );

  // Duty countdown strictly from saved shift time
  const dutyCountdown = useMemo(
    () =>
      computeDutyCountdown({
        profile,
        nowBst,
        isProfileSetupIncomplete,
        lang,
      }),
    [profile, nowBst, isProfileSetupIncomplete, lang]
  );

  // Reminders grouped honestly
  const groupedReminders = useMemo(
    () => groupRemindersForV2(reminders, todayISO),
    [reminders, todayISO]
  );

  const salarySuggestion = useMemo(
    () =>
      getSalaryDayReminderSuggestion({
        profile,
        todayISO,
        isProfileSetupIncomplete,
        reminders,
      }),
    [profile, todayISO, isProfileSetupIncomplete, reminders]
  );

  // Audio preview state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [testRingingAlarm, setTestRingingAlarm] = useState<AlarmItem | null>(null);

  useEffect(() => {
    return () => {
      stopAlarmSound();
    };
  }, []);

  const handleTogglePreviewSound = async (key: string, customToneId?: string) => {
    if (playingId === key) {
      stopAlarmSound();
      setPlayingId(null);
      return;
    }
    const stored = await getCustomToneFromStorage(customToneId || LATEST_CUSTOM_TONE_KEY);
    if (!stored?.dataUrl) {
      showNotice(
        isBn
          ? 'কোনো অডিও ফাইল আপলোড করা নেই। এডিট করে ফোনের অডিও যোগ করুন।'
          : 'No audio file uploaded yet. Edit to upload a file from your device.'
      );
      return;
    }
    setPlayingId(key);
    playAlarmTone('custom_device', stored.dataUrl, false, () => {
      setPlayingId((prev) => (prev === key ? null : prev));
    });
  };

  // Inline notice + Undo banner (never window.alert / window.confirm)
  const [notice, setNotice] = useState<string>('');
  const noticeTimerRef = useRef<number | null>(null);
  const [undoState, setUndoState] = useState<
    | { kind: 'alarm'; item: AlarmItem; message: string }
    | { kind: 'reminder'; item: ReminderItem; message: string }
    | null
  >(null);
  const undoTimerRef = useRef<number | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 3500);
  };

  const triggerUndo = (
    payload:
      | { kind: 'alarm'; item: AlarmItem; message: string }
      | { kind: 'reminder'; item: ReminderItem; message: string }
  ) => {
    setUndoState(payload);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoState(null), 6500);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleUndoDelete = async () => {
    if (!undoState) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const pending = undoState;
    setUndoState(null);
    if (pending.kind === 'alarm') {
      await saveAlarm(pending.item);
      const next = [...alarms.filter((a) => a.id !== pending.item.id), pending.item];
      setLocalAlarms(next);
      persistAlarms(next, user?.uid);
      showNotice(isBn ? 'অ্যালার্ম পুনরুদ্ধার করা হয়েছে' : 'Alarm restored');
    } else {
      await saveReminder(
        {
          title: pending.item.title,
          category: pending.item.category,
          dueDate: pending.item.dueDate,
          isCompleted: pending.item.isCompleted,
          notes: pending.item.notes,
        },
        pending.item.id
      );
      showNotice(isBn ? 'রিমাইন্ডার পুনরুদ্ধার করা হয়েছে' : 'Reminder restored');
    }
  };

  // Delete confirmation ids (inline two-tap safety)
  const [confirmDeleteAlarmId, setConfirmDeleteAlarmId] = useState<string | null>(null);
  const [confirmDeleteReminderId, setConfirmDeleteReminderId] = useState<string | null>(null);

  // Completed section toggle
  const [showCompletedReminders, setShowCompletedReminders] = useState(false);

  // Highlight + scroll to Xona-added reminder or alarm when navigated via "হিসাবে দেখুন"
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);
  useEffect(() => {
    const targetId = highlightTarget?.id;
    if (!targetId) return;
    const remMatch = reminders.find((r) => r.id === targetId);
    const alarmMatch = alarms.find((a) => a.id === targetId);
    if (!remMatch && !alarmMatch) return;

    if (remMatch) {
      setActiveSubTab('reminders');
      if (remMatch.isCompleted) {
        setShowCompletedReminders(true);
      }
    } else if (alarmMatch) {
      setActiveSubTab('alarm');
    }
    setHighlightedEntryId(targetId);
    if (typeof window === 'undefined') return;
    const selector = remMatch
      ? `[data-testid="reminder-card-${targetId}"]`
      : `[data-testid="alarm-card-${targetId}"]`;
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(selector);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
    const clearTimer = window.setTimeout(() => {
      setHighlightedEntryId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTarget?.token, highlightTarget?.id, reminders, alarms]);

  // ---------------------------------------------------
  // ALARM ADD / EDIT SHEET (LOCAL DRAFT — ZERO SYNC UNTIL SAVE)
  // ---------------------------------------------------
  const [alarmSheetOpen, setAlarmSheetOpen] = useState(false);
  const [editingAlarmId, setEditingAlarmId] = useState<string | null>(null);
  const [draftAlarmTime, setDraftAlarmTime] = useState('07:00');
  const [draftAlarmLabel, setDraftAlarmLabel] = useState('');
  const [draftAlarmDays, setDraftAlarmDays] = useState<number[]>([6, 0, 1, 2, 3, 4]);
  const [draftAlarmEnabled, setDraftAlarmEnabled] = useState(true);
  const [draftToneId, setDraftToneId] = useState<string | undefined>(undefined);
  const [draftToneName, setDraftToneName] = useState<string | undefined>(undefined);
  const [alarmFormError, setAlarmFormError] = useState('');
  const [isSavingAlarm, setIsSavingAlarm] = useState(false);
  const [isUploadingTone, setIsUploadingTone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openNewAlarmSheet = (presetTime?: string, presetLabel?: string) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingAlarmId(null);
    setDraftAlarmTime(presetTime || '06:30');
    setDraftAlarmLabel(presetLabel || '');
    setDraftAlarmDays([6, 0, 1, 2, 3, 4]); // Sat–Thu default; Friday always selectable
    setDraftAlarmEnabled(true);
    setDraftToneId(undefined);
    setDraftToneName(undefined);
    setAlarmFormError('');
    setAlarmSheetOpen(true);
  };

  const openEditAlarmSheet = (alarm: AlarmItem) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingAlarmId(alarm.id);
    setDraftAlarmTime(alarm.time || '06:30');
    setDraftAlarmLabel(stripXonaSourceMarker(alarm.label));
    setDraftAlarmDays(Array.isArray(alarm.repeatDays) ? [...alarm.repeatDays] : []);
    setDraftAlarmEnabled(Boolean(alarm.isEnabled));
    setDraftToneId(alarm.customToneId);
    setDraftToneName(alarm.customToneName);
    setAlarmFormError('');
    setAlarmSheetOpen(true);
  };

  const closeAlarmSheet = () => {
    stopAlarmSound();
    setPlayingId(null);
    setAlarmSheetOpen(false);
    setEditingAlarmId(null);
    setAlarmFormError('');
  };

  const toggleDraftDay = (day: number) => {
    setDraftAlarmDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    setAlarmFormError('');
  };

  const handleUploadCustomTone = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setAlarmFormError(
        isBn ? 'শুধুমাত্র অডিও ফাইল (MP3, WAV, M4A ইত্যাদি) নির্বাচন করুন।' : 'Please select an audio file only.'
      );
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setAlarmFormError(
        isBn ? 'ফাইলের আকার ৮ মেগাবাইটের কম হতে হবে।' : 'Audio file must be under 8 MB.'
      );
      return;
    }
    setIsUploadingTone(true);
    setAlarmFormError('');
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) {
          setIsUploadingTone(false);
          return;
        }
        const toneId = `tone_${Date.now()}`;
        try {
          await saveCustomToneToStorage(toneId, file.name, dataUrl);
          setDraftToneId(toneId);
          setDraftToneName(file.name);
        } catch {
          setAlarmFormError(
            isBn ? 'ফোনে অডিও ফাইলটি সেভ করা যায়নি।' : 'Could not save audio file on this device.'
          );
        }
        setIsUploadingTone(false);
      };
      reader.onerror = () => {
        setIsUploadingTone(false);
        setAlarmFormError(isBn ? 'অডিও ফাইল পড়তে সমস্যা হয়েছে।' : 'Failed to read audio file.');
      };
      reader.readAsDataURL(file);
    } catch {
      setIsUploadingTone(false);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveAlarmDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(draftAlarmTime)) {
      setAlarmFormError(isBn ? 'সঠিক সময় নির্বাচন করুন।' : 'Please pick a valid time.');
      return;
    }
    if (draftAlarmDays.length === 0) {
      setAlarmFormError(
        isBn ? 'কমপক্ষে একটি দিন নির্বাচন করুন।' : 'Please select at least one repeat day.'
      );
      return;
    }

    setIsSavingAlarm(true);
    try {
      const id = editingAlarmId || `alarm_${Date.now()}`;
      const existing = alarms.find((a) => a.id === id);
      const nextAlarm: AlarmItem = {
        id,
        userId: user?.uid,
        time: draftAlarmTime,
        label: draftAlarmLabel.trim() || (isBn ? 'কাজের অ্যালার্ম' : 'Work Alarm'),
        isEnabled: draftAlarmEnabled,
        repeatDays: [...draftAlarmDays].sort((a, b) => a - b),
        toneId: 'custom_device',
        customToneId: draftToneId,
        customToneName: draftToneName,
        lastTriggeredDate: existing?.lastTriggeredDate,
      };
      await saveAlarm(nextAlarm);
      const updated = editingAlarmId
        ? alarms.map((a) => (a.id === id ? nextAlarm : a))
        : [...alarms, nextAlarm];
      setLocalAlarms(updated);
      persistAlarms(updated, user?.uid);
      closeAlarmSheet();
      showNotice(
        editingAlarmId
          ? isBn
            ? 'অ্যালার্ম আপডেট হয়েছে'
            : 'Alarm updated'
          : isBn
          ? 'নতুন অ্যালার্ম সেভ হয়েছে'
          : 'New alarm saved'
      );
    } finally {
      setIsSavingAlarm(false);
    }
  };

  const handleToggleSavedAlarm = async (alarm: AlarmItem) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const nextAlarm: AlarmItem = {
      ...alarm,
      isEnabled: !alarm.isEnabled,
    };
    await saveAlarm(nextAlarm);
    const updated = alarms.map((a) => (a.id === alarm.id ? nextAlarm : a));
    setLocalAlarms(updated);
    persistAlarms(updated, user?.uid);
  };

  const handleConfirmDeleteAlarm = async (alarm: AlarmItem) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setConfirmDeleteAlarmId(null);
    await deleteAlarm(alarm.id);
    const updated = alarms.filter((a) => a.id !== alarm.id);
    setLocalAlarms(updated);
    persistAlarms(updated, user?.uid);
    triggerUndo({
      kind: 'alarm',
      item: alarm,
      message: isBn ? `"${alarm.label}" মুছে ফেলা হয়েছে` : `"${alarm.label}" deleted`,
    });
  };

  const handleTestInAppAlarm = async () => {
    const sample: AlarmItem = sortedAlarms[0]?.alarm || {
      id: 'in_app_test',
      time: nowBst.time24,
      label: isBn ? 'অ্যাপের ভেতর পরীক্ষা অ্যালার্ম' : 'In-App Test Alert',
      isEnabled: true,
      repeatDays: [nowBst.dayOfWeek],
      toneId: 'custom_device',
    };
    if (onTriggerAlarmModal) {
      onTriggerAlarmModal(sample);
      return;
    }
    setTestRingingAlarm(sample);
    const stored = await getCustomToneFromStorage(
      sample.customToneId || LATEST_CUSTOM_TONE_KEY
    );
    if (stored?.dataUrl) {
      playAlarmTone('custom_device', stored.dataUrl, true);
    }
  };

  // ---------------------------------------------------
  // REMINDER ADD / EDIT SHEET (LOCAL DRAFT — ZERO SYNC UNTIL SAVE)
  // ---------------------------------------------------
  const [remSheetOpen, setRemSheetOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [draftRemTitle, setDraftRemTitle] = useState('');
  const [draftRemCategoryKey, setDraftRemCategoryKey] =
    useState<ReminderCategory | 'doc_expiry'>('bill_payment');
  const [draftRemDate, setDraftRemDate] = useState('');
  const [draftRemTime, setDraftRemTime] = useState('');
  const [draftRemRepeat, setDraftRemRepeat] = useState<ReminderRepeatOption>('none');
  const [draftRemNotes, setDraftRemNotes] = useState('');
  const [remFormError, setRemFormError] = useState('');
  const [isSavingRem, setIsSavingRem] = useState(false);

  const openNewReminderSheet = (preset?: {
    title?: string;
    categoryKey?: ReminderCategory | 'doc_expiry';
    dueDate?: string;
    repeat?: ReminderRepeatOption;
    notes?: string;
    emptyDate?: boolean;
  }) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingReminderId(null);
    setDraftRemTitle(preset?.title || '');
    setDraftRemCategoryKey(preset?.categoryKey || 'bill_payment');
    if (preset?.emptyDate) {
      setDraftRemDate('');
    } else if (preset?.dueDate) {
      setDraftRemDate(preset.dueDate);
    } else {
      setDraftRemDate(getDefaultUpcomingReminderDate(todayISO, undefined, nowBst.time24));
    }
    setDraftRemTime('');
    setDraftRemRepeat(preset?.repeat || 'none');
    setDraftRemNotes(preset?.notes || '');
    setRemFormError('');
    setRemSheetOpen(true);
  };

  const openEditReminderSheet = (reminder: ReminderItem) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const parsed = parseReminderWithRepeat(reminder);
    setEditingReminderId(reminder.id);
    setDraftRemTitle(reminder.title || '');
    setDraftRemCategoryKey(parsed.isDocExpiry ? 'doc_expiry' : reminder.category);
    setDraftRemDate(reminder.dueDate || '');
    setDraftRemTime(parsed.hasTime ? parsed.eventTime : '');
    setDraftRemRepeat(parsed.repeat);
    setDraftRemNotes(parsed.cleanNotes);
    setRemFormError('');
    setRemSheetOpen(true);
  };

  const closeReminderSheet = () => {
    setRemSheetOpen(false);
    setEditingReminderId(null);
    setRemFormError('');
  };

  const handleSaveReminderDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const cleanTitle = draftRemTitle.trim();
    if (!cleanTitle) {
      setRemFormError(
        isBn ? 'রিমাইন্ডারের শিরোনাম লিখুন।' : 'Please enter a reminder title.'
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draftRemDate)) {
      setRemFormError(
        isBn ? 'সঠিক তারিখ নির্বাচন করুন।' : 'Please select a valid date.'
      );
      return;
    }

    const catConfig =
      REMINDER_CATEGORY_OPTIONS.find((c) => c.id === draftRemCategoryKey) ||
      REMINDER_CATEGORY_OPTIONS[4];
    const encodedNotes = encodeReminderWithRepeat({
      category: catConfig.firestoreCategory,
      eventTime: draftRemTime,
      userNotes: draftRemNotes,
      repeat: draftRemRepeat,
      isDocExpiry: catConfig.isDocExpiry,
    });

    const existing = editingReminderId
      ? reminders.find((r) => r.id === editingReminderId)
      : undefined;

    const finalRemNotes = preserveXonaSourceMarkerOnEdit(
      encodedNotes,
      isRecordAddedByXona(editingReminderId, existing?.notes),
      295
    );

    setIsSavingRem(true);
    try {
      await saveReminder(
        {
          title: cleanTitle,
          category: catConfig.firestoreCategory,
          dueDate: draftRemDate,
          isCompleted: existing?.isCompleted ?? false,
          notes: finalRemNotes,
        },
        editingReminderId || undefined
      );
      closeReminderSheet();
      showNotice(
        editingReminderId
          ? isBn
            ? 'রিমাইন্ডার আপডেট হয়েছে'
            : 'Reminder updated'
          : isBn
          ? 'রিমাইন্ডার সেভ হয়েছে'
          : 'Reminder saved'
      );
    } finally {
      setIsSavingRem(false);
    }
  };

  const handleConfirmDeleteReminder = async (item: ReminderItem) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setConfirmDeleteReminderId(null);
    await deleteReminder(item.id);
    triggerUndo({
      kind: 'reminder',
      item,
      message: isBn ? `"${item.title}" মুছে ফেলা হয়েছে` : `"${item.title}" deleted`,
    });
  };

  // Hero clock values
  const liveClockParts = formatBanglaClockParts(nowBst.time24, lang);
  const liveSecondsText = isBn ? toBengaliDigits(nowBst.ss) : nowBst.ss;
  const liveDateWithWeekday = formatDateWithWeekday(nowBst.dateISO || todayISO, lang);

  const renderReminderCard = (item: ReminderItem, bucket: 'overdue' | 'today' | 'upcoming' | 'completed') => {
    const parsed = parseReminderWithRepeat(item);
    const repeatLabel = getRepeatLabel(parsed.repeat, lang);
    const categoryLabel = getCategoryLabel(item.category, parsed.isDocExpiry, lang);
    const isConfirmingDelete = confirmDeleteReminderId === item.id;

    const isAddedByXona = isRecordAddedByXona(item.id, item.notes);
    const isHighlighted = highlightedEntryId === item.id;

    return (
      <article
        key={item.id}
        data-testid={`reminder-card-${item.id}`}
        className={`rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border transition-all shadow-sm ${
          isHighlighted
            ? 'border-[#059669] ring-2 ring-[#059669] bg-emerald-50/70 dark:bg-emerald-950/35'
            : bucket === 'overdue'
            ? 'border-[#DC2626]/40 dark:border-rose-800/70'
            : bucket === 'completed'
            ? 'border-slate-200/80 dark:border-slate-800 opacity-80'
            : 'border-[#D1FAE5] dark:border-emerald-900/50'
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => toggleReminder(item.id, !item.isCompleted)}
            aria-label={
              item.isCompleted
                ? isBn
                  ? 'অসম্পন্ন হিসেবে চিহ্নিত করুন'
                  : 'Mark incomplete'
                : isBn
                ? 'সম্পন্ন হিসেবে চিহ্নিত করুন'
                : 'Mark completed'
            }
            className="min-w-[44px] min-h-[44px] -ml-1 -mt-1 flex items-center justify-center rounded-2xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-[0.96] transition cursor-pointer shrink-0"
          >
            <span
              className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${
                item.isCompleted
                  ? 'bg-[#059669] border-[#059669] text-white'
                  : bucket === 'overdue'
                  ? 'border-[#DC2626] dark:border-rose-500'
                  : 'border-emerald-500/70 dark:border-emerald-600'
              }`}
            >
              {item.isCompleted && <Check className="w-4 h-4 stroke-[3]" />}
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {bucket === 'overdue' && (
                <span
                  data-testid="reminder-overdue-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DC2626] text-white"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {isBn ? 'মেয়াদ পেরিয়েছে' : 'Overdue'}
                </span>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D1FAE5]/60 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300">
                {parsed.isDocExpiry && <FileText className="w-3 h-3 shrink-0" />}
                {categoryLabel}
              </span>
              {repeatLabel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  {repeatLabel}
                </span>
              )}
              {isAddedByXona && (
                <span
                  data-testid="xona-entry-badge"
                  className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                >
                  {isBn ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                </span>
              )}
            </div>

            <h4
              className={`text-base font-bold leading-snug break-words ${
                item.isCompleted
                  ? 'line-through text-slate-500 dark:text-slate-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {item.title}
            </h4>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                {formatDateWithWeekday(item.dueDate, lang)}
              </span>
              {parsed.hasTime && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                  {formatBanglaTime12h(parsed.eventTime, lang)}
                </span>
              )}
            </div>

            {parsed.cleanNotes && (
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                {parsed.cleanNotes}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
          {!isConfirmingDelete ? (
            <>
              <button
                type="button"
                onClick={() => openEditReminderSheet(item)}
                className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
                {isBn ? 'এডিট' : 'Edit'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteReminderId(item.id)}
                className="min-h-[44px] px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                {isBn ? 'মুছুন' : 'Delete'}
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#DC2626] dark:text-rose-400">
                {isBn ? 'নিশ্চিত মুছবেন?' : 'Delete this?'}
              </span>
              <button
                type="button"
                onClick={() => setConfirmDeleteReminderId(null)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'না' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDeleteReminder(item)}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
              >
                {isBn ? 'হ্যাঁ, মুছুন' : 'Yes, Delete'}
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-[14px] pb-8" data-testid="alarm-reminder-v2-root">
      {/* 1. Deep Emerald Gradient Hero with Live Clock + Sub-tab Switch */}
      <section className="relative overflow-hidden rounded-[24px] p-[18px] bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-[0_14px_32px_-12px_rgba(6,78,59,0.45)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-emerald-300/20 blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight leading-snug">
              {isBn ? 'অ্যালার্ম ও রিমাইন্ডার' : 'Alarms & Reminders'}
            </h2>
            <p
              data-testid="hero-honest-status"
              className="mt-0.5 text-sm font-medium text-emerald-100 leading-snug"
            >
              {activeSubTab === 'alarm'
                ? activeAlarmsCount > 0
                  ? isBn
                    ? `${toBengaliDigits(activeAlarmsCount)}টি অ্যালার্ম সক্রিয় আছে`
                    : `${activeAlarmsCount} active alarm${activeAlarmsCount > 1 ? 's' : ''}`
                  : isBn
                  ? 'কোনো সক্রিয় অ্যালার্ম নেই'
                  : 'No active alarms'
                : groupedReminders.totalIncomplete > 0
                ? isBn
                  ? `${toBengaliDigits(groupedReminders.totalIncomplete)}টি রিমাইন্ডার বাকি আছে`
                  : `${groupedReminders.totalIncomplete} upcoming reminder${groupedReminders.totalIncomplete > 1 ? 's' : ''}`
                : isBn
                ? 'কোনো বাকি রিমাইন্ডার নেই'
                : 'No pending reminders'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleManualSyncClock}
            aria-label={isBn ? 'সময় রিফ্রেশ করুন' : 'Refresh clock'}
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center active:scale-[0.96] transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-5 h-5 ${isSyncingClock ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Live BST Clock */}
        <div className="relative mt-4 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            {liveClockParts.period && !isBn && (
              <span className="text-sm font-bold text-emerald-200 uppercase">
                {liveClockParts.period}
              </span>
            )}
            {liveClockParts.period && isBn && (
              <span className="text-lg font-bold text-emerald-100">
                {liveClockParts.period}
              </span>
            )}
            <span
              data-testid="live-bst-clock"
              className="text-4xl font-extrabold tabular-nums tracking-tight leading-none"
            >
              {liveClockParts.digits}
            </span>
            <span className="text-base font-bold tabular-nums text-emerald-200">
              :{liveSecondsText}
            </span>
          </div>
          <p className="text-sm font-semibold text-emerald-50">
            {liveDateWithWeekday}
          </p>
        </div>

        {/* Sub-Tab Switch: [অ্যালার্ম] [রিমাইন্ডার] */}
        <div
          role="tablist"
          aria-label={isBn ? 'অ্যালার্ম ও রিমাইন্ডার ট্যাব' : 'Alarm and reminder tabs'}
          className="relative mt-4 grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-black/20 border border-white/15"
        >
          <button
            type="button"
            role="tab"
            data-testid="subtab-alarm"
            aria-selected={activeSubTab === 'alarm'}
            onClick={() => handleSelectSubTab('alarm')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
              activeSubTab === 'alarm'
                ? 'bg-white text-[#064E3B] shadow-sm'
                : 'text-white/90 hover:bg-white/10'
            }`}
          >
            <BellRing className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'অ্যালার্ম' : 'Alarms'}</span>
            {activeAlarmsCount > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                  activeSubTab === 'alarm'
                    ? 'bg-[#D1FAE5] text-[#064E3B]'
                    : 'bg-white/20 text-white'
                }`}
              >
                {isBn ? toBengaliDigits(activeAlarmsCount) : activeAlarmsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            data-testid="subtab-reminders"
            aria-selected={activeSubTab === 'reminders'}
            onClick={() => handleSelectSubTab('reminders')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
              activeSubTab === 'reminders'
                ? 'bg-white text-[#064E3B] shadow-sm'
                : 'text-white/90 hover:bg-white/10'
            }`}
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'রিমাইন্ডার' : 'Reminders'}</span>
            {groupedReminders.totalIncomplete > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                  groupedReminders.overdue.length > 0
                    ? 'bg-[#DC2626] text-white'
                    : activeSubTab === 'reminders'
                    ? 'bg-[#D1FAE5] text-[#064E3B]'
                    : 'bg-white/20 text-white'
                }`}
              >
                {isBn
                  ? toBengaliDigits(groupedReminders.totalIncomplete)
                  : groupedReminders.totalIncomplete}
              </span>
            )}
          </button>
        </div>
      </section>

      {/* 2. Honest Notification Permission Card (Hidden once granted) */}
      {notifPerm !== 'granted' && (
        <section
          data-testid="notification-permission-card"
          className={`rounded-[24px] p-[18px] border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            notifPerm === 'denied'
              ? 'bg-amber-50 dark:bg-amber-950/30 border-[#F59E0B]/40'
              : 'bg-white dark:bg-slate-900 border-[#D1FAE5] dark:border-emerald-900/50'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                notifPerm === 'denied'
                  ? 'bg-[#F59E0B]/20 text-amber-800 dark:text-amber-300'
                  : 'bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300'
              }`}
            >
              {notifPerm === 'denied' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <BellOff className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                {notifPerm === 'denied'
                  ? isBn
                    ? 'ব্রাউজার নোটিফিকেশন বন্ধ করা আছে'
                    : 'Browser notifications are blocked'
                  : notifPerm === 'unsupported'
                  ? isBn
                    ? 'এই ব্রাউজারে ব্যাকগ্রাউন্ড নোটিফিকেশন সমর্থিত নয়'
                    : 'Notifications not supported in this browser'
                  : isBn
                  ? 'নোটিফিকেশন অনুমতি এখনো দেওয়া হয়নি'
                  : 'Notification permission needed'}
              </h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {notifPerm === 'denied'
                  ? isBn
                    ? 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন চালু না করলে অ্যাপ বন্ধ অবস্থায় অ্যালার্ট দেখাবে না।'
                    : 'Enable notifications in browser settings to receive alerts when the app is closed.'
                  : notifPerm === 'unsupported'
                  ? isBn
                    ? 'অ্যাপ খোলা থাকলেই অ্যালার্ম পপআপ দেখা যাবে।'
                    : 'Alerts can only appear while this app is open.'
                  : isBn
                  ? 'সময়মতো সতর্কবার্তা পেতে অনুমতি দিন। অ্যাপ বন্ধ থাকলে ব্রাউজারের সীমাবদ্ধতার কারণে সবসময় রিং নাও হতে পারে।'
                  : 'Allow permission for timely alerts. Browsers may limit ringing while the app is closed.'}
              </p>
            </div>
          </div>

          {notifPerm === 'default' && (
            <button
              type="button"
              data-testid="allow-notification-btn"
              disabled={permBusy}
              onClick={handleRequestNotificationPermission}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold whitespace-nowrap active:scale-[0.98] transition cursor-pointer disabled:opacity-60 shrink-0"
            >
              {isBn ? 'অনুমতি দিন' : 'Allow'}
            </button>
          )}
        </section>
      )}

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className="rounded-2xl px-4 py-3 bg-[#064E3B] text-white text-sm font-semibold shadow-sm flex items-center justify-between gap-2"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Undo Delete Banner */}
      {undoState && (
        <div
          role="status"
          data-testid="undo-delete-banner"
          className="rounded-2xl px-4 py-3 bg-slate-900 dark:bg-slate-800 text-white text-sm font-semibold shadow-md flex items-center justify-between gap-3"
        >
          <span className="break-words">{undoState.message}</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="min-h-[40px] px-3 rounded-xl bg-[#F59E0B] text-slate-950 text-sm font-extrabold whitespace-nowrap active:scale-[0.97] transition cursor-pointer shrink-0"
          >
            {isBn ? 'ফিরিয়ে আনুন' : 'Undo'}
          </button>
        </div>
      )}

      {/* 3. ALARMS SUB-TAB */}
      {activeSubTab === 'alarm' && (
        <div className="space-y-[14px]" data-testid="alarm-subtab-panel">
          {/* Duty Countdown Card (strictly from saved factory/shift time) */}
          <section
            data-testid="duty-countdown-card"
            className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm"
          >
            {dutyCountdown.hasSavedShift ? (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] dark:text-emerald-400">
                      <Clock className="w-4 h-4 shrink-0" />
                      {isBn ? 'পরবর্তী ডিউটি' : 'Next Duty'} · {dutyCountdown.shiftLabel}
                    </span>
                    <h3 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                      {dutyCountdown.countdownText}
                    </h3>
                    <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                      {dutyCountdown.nextDateLabel} · {dutyCountdown.startTimeFormatted}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openNewAlarmSheet(
                        subtractMinutesFromTime24(dutyCountdown.startTime24, 60),
                        isBn ? `${dutyCountdown.shiftLabel} প্রস্তুতি` : `${dutyCountdown.shiftLabel} Prep`
                      )
                    }
                    className="min-h-[48px] px-4 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    {isBn ? '১ ঘণ্টা আগে অ্যালার্ম' : 'Alarm 1h before'}
                  </button>
                  {onOpenFactoryShift && (
                    <button
                      type="button"
                      onClick={onOpenFactoryShift}
                      className="min-h-[48px] px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold active:scale-[0.98] transition cursor-pointer"
                    >
                      {isBn ? 'শিফট বদলান' : 'Change Shift'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {isBn ? 'শিফটের সময় সেট করা নেই' : 'Shift time not set'}
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isBn
                      ? 'সঠিক ডিউটি কাউন্টডাউন দেখতে কারখানা ও শিফট পেজে আপনার শিফটের সময় সেভ করুন।'
                      : 'Save your shift time in Factory & Shift settings to see your duty countdown.'}
                  </p>
                </div>
                {onOpenFactoryShift && (
                  <button
                    type="button"
                    data-testid="setup-shift-time-btn"
                    onClick={onOpenFactoryShift}
                    className="min-h-[48px] px-4 rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold whitespace-nowrap active:scale-[0.98] transition cursor-pointer shrink-0"
                  >
                    {isBn ? 'শিফটের সময় সেট করুন' : 'Set Shift Time'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Top Action Bar (only when alarms exist; empty state holds primary CTA) */}
          {sortedAlarms.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="add-alarm-btn"
                onClick={() => openNewAlarmSheet()}
                className="flex-1 min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                {isBn ? 'নতুন অ্যালার্ম' : 'New Alarm'}
              </button>
              <button
                type="button"
                data-testid="test-alarm-in-app-btn"
                onClick={handleTestInAppAlarm}
                className="min-h-[48px] px-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/60 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                {isBn ? 'অ্যালার্ম পরীক্ষা' : 'Test Alert'}
              </button>
            </div>
          )}

          {/* Empty State or Sorted Alarm List */}
          {sortedAlarms.length === 0 ? (
            <section
              data-testid="alarm-empty-state"
              className="rounded-[24px] p-8 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm text-center flex flex-col items-center gap-4"
            >
              <svg
                width="96"
                height="96"
                viewBox="0 0 96 96"
                fill="none"
                aria-hidden="true"
                className="opacity-95"
              >
                <circle cx="48" cy="50" r="34" fill="#D1FAE5" fillOpacity="0.6" />
                <circle cx="48" cy="50" r="24" fill="#FFFFFF" stroke="#059669" strokeWidth="3.5" />
                <path d="M48 36V50L57 55" stroke="#064E3B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M26 24L35 18" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M70 24L61 18" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M31 71L25 78" stroke="#064E3B" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M65 71L71 78" stroke="#064E3B" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
              <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'এখনো কোনো অ্যালার্ম সেট করা হয়নি' : 'No alarms set yet'}
              </p>
              <button
                type="button"
                data-testid="alarm-empty-add-btn"
                onClick={() => openNewAlarmSheet()}
                className="min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                {isBn ? 'নতুন অ্যালার্ম যোগ করুন' : 'Add New Alarm'}
              </button>
            </section>
          ) : (
            <div className="space-y-[14px]">
              {sortedAlarms.map(({ alarm, nextFire }) => {
                const timeParts = formatBanglaClockParts(alarm.time, lang);
                const isConfirming = confirmDeleteAlarmId === alarm.id;
                const isPlaying = playingId === alarm.id;

                const isAddedByXona = isRecordAddedByXona(alarm.id, alarm.label);
                const isHighlighted = highlightedEntryId === alarm.id;
                return (
                  <article
                    key={alarm.id}
                    data-testid={`alarm-card-${alarm.id}`}
                    className={`rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border shadow-sm transition-all ${
                      isHighlighted
                        ? 'border-[#059669] ring-2 ring-[#059669] bg-emerald-50/70 dark:bg-emerald-950/35'
                        : nextFire.isActive
                        ? 'border-[#D1FAE5] dark:border-emerald-900/60'
                        : 'border-slate-200 dark:border-slate-800 opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          {timeParts.period && isBn && (
                            <span className="text-base font-bold text-[#064E3B] dark:text-emerald-300">
                              {timeParts.period}
                            </span>
                          )}
                          <span className="text-3xl font-extrabold tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                            {timeParts.digits}
                          </span>
                          {timeParts.period && !isBn && (
                            <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300">
                              {timeParts.period}
                            </span>
                          )}
                          <span
                            data-testid={`alarm-status-${alarm.id}`}
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              nextFire.isActive
                                ? 'bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {nextFire.isActive
                              ? isBn
                                ? 'সক্রিয়'
                                : 'Active'
                              : !alarm.isEnabled
                              ? isBn
                                ? 'বন্ধ'
                                : 'Off'
                              : isBn
                              ? 'দিন নেই'
                              : 'No days'}
                          </span>
                          {isAddedByXona && (
                            <span
                              data-testid="xona-entry-badge"
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                            >
                              {isBn ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                            </span>
                          )}
                        </div>

                        <h4 className="mt-2 text-base font-bold text-slate-900 dark:text-white leading-snug break-words">
                          {stripXonaSourceMarker(alarm.label) || (isBn ? 'কাজের অ্যালার্ম' : 'Work Alarm')}
                        </h4>

                        <p
                          data-testid={`alarm-next-fire-${alarm.id}`}
                          className="mt-1 text-sm font-semibold text-[#059669] dark:text-emerald-400 leading-snug"
                        >
                          {nextFire.isActive
                            ? `${isBn ? 'পরবর্তী:' : 'Next:'} ${nextFire.nextFireText}${
                                nextFire.countdownText ? ` · ${nextFire.countdownText}` : ''
                              }`
                            : nextFire.nextFireText}
                        </p>
                      </div>

                      {/* Accessible On/Off Switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={alarm.isEnabled}
                        aria-label={isBn ? 'অ্যালার্ম চালু বা বন্ধ করুন' : 'Toggle alarm'}
                        data-testid={`alarm-toggle-${alarm.id}`}
                        onClick={() => handleToggleSavedAlarm(alarm)}
                        className="min-w-[56px] min-h-[48px] flex items-center justify-end cursor-pointer shrink-0 active:scale-[0.96] transition"
                      >
                        <span
                          className={`relative w-13 h-7 rounded-full transition-colors flex items-center ${
                            alarm.isEnabled
                              ? 'bg-[#059669]'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`absolute w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                              alarm.isEnabled ? 'translate-x-6.5' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    {/* Repeat Weekday Chips */}
                    <div className="mt-3 flex flex-wrap gap-1.5" aria-label={formatRepeatDaysSummary(alarm.repeatDays, lang)}>
                      {ALARM_WEEKDAYS.map((w) => {
                        const selected = alarm.repeatDays?.includes(w.day);
                        return (
                          <span
                            key={w.day}
                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                              selected
                                ? w.isFriday
                                  ? 'bg-[#F59E0B]/20 text-amber-900 dark:text-amber-300 border border-[#F59E0B]/40'
                                  : 'bg-[#D1FAE5]/80 text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isBn ? w.shortBn : w.shortEn}
                          </span>
                        );
                      })}
                    </div>

                    {/* Sound Info + Locked Actions */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 text-sm text-slate-600 dark:text-slate-300">
                        <Music className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                        <span className="break-words">
                          {alarm.customToneName
                            ? alarm.customToneName
                            : isBn
                            ? 'অডিও ফাইল নেই (পপআপ অ্যালার্ট)'
                            : 'No audio file (popup alert)'}
                        </span>
                        {alarm.customToneId && (
                          <button
                            type="button"
                            onClick={() => handleTogglePreviewSound(alarm.id, alarm.customToneId)}
                            aria-label={isPlaying ? (isBn ? 'বন্ধ করুন' : 'Stop') : (isBn ? 'শুনুন' : 'Preview')}
                            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#D1FAE5]/60 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center cursor-pointer shrink-0"
                          >
                            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          </button>
                        )}
                      </div>

                      {!isConfirming ? (
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            data-testid={`alarm-edit-${alarm.id}`}
                            onClick={() => openEditAlarmSheet(alarm)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                            {isBn ? 'এডিট' : 'Edit'}
                          </button>
                          <button
                            type="button"
                            data-testid={`alarm-delete-${alarm.id}`}
                            onClick={() => setConfirmDeleteAlarmId(alarm.id)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            {isBn ? 'মুছুন' : 'Delete'}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          <span className="text-sm font-semibold text-[#DC2626] dark:text-rose-400">
                            {isBn ? 'নিশ্চিত মুছবেন?' : 'Delete?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAlarmId(null)}
                            className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-semibold cursor-pointer"
                          >
                            {isBn ? 'না' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            data-testid={`alarm-delete-confirm-${alarm.id}`}
                            onClick={() => handleConfirmDeleteAlarm(alarm)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                          >
                            {isBn ? 'হ্যাঁ, মুছুন' : 'Yes, Delete'}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. REMINDERS SUB-TAB */}
      {activeSubTab === 'reminders' && (
        <div className="space-y-[14px]" data-testid="reminders-subtab-panel">
          {/* Salary-Day Reminder Offer (ONLY from real saved expectedPayDay) */}
          {salarySuggestion && (
            <section
              data-testid="salary-day-reminder-offer"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] dark:text-emerald-400">
                  <Bell className="w-4 h-4 shrink-0" />
                  {isBn ? 'বেতনের তারিখ রিমাইন্ডার' : 'Salary Day Reminder'}
                </span>
                <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                  {salarySuggestion.isPayDayToday
                    ? isBn
                      ? 'আজ আপনার বেতনের তারিখ'
                      : 'Today is your salary day'
                    : isBn
                    ? `বেতন পেতে ${toBengaliDigits(salarySuggestion.daysRemaining)} দিন বাকি`
                    : `${salarySuggestion.daysRemaining} day${salarySuggestion.daysRemaining > 1 ? 's' : ''} until salary day`}
                </h3>
                <p className="mt-0.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                  {formatDateWithWeekday(salarySuggestion.nextPayDateISO, lang)}
                </p>
                {salarySuggestion.nextPayDateISO && (
                  <p className="mt-0.5 text-xs font-bold text-[#059669] dark:text-emerald-400">
                    {(() => {
                      const dayNum = Number(salarySuggestion.nextPayDateISO.slice(8, 10)) || 0;
                      const [yy, mm] = salarySuggestion.nextPayDateISO.split('-').map(Number);
                      let sy = yy;
                      let sm = mm;
                      if (dayNum <= 15) {
                        sm -= 1;
                        if (sm < 1) {
                          sm = 12;
                          sy -= 1;
                        }
                      }
                      const isoMonth = `${sy}-${String(sm).padStart(2, '0')}`;
                      return isBn
                        ? `${formatMonthLabel(isoMonth, 'bn')}-এর বেতন`
                        : `${formatMonthLabel(isoMonth, 'en')} salary`;
                    })()}
                  </p>
                )}
              </div>
              {salarySuggestion.alreadyAdded ? (
                <span className="min-h-[40px] px-3.5 rounded-full bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                  <Check className="w-4 h-4" />
                  {isBn ? 'যোগ করা আছে' : 'Added'}
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="add-salary-reminder-btn"
                  onClick={() =>
                    openNewReminderSheet({
                      title: isBn ? 'বেতন পাওয়ার তারিখ যাচাই' : 'Check Salary Payment',
                      categoryKey: 'salary_date',
                      dueDate: salarySuggestion.nextPayDateISO,
                      repeat: 'monthly',
                    })
                  }
                  className="min-h-[48px] px-4 rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold whitespace-nowrap active:scale-[0.98] transition cursor-pointer shrink-0"
                >
                  {isBn ? 'রিমাইন্ডার যোগ করুন' : 'Add Reminder'}
                </button>
              )}
            </section>
          )}

          {/* Action Strip */}
          {reminders.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="add-reminder-btn"
                onClick={() => openNewReminderSheet()}
                className="flex-1 min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                {isBn ? 'নতুন রিমাইন্ডার' : 'New Reminder'}
              </button>
              <button
                type="button"
                data-testid="add-doc-expiry-btn"
                onClick={() =>
                  openNewReminderSheet({
                    title: isBn ? 'কাগজপত্রের মেয়াদ নবায়ন' : 'Document Renewal',
                    categoryKey: 'doc_expiry',
                    emptyDate: true, // Never invent expiry date!
                  })
                }
                className="min-h-[48px] px-4 rounded-2xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/60 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                {isBn ? 'কাগজপত্রের মেয়াদ' : 'Doc Expiry'}
              </button>
            </div>
          )}

          {/* Empty State or Grouped Reminders */}
          {reminders.length === 0 ? (
            <section
              data-testid="reminder-empty-state"
              className="rounded-[24px] p-8 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm text-center flex flex-col items-center gap-4"
            >
              <svg
                width="96"
                height="96"
                viewBox="0 0 96 96"
                fill="none"
                aria-hidden="true"
              >
                <rect x="18" y="24" width="60" height="54" rx="14" fill="#D1FAE5" fillOpacity="0.55" />
                <rect x="24" y="28" width="48" height="44" rx="10" fill="#FFFFFF" stroke="#059669" strokeWidth="3.5" />
                <path d="M24 41H72" stroke="#059669" strokeWidth="3.5" />
                <path d="M36 22V32M60 22V32" stroke="#064E3B" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M40 55L46 61L58 49" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'এখনো কোনো রিমাইন্ডার যোগ করা হয়নি' : 'No reminders yet'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  data-testid="reminder-empty-add-btn"
                  onClick={() => openNewReminderSheet()}
                  className="min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                  {isBn ? 'নতুন রিমাইন্ডার যোগ করুন' : 'Add New Reminder'}
                </button>
                <button
                  type="button"
                  data-testid="reminder-empty-doc-btn"
                  onClick={() =>
                    openNewReminderSheet({
                      title: isBn ? 'কাগজপত্রের মেয়াদ নবায়ন' : 'Document Renewal',
                      categoryKey: 'doc_expiry',
                      emptyDate: true,
                    })
                  }
                  className="min-h-[48px] px-4 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-2 active:scale-[0.98] transition cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  {isBn ? 'কাগজপত্রের মেয়াদ' : 'Doc Expiry'}
                </button>
              </div>
            </section>
          ) : (
            <div className="space-y-[18px]">
              {/* Overdue (Never silently deleted) */}
              {groupedReminders.overdue.length > 0 && (
                <section className="space-y-2.5" data-testid="reminders-group-overdue">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-sm font-extrabold text-[#DC2626] dark:text-rose-400 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      {isBn ? 'মেয়াদ পেরিয়েছে' : 'Overdue'} (
                      {isBn ? toBengaliDigits(groupedReminders.overdue.length) : groupedReminders.overdue.length})
                    </h3>
                  </div>
                  <div className="space-y-[14px]">
                    {groupedReminders.overdue.map((item) => renderReminderCard(item, 'overdue'))}
                  </div>
                </section>
              )}

              {/* Today */}
              {groupedReminders.today.length > 0 && (
                <section className="space-y-2.5" data-testid="reminders-group-today">
                  <h3 className="px-1 text-sm font-extrabold text-[#064E3B] dark:text-emerald-300">
                    {isBn ? 'আজ' : 'Today'} (
                    {isBn ? toBengaliDigits(groupedReminders.today.length) : groupedReminders.today.length})
                  </h3>
                  <div className="space-y-[14px]">
                    {groupedReminders.today.map((item) => renderReminderCard(item, 'today'))}
                  </div>
                </section>
              )}

              {/* Upcoming */}
              {groupedReminders.upcoming.length > 0 && (
                <section className="space-y-2.5" data-testid="reminders-group-upcoming">
                  <h3 className="px-1 text-sm font-extrabold text-slate-800 dark:text-slate-200">
                    {isBn ? 'আগামী' : 'Upcoming'} (
                    {isBn ? toBengaliDigits(groupedReminders.upcoming.length) : groupedReminders.upcoming.length})
                  </h3>
                  <div className="space-y-[14px]">
                    {groupedReminders.upcoming.map((item) => renderReminderCard(item, 'upcoming'))}
                  </div>
                </section>
              )}

              {/* Completed (collapsible so active items stay focused) */}
              {groupedReminders.completed.length > 0 && (
                <section className="space-y-2.5" data-testid="reminders-group-completed">
                  <button
                    type="button"
                    onClick={() => setShowCompletedReminders((prev) => !prev)}
                    className="w-full min-h-[48px] px-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <span>
                      {isBn ? 'সম্পন্ন' : 'Completed'} (
                      {isBn ? toBengaliDigits(groupedReminders.completed.length) : groupedReminders.completed.length})
                    </span>
                    {showCompletedReminders ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  {showCompletedReminders && (
                    <div className="space-y-[14px]">
                      {groupedReminders.completed.map((item) => renderReminderCard(item, 'completed'))}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. ADD / EDIT ALARM SHEET (Draft State Only — Syncs ONLY on Explicit Save) */}
      {alarmSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingAlarmId
              ? isBn
                ? 'অ্যালার্ম এডিট করুন'
                : 'Edit Alarm'
              : isBn
              ? 'নতুন অ্যালার্ম'
              : 'New Alarm'
          }
          data-testid="alarm-editor-sheet"
        >
          <form
            onSubmit={handleSaveAlarmDraft}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingAlarmId
                  ? isBn
                    ? 'অ্যালার্ম এডিট করুন'
                    : 'Edit Alarm'
                  : isBn
                  ? 'নতুন অ্যালার্ম যোগ করুন'
                  : 'Add New Alarm'}
              </h3>
              <button
                type="button"
                onClick={closeAlarmSheet}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {alarmFormError && (
              <div
                role="alert"
                className="rounded-2xl px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-[#DC2626]/30 text-[#DC2626] dark:text-rose-300 text-sm font-semibold"
              >
                {alarmFormError}
              </div>
            )}

            {/* Time Picker */}
            <div className="rounded-[20px] p-4 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
              <label
                htmlFor="alarm-draft-time"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {isBn ? 'সময়' : 'Time'}
              </label>
              <div className="flex items-center justify-between gap-3">
                <input
                  id="alarm-draft-time"
                  data-testid="alarm-draft-time"
                  type="time"
                  value={draftAlarmTime}
                  onChange={(e) => setDraftAlarmTime(e.target.value)}
                  className="min-h-[48px] px-3 rounded-xl border border-emerald-200 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-lg font-extrabold text-slate-900 dark:text-white"
                />
                <span className="text-lg font-extrabold text-[#064E3B] dark:text-emerald-300">
                  {formatBanglaTime12h(draftAlarmTime, lang)}
                </span>
              </div>
            </div>

            {/* Label + Quick Presets */}
            <div className="space-y-2">
              <label
                htmlFor="alarm-draft-label"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {isBn ? 'অ্যালার্মের নাম' : 'Alarm Label'}
              </label>
              <input
                id="alarm-draft-label"
                data-testid="alarm-draft-label"
                type="text"
                value={draftAlarmLabel}
                onChange={(e) => setDraftAlarmLabel(e.target.value)}
                placeholder={isBn ? 'যেমন: সকাল শিফট শুরু' : 'e.g. Morning shift'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
              <div className="flex flex-wrap gap-1.5">
                {(isBn ? ALARM_QUICK_LABELS_BN : ALARM_QUICK_LABELS_EN).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftAlarmLabel(preset)}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Repeat Days (All 7 including Friday) */}
            <div className="space-y-2">
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'পুনরাবৃত্তির দিন' : 'Repeat Days'}
              </span>
              <div className="grid grid-cols-7 gap-1.5">
                {ALARM_WEEKDAYS.map((w) => {
                  const selected = draftAlarmDays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      data-testid={`alarm-day-btn-${w.day}`}
                      aria-pressed={selected}
                      onClick={() => toggleDraftDay(w.day)}
                      className={`min-h-[48px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        selected
                          ? w.isFriday
                            ? 'bg-[#F59E0B] text-slate-950 shadow-xs'
                            : 'bg-[#059669] text-white shadow-xs'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isBn ? w.shortBn : w.shortEn}
                    </button>
                  );
                })}
              </div>
              {draftAlarmDays.includes(5) && (
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {isBn
                    ? 'শুক্রবার সাপ্তাহিক ছুটি — তবুও আপনার প্রয়োজনে অ্যালার্ম চালু রাখা যাবে।'
                    : 'Friday is the default weekly holiday — you can still keep an alarm active.'}
                </p>
              )}
            </div>

            {/* Draft On/Off Switch */}
            <div className="rounded-[20px] px-4 py-3 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'সেভ করার পর চালু রাখুন' : 'Keep enabled after saving'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={draftAlarmEnabled}
                onClick={() => setDraftAlarmEnabled((prev) => !prev)}
                className="min-w-[56px] min-h-[44px] flex items-center justify-end cursor-pointer"
              >
                <span
                  className={`relative w-13 h-7 rounded-full transition-colors flex items-center ${
                    draftAlarmEnabled ? 'bg-[#059669]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute w-5.5 h-5.5 rounded-full bg-white shadow transition-transform ${
                      draftAlarmEnabled ? 'translate-x-6.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* Real Audio Upload ONLY (no fake synthesized sounds) */}
            <div className="rounded-[20px] p-4 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-[#059669]" />
                  {isBn ? 'ফোন থেকে অ্যালার্ম সাউন্ড (ঐচ্ছিক)' : 'Alarm Audio File (Optional)'}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleUploadCustomTone}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isUploadingTone}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  {isUploadingTone
                    ? isBn
                      ? 'আপলোড হচ্ছে...'
                      : 'Uploading...'
                    : draftToneName
                    ? isBn
                      ? 'অডিও বদলান'
                      : 'Change Audio'
                    : isBn
                    ? 'অডিও আপলোড করুন'
                    : 'Upload Audio'}
                </button>
                {draftToneId && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewSound('draft', draftToneId)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {playingId === 'draft' ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4" />
                      )}
                      {playingId === 'draft'
                        ? isBn
                          ? 'থামান'
                          : 'Stop'
                        : isBn
                        ? 'শুনুন'
                        : 'Preview'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAlarmSound();
                        setPlayingId(null);
                        setDraftToneId(undefined);
                        setDraftToneName(undefined);
                      }}
                      className="min-h-[44px] px-3 rounded-xl text-[#DC2626] text-sm font-semibold cursor-pointer"
                    >
                      {isBn ? 'সরান' : 'Remove'}
                    </button>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                {draftToneName
                  ? `${isBn ? 'নির্বাচিত ফাইল:' : 'Selected:'} ${draftToneName}`
                  : isBn
                  ? 'অডিও না দিলে অ্যাপের ভেতর পপআপ ও ভাইব্রেশন দেখাবে।'
                  : 'Without an audio file, an in-app popup alert will be shown.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="alarm-draft-cancel"
                onClick={closeAlarmSheet}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="alarm-draft-save"
                disabled={isSavingAlarm}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {isSavingAlarm
                  ? isBn
                    ? 'সেভ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                  ? 'সংরক্ষণ করুন'
                  : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. ADD / EDIT REMINDER SHEET (Draft State Only — Syncs ONLY on Explicit Save) */}
      {remSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            editingReminderId
              ? isBn
                ? 'রিমাইন্ডার এডিট করুন'
                : 'Edit Reminder'
              : isBn
              ? 'নতুন রিমাইন্ডার'
              : 'New Reminder'
          }
          data-testid="reminder-editor-sheet"
        >
          <form
            onSubmit={handleSaveReminderDraft}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingReminderId
                  ? isBn
                    ? 'রিমাইন্ডার এডিট করুন'
                    : 'Edit Reminder'
                  : isBn
                  ? 'নতুন রিমাইন্ডার যোগ করুন'
                  : 'Add New Reminder'}
              </h3>
              <button
                type="button"
                onClick={closeReminderSheet}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {remFormError && (
              <div
                role="alert"
                className="rounded-2xl px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border border-[#DC2626]/30 text-[#DC2626] dark:text-rose-300 text-sm font-semibold"
              >
                {remFormError}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="rem-draft-title"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {isBn ? 'শিরোনাম' : 'Title'}
              </label>
              <input
                id="rem-draft-title"
                data-testid="rem-draft-title"
                type="text"
                value={draftRemTitle}
                onChange={(e) => {
                  setDraftRemTitle(e.target.value);
                  setRemFormError('');
                }}
                placeholder={isBn ? 'যেমন: বাসা ভাড়া পরিশোধ' : 'e.g. Pay house rent'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'ধরন' : 'Category'}
              </span>
              <div className="flex flex-wrap gap-2">
                {REMINDER_CATEGORY_OPTIONS.map((opt) => {
                  const selected = draftRemCategoryKey === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftRemCategoryKey(opt.id)}
                      className={`min-h-[44px] px-3.5 rounded-full text-sm font-bold transition cursor-pointer ${
                        selected
                          ? 'bg-[#059669] text-white'
                          : 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isBn ? opt.labelBn : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date (DMY with weekday preview) */}
            <div className="space-y-1.5">
              <label
                htmlFor="rem-draft-date"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {draftRemCategoryKey === 'doc_expiry'
                  ? isBn
                    ? 'মেয়াদ শেষের তারিখ (নিজে বসান)'
                    : 'Expiry Date'
                  : isBn
                  ? 'তারিখ'
                  : 'Date'}
              </label>
              <DateInputDMY
                id="rem-draft-date"
                dataTestId="rem-draft-date"
                value={draftRemDate}
                onChange={(d) => {
                  setDraftRemDate(d);
                  setRemFormError('');
                }}
                lang={lang}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
              />
              {draftRemDate && /^\d{4}-\d{2}-\d{2}$/.test(draftRemDate) && (
                <p className="text-xs font-semibold text-[#059669] dark:text-emerald-400">
                  {formatDateWithWeekday(draftRemDate, lang)}
                  {draftRemDate < todayISO && (
                    <span className="ml-2 text-[#DC2626] dark:text-rose-400">
                      ({isBn ? 'অতীতের তারিখ' : 'Past date'})
                    </span>
                  )}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setDraftRemDate(todayISO)}
                  className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? 'আজ' : 'Today'}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftRemDate(shiftDateISO(todayISO, 1))}
                  className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? 'আগামীকাল' : 'Tomorrow'}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftRemDate(shiftDateISO(todayISO, 7))}
                  className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? '৭ দিন পর' : 'In 7 days'}
                </button>
              </div>
            </div>

            {/* Optional Time */}
            <div className="space-y-1.5">
              <label
                htmlFor="rem-draft-time"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {isBn ? 'সময় (ঐচ্ছিক)' : 'Time (Optional)'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="rem-draft-time"
                  data-testid="rem-draft-time"
                  type="time"
                  value={draftRemTime}
                  onChange={(e) => setDraftRemTime(e.target.value)}
                  className="min-h-[48px] px-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
                />
                {draftRemTime && (
                  <>
                    <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300">
                      {formatBanglaTime12h(draftRemTime, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftRemTime('')}
                      className="ml-auto min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {isBn ? 'বাদ দিন' : 'Clear'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Repeat */}
            <div className="space-y-1.5">
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'পুনরাবৃত্তি (ঐচ্ছিক)' : 'Repeat (Optional)'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {REMINDER_REPEAT_OPTIONS.map((opt) => {
                  const selected = draftRemRepeat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftRemRepeat(opt.id)}
                      className={`min-h-[40px] px-3 rounded-full text-xs font-bold transition cursor-pointer ${
                        selected
                          ? 'bg-[#059669] text-white'
                          : 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isBn ? opt.labelBn : opt.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <label
                htmlFor="rem-draft-notes"
                className="block text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                {isBn ? 'নোট (ঐচ্ছিক)' : 'Notes (Optional)'}
              </label>
              <textarea
                id="rem-draft-notes"
                data-testid="rem-draft-notes"
                rows={2}
                value={draftRemNotes}
                onChange={(e) => setDraftRemNotes(e.target.value)}
                placeholder={isBn ? 'অতিরিক্ত কোনো তথ্য থাকলে লিখুন' : 'Add extra details if needed'}
                className="w-full p-3 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="rem-draft-cancel"
                onClick={closeReminderSheet}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="rem-draft-save"
                disabled={isSavingRem}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {isSavingRem
                  ? isBn
                    ? 'সেভ হচ্ছে...'
                    : 'Saving...'
                  : isBn
                  ? 'সংরক্ষণ করুন'
                  : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Local In-App Test Ringing Overlay (when parent didn't pass onTriggerAlarmModal) */}
      <AlarmRingingOverlay
        ringingAlarm={testRingingAlarm}
        lang={lang}
        onDismiss={() => {
          stopAlarmSound();
          setTestRingingAlarm(null);
        }}
        onSnooze={() => {
          stopAlarmSound();
          setTestRingingAlarm(null);
          showNotice(
            isBn ? 'পরীক্ষামূলক অ্যালার্ম স্নুজ করা হয়েছে' : 'Test alert snoozed'
          );
        }}
      />
    </div>
  );
};

// Preserved export: Used by App.tsx for real ringing alarm modal (cleaned zero English leak in BN mode)
export interface AlarmRingingOverlayProps {
  ringingAlarm: AlarmItem | null;
  lang?: Language;
  onDismiss: () => void;
  onSnooze: () => void;
}

export const AlarmRingingOverlay: React.FC<AlarmRingingOverlayProps> = ({
  ringingAlarm,
  lang = 'bn',
  onDismiss,
  onSnooze,
}) => {
  if (!ringingAlarm) return null;
  const isBn = lang === 'bn';

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      data-testid="alarm-ringing-overlay"
    >
      <div className="w-full max-w-sm rounded-[28px] overflow-hidden bg-gradient-to-b from-[#064E3B] to-[#047857] text-white shadow-2xl border border-emerald-300/30 p-6 text-center space-y-5">
        <div className="mx-auto w-20 h-20 rounded-full bg-white/15 flex items-center justify-center animate-pulse">
          <BellRing className="w-10 h-10 text-[#F59E0B]" />
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-bold text-emerald-100">
            {isBn ? 'অ্যালার্ম বাজছে' : 'Alarm Ringing'}
          </p>
          <p className="text-3xl font-extrabold tabular-nums">
            {formatBanglaTime12h(ringingAlarm.time, lang)}
          </p>
          <p className="text-lg font-bold break-words">
            {ringingAlarm.label || (isBn ? 'কাজের অ্যালার্ম' : 'Work Alarm')}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            data-testid="alarm-ringing-snooze"
            onClick={onSnooze}
            className="min-h-[52px] rounded-2xl bg-[#F59E0B] text-slate-950 text-sm font-extrabold active:scale-[0.98] transition cursor-pointer"
          >
            {isBn ? '৫ মিনিট পর' : 'Snooze 5m'}
          </button>
          <button
            type="button"
            data-testid="alarm-ringing-dismiss"
            onClick={onDismiss}
            className="min-h-[52px] rounded-2xl bg-white text-[#064E3B] text-sm font-extrabold active:scale-[0.98] transition cursor-pointer"
          >
            {isBn ? 'বন্ধ করুন' : 'Dismiss'}
          </button>
        </div>
      </div>
    </div>
  );
};
