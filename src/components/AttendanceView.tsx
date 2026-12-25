import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit2,
  FileBarChart2,
  Flame,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Language,
  LeaveApplication,
  LeaveApplicationType,
  LeaveCategory,
  OvertimeRecord,
} from '../types';
import {
  addHoursToTime,
  calculateOvertimeEstimate,
  evaluateMonthlyBonusLockForDate,
  formatBDT,
  formatNumber,
  getDefaultDateForMonth,
  getPublicHolidayForDate,
  isFutureDate,
  isFutureMonth,
  isWeeklyOrPublicHoliday,
  resolveWorkerShiftForDate,
  roundCurrency,
  toBengaliDigits,
  validateNotBeforeJoiningDate,
} from '../utils/calculations';
import {
  getCalendarCellBadgeMeta,
  getRemindersForCalendarMonth,
  stepMonthISO,
} from '../utils/calendarReminders';
import {
  formatDateWithWeekday,
  formatMonthLabel,
} from '../utils/i18n';
import { CalendarDateReminderSection } from './CalendarDateReminderSection';
import { MissingRecordsSection } from './MissingRecordsSection';
import { parseIncrementEntriesFromDocuments } from '../utils/salaryV2';
import {
  buildAttendanceCalendarGrid,
  buildLeaveAllowanceDocumentPayload,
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
  getLeaveAllowanceStorageKey,
  getOtGoalStorageKey,
  LEAVE_ALLOWANCE_DOC_MIME,
  OT_GOAL_DOC_MIME,
  parseLeaveAllowanceFromDocuments,
  parseOtGoalFromDocuments,
  type AttendanceCalendarCell,
  type MonthlyOtGoalConfig,
  type YearlyLeaveAllowanceConfig,
} from '../utils/attendanceV2';
import { DateInputDMY } from './DateInputDMY';
import {
  isRecordAddedByXona,
  preserveXonaSourceMarkerOnEdit,
  stripXonaSourceMarker,
  XONA_SOURCE_BADGE_BN,
  XONA_SOURCE_BADGE_EN,
  type XonaHighlightTarget,
} from '../utils/xonaSourceTag';

export interface AttendanceViewProps {
  initialSelectedDate?: string;
  initialSubTab?: 'attendance' | 'overtime';
  onSubTabChange?: (tab: 'attendance' | 'overtime') => void;
  onOpenSettings?: () => void;
  onOpenReports?: () => void;
  highlightTarget?: XonaHighlightTarget | null;
}

const WEEKDAY_HEADERS: Array<{ bn: string; en: string; isFriday?: boolean }> = [
  { bn: 'শনি', en: 'Sat' },
  { bn: 'রবি', en: 'Sun' },
  { bn: 'সোম', en: 'Mon' },
  { bn: 'মঙ্গল', en: 'Tue' },
  { bn: 'বুধ', en: 'Wed' },
  { bn: 'বৃহঃ', en: 'Thu' },
  { bn: 'শুক্র', en: 'Fri', isFriday: true },
];

const ATTENDANCE_STATUS_CHOICES: Array<{
  id: AttendanceStatus;
  labelBn: string;
  labelEn: string;
  shortBn: string;
  shortEn: string;
}> = [
  { id: 'present', labelBn: 'উপস্থিত', labelEn: 'Present', shortBn: 'উপস্থিত', shortEn: 'Present' },
  { id: 'late', labelBn: 'দেরি', labelEn: 'Late', shortBn: 'দেরি', shortEn: 'Late' },
  { id: 'absent', labelBn: 'অনুপস্থিত', labelEn: 'Absent', shortBn: 'অনুপস্থিত', shortEn: 'Absent' },
  {
    id: 'approved_leave',
    labelBn: 'অনুমোদিত ছুটি',
    labelEn: 'Approved Leave',
    shortBn: 'ছুটি',
    shortEn: 'Leave',
  },
  {
    id: 'weekly_holiday',
    labelBn: 'সাপ্তাহিক ছুটি',
    labelEn: 'Weekly Holiday',
    shortBn: 'সাপ্তাহিক ছুটি',
    shortEn: 'Weekly Off',
  },
  {
    id: 'public_holiday',
    labelBn: 'সরকারি ছুটি',
    labelEn: 'Public Holiday',
    shortBn: 'সরকারি ছুটি',
    shortEn: 'Public Off',
  },
];

const LEAVE_CATEGORY_OPTIONS: Array<{ id: LeaveCategory; labelBn: string; labelEn: string }> = [
  { id: 'casual', labelBn: 'নৈমিত্তিক ছুটি', labelEn: 'Casual Leave' },
  { id: 'sick', labelBn: 'অসুস্থতার ছুটি', labelEn: 'Sick Leave' },
  { id: 'festival', labelBn: 'উৎসব ছুটি', labelEn: 'Festival Leave' },
  { id: 'earned', labelBn: 'অর্জিত ছুটি', labelEn: 'Earned Leave' },
  { id: 'maternity', labelBn: 'মাতৃত্বকালীন ছুটি', labelEn: 'Maternity Leave' },
  { id: 'unpaid', labelBn: 'বিনা বেতনে ছুটি', labelEn: 'Unpaid Leave' },
];

const PLANNED_LEAVE_TYPE_OPTIONS: Array<{
  id: LeaveApplicationType;
  labelBn: string;
  labelEn: string;
}> = [
  { id: 'casual', labelBn: 'নৈমিত্তিক ছুটি', labelEn: 'Casual' },
  { id: 'sick', labelBn: 'অসুস্থতা ছুটি', labelEn: 'Sick' },
  { id: 'festival', labelBn: 'উৎসব ছুটি', labelEn: 'Festival' },
  { id: 'earned', labelBn: 'অর্জিত ছুটি', labelEn: 'Earned' },
];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

function useCountUpNumber(target: number, durationMs = 600): number {
  const reducedMotion = usePrefersReducedMotion();
  const [value, setValue] = useState(() => (Number.isFinite(target) ? target : 0));
  const rafRef = useRef<number | null>(null);
  const startValRef = useRef<number>(target);

  useEffect(() => {
    const safeTarget = Number.isFinite(target) ? target : 0;
    if (reducedMotion || typeof window === 'undefined') {
      startValRef.current = safeTarget;
      setValue(safeTarget);
      return;
    }

    const from = startValRef.current;
    if (Math.abs(safeTarget - from) < 0.01) {
      setValue(safeTarget);
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (safeTarget - from) * eased;
      setValue(current);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        startValRef.current = safeTarget;
        setValue(safeTarget);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      startValRef.current = safeTarget;
    };
  }, [target, durationMs, reducedMotion]);

  return value;
}

function formatOtHoursText(hours: number, totalMinutes: number | undefined, lang: Language): string {
  const mins =
    totalMinutes && totalMinutes > 0
      ? Math.round(totalMinutes)
      : Math.round((Number(hours) || 0) * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) {
    return `${formatNumber(h, lang)} ${lang === 'bn' ? 'ঘণ্টা' : 'hrs'}`;
  }
  if (h === 0) {
    return `${formatNumber(m, lang)} ${lang === 'bn' ? 'মিনিট' : 'mins'}`;
  }
  return `${formatNumber(h, lang)} ${lang === 'bn' ? 'ঘণ্টা' : 'hrs'} ${formatNumber(m, lang)} ${
    lang === 'bn' ? 'মিনিট' : 'mins'
  }`;
}

function getStatusBadgeMeta(status: AttendanceStatus, lang: Language): {
  label: string;
  pillClass: string;
} {
  switch (status) {
    case 'present':
      return {
        label: lang === 'bn' ? 'উপস্থিত' : 'Present',
        pillClass:
          'bg-emerald-100 text-[#064E3B] border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
      };
    case 'late':
      return {
        label: lang === 'bn' ? 'দেরি' : 'Late',
        pillClass:
          'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
      };
    case 'absent':
      return {
        label: lang === 'bn' ? 'অনুপস্থিত' : 'Absent',
        pillClass:
          'bg-rose-100 text-[#DC2626] border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
      };
    case 'approved_leave':
      return {
        label: lang === 'bn' ? 'অনুমোদিত ছুটি' : 'Approved Leave',
        pillClass:
          'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
      };
    case 'weekly_holiday':
      return {
        label: lang === 'bn' ? 'সাপ্তাহিক ছুটি' : 'Weekly Off',
        pillClass:
          'bg-emerald-50 text-slate-700 border-[#D1FAE5] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      };
    case 'public_holiday':
      return {
        label: lang === 'bn' ? 'সরকারি ছুটি' : 'Public Holiday',
        pillClass:
          'bg-amber-100 text-amber-950 border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800',
      };
  }
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  initialSelectedDate,
  initialSubTab,
  onSubTabChange,
  onOpenSettings,
  onOpenReports,
  highlightTarget,
}) => {
  const {
    user,
    cloudDataLoaded,
    isDemoMode,
    todayISO,
    currentMonthISO,
    selectedMonth,
    setSelectedMonth,
    lang,
    profile,
    attendance,
    overtime,
    leaveApplications,
    salaryRecords,
    payments,
    reminders,
    documents,
    isProfileSetupIncomplete,
    reopenOnboarding,
    saveAttendance,
    deleteAttendance,
    saveOvertime,
    deleteOvertime,
    saveLeaveApplication,
    deleteLeaveApplication,
    saveVaultDocument,
    deleteVaultDocument,
  } = useData();

  const [subTab, setSubTab] = useState<'attendance' | 'overtime'>(initialSubTab || 'attendance');

  useEffect(() => {
    if (initialSubTab && initialSubTab !== subTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleChangeSubTab = (next: 'attendance' | 'overtime') => {
    setSubTab(next);
    onSubTabChange?.(next);
  };

  type OtUndoAction =
    | { kind: 'create'; date: string; approvedHours: number; estimatedEarnings: number }
    | { kind: 'update'; id: string; prevRecord: OvertimeRecord };

  const [toastMsg, setToastMsg] = useState('');
  const [otUndoAction, setOtUndoAction] = useState<OtUndoAction | null>(null);
  const [otUndoBusy, setOtUndoBusy] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const showLocalToast = (msg: string, undoAction?: OtUndoAction | null, durationMs = 3600) => {
    setToastMsg(msg);
    setOtUndoAction(undoAction || null);
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        setToastMsg('');
        setOtUndoAction(null);
        toastTimerRef.current = null;
      }, durationMs);
    }
  };

  const increments = useMemo(() => parseIncrementEntriesFromDocuments(documents), [documents]);

  const summary = useMemo(
    () =>
      computeUnifiedAttendanceSummary({
        month: selectedMonth,
        profile,
        attendance,
        overtime,
        leaveApplications,
        salaryRecords,
        payments,
        increments,
      }),
    [selectedMonth, profile, attendance, overtime, leaveApplications, salaryRecords, payments, increments]
  );

  const bonusState = useMemo(
    () =>
      computeUnifiedBonusState({
        month: selectedMonth,
        profile,
        attendance,
      }),
    [selectedMonth, profile, attendance]
  );

  const calendarGrid = useMemo(
    () =>
      buildAttendanceCalendarGrid({
        month: selectedMonth,
        todayISO,
        lang,
        attendance,
        overtime,
        leaveApplications,
        weeklyHolidayDay: profile.weeklyHolidayDay || 'friday',
      }),
    [selectedMonth, todayISO, lang, attendance, overtime, leaveApplications, profile.weeklyHolidayDay]
  );

  const selectedYear = Number(selectedMonth.slice(0, 4)) || Number(todayISO.slice(0, 4)) || 2026;

  // Leave Allowance & Strict Forecast
  const [allowanceRefreshTick, setAllowanceRefreshTick] = useState(0);
  const savedAllowance = useMemo(
    () =>
      parseLeaveAllowanceFromDocuments({
        documents,
        year: selectedYear,
        uid: user?.uid,
      }),
    [documents, selectedYear, user?.uid, allowanceRefreshTick]
  );

  const leaveForecast = useMemo(
    () =>
      computeStrictLeaveForecast({
        year: selectedYear,
        allowanceConfig: savedAllowance,
        attendance,
        leaveApplications,
      }),
    [selectedYear, savedAllowance, attendance, leaveApplications]
  );

  const [isLeaveCardExpanded, setIsLeaveCardExpanded] = useState(false);
  const [isQuotaFormOpen, setIsQuotaFormOpen] = useState(false);
  const [quotaCasual, setQuotaCasual] = useState('');
  const [quotaSick, setQuotaSick] = useState('');
  const [quotaFestival, setQuotaFestival] = useState('');
  const [quotaEarned, setQuotaEarned] = useState('');
  const [quotaError, setQuotaError] = useState('');
  const [quotaSaving, setQuotaSaving] = useState(false);

  const handleOpenQuotaForm = () => {
    setQuotaCasual(savedAllowance ? String(savedAllowance.casual) : '');
    setQuotaSick(savedAllowance ? String(savedAllowance.sick) : '');
    setQuotaFestival(savedAllowance ? String(savedAllowance.festival) : '');
    setQuotaEarned(savedAllowance ? String(savedAllowance.earned) : '');
    setQuotaError('');
    setIsQuotaFormOpen(true);
  };

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    const parseNonNeg = (raw: string) => {
      if (!raw.trim()) return 0;
      const num = Number(raw);
      return Number.isFinite(num) && num >= 0 ? Math.min(365, Math.round(num)) : NaN;
    };
    const casual = parseNonNeg(quotaCasual);
    const sick = parseNonNeg(quotaSick);
    const festival = parseNonNeg(quotaFestival);
    const earned = parseNonNeg(quotaEarned);
    if ([casual, sick, festival, earned].some((n) => Number.isNaN(n))) {
      setQuotaError(
        lang === 'bn' ? 'সঠিক দিনের সংখ্যা লিখুন (০ বা বেশি)।' : 'Enter valid non-negative days.'
      );
      return;
    }
    if (casual + sick + festival + earned === 0) {
      setQuotaError(
        lang === 'bn'
          ? 'অন্তত একটি ছুটির কোটা ০-এর বেশি দিন লিখুন।'
          : 'Please enter at least one leave quota greater than 0.'
      );
      return;
    }

    setQuotaSaving(true);
    setQuotaError('');
    try {
      const config: YearlyLeaveAllowanceConfig = {
        year: selectedYear,
        casual,
        sick,
        festival,
        earned,
        updatedAtISO: new Date().toISOString(),
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem(getLeaveAllowanceStorageKey(user?.uid, selectedYear), JSON.stringify(config));
      }
      const existingDocs = documents.filter((d) => {
        if (d.fileType !== LEAVE_ALLOWANCE_DOC_MIME) return false;
        try {
          const parsed = JSON.parse(d.fileData || '{}') as { year?: number };
          return Number(parsed.year) === selectedYear;
        } catch {
          return false;
        }
      });
      for (const oldDoc of existingDocs) {
        await deleteVaultDocument(oldDoc.id);
      }
      await saveVaultDocument(buildLeaveAllowanceDocumentPayload(config));
      setAllowanceRefreshTick((t) => t + 1);
      setIsQuotaFormOpen(false);
      showLocalToast(
        lang === 'bn'
          ? `${toBengaliDigits(selectedYear)} সালের ছুটির কোটা সংরক্ষিত হয়েছে।`
          : `Leave quota saved for ${selectedYear}.`
      );
    } finally {
      setQuotaSaving(false);
    }
  };

  // ==================== DAY BOTTOM SHEET / MODAL STATE ====================
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [calendarReminderDate, setCalendarReminderDate] = useState<string>(() =>
    getDefaultDateForMonth(selectedMonth, todayISO)
  );

  useEffect(() => {
    if (!calendarReminderDate || !calendarReminderDate.startsWith(selectedMonth)) {
      setCalendarReminderDate(getDefaultDateForMonth(selectedMonth, todayISO));
    }
  }, [selectedMonth, todayISO, calendarReminderDate]);

  const monthReminderByDateMap = useMemo(() => {
    const entries = getRemindersForCalendarMonth(reminders, selectedMonth);
    const map = new Map<string, typeof reminders>();
    for (const { item, effectiveDate } of entries) {
      const list = map.get(effectiveDate) || [];
      list.push(item);
      map.set(effectiveDate, list);
    }
    return map;
  }, [reminders, selectedMonth]);
  const [isSheetEditing, setIsSheetEditing] = useState(true);
  const [sheetStatus, setSheetStatus] = useState<AttendanceStatus>('present');
  const [sheetLeaveCat, setSheetLeaveCat] = useState<LeaveCategory>('casual');
  const [sheetOtHours, setSheetOtHours] = useState<number>(0);
  const [sheetHasBonus, setSheetHasBonus] = useState<boolean>(true);
  const [sheetNotes, setSheetNotes] = useState<string>('');
  const [sheetPlannedLeaveType, setSheetPlannedLeaveType] = useState<LeaveApplicationType>('casual');
  const [sheetPlannedReason, setSheetPlannedReason] = useState<string>('');
  const [sheetError, setSheetError] = useState<string>('');
  const [sheetSaving, setSheetSaving] = useState<boolean>(false);
  const [confirmDeleteSheet, setConfirmDeleteSheet] = useState<boolean>(false);

  const dedupedMonthAttendance = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const cell of calendarGrid.cells) {
      if (cell.savedRecord) {
        map.set(cell.dateISO, cell.savedRecord);
      }
    }
    return map;
  }, [calendarGrid.cells]);

  const otByDateMap = useMemo(() => {
    const map = new Map<string, OvertimeRecord[]>();
    for (const rec of overtime) {
      if (!rec.date) continue;
      const arr = map.get(rec.date) || [];
      arr.push(rec);
      map.set(rec.date, arr);
    }
    return map;
  }, [overtime]);

  const plannedByDateMap = useMemo(() => {
    const map = new Map<string, LeaveApplication>();
    for (const cell of calendarGrid.cells) {
      if (cell.plannedLeave) {
        map.set(cell.dateISO, cell.plannedLeave);
      }
    }
    return map;
  }, [calendarGrid.cells]);

  const openDaySheet = (dateISO: string) => {
    if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return;
    const m = dateISO.slice(0, 7);
    if (m !== selectedMonth) {
      setSelectedMonth(m);
    }
    const existingAtt = dedupedMonthAttendance.get(dateISO) || attendance.find((a) => a.date === dateISO);
    const existingOts = otByDateMap.get(dateISO) || [];
    const existingPlanned = plannedByDateMap.get(dateISO);
    const isFuture = isFutureDate(dateISO, todayISO);
    const holidayCheck = isWeeklyOrPublicHoliday(dateISO, profile.weeklyHolidayDay || 'friday');

    setCalendarReminderDate(dateISO);
    setSheetDate(dateISO);
    setSheetError('');
    setConfirmDeleteSheet(false);

    if (isFuture) {
      if (existingPlanned) {
        setIsSheetEditing(false);
        setSheetPlannedLeaveType(existingPlanned.leaveType || 'casual');
        setSheetPlannedReason(existingPlanned.reason || '');
      } else {
        setIsSheetEditing(true);
        setSheetPlannedLeaveType('casual');
        setSheetPlannedReason('');
      }
      return;
    }

    if (existingAtt) {
      setIsSheetEditing(false);
      setSheetStatus(existingAtt.status);
      setSheetLeaveCat(
        existingAtt.leaveCategory && existingAtt.leaveCategory !== 'none'
          ? existingAtt.leaveCategory
          : 'casual'
      );
      const totalDayOt = roundCurrency(
        existingOts.reduce((s, r) => s + (Number(r.approvedHours) || 0), 0)
      );
      setSheetOtHours(totalDayOt);
      setSheetHasBonus(
        bonusState.isEnabled ? existingAtt.hasAttendanceBonus !== false : false
      );
      setSheetNotes(stripXonaSourceMarker(existingAtt.notes));
    } else {
      setIsSheetEditing(true);
      const defaultStatus: AttendanceStatus = holidayCheck.isWeeklyHoliday
        ? 'weekly_holiday'
        : holidayCheck.isPublicHoliday
        ? 'public_holiday'
        : 'present';
      setSheetStatus(defaultStatus);
      setSheetLeaveCat('casual');
      setSheetOtHours(0);
      setSheetHasBonus(bonusState.isEnabled);
      setSheetNotes('');
    }
  };

  useEffect(() => {
    if (highlightTarget?.id?.startsWith('att_')) return;
    if (initialSelectedDate && /^\d{4}-\d{2}-\d{2}$/.test(initialSelectedDate)) {
      if (subTab === 'overtime') {
        setOtDate(initialSelectedDate);
      } else {
        openDaySheet(initialSelectedDate);
      }
    }
  }, [initialSelectedDate]);

  const [highlightedRecordId, setHighlightedRecordId] = useState<string | null>(null);
  useEffect(() => {
    const targetId = highlightTarget?.id;
    if (!targetId) return;
    const isOtTarget =
      targetId.startsWith('overtime_') || overtime.some((r) => r.id === targetId);
    const isAttTarget =
      targetId.startsWith('att_') || attendance.some((r) => r.id === targetId);
    if (!isOtTarget && !isAttTarget) return;

    if (isOtTarget && subTab !== 'overtime') {
      setSubTab('overtime');
    } else if (isAttTarget && !isOtTarget && subTab !== 'attendance') {
      setSubTab('attendance');
    }
    setHighlightedRecordId(targetId);
    if (typeof window === 'undefined') return;
    const selector = isOtTarget
      ? `[data-testid="ot-entry-row-${targetId}"]`
      : `[data-testid="att-log-row-${targetId}"]`;
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(selector);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
    const clearTimer = window.setTimeout(() => {
      setHighlightedRecordId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTarget?.token, highlightTarget?.id, attendance, overtime]);

  const sheetIsFuture = sheetDate ? isFutureDate(sheetDate, todayISO) : false;
  const sheetExistingAtt = sheetDate && !sheetIsFuture
    ? dedupedMonthAttendance.get(sheetDate) || attendance.find((a) => a.date === sheetDate)
    : undefined;
  const sheetExistingPlanned = sheetDate ? plannedByDateMap.get(sheetDate) : undefined;
  const sheetExistingOts = sheetDate ? otByDateMap.get(sheetDate) || [] : [];
  const sheetPublicHoliday = sheetDate ? getPublicHolidayForDate(sheetDate) : undefined;
  const sheetBonusLock = useMemo(() => {
    if (!sheetDate || !bonusState.isEnabled) return { isAlreadyMissedInMonth: false };
    return evaluateMonthlyBonusLockForDate({
      targetDate: sheetDate,
      recordsForMonth: attendance,
      profile,
    });
  }, [sheetDate, bonusState.isEnabled, attendance, profile]);

  const sheetFridayWorkNote = useMemo(() => {
    if (!sheetDate || sheetIsFuture) return null;
    return evaluateFridayWorkNote({
      dateISO: sheetDate,
      status: sheetStatus,
      weeklyHolidayDay: profile.weeklyHolidayDay || 'friday',
      lang,
    }).softNote;
  }, [sheetDate, sheetIsFuture, sheetStatus, profile.weeklyHolidayDay, lang]);

  const handleSaveDaySheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetDate) return;
    setSheetError('');

    if (isProfileSetupIncomplete) {
      try {
        localStorage.setItem(
          'shromik_sathi_pending_quick_entry_v1',
          JSON.stringify({
            source: 'attendance',
            date: sheetDate,
            status: sheetStatus,
            leaveCategory: sheetStatus === 'approved_leave' ? sheetLeaveCat : 'none',
            otHours: sheetOtHours,
            hasBonus: bonusState.isEnabled ? sheetHasBonus : undefined,
            notes: sheetNotes.trim(),
          })
        );
      } catch {
        // ignore storage errors
      }
      reopenOnboarding();
      return;
    }

    const joiningGuard = validateNotBeforeJoiningDate(sheetDate, profile.joiningDate, lang);
    if (!joiningGuard.valid) {
      setSheetError(joiningGuard.error || '');
      return;
    }

    setSheetSaving(true);
    try {
      if (sheetIsFuture) {
        await saveLeaveApplication(
          {
            startDate: sheetDate,
            endDate: sheetDate,
            totalDays: 1,
            leaveType: sheetPlannedLeaveType,
            reason: sheetPlannedReason.trim(),
            status: 'planned',
          },
          sheetExistingPlanned?.id
        );
        setSheetDate(null);
        showLocalToast(
          lang === 'bn'
            ? `${formatDateWithWeekday(sheetDate, 'bn')} তারিখের পরিকল্পিত ছুটি সংরক্ষিত হয়েছে।`
            : `Planned leave saved for ${formatDateWithWeekday(sheetDate, 'en')}.`
        );
        return;
      }

      const isWorking = sheetStatus === 'present' || sheetStatus === 'late';
      const shiftInfo = resolveWorkerShiftForDate(profile, sheetDate, sheetOtHours);
      const effectiveBonus =
        bonusState.isEnabled && !sheetBonusLock.isAlreadyMissedInMonth && isWorking
          ? sheetHasBonus
          : undefined;

      await saveAttendance(
        {
          date: sheetDate,
          month: sheetDate.slice(0, 7),
          status: sheetStatus,
          leaveCategory: sheetStatus === 'approved_leave' ? sheetLeaveCat : 'none',
          checkIn: isWorking ? shiftInfo.officeStartTime : '',
          checkOut: isWorking ? shiftInfo.defaultEndTime : '',
          notes: preserveXonaSourceMarkerOnEdit(
            sheetNotes,
            isRecordAddedByXona(sheetExistingAtt?.id, sheetExistingAtt?.notes),
            240
          ),
          hasAttendanceBonus: effectiveBonus,
        },
        sheetExistingAtt?.id
      );

      // Handle OT from the day sheet cleanly with exact-to-paisa calculation
      if (isWorking && sheetOtHours > 0) {
        const calc = computeOtEntryCalculation({
          profile,
          hours: sheetOtHours,
          isHolidayDouble: false,
        });
        const primaryOt = sheetExistingOts[0];
        await saveOvertime(
          {
            date: sheetDate,
            month: sheetDate.slice(0, 7),
            startTime: shiftInfo.officeStartTime,
            endTime: addHoursToTime(shiftInfo.officeStartTime, 9 + sheetOtHours),
            breakMinutes: 0,
            totalMinutes: Math.round(sheetOtHours * 60),
            approvedHours: sheetOtHours,
            basicSalarySnapshot: calc.wageBase,
            divisorSnapshot: calc.divisor,
            multiplierSnapshot: calc.multiplier,
            hourlyRateSnapshot: calc.hourlyRate,
            estimatedEarnings: calc.estimatedEarnings,
            notes: primaryOt?.notes || sheetNotes.trim(),
          },
          primaryOt?.id
        );
      } else if ((!isWorking || sheetOtHours === 0) && sheetExistingOts.length > 0 && isSheetEditing) {
        // If user explicitly set OT to 0 or changed status to Absent/Leave/Holiday while editing
        for (const otRec of sheetExistingOts) {
          await deleteOvertime(otRec.id);
        }
      }

      setSheetDate(null);
      showLocalToast(
        lang === 'bn'
          ? `${formatDateWithWeekday(sheetDate, 'bn')} তারিখের হাজিরা সংরক্ষিত হয়েছে।`
          : `Attendance saved for ${formatDateWithWeekday(sheetDate, 'en')}.`
      );
    } finally {
      setSheetSaving(false);
    }
  };

  const handleConfirmDeleteSheet = async () => {
    if (!sheetDate) return;
    setSheetSaving(true);
    try {
      if (sheetIsFuture && sheetExistingPlanned) {
        await deleteLeaveApplication(sheetExistingPlanned.id);
        setSheetDate(null);
        showLocalToast(
          lang === 'bn' ? 'পরিকল্পিত ছুটি মুছে ফেলা হয়েছে।' : 'Planned leave deleted.'
        );
        return;
      }
      if (sheetExistingAtt) {
        await deleteAttendance(sheetExistingAtt.id);
      }
      for (const otRec of sheetExistingOts) {
        await deleteOvertime(otRec.id);
      }
      setSheetDate(null);
      showLocalToast(
        lang === 'bn' ? 'হাজিরার তথ্য মুছে ফেলা হয়েছে।' : 'Attendance entry deleted.'
      );
    } finally {
      setSheetSaving(false);
    }
  };

  // Resume pending quick entry after onboarding completion
  useEffect(() => {
    if (isProfileSetupIncomplete) return;
    let raw: string | null = null;
    try {
      raw = localStorage.getItem('shromik_sathi_pending_quick_entry_v1');
    } catch {
      return;
    }
    if (!raw) return;

    try {
      const pending = JSON.parse(raw) as {
        source?: string;
        date?: string;
        status?: AttendanceStatus;
        leaveCategory?: LeaveCategory;
        otHours?: number;
        hasBonus?: boolean;
        notes?: string;
      };
      if (pending.source !== 'attendance' && pending.source !== 'overtime') return;
      localStorage.removeItem('shromik_sathi_pending_quick_entry_v1');
      const targetDate = pending.date || todayISO;
      if (isFutureDate(targetDate, todayISO)) return;

      const targetStatus: AttendanceStatus = pending.status || 'present';
      const targetHours = Number(pending.otHours) || 0;
      const shiftInfo = resolveWorkerShiftForDate(profile, targetDate, targetHours);

      void (async () => {
        if (pending.source === 'attendance') {
          const existingAtt = attendance.find((a) => a.date === targetDate);
          await saveAttendance(
            {
              date: targetDate,
              month: targetDate.slice(0, 7),
              status: targetStatus,
              leaveCategory: targetStatus === 'approved_leave' ? pending.leaveCategory || 'casual' : 'none',
              checkIn: targetStatus === 'present' || targetStatus === 'late' ? shiftInfo.officeStartTime : '',
              checkOut: targetStatus === 'present' || targetStatus === 'late' ? shiftInfo.defaultEndTime : '',
              notes: pending.notes || '',
              hasAttendanceBonus:
                bonusState.isEnabled && (targetStatus === 'present' || targetStatus === 'late')
                  ? pending.hasBonus ?? true
                  : undefined,
            },
            existingAtt?.id
          );
        }
        if (targetHours > 0) {
          const wageBase = profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;
          const customRate =
            profile.otCalculationMode === 'manual' && (profile.otCustomHourlyRate || 0) > 0
              ? profile.otCustomHourlyRate
              : undefined;
          const est = calculateOvertimeEstimate(
            wageBase,
            profile.otDivisor || 208,
            profile.otMultiplier || 2,
            targetHours,
            customRate
          );
          const existingOt = overtime.find((o) => o.date === targetDate);
          await saveOvertime(
            {
              date: targetDate,
              month: targetDate.slice(0, 7),
              startTime: shiftInfo.officeStartTime,
              endTime: addHoursToTime(shiftInfo.officeStartTime, 9 + targetHours),
              breakMinutes: 0,
              totalMinutes: Math.round(targetHours * 60),
              approvedHours: targetHours,
              basicSalarySnapshot: wageBase,
              divisorSnapshot: profile.otDivisor || 208,
              multiplierSnapshot: profile.otMultiplier || 2,
              hourlyRateSnapshot: est.hourlyRate,
              estimatedEarnings: est.estimatedEarnings,
              notes: pending.notes || '',
            },
            existingOt?.id
          );
        }
      })();
    } catch {
      // ignore malformed pending entry
    }
  }, [isProfileSetupIncomplete]);

  // ==================== MONTHLY ATTENDANCE LOG LIST ====================
  const monthlyLogItems = useMemo(() => {
    const items: Array<
      | { kind: 'attendance'; date: string; record: AttendanceRecord; otHours: number }
      | { kind: 'planned'; date: string; leave: LeaveApplication }
    > = [];

    for (const cell of calendarGrid.cells) {
      if (cell.savedRecord) {
        items.push({
          kind: 'attendance',
          date: cell.dateISO,
          record: cell.savedRecord,
          otHours: cell.otHours,
        });
      } else if (cell.plannedLeave) {
        items.push({
          kind: 'planned',
          date: cell.dateISO,
          leave: cell.plannedLeave,
        });
      }
    }

    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [calendarGrid.cells]);

  // ==================== OVERTIME SUB-TAB STATE ====================
  const reducedMotion = usePrefersReducedMotion();
  const latestOvertimeRef = useRef<OvertimeRecord[]>(overtime);
  latestOvertimeRef.current = overtime;

  const defaultOtDate = getDefaultDateForMonth(selectedMonth, todayISO);
  const [otDate, setOtDate] = useState<string>(defaultOtDate);
  const [otEditingId, setOtEditingId] = useState<string | null>(null);
  const [otIsUnlocked, setOtIsUnlocked] = useState<boolean>(true);
  const [otHours, setOtHours] = useState<number>(2);
  const [otHolidayDouble, setOtHolidayDouble] = useState<boolean>(false);
  const [otNotes, setOtNotes] = useState<string>('');
  const [otError, setOtError] = useState<string>('');
  const [otSaving, setOtSaving] = useState<boolean>(false);
  const [confirmDeleteOtId, setConfirmDeleteOtId] = useState<string | null>(null);
  const otFormRef = useRef<HTMLFormElement | null>(null);

  // OT Goal state (user-set only — never invented)
  const [otGoalTick, setOtGoalTick] = useState(0);
  const [isOtGoalFormOpen, setIsOtGoalFormOpen] = useState(false);
  const [otGoalInput, setOtGoalInput] = useState('');
  const [otGoalError, setOtGoalError] = useState('');
  const [otGoalSaving, setOtGoalSaving] = useState(false);
  const [showOtGoalConfetti, setShowOtGoalConfetti] = useState(false);
  const [isOtHeatmapExpanded, setIsOtHeatmapExpanded] = useState(false);
  const prevGoalCompletedRef = useRef<boolean>(false);

  const savedOtGoal = useMemo(
    () =>
      parseOtGoalFromDocuments({
        documents,
        month: selectedMonth,
        uid: user?.uid,
      }),
    [documents, selectedMonth, user?.uid, otGoalTick]
  );

  const otGoalProgress = useMemo(
    () =>
      computeOtGoalProgress({
        currentHours: summary.otHours,
        targetHours: savedOtGoal?.targetHours,
      }),
    [summary.otHours, savedOtGoal?.targetHours]
  );

  // Trigger lightweight confetti burst ONCE per goal completion
  useEffect(() => {
    const celebKey = `shromik_sathi_ot_goal_celebrated_${user?.uid || 'local'}_${selectedMonth}_${
      savedOtGoal?.targetHours || 0
    }`;
    if (!otGoalProgress.hasGoal || !otGoalProgress.isCompleted) {
      prevGoalCompletedRef.current = false;
      setShowOtGoalConfetti(false);
      return;
    }

    let alreadyCelebrated = false;
    try {
      alreadyCelebrated = sessionStorage.getItem(celebKey) === '1';
    } catch {
      alreadyCelebrated = false;
    }

    if (!prevGoalCompletedRef.current && !alreadyCelebrated && !reducedMotion) {
      prevGoalCompletedRef.current = true;
      try {
        sessionStorage.setItem(celebKey, '1');
      } catch {
        // ignore storage restrictions
      }
      setShowOtGoalConfetti(true);
      const timer = window.setTimeout(() => {
        setShowOtGoalConfetti(false);
      }, 1900);
      return () => window.clearTimeout(timer);
    }
    prevGoalCompletedRef.current = true;
  }, [otGoalProgress.hasGoal, otGoalProgress.isCompleted, selectedMonth, savedOtGoal?.targetHours, user?.uid, reducedMotion]);

  useEffect(() => {
    setIsOtGoalFormOpen(false);
    setOtGoalError('');
  }, [selectedMonth]);

  const handleOpenOtGoalForm = () => {
    setOtGoalInput(savedOtGoal ? String(savedOtGoal.targetHours) : '');
    setOtGoalError('');
    setIsOtGoalFormOpen(true);
  };

  const handleSaveOtGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = roundCurrency(Number(otGoalInput));
    if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 400) {
      setOtGoalError(
        lang === 'bn'
          ? 'সঠিক লক্ষ্য ঘণ্টা লিখুন (০.৫ থেকে ৪০০ ঘণ্টা)।'
          : 'Enter valid target hours (0.5 to 400 hrs).'
      );
      return;
    }

    setOtGoalSaving(true);
    setOtGoalError('');
    try {
      const config: MonthlyOtGoalConfig = {
        month: selectedMonth,
        targetHours: parsed,
        updatedAtISO: new Date().toISOString(),
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem(getOtGoalStorageKey(user?.uid, selectedMonth), JSON.stringify(config));
      }
      const existingDocs = documents.filter((d) => {
        if (d.fileType !== OT_GOAL_DOC_MIME) return false;
        try {
          const item = JSON.parse(d.fileData || '{}') as { month?: string };
          return item.month === selectedMonth;
        } catch {
          return false;
        }
      });
      for (const oldDoc of existingDocs) {
        await deleteVaultDocument(oldDoc.id);
      }
      await saveVaultDocument(buildOtGoalDocumentPayload(config));
      setOtGoalTick((t) => t + 1);
      setIsOtGoalFormOpen(false);
      showLocalToast(
        lang === 'bn'
          ? `${formatMonthLabel(selectedMonth, 'bn')} মাসের ওভারটাইম লক্ষ্য (${formatNumber(
              parsed,
              'bn',
              1
            )} ঘণ্টা) সংরক্ষিত হয়েছে।`
          : `Overtime goal (${formatNumber(parsed, 'en', 1)} hrs) saved for ${formatMonthLabel(
              selectedMonth,
              'en'
            )}.`
      );
    } finally {
      setOtGoalSaving(false);
    }
  };

  const handleClearOtGoal = async () => {
    setOtGoalSaving(true);
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(getOtGoalStorageKey(user?.uid, selectedMonth));
      }
      const existingDocs = documents.filter((d) => {
        if (d.fileType !== OT_GOAL_DOC_MIME) return false;
        try {
          const item = JSON.parse(d.fileData || '{}') as { month?: string };
          return item.month === selectedMonth;
        } catch {
          return false;
        }
      });
      for (const oldDoc of existingDocs) {
        await deleteVaultDocument(oldDoc.id);
      }
      setOtGoalTick((t) => t + 1);
      setIsOtGoalFormOpen(false);
      showLocalToast(lang === 'bn' ? 'ওভারটাইম লক্ষ্য মুছে ফেলা হয়েছে।' : 'Overtime goal cleared.');
    } finally {
      setOtGoalSaving(false);
    }
  };

  useEffect(() => {
    if (!otEditingId && !otDate.startsWith(selectedMonth)) {
      setOtDate(getDefaultDateForMonth(selectedMonth, todayISO));
    }
  }, [selectedMonth, todayISO, otEditingId, otDate]);

  const existingOtForSelectedDate = useMemo(
    () => overtime.find((r) => r.date === otDate && r.id !== otEditingId),
    [overtime, otDate, otEditingId]
  );

  useEffect(() => {
    if (otEditingId) {
      setOtIsUnlocked(true);
    } else if (existingOtForSelectedDate) {
      setOtIsUnlocked(false);
    } else {
      setOtIsUnlocked(true);
    }
  }, [otDate, otEditingId, existingOtForSelectedDate?.id]);

  useEffect(() => {
    setOtHolidayDouble(false);
  }, [otDate]);

  const otHolidayCheck = useMemo(
    () => isWeeklyOrPublicHoliday(otDate, profile.weeklyHolidayDay || 'friday'),
    [otDate, profile.weeklyHolidayDay]
  );
  const otIsFutureDate = isFutureDate(otDate, todayISO);
  const otIsMarkedAbsent = useMemo(
    () => attendance.some((a) => a.date === otDate && a.status === 'absent'),
    [attendance, otDate]
  );

  const otShiftInfo = useMemo(
    () => resolveWorkerShiftForDate(profile, otDate, otHours),
    [profile, otDate, otHours]
  );

  const otEntryCalc = useMemo(
    () =>
      computeOtEntryCalculation({
        profile,
        hours: otHours,
        isHolidayDouble: otHolidayDouble && otHolidayCheck.isHoliday,
      }),
    [profile, otHours, otHolidayDouble, otHolidayCheck.isHoliday]
  );

  const otRateFormulaLine = useMemo(
    () => buildOvertimeRateFormulaLine({ profile, lang }),
    [profile, lang]
  );

  const monthOvertimeEntries = useMemo(
    () =>
      overtime
        .filter((r) => (r.month || r.date?.slice(0, 7)) === selectedMonth)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [overtime, selectedMonth]
  );

  const otHeatmap = useMemo(
    () =>
      buildOvertimeMonthHeatmap({
        month: selectedMonth,
        todayISO,
        overtime,
      }),
    [selectedMonth, todayISO, overtime]
  );

  const prevMonthComparison = useMemo(
    () =>
      computePreviousMonthOtComparison({
        month: selectedMonth,
        currentHours: summary.otHours,
        currentEarnings: summary.otEarnings,
        overtime,
        salaryRecords,
      }),
    [selectedMonth, summary.otHours, summary.otEarnings, overtime, salaryRecords]
  );

  const animatedOtHours = useCountUpNumber(summary.otHours);
  const animatedOtEarnings = useCountUpNumber(summary.otEarnings);

  const handleEditOvertimeRecord = (rec: OvertimeRecord) => {
    setOtEditingId(rec.id);
    setOtDate(rec.date);
    setOtHours(rec.approvedHours || 1);
    setOtHolidayDouble(rec.notes?.includes('২×') || rec.notes?.includes('2x') || false);
    setOtNotes(
      stripXonaSourceMarker(rec.notes)
        .replace(/^\[ছুটির দিন ২× হার\]\s*/, '')
        .replace(/^\[Holiday 2x Rate\]\s*/, '')
    );
    setOtIsUnlocked(true);
    setOtError('');
    if (typeof window !== 'undefined') {
      otFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleResetOtForm = () => {
    setOtEditingId(null);
    setOtHours(2);
    setOtHolidayDouble(false);
    setOtNotes('');
    setOtError('');
  };

  const handleUndoOvertimeAction = async () => {
    if (!otUndoAction || otUndoBusy) return;
    setOtUndoBusy(true);
    try {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (otUndoAction.kind === 'update') {
        const prev = otUndoAction.prevRecord;
        await saveOvertime(
          {
            date: prev.date,
            month: prev.month || prev.date.slice(0, 7),
            startTime: prev.startTime,
            endTime: prev.endTime,
            breakMinutes: prev.breakMinutes || 0,
            totalMinutes: prev.totalMinutes,
            approvedHours: prev.approvedHours,
            basicSalarySnapshot: prev.basicSalarySnapshot,
            divisorSnapshot: prev.divisorSnapshot,
            multiplierSnapshot: prev.multiplierSnapshot,
            hourlyRateSnapshot: prev.hourlyRateSnapshot,
            estimatedEarnings: prev.estimatedEarnings,
            notes: prev.notes || '',
          },
          otUndoAction.id
        );
      } else {
        const candidates = latestOvertimeRef.current.filter((r) => r.date === otUndoAction.date);
        const created =
          candidates.find(
            (r) =>
              Math.abs(r.approvedHours - otUndoAction.approvedHours) < 0.01 &&
              Math.abs(r.estimatedEarnings - otUndoAction.estimatedEarnings) < 0.05
          ) || candidates[0];
        if (created) {
          await deleteOvertime(created.id);
        }
      }
      setOtUndoAction(null);
      setToastMsg(lang === 'bn' ? 'সর্বশেষ পরিবর্তন ফিরিয়ে নেওয়া হয়েছে।' : 'Last change undone.');
      if (typeof window !== 'undefined') {
        toastTimerRef.current = window.setTimeout(() => {
          setToastMsg('');
          toastTimerRef.current = null;
        }, 2800);
      }
    } finally {
      setOtUndoBusy(false);
    }
  };

  const handleSaveOvertime = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtError('');

    if (isProfileSetupIncomplete) {
      if (otDate && otHours > 0) {
        try {
          localStorage.setItem(
            'shromik_sathi_pending_quick_entry_v1',
            JSON.stringify({
              source: 'overtime',
              date: otDate,
              status: 'present',
              otHours,
              startTime: otShiftInfo.officeStartTime,
              endTime: otShiftInfo.defaultEndTime,
              notes: otNotes.trim(),
            })
          );
        } catch {
          // ignore
        }
      }
      reopenOnboarding();
      return;
    }

    if (!otDate || !/^\d{4}-\d{2}-\d{2}$/.test(otDate)) {
      setOtError(lang === 'bn' ? 'সঠিক তারিখ নির্বাচন করুন।' : 'Please select a valid date.');
      return;
    }
    if (isFutureMonth(otDate.slice(0, 7), currentMonthISO) || otIsFutureDate) {
      setOtError(
        lang === 'bn'
          ? 'ভবিষ্যতের তারিখে অগ্রিম ওভারটাইম যোগ করা যাবে না।'
          : 'Overtime cannot be recorded for a future date.'
      );
      return;
    }
    const joiningCheck = validateNotBeforeJoiningDate(otDate, profile.joiningDate, lang);
    if (!joiningCheck.valid) {
      setOtError(joiningCheck.error || '');
      return;
    }
    if (otIsMarkedAbsent) {
      setOtError(
        lang === 'bn'
          ? 'এই তারিখে হাজিরা অনুপস্থিত দেওয়া আছে। আগে হাজিরায় উপস্থিত দিন।'
          : 'This date is marked absent. Mark present in Attendance first.'
      );
      return;
    }
    if (!otEditingId && existingOtForSelectedDate) {
      setOtError(
        lang === 'bn'
          ? 'এই তারিখে ইতিমধ্যে ওভারটাইম আছে। পাশের এডিট বাটনে ট্যাপ করে বদলান।'
          : 'Overtime already exists for this date. Tap Edit to update it.'
      );
      return;
    }
    if (!otHours || otHours <= 0 || otHours > 24) {
      setOtError(
        lang === 'bn' ? 'সঠিক ওভারটাইম ঘণ্টা (০.৫ - ২৪) দিন।' : 'Enter valid OT hours (0.5 - 24).'
      );
      return;
    }

    const previousEditingRecord = otEditingId
      ? overtime.find((r) => r.id === otEditingId) || null
      : null;

    const formattedNote =
      otHolidayCheck.isHoliday && otHolidayDouble
        ? `${lang === 'bn' ? '[ছুটির দিন ২× হার]' : '[Holiday 2x Rate]'} ${otNotes.trim()}`.trim()
        : otNotes.trim();

    setOtSaving(true);
    try {
      await saveOvertime(
        {
          date: otDate,
          month: otDate.slice(0, 7),
          startTime: otShiftInfo.officeStartTime,
          endTime: otShiftInfo.defaultEndTime,
          breakMinutes: 0,
          totalMinutes: Math.round(otHours * 60),
          approvedHours: otHours,
          basicSalarySnapshot: otEntryCalc.wageBase,
          divisorSnapshot: otEntryCalc.divisor,
          multiplierSnapshot: otEntryCalc.multiplier,
          hourlyRateSnapshot: otEntryCalc.hourlyRate,
          estimatedEarnings: otEntryCalc.estimatedEarnings,
          notes: preserveXonaSourceMarkerOnEdit(
            formattedNote,
            isRecordAddedByXona(previousEditingRecord?.id, previousEditingRecord?.notes),
            240
          ),
        },
        otEditingId || undefined
      );
      const savedDate = otDate;
      const savedHours = otHours;
      const savedEarnings = otEntryCalc.estimatedEarnings;
      const undoPayload: OtUndoAction =
        otEditingId && previousEditingRecord
          ? { kind: 'update', id: otEditingId, prevRecord: previousEditingRecord }
          : {
              kind: 'create',
              date: savedDate,
              approvedHours: savedHours,
              estimatedEarnings: savedEarnings,
            };

      handleResetOtForm();
      showLocalToast(
        lang === 'bn'
          ? `${formatDateWithWeekday(savedDate, 'bn')} তারিখের ওভারটাইম সংরক্ষিত হয়েছে।`
          : `Overtime saved for ${formatDateWithWeekday(savedDate, 'en')}.`,
        undoPayload,
        6000
      );
    } finally {
      setOtSaving(false);
    }
  };

  // ==================== SKELETON STATE ====================
  if (!cloudDataLoaded && !isDemoMode) {
    return (
      <div className="space-y-3.5" data-testid="attendance-skeleton">
        <div className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3">
          <div className="h-9 w-44 rounded-full wow-shimmer" />
          <div className="ss-kpi-grid">
            <div className="h-16 rounded-2xl wow-shimmer" />
            <div className="h-16 rounded-2xl wow-shimmer" />
            <div className="h-16 rounded-2xl wow-shimmer" />
            <div className="h-16 rounded-2xl wow-shimmer" />
          </div>
        </div>
        <div className="h-12 rounded-2xl wow-shimmer" />
        <div className="h-80 rounded-[24px] wow-shimmer" />
      </div>
    );
  }

  const getCellStyle = (cell: AttendanceCalendarCell): string => {
    switch (cell.visualStatus) {
      case 'present':
        return 'bg-[#059669] border-[#059669] text-white shadow-2xs';
      case 'late':
        return 'bg-amber-50 dark:bg-amber-950/60 border-[#F59E0B] text-amber-950 dark:text-amber-200';
      case 'absent':
        return 'bg-rose-50 dark:bg-rose-950/60 border-[#DC2626]/70 text-[#DC2626] dark:text-rose-200';
      case 'approved_leave':
      case 'public_holiday':
      case 'default_public_holiday':
        return 'bg-amber-100/80 dark:bg-amber-950/50 border-[#F59E0B]/70 text-amber-950 dark:text-amber-200';
      case 'weekly_holiday':
      case 'default_weekly_holiday':
        return 'bg-emerald-50/80 dark:bg-slate-800/90 border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-300';
      case 'planned_leave':
        return 'border-2 border-dashed border-[#F59E0B] bg-amber-50/70 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200';
      default:
        return 'bg-[#FFFBF2] dark:bg-slate-900/70 border-[#D1FAE5] dark:border-slate-800 text-slate-800 dark:text-slate-200';
    }
  };

  return (
    <div className="space-y-3.5" data-testid="attendance-v2-root">
      {/* Toast Feedback Banner + Optional Undo Action */}
      {toastMsg && (
        <div
          role="status"
          data-testid="attendance-toast-banner"
          className="rounded-2xl bg-[#064E3B] text-white px-4 py-3 text-sm font-bold flex flex-wrap items-center justify-between gap-2 shadow-md wow-fade-rise"
        >
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="leading-snug">{toastMsg}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {otUndoAction && (
              <button
                type="button"
                data-testid="ot-undo-toast-btn"
                disabled={otUndoBusy}
                onClick={handleUndoOvertimeAction}
                className="min-h-[36px] px-3 rounded-xl bg-white text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-emerald-50 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ফিরিয়ে নিন' : 'Undo'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setToastMsg('');
                setOtUndoAction(null);
              }}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 1. MONTH PILL + SINGLE SUMMARY STRIP + BONUS STATUS STRIP */}
      <section
        data-testid="attendance-summary-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3.5 wow-fade-rise"
      >
        <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0">
          {/* Month Pill Switcher */}
          <div className="inline-flex items-center gap-1 rounded-full bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 p-1 min-w-0 shrink">
            <button
              type="button"
              data-testid="attendance-prev-month-btn"
              onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, -1))}
              aria-label={lang === 'bn' ? 'আগের মাস' : 'Previous month'}
              className="hidden w-9 h-9 rounded-full hover:bg-[#D1FAE5]/60 dark:hover:bg-slate-700 items-center justify-center text-[#064E3B] dark:text-emerald-300 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span
              data-testid="attendance-month-label"
              className="px-2.5 text-sm font-extrabold text-[#064E3B] dark:text-emerald-200 whitespace-nowrap"
            >
              {formatMonthLabel(selectedMonth, lang)}
            </span>
            <button
              type="button"
              data-testid="attendance-next-month-btn"
              onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, 1))}
              aria-label={lang === 'bn' ? 'পরের মাস' : 'Next month'}
              className="hidden w-9 h-9 rounded-full hover:bg-[#D1FAE5]/60 dark:hover:bg-slate-700 items-center justify-center text-[#064E3B] dark:text-emerald-300 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {selectedMonth !== currentMonthISO && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonthISO)}
                className="min-h-[38px] px-3 rounded-full bg-[#D1FAE5]/60 dark:bg-emerald-950/60 text-xs font-bold text-[#064E3B] dark:text-emerald-300 hover:bg-[#D1FAE5] transition-colors cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? 'চলতি মাসে ফিরুন' : 'Current Month'}
              </button>
            )}
          </div>
        </div>

        {/* Single Canonical 4-Stat Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
          <div
            data-testid="attendance-stat-present"
            className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3 min-w-0"
          >
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block truncate">
              {lang === 'bn' ? 'উপস্থিত' : 'Present'}
            </span>
            <span className="text-xl font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums mt-0.5 block whitespace-nowrap">
              {formatNumber(summary.presentDays, lang)}{' '}
              <span className="text-xs font-bold">{lang === 'bn' ? 'দিন' : 'd'}</span>
            </span>
          </div>

          <div
            data-testid="attendance-stat-absent"
            className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3 min-w-0"
          >
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block truncate">
              {lang === 'bn' ? 'অনুপস্থিত' : 'Absent'}
            </span>
            <span
              className={`text-xl font-extrabold tabular-nums mt-0.5 block whitespace-nowrap ${
                summary.absentDays > 0
                  ? 'text-[#DC2626] dark:text-rose-400'
                  : 'text-slate-800 dark:text-slate-200'
              }`}
            >
              {formatNumber(summary.absentDays, lang)}{' '}
              <span className="text-xs font-bold">{lang === 'bn' ? 'দিন' : 'd'}</span>
            </span>
          </div>

          <div
            data-testid="attendance-stat-holiday"
            className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3 min-w-0"
          >
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block truncate">
              {lang === 'bn' ? 'ছুটি' : 'Holiday / Leave'}
            </span>
            <span className="text-xl font-extrabold text-[#F59E0B] dark:text-amber-400 tabular-nums mt-0.5 block whitespace-nowrap">
              {formatNumber(summary.holidayLeaveDays, lang)}{' '}
              <span className="text-xs font-bold">{lang === 'bn' ? 'দিন' : 'd'}</span>
            </span>
          </div>

          <div
            data-testid="attendance-stat-ot"
            className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3 min-w-0"
          >
            <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block truncate">
              {lang === 'bn' ? 'ওভারটাইম ঘণ্টা' : 'OT Hours'}
            </span>
            <span className="text-xl font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums mt-0.5 block whitespace-nowrap">
              {formatNumber(summary.otHours, lang, 1)}{' '}
              <span className="text-xs font-bold">{lang === 'bn' ? 'ঘণ্টা' : 'hrs'}</span>
            </span>
          </div>
        </div>

        {/* Bonus Status Strip (strictly synchronized with Settings, Home, Salary, Profile) */}
        <div
          data-testid="attendance-bonus-strip"
          className="rounded-2xl px-3.5 py-2.5 bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700"
        >
          {!bonusState.isEnabled ? (
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate">
                  {lang === 'bn' ? 'হাজিরা বোনাস বন্ধ আছে' : 'Attendance bonus is off'}
                </span>
              </span>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-bold text-[#064E3B] dark:text-emerald-300 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  {lang === 'bn' ? 'সেটিংসে চালু করুন' : 'Enable in Settings'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <Award
                    className={`w-4 h-4 shrink-0 ${
                      bonusState.status === 'lost'
                        ? 'text-[#DC2626]'
                        : bonusState.status === 'at_risk'
                        ? 'text-[#F59E0B]'
                        : 'text-[#059669]'
                    }`}
                  />
                  <span className="truncate tabular-nums">
                    {lang === 'bn'
                      ? `হাজিরা বোনাস: ${formatBDT(bonusState.bonusAmount, 'bn')}`
                      : `Attendance Bonus: ${formatBDT(bonusState.bonusAmount, 'en')}`}
                  </span>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 ${
                    bonusState.status === 'lost'
                      ? 'bg-rose-100 text-[#DC2626] dark:bg-rose-950/80 dark:text-rose-300'
                      : bonusState.status === 'at_risk'
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300'
                      : 'bg-emerald-100 text-[#064E3B] dark:bg-emerald-950/80 dark:text-emerald-300'
                  }`}
                >
                  {bonusState.status === 'lost'
                    ? lang === 'bn'
                      ? 'বোনাস বাতিল'
                      : 'Forfeited'
                    : bonusState.status === 'at_risk'
                    ? lang === 'bn'
                      ? 'ঝুঁকিতে'
                      : 'At Risk'
                    : `${formatNumber(bonusState.activeDays, lang)}/${formatNumber(
                        bonusState.requiredDays,
                        lang
                      )} ${lang === 'bn' ? 'দিন' : 'days'}`}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#D1FAE5]/70 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    bonusState.status === 'lost'
                      ? 'bg-[#DC2626]'
                      : bonusState.status === 'at_risk'
                      ? 'bg-[#F59E0B]'
                      : 'bg-gradient-to-r from-[#064E3B] to-[#059669]'
                  }`}
                  style={{ width: `${bonusState.progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. LARGE SUB-TAB SWITCH (48px+): [হাজিরা] [ওভারটাইম] */}
      <div
        role="tablist"
        aria-label={lang === 'bn' ? 'হাজিরা ও ওভারটাইম' : 'Attendance and Overtime'}
        className="grid grid-cols-2 gap-2 p-1.5 rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-2xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'attendance'}
          data-testid="subtab-attendance-btn"
          onClick={() => handleChangeSubTab('attendance')}
          className={`min-h-[48px] rounded-[18px] text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
            subTab === 'attendance'
              ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-[#FFFBF2] dark:hover:bg-slate-800'
          }`}
        >
          <CalendarCheck2 className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'হাজিরা' : 'Attendance'}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'overtime'}
          data-testid="subtab-overtime-btn"
          onClick={() => handleChangeSubTab('overtime')}
          className={`min-h-[48px] rounded-[18px] text-sm font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
            subTab === 'overtime'
              ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-[#FFFBF2] dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'ওভারটাইম' : 'Overtime'}</span>
        </button>
      </div>

      {/* ==================== 3. হাজিরা SUB-TAB ==================== */}
      {subTab === 'attendance' && (
        <div
          className="ss-split-main"
          data-testid="attendance-subtab-panel"
        >
          {/* LEFT: Calendar + Date Reminders + Leave Balance Forecast */}
          <div className="space-y-4 min-w-0">
          {/* Calendar Heatmap Card */}
          <section
            data-testid="attendance-calendar-card"
            className="rounded-[24px] p-3 sm:p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3 wow-fade-rise"
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h2 className="text-[14px] sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                <Calendar className="w-4 h-4 text-[#059669] shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'মাসিক হাজিরা ক্যালেন্ডার' : 'Monthly Calendar'}</span>
              </h2>
              <button
                type="button"
                data-testid="mark-today-attendance-btn"
                onClick={() => openDaySheet(getDefaultDateForMonth(selectedMonth, todayISO))}
                className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1 sm:gap-1.5 shadow-xs hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>
                  {selectedMonth === currentMonthISO
                    ? lang === 'bn'
                      ? 'আজকের হাজিরা দিন'
                      : "Mark Today"
                    : lang === 'bn'
                    ? 'হাজিরা দিন'
                    : 'Mark Duty'}
                </span>
              </button>
            </div>

            {/* Saturday-first 7-column header */}
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {WEEKDAY_HEADERS.map((h) => (
                <div
                  key={h.en}
                  className={`py-1.5 text-center text-xs font-extrabold rounded-xl ${
                    h.isFriday
                      ? 'text-[#F59E0B] dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lang === 'bn' ? h.bn : h.en}
                </div>
              ))}
            </div>

            {/* Calendar Day Grid */}
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5" data-testid="attendance-calendar-grid">
              {Array.from({ length: calendarGrid.leadingEmptyDays }).map((_, idx) => (
                <div key={`empty-${idx}`} aria-hidden="true" className="min-h-[54px] sm:min-h-[62px]" />
              ))}

              {calendarGrid.cells.map((cell) => {
                const isSelected = sheetDate === cell.dateISO || calendarReminderDate === cell.dateISO;
                const cellReminders = monthReminderByDateMap.get(cell.dateISO) || [];
                const cellRemMeta =
                  cellReminders.length > 0 ? getCalendarCellBadgeMeta(cellReminders) : null;
                return (
                  <button
                    key={cell.dateISO}
                    type="button"
                    data-testid={`calendar-day-${cell.dateISO}`}
                    aria-label={cell.weekdayDateLabel}
                    onClick={() => openDaySheet(cell.dateISO)}
                    className={`relative min-h-[54px] sm:min-h-[62px] rounded-2xl border p-1 sm:p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer active:scale-[0.96] ${getCellStyle(
                      cell
                    )} ${
                      cell.isToday
                        ? 'ring-2 ring-[#064E3B] dark:ring-emerald-400 ring-offset-1 dark:ring-offset-slate-900'
                        : ''
                    } ${isSelected ? 'ring-2 ring-[#F59E0B]' : ''}`}
                  >
                    <div className="w-full flex items-center justify-between leading-none">
                      <span className="text-xs sm:text-sm font-extrabold tabular-nums">
                        {lang === 'bn' ? toBengaliDigits(cell.day) : cell.day}
                      </span>
                      <span
                        className={`text-[10px] font-bold leading-none ${
                          cell.visualStatus === 'present'
                            ? 'text-emerald-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'bn' ? cell.weekdayInitialBn : cell.weekdayInitialEn}
                      </span>
                    </div>

                    <div className="w-full flex items-center justify-between gap-0.5 min-h-[14px]">
                      {cell.otHours > 0 ? (
                        <span
                          className={`px-1 py-0.5 rounded-md text-[10px] font-extrabold leading-none tabular-nums truncate ${
                            cell.visualStatus === 'present'
                              ? 'bg-white/20 text-white'
                              : 'bg-emerald-100 text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300'
                          }`}
                        >
                          +{formatNumber(cell.otHours, lang, 1)}
                        </span>
                      ) : cell.visualStatus === 'planned_leave' ? (
                        <span className="text-[10px] font-extrabold leading-none">
                          {lang === 'bn' ? 'পঃ' : 'PL'}
                        </span>
                      ) : (
                        <span />
                      )}

                      <span className="flex items-center gap-0.5 shrink-0">
                        {cellRemMeta && (
                          <span
                            data-testid={`calendar-day-reminder-dot-${cell.dateISO}`}
                            title={
                              lang === 'bn'
                                ? `${cellRemMeta.labelBn} (${toBengaliDigits(cellReminders.length)})`
                                : `${cellRemMeta.labelEn} (${cellReminders.length})`
                            }
                            className={`w-2 h-2 rounded-full ring-1 ring-white/80 dark:ring-slate-900/80 ${cellRemMeta.cellBadgeColor}`}
                          />
                        )}
                        {cell.hasNote && (
                          <span
                            aria-label={lang === 'bn' ? 'নোট আছে' : 'Has note'}
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              cell.visualStatus === 'present' ? 'bg-amber-300' : 'bg-[#064E3B] dark:bg-emerald-400'
                            }`}
                          />
                        )}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Compact Legend */}
            <div className="pt-2 border-t border-[#D1FAE5] dark:border-slate-800 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-[#059669]" />
                <span>{lang === 'bn' ? 'উপস্থিত' : 'Present'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-rose-200 border border-[#DC2626]" />
                <span>{lang === 'bn' ? 'অনুপস্থিত' : 'Absent'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-200 border border-[#F59E0B]" />
                <span>{lang === 'bn' ? 'ছুটি' : 'Leave / Holiday'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-50 border border-[#D1FAE5]" />
                <span>{lang === 'bn' ? 'শুক্রবার ছুটি' : 'Friday Off'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full border-2 border-dashed border-[#F59E0B]" />
                <span>{lang === 'bn' ? 'পরিকল্পিত ছুটি' : 'Planned'}</span>
              </span>
            </div>

            {monthReminderByDateMap.size > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-600" />
                  <span>{lang === 'bn' ? 'টাস্ক' : 'Task'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-teal-600" />
                  <span>{lang === 'bn' ? 'ইভেন্ট' : 'Event'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-pink-600" />
                  <span>{lang === 'bn' ? 'জন্মদিন' : 'Birthday'}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  <span>{lang === 'bn' ? 'নোট' : 'Note'}</span>
                </span>
              </div>
            )}
          </section>

          {/* Restored Calendar Date Rules: Task, Event, Birthday (yearly), Note with Past-Date Lock */}
          <CalendarDateReminderSection
            selectedDate={calendarReminderDate}
            selectedMonth={selectedMonth}
            onSelectDate={(d) => {
              if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
                const m = d.slice(0, 7);
                if (m !== selectedMonth) {
                  setSelectedMonth(m);
                }
                setCalendarReminderDate(d);
              }
            }}
            testIdPrefix="att-cal"
          />

          {/* 4. COLLAPSIBLE LEAVE BALANCE FORECAST CARD (Strict: asks to set if unset) */}
          <section
            data-testid="leave-forecast-card"
            className="rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] overflow-hidden"
          >
            <button
              type="button"
              data-testid="leave-forecast-toggle-btn"
              aria-expanded={isLeaveCardExpanded}
              onClick={() => setIsLeaveCardExpanded((v) => !v)}
              className="w-full min-h-[56px] px-[18px] py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn'
                    ? `ছুটির ব্যালেন্স ও পূর্বাভাস (${toBengaliDigits(selectedYear)})`
                    : `Leave Balance & Forecast (${selectedYear})`}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-full text-xs font-extrabold bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300">
                  {leaveForecast.isAllowanceConfigured
                    ? lang === 'bn'
                      ? `বাকি ${toBengaliDigits(leaveForecast.remainingAfterTaken)} দিন`
                      : `${leaveForecast.remainingAfterTaken}d left`
                    : lang === 'bn'
                    ? 'কোটা সেট নেই'
                    : 'Not set'}
                </span>
                {isLeaveCardExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </div>
            </button>

            {isLeaveCardExpanded && (
              <div className="px-[18px] pb-[18px] pt-2 border-t border-[#D1FAE5] dark:border-slate-800 space-y-3.5">
                {!leaveForecast.isAllowanceConfigured && !isQuotaFormOpen ? (
                  <div
                    data-testid="leave-quota-unset-state"
                    className="rounded-2xl p-4 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
                  >
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'bn' ? leaveForecast.forecastMessageBn : leaveForecast.forecastMessageEn}
                    </p>
                    <button
                      type="button"
                      data-testid="setup-leave-quota-btn"
                      onClick={handleOpenQuotaForm}
                      className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'ছুটির কোটা সেট করুন' : 'Set Leave Quota'}</span>
                    </button>
                  </div>
                ) : isQuotaFormOpen ? (
                  <form
                    onSubmit={handleSaveQuota}
                    data-testid="leave-quota-form"
                    className="rounded-2xl p-4 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {lang === 'bn'
                          ? `${toBengaliDigits(selectedYear)} সালের বাৎসরিক ছুটির কোটা (দিন)`
                          : `Annual Leave Quota ${selectedYear} (days)`}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="quota-casual"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'bn' ? 'নৈমিত্তিক (Casual)' : 'Casual'}
                        </label>
                        <input
                          id="quota-casual"
                          type="number"
                          min={0}
                          max={365}
                          value={quotaCasual}
                          onChange={(e) => setQuotaCasual(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quota-sick"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'bn' ? 'অসুস্থতা (Sick)' : 'Sick'}
                        </label>
                        <input
                          id="quota-sick"
                          type="number"
                          min={0}
                          max={365}
                          value={quotaSick}
                          onChange={(e) => setQuotaSick(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quota-festival"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'bn' ? 'উৎসব (Festival)' : 'Festival'}
                        </label>
                        <input
                          id="quota-festival"
                          type="number"
                          min={0}
                          max={365}
                          value={quotaFestival}
                          onChange={(e) => setQuotaFestival(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quota-earned"
                          className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                        >
                          {lang === 'bn' ? 'অর্জিত (Earned)' : 'Earned'}
                        </label>
                        <input
                          id="quota-earned"
                          type="number"
                          min={0}
                          max={365}
                          value={quotaEarned}
                          onChange={(e) => setQuotaEarned(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {quotaError && (
                      <p className="text-xs font-bold text-[#DC2626]">{quotaError}</p>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={quotaSaving}
                        data-testid="save-leave-quota-btn"
                        className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                      >
                        {lang === 'bn' ? 'কোটা সংরক্ষণ করুন' : 'Save Quota'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsQuotaFormOpen(false)}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3" data-testid="leave-forecast-configured">
                    <div
                      className={`rounded-2xl p-3 text-sm font-semibold ${
                        leaveForecast.isExceeded
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                          : 'bg-[#FFFBF2] dark:bg-slate-800/70 text-[#064E3B] dark:text-emerald-200 border border-[#D1FAE5] dark:border-slate-700'
                      }`}
                    >
                      {lang === 'bn' ? leaveForecast.forecastMessageBn : leaveForecast.forecastMessageEn}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {leaveForecast.breakdown.map((row) => (
                        <div
                          key={row.type}
                          className="rounded-2xl p-3 bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700"
                        >
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 block">
                            {lang === 'bn' ? row.labelBn : row.labelEn}
                          </span>
                          <span className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5 block">
                            {formatNumber(row.remaining, lang)}/{formatNumber(row.allowed, lang)}{' '}
                            <span className="text-xs font-semibold">{lang === 'bn' ? 'বাকি' : 'left'}</span>
                          </span>
                          <span className="text-xs text-slate-600 dark:text-slate-400 block mt-0.5">
                            {lang === 'bn'
                              ? `নেওয়া ${toBengaliDigits(row.taken)} · পরিকল্পিত ${toBengaliDigits(row.planned)}`
                              : `Taken ${row.taken} · Plan ${row.planned}`}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleOpenQuotaForm}
                        className="min-h-[40px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 text-xs font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 hover:bg-[#FFFBF2] dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'কোটা এডিট করুন' : 'Edit Quota'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
          </div>

          {/* RIGHT 5-COL: Missing Records Quick-Fill + Monthly Log */}
          <div className="space-y-4 min-w-0">
          <MissingRecordsSection onSelectDate={(d) => openDaySheet(d)} />

          {/* 5. MONTHLY LOG & SHIFT-SWAP NOTES LIST */}
          <section
            data-testid="attendance-monthly-log-card"
            className="lg:max-h-[680px] lg:overflow-y-auto rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3"
          >
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'এই মাসের হাজিরা ও নোট তালিকা' : 'Monthly Attendance & Notes'}
            </h2>

            {monthlyLogItems.length === 0 ? (
              <div
                data-testid="attendance-empty-state"
                className="rounded-2xl p-6 bg-[#FFFBF2] dark:bg-slate-800/50 border border-[#D1FAE5] dark:border-slate-700 text-center space-y-3"
              >
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'এই মাসে এখনো কোনো হাজিরা যোগ করা হয়নি।'
                    : 'No attendance recorded for this month yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => openDaySheet(getDefaultDateForMonth(selectedMonth, todayISO))}
                  className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'আজকের হাজিরা দিন' : 'Mark Attendance'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {monthlyLogItems.map((item) => {
                  if (item.kind === 'planned') {
                    return (
                      <button
                        key={`planned-${item.date}`}
                        type="button"
                        onClick={() => openDaySheet(item.date)}
                        className="w-full text-left rounded-2xl p-3.5 bg-amber-50/70 dark:bg-amber-950/30 border border-dashed border-[#F59E0B] flex items-center justify-between gap-3 hover:bg-amber-100/50 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {formatDateWithWeekday(item.date, lang)}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                              {lang === 'bn' ? 'পরিকল্পিত ছুটি' : 'Planned Leave'}
                            </span>
                          </div>
                          {item.leave.reason && (
                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                              {item.leave.reason}
                            </p>
                          )}
                        </div>
                        <Edit2 className="w-4 h-4 text-slate-500 shrink-0" />
                      </button>
                    );
                  }

                  const badge = getStatusBadgeMeta(item.record.status, lang);
                  const cleanAttNote = stripXonaSourceMarker(item.record.notes);
                  const isAddedByXona = isRecordAddedByXona(item.record.id, item.record.notes);
                  const isHighlighted = highlightedRecordId === item.record.id;
                  return (
                    <button
                      key={item.record.id}
                      type="button"
                      data-testid={`att-log-row-${item.record.id}`}
                      onClick={() => openDaySheet(item.date)}
                      className={`w-full text-left rounded-2xl p-3.5 bg-[#FFFBF2] dark:bg-slate-800/60 border flex items-center justify-between gap-3 hover:bg-[#D1FAE5]/30 transition-all cursor-pointer ${
                        isHighlighted
                          ? 'border-[#059669] ring-2 ring-[#059669] bg-emerald-50/80 dark:bg-emerald-950/40'
                          : 'border-[#D1FAE5] dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatDateWithWeekday(item.date, lang)}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.pillClass}`}
                          >
                            {badge.label}
                          </span>
                          {item.otHours > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300 tabular-nums">
                              +{formatNumber(item.otHours, lang, 1)} {lang === 'bn' ? 'ঘঃ' : 'h'}
                            </span>
                          )}
                          {isAddedByXona && (
                            <span
                              data-testid="xona-entry-badge"
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                            >
                              {lang === 'bn' ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                            </span>
                          )}
                        </div>
                        {cleanAttNote && (
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 truncate">
                            <StickyNote className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                            <span className="truncate">{cleanAttNote}</span>
                          </p>
                        )}
                      </div>
                      <Edit2 className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {/* ==================== 6. ওভারটাইম SUB-TAB (WOW v2) ==================== */}
      {subTab === 'overtime' && (
        <div className="space-y-3.5" data-testid="overtime-subtab-panel">
          {/* 1. Summary Hero Strip: "এই মাসে ওভারটাইম X ঘণ্টা = ৳Y" + 1-line Rate Formula */}
          <section
            data-testid="overtime-ticker-card"
            className="rounded-[24px] p-[18px] bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-[0_14px_30px_-14px_rgba(6,78,59,0.55)] space-y-3 wow-fade-rise"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-emerald-100 block">
                {formatMonthLabel(selectedMonth, lang)}
              </span>
              <h2
                data-testid="overtime-hero-headline"
                className="text-xl sm:text-2xl font-extrabold leading-snug tracking-tight"
              >
                {lang === 'bn' ? (
                  <>
                    এই মাসে ওভারটাইম{' '}
                    <span data-testid="overtime-live-hours" className="tabular-nums text-emerald-100">
                      {formatNumber(animatedOtHours, 'bn', 1)} ঘণ্টা
                    </span>{' '}
                    ={' '}
                    <span data-testid="overtime-live-earnings" className="tabular-nums text-white">
                      {formatBDT(animatedOtEarnings, 'bn')}
                    </span>
                  </>
                ) : (
                  <>
                    This month OT{' '}
                    <span data-testid="overtime-live-hours" className="tabular-nums text-emerald-100">
                      {formatNumber(animatedOtHours, 'en', 1)} hrs
                    </span>{' '}
                    ={' '}
                    <span data-testid="overtime-live-earnings" className="tabular-nums text-white">
                      {formatBDT(animatedOtEarnings, 'en')}
                    </span>
                  </>
                )}
              </h2>
            </div>

            <div
              data-testid="overtime-readonly-rate-box"
              className="rounded-2xl bg-white/15 backdrop-blur-xs border border-white/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
            >
              <p
                data-testid="overtime-rate-formula-line"
                className="text-sm font-bold text-emerald-50 tabular-nums"
              >
                {otRateFormulaLine.text}
              </p>
              {onOpenSettings && (
                <button
                  type="button"
                  data-testid="overtime-goto-settings-btn"
                  onClick={onOpenSettings}
                  className="min-h-[40px] px-3 rounded-xl bg-white text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-emerald-50 active:scale-[0.98] transition-all cursor-pointer shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'সেটিংসে বদলান' : 'Edit in Settings'}</span>
                </button>
              )}
            </div>
          </section>

          {/* 2. OT Goal Ring Card (user-set only — never invented) */}
          <section
            data-testid="overtime-goal-card"
            className="relative overflow-hidden rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3 wow-fade-rise"
          >
            {showOtGoalConfetti && !reducedMotion && (
              <div
                aria-hidden="true"
                data-testid="ot-goal-confetti"
                className="pointer-events-none absolute inset-x-0 top-0 h-32 overflow-hidden z-10"
              >
                {[
                  { left: '12%', bg: '#059669', dx: '-18px', delay: '0ms' },
                  { left: '26%', bg: '#F59E0B', dx: '14px', delay: '80ms' },
                  { left: '42%', bg: '#10B981', dx: '-12px', delay: '40ms' },
                  { left: '58%', bg: '#F59E0B', dx: '20px', delay: '120ms' },
                  { left: '74%', bg: '#064E3B', dx: '-16px', delay: '60ms' },
                  { left: '88%', bg: '#34D399', dx: '10px', delay: '140ms' },
                ].map((piece, idx) => (
                  <span
                    key={idx}
                    className="wow-confetti-piece absolute top-1 w-2.5 h-2.5 rounded-xs"
                    style={
                      {
                        left: piece.left,
                        backgroundColor: piece.bg,
                        animationDelay: piece.delay,
                        '--confetti-dx': piece.dx,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                {otGoalProgress.hasGoal ? (
                  <div className="relative w-[68px] h-[68px] shrink-0">
                    <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
                      <circle
                        cx="40"
                        cy="40"
                        r="32"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="7"
                        className="text-[#D1FAE5] dark:text-slate-800"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r="32"
                        fill="none"
                        stroke={otGoalProgress.isCompleted ? '#F59E0B' : '#059669'}
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={2 * Math.PI * 32}
                        strokeDashoffset={
                          2 * Math.PI * 32 * (1 - Math.min(100, otGoalProgress.progressPct) / 100)
                        }
                        className="wow-donut-segment"
                        style={
                          {
                            '--wow-circ': String(2 * Math.PI * 32),
                            '--wow-offset': String(
                              2 *
                                Math.PI *
                                32 *
                                (1 - Math.min(100, otGoalProgress.progressPct) / 100)
                            ),
                          } as React.CSSProperties
                        }
                      />
                    </svg>
                    <span
                      data-testid="ot-goal-pct"
                      className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-slate-900 dark:text-white tabular-nums"
                    >
                      {formatNumber(otGoalProgress.progressPct, lang)}%
                    </span>
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-center text-[#059669] shrink-0">
                    <Target className="w-6 h-6" />
                  </div>
                )}

                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{lang === 'bn' ? 'মাসিক ওভারটাইম লক্ষ্য' : 'Monthly OT Goal'}</span>
                    {otGoalProgress.isCompleted && (
                      <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
                    )}
                  </h3>
                  {otGoalProgress.hasGoal ? (
                    <p
                      data-testid="ot-goal-progress-text"
                      className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums"
                    >
                      {otGoalProgress.isCompleted
                        ? lang === 'bn'
                          ? `লক্ষ্য পূর্ণ! ${formatNumber(
                              otGoalProgress.currentHours,
                              'bn',
                              1
                            )} / ${formatNumber(otGoalProgress.targetHours, 'bn', 1)} ঘণ্টা সম্পন্ন`
                          : `Goal reached! ${formatNumber(
                              otGoalProgress.currentHours,
                              'en',
                              1
                            )} / ${formatNumber(otGoalProgress.targetHours, 'en', 1)} hrs`
                        : lang === 'bn'
                        ? `${formatNumber(
                            otGoalProgress.currentHours,
                            'bn',
                            1
                          )} / ${formatNumber(
                            otGoalProgress.targetHours,
                            'bn',
                            1
                          )} ঘণ্টা · বাকি ${formatNumber(otGoalProgress.remainingHours, 'bn', 1)} ঘণ্টা`
                        : `${formatNumber(
                            otGoalProgress.currentHours,
                            'en',
                            1
                          )} / ${formatNumber(
                            otGoalProgress.targetHours,
                            'en',
                            1
                          )} hrs · ${formatNumber(otGoalProgress.remainingHours, 'en', 1)} hrs left`}
                    </p>
                  ) : (
                    <p
                      data-testid="ot-goal-unset-text"
                      className="text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      {lang === 'bn'
                        ? 'এই মাসের জন্য কোনো ওটি লক্ষ্য ঠিক করা হয়নি।'
                        : 'No overtime target set for this month yet.'}
                    </p>
                  )}
                </div>
              </div>

              {!isOtGoalFormOpen && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="ot-goal-set-btn"
                    onClick={handleOpenOtGoalForm}
                    className={`min-h-[44px] px-4 rounded-2xl text-sm font-extrabold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer ${
                      otGoalProgress.hasGoal
                        ? 'border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[#064E3B] dark:text-emerald-300'
                        : 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                    }`}
                  >
                    <Target className="w-4 h-4" />
                    <span>
                      {otGoalProgress.hasGoal
                        ? lang === 'bn'
                          ? 'লক্ষ্য বদলান'
                          : 'Edit Goal'
                        : lang === 'bn'
                        ? 'লক্ষ্য ঠিক করুন'
                        : 'Set Goal'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {isOtGoalFormOpen && (
              <form
                onSubmit={handleSaveOtGoal}
                data-testid="ot-goal-form"
                className="rounded-2xl p-3.5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="ot-goal-hours-input"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    {lang === 'bn'
                      ? `${formatMonthLabel(selectedMonth, 'bn')} মাসের লক্ষ্য (ঘণ্টা)`
                      : `Target OT hours for ${formatMonthLabel(selectedMonth, 'en')}`}
                  </label>
                  <input
                    id="ot-goal-hours-input"
                    data-testid="ot-goal-hours-input"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="400"
                    value={otGoalInput}
                    onChange={(e) => {
                      setOtGoalInput(e.target.value);
                      setOtGoalError('');
                    }}
                    placeholder={lang === 'bn' ? 'যেমন: ৪০' : 'e.g. 40'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-base font-extrabold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                {otGoalError && (
                  <p role="alert" className="text-xs font-bold text-[#DC2626]">
                    {otGoalError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={otGoalSaving}
                    data-testid="ot-goal-save-btn"
                    className="min-h-[44px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'লক্ষ্য সংরক্ষণ করুন' : 'Save Goal'}</span>
                  </button>
                  {savedOtGoal && (
                    <button
                      type="button"
                      disabled={otGoalSaving}
                      data-testid="ot-goal-clear-btn"
                      onClick={handleClearOtGoal}
                      className="min-h-[44px] px-3.5 rounded-2xl border border-rose-200 dark:border-rose-800 text-xs font-bold text-[#DC2626] cursor-pointer"
                    >
                      {lang === 'bn' ? 'লক্ষ্য মুছুন' : 'Clear'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsOtGoalFormOpen(false)}
                    className="min-h-[44px] px-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* 3. Add / Edit OT Entry Card */}
          <form
            ref={otFormRef}
            onSubmit={handleSaveOvertime}
            data-testid="overtime-entry-form"
            className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {otEditingId
                  ? lang === 'bn'
                    ? 'ওভারটাইম এডিট করুন'
                    : 'Edit Overtime'
                  : lang === 'bn'
                  ? 'ওভারটাইম যোগ করুন'
                  : 'Add Overtime'}
              </h2>
              {otEditingId && (
                <button
                  type="button"
                  onClick={handleResetOtForm}
                  className="text-xs font-bold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নতুন এন্ট্রি' : 'New Entry'}
                </button>
              )}
            </div>

            {/* Date with Full Weekday Name */}
            <div className="space-y-1">
              <label
                htmlFor="ot-date-input"
                className="block text-sm font-bold text-slate-700 dark:text-slate-300"
              >
                {lang === 'bn' ? 'তারিখ' : 'Date'}
              </label>
              <DateInputDMY
                id="ot-date-input"
                data-testid="ot-date-input"
                value={otDate}
                max={todayISO}
                lang={lang}
                onChange={(nextDate) => {
                  setOtDate(nextDate);
                  setOtError('');
                  if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                    const m = nextDate.slice(0, 7);
                    if (m !== selectedMonth) setSelectedMonth(m);
                  }
                }}
                className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white"
              />
              {otDate && (
                <p
                  data-testid="ot-date-weekday-label"
                  className="text-sm font-bold text-[#064E3B] dark:text-emerald-300"
                >
                  {formatDateWithWeekday(otDate, lang)}
                </p>
              )}
            </div>

            {/* Locked State Notice if saved OT exists for selected date */}
            {!otIsUnlocked && existingOtForSelectedDate ? (
              <div
                data-testid="ot-date-locked-card"
                className="rounded-2xl p-4 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
                    <span>
                      {lang === 'bn'
                        ? `সংরক্ষিত ওভারটাইম: ${formatOtHoursText(
                            existingOtForSelectedDate.approvedHours,
                            existingOtForSelectedDate.totalMinutes,
                            'bn'
                          )}`
                        : `Saved OT: ${formatOtHoursText(
                            existingOtForSelectedDate.approvedHours,
                            existingOtForSelectedDate.totalMinutes,
                            'en'
                          )}`}
                    </span>
                  </span>
                  <span className="text-sm font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums">
                    {formatBDT(existingOtForSelectedDate.estimatedEarnings, lang)}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="ot-unlock-edit-btn"
                  onClick={() => handleEditOvertimeRecord(existingOtForSelectedDate)}
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'এডিট করুন' : 'Edit Entry'}</span>
                </button>
              </div>
            ) : (
              <>
                {/* Friday / Holiday soft note (NEVER blocked) */}
                {otHolidayCheck.isHoliday && !otIsFutureDate && (
                  <div
                    data-testid="ot-holiday-soft-note"
                    className="rounded-2xl p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 space-y-2"
                  >
                    <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                      {lang === 'bn'
                        ? `${
                            otHolidayCheck.isWeeklyHoliday
                              ? 'শুক্রবার সাপ্তাহিক ছুটির দিন'
                              : otHolidayCheck.holidayTitleBn || 'সরকারি ছুটির দিন'
                          } — ওভারটাইম স্বাভাবিকভাবে সংরক্ষণ করা যাবে।`
                        : `Holiday (${
                            otHolidayCheck.isWeeklyHoliday
                              ? 'Friday'
                              : otHolidayCheck.holidayTitleEn || 'Public Holiday'
                          }) — overtime can be saved normally.`}
                    </p>
                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={otHolidayDouble}
                        onChange={(e) => setOtHolidayDouble(e.target.checked)}
                        className="w-4 h-4 rounded text-[#059669] focus:ring-[#059669]"
                      />
                      <span>
                        {lang === 'bn'
                          ? 'ছুটির দিনে ২× ওভারটাইম হার যোগ করুন'
                          : 'Apply 2× holiday OT rate'}
                      </span>
                    </label>
                  </div>
                )}

                {/* Quick Hours Presets + 0.5h Stepper + Exact Live Preview */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      {lang === 'bn' ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours'}
                    </span>
                    <span
                      data-testid="ot-live-preview-amount"
                      className="text-sm font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums"
                    >
                      {otEntryCalc.hasConfiguredRate
                        ? `${lang === 'bn' ? 'হিসাব:' : 'Preview:'} ${formatBDT(
                            otEntryCalc.estimatedEarnings,
                            lang
                          )}`
                        : lang === 'bn'
                        ? 'ওটি হার সেট করা নেই'
                        : 'OT rate not set'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map((h) => (
                      <button
                        key={h}
                        type="button"
                        data-testid={`ot-chip-${h}h`}
                        onClick={() => setOtHours(h)}
                        className={`min-h-[48px] px-2 rounded-2xl text-sm font-extrabold tabular-nums transition-all active:scale-[0.98] cursor-pointer ${
                          otHours === h
                            ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
                            : 'bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatNumber(h, lang)} {lang === 'bn' ? 'ঘণ্টা' : 'h'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="ot-stepper-minus-btn"
                      aria-label={lang === 'bn' ? '৩০ মিনিট কমান' : 'Decrease 0.5h'}
                      onClick={() => setOtHours((h) => Math.max(0.5, roundCurrency(h - 0.5)))}
                      className="min-h-[48px] w-12 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 flex items-center justify-center text-[#064E3B] dark:text-emerald-300 active:scale-[0.98] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="24"
                      data-testid="ot-hours-input"
                      value={otHours}
                      onChange={(e) =>
                        setOtHours(Math.max(0, Math.min(24, Number(e.target.value) || 0)))
                      }
                      className="flex-1 min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3 text-center text-base font-extrabold text-slate-900 dark:text-white tabular-nums"
                    />
                    <button
                      type="button"
                      data-testid="ot-stepper-plus-btn"
                      aria-label={lang === 'bn' ? '৩০ মিনিট বাড়ান' : 'Increase 0.5h'}
                      onClick={() => setOtHours((h) => Math.min(24, roundCurrency(h + 0.5)))}
                      className="min-h-[48px] w-12 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 flex items-center justify-center text-[#064E3B] dark:text-emerald-300 active:scale-[0.98] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Note Input */}
                <div className="space-y-1">
                  <label
                    htmlFor="ot-notes-input"
                    className="block text-sm font-bold text-slate-700 dark:text-slate-300"
                  >
                    {lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
                  </label>
                  <input
                    id="ot-notes-input"
                    type="text"
                    value={otNotes}
                    onChange={(e) => setOtNotes(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'যেমন: শিপমেন্ট বা নাইট ডিউটি' : 'e.g. Shipment rush'
                    }
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                {otError && (
                  <p role="alert" className="text-sm font-bold text-[#DC2626]">
                    {otError}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={otSaving}
                    data-testid="ot-save-submit-btn"
                    className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {otEditingId
                        ? lang === 'bn'
                          ? 'আপডেট সংরক্ষণ করুন'
                          : 'Save Update'
                        : lang === 'bn'
                        ? 'ওভারটাইম সংরক্ষণ করুন'
                        : 'Save Overtime'}
                    </span>
                  </button>
                  {otEditingId && (
                    <button
                      type="button"
                      onClick={handleResetOtForm}
                      className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                  )}
                </div>
              </>
            )}
          </form>

          {/* 4. OT Entry List (follows selectedMonth pill) */}
          <section
            data-testid="overtime-list-card"
            className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'এই মাসের ওভারটাইম তালিকা' : 'Monthly Overtime Entries'}
              </h2>
              {monthOvertimeEntries.length > 0 && (
                <span className="text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
                  {formatNumber(monthOvertimeEntries.length, lang)}{' '}
                  {lang === 'bn' ? 'টি এন্ট্রি' : 'entries'}
                </span>
              )}
            </div>

            {monthOvertimeEntries.length === 0 ? (
              <div
                data-testid="overtime-empty-state"
                className="rounded-2xl p-6 bg-[#FFFBF2] dark:bg-slate-800/50 border border-[#D1FAE5] dark:border-slate-700 text-center space-y-3"
              >
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'এই মাসে এখনো কোনো ওভারটাইম যোগ করা হয়নি।'
                    : 'No overtime entries for this month yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => otFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'প্রথম ওভারটাইম যোগ করুন' : 'Add First Overtime'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {monthOvertimeEntries.map((rec) => {
                  const isConfirming = confirmDeleteOtId === rec.id;
                  const cleanOtNote = stripXonaSourceMarker(rec.notes);
                  const isAddedByXona = isRecordAddedByXona(rec.id, rec.notes);
                  const isHighlighted = highlightedRecordId === rec.id;
                  return (
                    <div
                      key={rec.id}
                      data-testid={`ot-entry-row-${rec.id}`}
                      className={`rounded-2xl p-3.5 bg-[#FFFBF2] dark:bg-slate-800/60 border flex flex-wrap items-center justify-between gap-3 transition-all ${
                        isHighlighted
                          ? 'border-[#059669] ring-2 ring-[#059669] bg-emerald-50/80 dark:bg-emerald-950/40'
                          : 'border-[#D1FAE5] dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatDateWithWeekday(rec.date, lang)}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300 tabular-nums">
                            {formatOtHoursText(rec.approvedHours, rec.totalMinutes, lang)}
                          </span>
                          <span className="text-sm font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums">
                            {formatBDT(rec.estimatedEarnings, lang)}
                          </span>
                          {isAddedByXona && (
                            <span
                              data-testid="xona-entry-badge"
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                            >
                              {lang === 'bn' ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                            </span>
                          )}
                        </div>
                        {cleanOtNote && (
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            {cleanOtNote}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              data-testid={`ot-confirm-delete-${rec.id}`}
                              onClick={async () => {
                                await deleteOvertime(rec.id);
                                setConfirmDeleteOtId(null);
                                showLocalToast(
                                  lang === 'bn' ? 'ওভারটাইম মুছে ফেলা হয়েছে।' : 'Overtime deleted.'
                                );
                              }}
                              className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOtId(null)}
                              className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {lang === 'bn' ? 'না' : 'No'}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              data-testid={`ot-edit-btn-${rec.id}`}
                              onClick={() => handleEditOvertimeRecord(rec)}
                              aria-label={lang === 'bn' ? 'এডিট' : 'Edit'}
                              className="min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`ot-delete-btn-${rec.id}`}
                              onClick={() => setConfirmDeleteOtId(rec.id)}
                              aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                              className="min-h-[48px] w-12 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-[#DC2626] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5. Collapsible OT Heatmap (real entries only) */}
          <section
            data-testid="overtime-heatmap-card"
            className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] space-y-3"
          >
            <button
              type="button"
              data-testid="overtime-heatmap-toggle-btn"
              onClick={() => setIsOtHeatmapExpanded((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <Flame className="w-4 h-4 text-[#059669]" />
                <span>
                  {lang === 'bn' ? 'মাসিক ওভারটাইম হিটম্যাপ' : 'Monthly OT Heatmap'}
                </span>
              </span>
              <span className="flex items-center gap-2 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300">
                {otHeatmap.hasAnyOt && (
                  <span className="tabular-nums">
                    {formatNumber(otHeatmap.otDaysCount, lang)} {lang === 'bn' ? 'দিন' : 'days'}
                  </span>
                )}
                {isOtHeatmapExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {isOtHeatmapExpanded && (
              <div data-testid="overtime-heatmap-body" className="space-y-3 pt-1">
                {!otHeatmap.hasAnyOt ? (
                  <p
                    data-testid="overtime-heatmap-empty"
                    className="rounded-2xl p-4 bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 text-center"
                  >
                    {lang === 'bn'
                      ? 'এই মাসে এখনো কোনো ওভারটাইম নেই — এন্ট্রি যোগ করলে এখানে দিনের চাপ দেখাবে।'
                      : 'No overtime logged this month yet — add entries to see daily OT intensity.'}
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-7 gap-1 text-center">
                      {WEEKDAY_HEADERS.map((wh) => (
                        <div
                          key={wh.en}
                          className={`text-[11px] font-extrabold py-0.5 ${
                            wh.isFriday
                              ? 'text-[#064E3B] dark:text-emerald-300'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {lang === 'bn' ? wh.bn : wh.en}
                        </div>
                      ))}
                      {Array.from({ length: otHeatmap.leadingEmptyDays }).map((_, i) => (
                        <div key={`ot-hm-pad-${i}`} aria-hidden="true" />
                      ))}
                      {otHeatmap.cells.map((cell) => {
                        const cellColor =
                          cell.intensity === 3
                            ? 'bg-[#059669] border-[#059669] text-white'
                            : cell.intensity === 2
                            ? 'bg-emerald-300 dark:bg-emerald-700 border-emerald-400 dark:border-emerald-600 text-slate-950 dark:text-white'
                            : cell.intensity === 1
                            ? 'bg-[#D1FAE5] dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200'
                            : 'bg-[#FFFBF2] dark:bg-slate-800/60 border-[#D1FAE5] dark:border-slate-800 text-slate-500 dark:text-slate-400';

                        return (
                          <button
                            key={cell.dateISO}
                            type="button"
                            disabled={cell.isFuture}
                            data-testid={`ot-heatmap-cell-${cell.dateISO}`}
                            title={`${formatDateWithWeekday(cell.dateISO, lang)} · ${formatNumber(
                              cell.hours,
                              lang,
                              1
                            )} ${lang === 'bn' ? 'ঘণ্টা' : 'hrs'}`}
                            onClick={() => {
                              if (!cell.isFuture) {
                                setOtDate(cell.dateISO);
                                setOtError('');
                                otFormRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'center',
                                });
                              }
                            }}
                            className={`h-11 rounded-xl border flex flex-col items-center justify-center leading-tight transition-all tabular-nums ${cellColor} ${
                              cell.isToday ? 'ring-2 ring-[#F59E0B]' : ''
                            } ${cell.isFuture ? 'opacity-45 cursor-default' : 'cursor-pointer'}`}
                          >
                            <span className="text-xs font-extrabold">
                              {formatNumber(cell.day, lang)}
                            </span>
                            {cell.hours > 0 && (
                              <span className="text-[10px] font-bold">
                                {formatNumber(cell.hours, lang, 1)}
                                {lang === 'bn' ? 'ঘ' : 'h'}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <span>{lang === 'bn' ? 'কম' : 'Less'}</span>
                        <span className="w-3.5 h-3.5 rounded bg-[#FFFBF2] border border-[#D1FAE5] dark:bg-slate-800" />
                        <span className="w-3.5 h-3.5 rounded bg-[#D1FAE5] dark:bg-emerald-950" />
                        <span className="w-3.5 h-3.5 rounded bg-emerald-300 dark:bg-emerald-700" />
                        <span className="w-3.5 h-3.5 rounded bg-[#059669]" />
                        <span>{lang === 'bn' ? 'বেশি' : 'More'}</span>
                      </div>
                      {otHeatmap.peakDateISO && (
                        <span data-testid="ot-heatmap-peak" className="tabular-nums">
                          {lang === 'bn'
                            ? `সর্বোচ্চ: ${formatDateWithWeekday(
                                otHeatmap.peakDateISO,
                                'bn'
                              )} (${formatNumber(otHeatmap.maxDailyHours, 'bn', 1)} ঘণ্টা)`
                            : `Peak: ${formatDateWithWeekday(
                                otHeatmap.peakDateISO,
                                'en'
                              )} (${formatNumber(otHeatmap.maxDailyHours, 'en', 1)} hrs)`}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 6. Previous-Month Comparison (one line, real data only — hidden if empty) */}
          {prevMonthComparison.hasPreviousData && (
            <section
              data-testid="overtime-prev-comparison"
              className="rounded-[24px] px-[18px] py-3.5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_22px_-10px_rgba(6,78,59,0.12)] flex items-center gap-2.5"
            >
              {prevMonthComparison.deltaHours >= 0 ? (
                <TrendingUp className="w-4 h-4 text-[#059669] shrink-0" />
              ) : (
                <TrendingDown className="w-4 h-4 text-[#F59E0B] shrink-0" />
              )}
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                {lang === 'bn' ? prevMonthComparison.lineBn : prevMonthComparison.lineEn}
              </p>
            </section>
          )}
        </div>
      )}

      {/* ==================== DAY BOTTOM SHEET / MODAL ==================== */}
      {sheetDate && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="attendance-day-sheet"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setSheetDate(null)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveDaySheet}
            className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-4"
          >
            {/* Header with Date + Weekday */}
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2
                  data-testid="day-sheet-date-title"
                  className="text-base font-extrabold text-slate-900 dark:text-white"
                >
                  {formatDateWithWeekday(sheetDate, lang)}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {sheetDate === todayISO && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300">
                      {lang === 'bn' ? 'আজ' : 'Today'}
                    </span>
                  )}
                  {sheetPublicHoliday && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      {lang === 'bn' ? sheetPublicHoliday.titleBn : sheetPublicHoliday.titleEn}
                    </span>
                  )}
                  {!isSheetEditing && (sheetExistingAtt || sheetExistingPlanned) && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" />
                      <span>{lang === 'bn' ? 'সংরক্ষিত' : 'Saved'}</span>
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetDate(null)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {/* Locked Read-only Summary + Unlock Edit/Delete */}
            {!isSheetEditing && (sheetExistingAtt || sheetExistingPlanned) ? (
              <div className="space-y-3" data-testid="day-sheet-locked-view">
                {sheetIsFuture && sheetExistingPlanned ? (
                  <div className="rounded-2xl p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-dashed border-[#F59E0B] space-y-1.5">
                    <div className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                      {lang === 'bn' ? 'পরিকল্পিত ছুটি' : 'Planned Leave'}
                    </div>
                    {sheetExistingPlanned.reason && (
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {sheetExistingPlanned.reason}
                      </p>
                    )}
                  </div>
                ) : sheetExistingAtt ? (
                  <div className="rounded-2xl p-4 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                          getStatusBadgeMeta(sheetExistingAtt.status, lang).pillClass
                        }`}
                      >
                        {getStatusBadgeMeta(sheetExistingAtt.status, lang).label}
                      </span>
                      {sheetExistingOts.length > 0 && (
                        <span className="text-sm font-extrabold text-[#059669] tabular-nums">
                          {lang === 'bn' ? 'ওভারটাইম: ' : 'OT: '}
                          {formatNumber(
                            sheetExistingOts.reduce((s, r) => s + (r.approvedHours || 0), 0),
                            lang,
                            1
                          )}{' '}
                          {lang === 'bn' ? 'ঘণ্টা' : 'hrs'}
                        </span>
                      )}
                    </div>
                    {sheetExistingAtt.notes && (
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        {sheetExistingAtt.notes}
                      </p>
                    )}
                  </div>
                ) : null}

                {confirmDeleteSheet ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sheetSaving}
                      data-testid="day-sheet-confirm-delete-btn"
                      onClick={handleConfirmDeleteSheet}
                      className="flex-1 min-h-[48px] rounded-2xl bg-[#DC2626] text-white text-sm font-extrabold cursor-pointer"
                    >
                      {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSheet(false)}
                      className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {lang === 'bn' ? 'না' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="day-sheet-unlock-edit-btn"
                      onClick={() => setIsSheetEditing(true)}
                      className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'এডিট করুন' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="day-sheet-delete-btn"
                      onClick={() => setConfirmDeleteSheet(true)}
                      className="min-h-[48px] px-4 rounded-2xl border border-rose-200 dark:border-rose-800 text-[#DC2626] text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : sheetIsFuture ? (
              /* FUTURE DATE MODE: PLANNED LEAVE ONLY (never counted as present) */
              <div className="space-y-3.5" data-testid="day-sheet-future-planned-form">
                <div className="rounded-2xl p-3 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-950 dark:text-amber-200">
                  {lang === 'bn'
                    ? 'ভবিষ্যতের তারিখে শুধুমাত্র পরিকল্পিত ছুটি যোগ করা যাবে। উপস্থিত বা ওভারটাইম যোগ করা যাবে না।'
                    : 'Future dates support Planned Leave only — never counted as present.'}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {PLANNED_LEAVE_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSheetPlannedLeaveType(opt.id)}
                      className={`min-h-[48px] px-3 rounded-2xl border text-sm font-bold transition-all cursor-pointer ${
                        sheetPlannedLeaveType === opt.id
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-slate-950'
                          : 'bg-[#FFFBF2] dark:bg-slate-800 border-[#D1FAE5] dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {lang === 'bn' ? opt.labelBn : opt.labelEn}
                    </button>
                  ))}
                </div>

                <div>
                  <label
                    htmlFor="planned-leave-reason"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {lang === 'bn' ? 'ছুটির কারণ / নোট' : 'Reason / Note'}
                  </label>
                  <input
                    id="planned-leave-reason"
                    type="text"
                    value={sheetPlannedReason}
                    onChange={(e) => setSheetPlannedReason(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: পারিবারিক কাজ' : 'e.g. Family matter'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                {sheetError && (
                  <p role="alert" className="text-xs font-bold text-[#DC2626]">
                    {sheetError}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={sheetSaving}
                    data-testid="day-sheet-save-btn"
                    className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {lang === 'bn' ? 'পরিকল্পিত ছুটি সংরক্ষণ করুন' : 'Save Planned Leave'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetDate(null)}
                    className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              </div>
            ) : (
              /* PAST / TODAY ATTENDANCE ENTRY FORM (Friday NEVER blocked!) */
              <div className="space-y-3.5" data-testid="day-sheet-edit-form">
                <div className="grid grid-cols-2 gap-2">
                  {ATTENDANCE_STATUS_CHOICES.map((opt) => {
                    const active = sheetStatus === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`day-status-btn-${opt.id}`}
                        onClick={() => {
                          setSheetStatus(opt.id);
                          setSheetError('');
                          if (opt.id !== 'present' && opt.id !== 'late') {
                            setSheetOtHours(0);
                          }
                        }}
                        className={`min-h-[48px] px-3 rounded-2xl border text-sm font-extrabold transition-all cursor-pointer ${
                          active
                            ? opt.id === 'absent'
                              ? 'bg-[#DC2626] border-[#DC2626] text-white'
                              : opt.id === 'approved_leave' || opt.id === 'public_holiday'
                              ? 'bg-[#F59E0B] border-[#F59E0B] text-slate-950'
                              : 'bg-gradient-to-r from-[#064E3B] to-[#059669] border-[#064E3B] text-white'
                            : 'bg-[#FFFBF2] dark:bg-slate-800 border-[#D1FAE5] dark:border-slate-700 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? opt.labelBn : opt.labelEn}
                      </button>
                    );
                  })}
                </div>

                {/* Soft Friday / Holiday work note (never blocking!) */}
                {sheetFridayWorkNote && (
                  <div
                    data-testid="day-sheet-friday-soft-note"
                    className="rounded-2xl p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-[#D1FAE5] dark:border-emerald-800 text-xs font-bold text-[#064E3B] dark:text-emerald-200"
                  >
                    {sheetFridayWorkNote}
                  </div>
                )}

                {/* Leave Category when approved_leave */}
                {sheetStatus === 'approved_leave' && (
                  <div className="space-y-1">
                    <label
                      htmlFor="day-sheet-leave-cat"
                      className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      {lang === 'bn' ? 'ছুটির ধরন' : 'Leave Category'}
                    </label>
                    <select
                      id="day-sheet-leave-cat"
                      value={sheetLeaveCat}
                      onChange={(e) => setSheetLeaveCat(e.target.value as LeaveCategory)}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3 text-sm font-bold text-slate-900 dark:text-white"
                    >
                      {LEAVE_CATEGORY_OPTIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.labelBn : c.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* OT Stepper when Present or Late */}
                {(sheetStatus === 'present' || sheetStatus === 'late') && (
                  <div className="space-y-2 rounded-2xl p-3.5 bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 block">
                      {lang === 'bn' ? 'ওভারটাইম ঘণ্টা (ঐচ্ছিক)' : 'Overtime Hours (optional)'}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[0, 1, 2, 3, 4].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setSheetOtHours(h)}
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold tabular-nums cursor-pointer ${
                            sheetOtHours === h
                              ? 'bg-[#064E3B] text-white'
                              : 'bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {formatNumber(h, lang)} {lang === 'bn' ? 'ঘঃ' : 'h'}
                        </button>
                      ))}
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => setSheetOtHours((h) => Math.max(0, roundCurrency(h - 0.5)))}
                          aria-label="Decrease OT"
                          className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span
                          data-testid="day-sheet-ot-value"
                          className="min-w-[44px] text-center text-sm font-extrabold tabular-nums text-[#064E3B] dark:text-emerald-300"
                        >
                          {formatNumber(sheetOtHours, lang, 1)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSheetOtHours((h) => Math.min(12, roundCurrency(h + 0.5)))}
                          aria-label="Increase OT"
                          className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bonus Toggle: rendered ONLY if bonus is enabled & not forfeited */}
                {bonusState.isEnabled &&
                  !sheetBonusLock.isAlreadyMissedInMonth &&
                  (sheetStatus === 'present' || sheetStatus === 'late') && (
                    <label className="min-h-[48px] px-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {lang === 'bn' ? 'আজকের হাজিরা বোনাস যোগ্য' : 'Eligible for bonus today'}
                      </span>
                      <input
                        type="checkbox"
                        data-testid="day-sheet-bonus-checkbox"
                        checked={sheetHasBonus}
                        onChange={(e) => setSheetHasBonus(e.target.checked)}
                        className="w-5 h-5 rounded text-[#059669] focus:ring-[#059669]"
                      />
                    </label>
                  )}

                {/* Per-day Note / Shift Swap Note */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="day-sheet-notes"
                      className="text-xs font-bold text-slate-700 dark:text-slate-300"
                    >
                      {lang === 'bn' ? 'নোট / শিফট বদল' : 'Note / Shift Swap'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix = lang === 'bn' ? 'শিফট বদল: ' : 'Shift swap: ';
                        if (!sheetNotes.startsWith(prefix)) {
                          setSheetNotes(`${prefix}${sheetNotes}`.trimStart());
                        }
                      }}
                      className="text-xs font-bold text-[#064E3B] dark:text-emerald-300 hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? '+ শিফট বদল নোট' : '+ Shift swap'}
                    </button>
                  </div>
                  <input
                    id="day-sheet-notes"
                    data-testid="day-sheet-notes-input"
                    type="text"
                    value={sheetNotes}
                    onChange={(e) => setSheetNotes(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: ডে থেকে নাইট শিফট বদল বা বিশেষ নোট'
                        : 'e.g. Swapped to night shift'
                    }
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>

                {sheetError && (
                  <p role="alert" className="text-xs font-bold text-[#DC2626]">
                    {sheetError}
                  </p>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={sheetSaving}
                    data-testid="day-sheet-save-btn"
                    className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSheetDate(null)}
                    className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
