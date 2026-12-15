import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  PiggyBank,
  Plus,
  Share2,
  Star,
  TrendingUp,
  Trophy,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { AttendanceStatus, MoreSubView, NavTab } from '../types';
import { HomeSmartSearchBar } from './HomeSmartSearchBar';
import {
  calculateOvertimeEstimate,
  calculateSmartSalaryComparison,
  computeMonthlySalarySummary,
  evaluateBudgetAlert,
  evaluateMonthlyBonusLockForDate,
  formatBDT,
  formatNumber,
  getDefaultDateForMonth,
  getEffectiveHourlyOtRate,
  getPreviousMonth,
  getPublicHolidayForDate,
  getPublicHolidaysForMonth,
  isDailyQuickEntryCompleted,
  isFutureDate,
  isFutureMonth,
  shouldShowQuickDailyActions,
  summarizeAttendanceForMonth,
  summarizeMonthlyPayments,
  summarizeOvertimeRecords,
  summarizePersonalFinances,
  summarizePersonalLoans,
  toBengaliDigits,
  willDraftCrossLateBonusLimit,
} from '../utils/calculations';
import {
  formatDateWithWeekday,
  formatMonthLabel,
  formatRelativeTime,
  formatShortMonthName,
  T,
} from '../utils/i18n';
import {
  getCalendarCellBadgeMeta,
  getRemindersForCalendarDate,
  parseCalendarReminderMeta,
  stepMonthISO,
} from '../utils/calendarReminders';
import { CalendarDateReminderSection } from './CalendarDateReminderSection';
import { DateInputDMY } from './DateInputDMY';
const HomeAnalyticsSection = lazy(() =>
  import('./HomeAnalyticsSection').then((m) => ({ default: m.HomeAnalyticsSection }))
);
import { EarnedSalarySummaryPieCard, RecentActivityPieChartCard } from './AnalyticsChartCards';
import { MissingRecordsSection } from './MissingRecordsSection';
import { getAccurateBstNow } from '../utils/networkTime';
import {
  buildRecentActivityPieAnalytics,
  computeBestPerformanceMonth,
  getTimeOfDayGreeting,
  resolveWorkerDisplayName,
} from '../utils/homeAnalytics';
import { FamilyShareModal } from './FamilyShareModal';
import {
  evaluateBonusRiskWarning,
  evaluateSalaryDayReminder,
  evaluateSavingsGoalPlan,
} from '../utils/featureHelpers';

interface DashboardViewProps {
  onNavigateTab: (tab: NavTab, sub?: MoreSubView, targetDateISO?: string) => void;
  onOpenVoiceModal: () => void;
}

const HOME_STATUS_LABELS: Record<AttendanceStatus, { bn: string; en: string; shortBn: string }> = {
  present: { bn: 'উপস্থিত', en: 'Present', shortBn: 'উপ' },
  late: { bn: 'দেরি', en: 'Late', shortBn: 'দেরি' },
  approved_leave: { bn: 'ছুটি', en: 'Leave', shortBn: 'ছুটি' },
  weekly_holiday: { bn: 'শুক্রবার ছুটি', en: 'Weekly Off', shortBn: 'শুক্র' },
  public_holiday: { bn: 'সরকারি ছুটি', en: 'Govt Holiday', shortBn: 'সরকারি' },
  absent: { bn: 'অনুপস্থিত', en: 'Absent', shortBn: 'অনু' },
};

const WEEKDAY_NAMES: Array<{ bn: string; en: string; isWeekend: boolean }> = [
  { bn: 'শনি', en: 'Sat', isWeekend: false },
  { bn: 'রবি', en: 'Sun', isWeekend: false },
  { bn: 'সোম', en: 'Mon', isWeekend: false },
  { bn: 'মঙ্গল', en: 'Tue', isWeekend: false },
  { bn: 'বুধ', en: 'Wed', isWeekend: false },
  { bn: 'বৃহস্পতি', en: 'Thu', isWeekend: false },
  { bn: 'শুক্র', en: 'Fri', isWeekend: true },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateTab,
  onOpenVoiceModal,
}) => {
  const {
    user,
    profile,
    todayISO,
    currentMonthISO,
    selectedMonth,
    setSelectedMonth,
    lang,
    overtime,
    salaryRecords,
    payments,
    attendance,
    expenses,
    savings,
    loans,
    workplaces,
    reminders,
    anonymousBenchmark,
    isReadOnlyDemo,
    isProfileSetupIncomplete,
    reopenOnboarding,
    saveOvertime,
    deleteOvertime,
    saveAttendance,
    saveReminder,
    toggleReminder,
    deleteReminder,
    seedSampleDemoData,
  } = useData();

  const handleSeedSampleData = useCallback(() => {
    void seedSampleDemoData();
  }, [seedSampleDemoData]);

  const dict = T[lang];
  const bstHour = Number(getAccurateBstNow().hh);
  const timeGreeting = getTimeOfDayGreeting(Number.isFinite(bstHour) ? bstHour : 9, lang);
  const workerDisplayName = resolveWorkerDisplayName({
    profileFullName: profile.fullName,
    authDisplayName: user?.displayName,
    email: user?.email,
    lang,
  });
  const isUpcomingMonth = isFutureMonth(selectedMonth, currentMonthISO);
  const [quickDate, setQuickDate] = useState(() =>
    getDefaultDateForMonth(selectedMonth, todayISO)
  );
  const [quickFeedback, setQuickFeedback] = useState('');
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [isEditingQuickCalc, setIsEditingQuickCalc] = useState(false);
  const [noOtConfirmedDates, setNoOtConfirmedDates] = useState<Record<string, boolean>>({});
  const [quickHasBonus, setQuickHasBonus] = useState<boolean>(true);

  const [quickDraftStatus, setQuickDraftStatus] = useState<AttendanceStatus>('present');
  const [quickDraftOtHours, setQuickDraftOtHours] = useState<number>(0);
  const [quickDraftBonus, setQuickDraftBonus] = useState<boolean>(true);
  const [quickOtResetNotice, setQuickOtResetNotice] = useState<string>('');
  const [showFamilyShareModal, setShowFamilyShareModal] = useState<boolean>(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const localActionTimestampsRef = useRef<Record<string, number>>({});
  const [dismissedAlerts, setDismissedAlerts] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('shromik_sathi_dismissed_alerts_v1');
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const dismissAlert = (key: string) => {
    setDismissedAlerts((prev) => {
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('shromik_sathi_dismissed_alerts_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!quickDate.startsWith(selectedMonth)) {
      setQuickDate(getDefaultDateForMonth(selectedMonth, todayISO));
    }
  }, [selectedMonth, todayISO, quickDate]);

  const isQuickDateFuture = isFutureDate(quickDate, todayISO);
  const isQuickActionLocked = isUpcomingMonth || isQuickDateFuture;

  // Filter current month records & detect missing entries
  const otSummary = useMemo(
    () => summarizeOvertimeRecords(overtime, selectedMonth, quickDate),
    [overtime, selectedMonth, quickDate]
  );
  const monthPayments = useMemo(
    () => payments.filter((p) => p.month === selectedMonth),
    [payments, selectedMonth]
  );
  const monthAttendance = useMemo(
    () => attendance.filter((a) => a.month === selectedMonth),
    [attendance, selectedMonth]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.month === selectedMonth),
    [expenses, selectedMonth]
  );
  const monthHolidays = useMemo(
    () => getPublicHolidaysForMonth(selectedMonth),
    [selectedMonth]
  );

  const savedSalaryRecord = useMemo(
    () => salaryRecords.find((s) => s.month === selectedMonth),
    [salaryRecords, selectedMonth]
  );

  // Shared canonical salary summary — identical source of truth to SalaryView
  const salarySummary = useMemo(
    () =>
      computeMonthlySalarySummary({
        profile,
        salaryRecord: savedSalaryRecord,
        monthAttendance,
        otSummary,
      }),
    [profile, savedSalaryRecord, monthAttendance, otSummary]
  );

  const monthlyWageBase = salarySummary.wageBase;
  const attBonusEval = salarySummary.attBonusEval;
  const earnedSalaryBreakdown = salarySummary.earnedSalaryBreakdown;
  const effectiveOvertimeHours = salarySummary.overtimeHours;
  const effectiveOvertimeEarnings = salarySummary.overtimeEarnings;

  const expectedNetSalary = earnedSalaryBreakdown.totalEarnedSalary;
  const paymentSummary = useMemo(
    () => summarizeMonthlyPayments(expectedNetSalary, monthPayments),
    [expectedNetSalary, monthPayments]
  );
  const earnedOutstandingBalance = Math.max(
    0,
    Math.round(earnedSalaryBreakdown.totalEarnedSalary - paymentSummary.totalReceived)
  );
  const attendanceSummary = useMemo(
    () => summarizeAttendanceForMonth(monthAttendance),
    [monthAttendance]
  );
  const financeSummary = useMemo(
    () => summarizePersonalFinances(monthPayments, monthExpenses, savings),
    [monthPayments, monthExpenses, savings]
  );
  const loanSummary = useMemo(() => summarizePersonalLoans(loans), [loans]);

  const bonusRisk = useMemo(
    () =>
      evaluateBonusRiskWarning({
        profile,
        attendanceForMonth: monthAttendance,
      }),
    [profile, monthAttendance]
  );

  const salaryDayReminder = useMemo(
    () =>
      evaluateSalaryDayReminder({
        profile,
        payments,
        todayISO,
      }),
    [profile, payments, todayISO]
  );

  const activeSavingsGoalCard = useMemo(() => {
    if (!savings || savings.length === 0) return null;
    let surplusFlags: Record<string, boolean> = {};
    try {
      const raw = localStorage.getItem('shromik_sathi_savings_surplus_flags_v1');
      if (raw) surplusFlags = JSON.parse(raw) as Record<string, boolean>;
    } catch {
      surplusFlags = {};
    }
    const monthlySurplus = Math.max(0, paymentSummary.totalReceived - financeSummary.totalExpenses);
    for (const g of savings) {
      if ((Number(g.targetAmount) || 0) <= 0) continue;
      const mergedGoal = {
        ...g,
        countMonthlySurplus: Boolean(g.countMonthlySurplus || surplusFlags[g.id]),
      };
      const plan = evaluateSavingsGoalPlan({
        goal: mergedGoal,
        todayISO,
        currentMonthSurplus: monthlySurplus,
      });
      if (!plan.isCompleted) {
        return { goal: mergedGoal, plan };
      }
    }
    return null;
  }, [savings, paymentSummary.totalReceived, financeSummary.totalExpenses, todayISO]);

  // Previous month comparison for Smart Salary Comparison & Financial Insights
  const prevMonth = useMemo(() => getPreviousMonth(selectedMonth), [selectedMonth]);
  const prevOtSummary = useMemo(
    () => summarizeOvertimeRecords(overtime, prevMonth),
    [overtime, prevMonth]
  );
  const prevMonthAttendance = useMemo(
    () => attendance.filter((a) => a.month === prevMonth),
    [attendance, prevMonth]
  );
  const prevMonthPayments = useMemo(
    () => payments.filter((p) => p.month === prevMonth),
    [payments, prevMonth]
  );
  const prevSalaryRecord = useMemo(
    () => salaryRecords.find((s) => s.month === prevMonth),
    [salaryRecords, prevMonth]
  );
  const hasPreviousMonthData = Boolean(
    prevSalaryRecord ||
      prevMonthAttendance.length > 0 ||
      prevOtSummary.monthlyHours > 0 ||
      prevMonthPayments.length > 0
  );
  const prevSalarySummary = useMemo(
    () =>
      hasPreviousMonthData
        ? computeMonthlySalarySummary({
            profile,
            salaryRecord: prevSalaryRecord,
            monthAttendance: prevMonthAttendance,
            otSummary: prevOtSummary,
          })
        : null,
    [hasPreviousMonthData, profile, prevSalaryRecord, prevMonthAttendance, prevOtSummary]
  );
  const previousMonthNetValue = prevSalarySummary
    ? prevSalaryRecord
      ? prevSalarySummary.earnedSalaryBreakdown.fullExpectedMonthlySalary
      : prevSalarySummary.earnedSalaryBreakdown.totalEarnedSalary
    : 0;
  const effectiveAttendanceBonusAmount =
    profile.hasAttendanceBonus !== false ? Math.max(0, Number(profile.attendanceBonus || 0)) : 0;

  const smartComparison = useMemo(
    () =>
      calculateSmartSalaryComparison({
        currentMonthNet: expectedNetSalary,
        previousMonthNet: previousMonthNetValue,
        currentOtHours: effectiveOvertimeHours,
        previousOtHours: prevSalarySummary ? prevSalarySummary.overtimeHours : 0,
        currentOtEarnings: effectiveOvertimeEarnings,
        previousOtEarnings: prevSalarySummary ? prevSalarySummary.overtimeEarnings : 0,
        absentDays: attendanceSummary.absentDays,
        lateDays: attendanceSummary.lateDays,
        attendanceBonusAmount: effectiveAttendanceBonusAmount,
      }),
    [
      expectedNetSalary,
      previousMonthNetValue,
      effectiveOvertimeHours,
      effectiveOvertimeEarnings,
      prevSalarySummary,
      attendanceSummary.absentDays,
      attendanceSummary.lateDays,
      effectiveAttendanceBonusAmount,
    ]
  );

  const bestPerformanceMonth = useMemo(
    () =>
      computeBestPerformanceMonth({
        profile,
        attendance,
        overtime,
        salaryRecords,
        payments,
        expenses,
        currentMonthISO,
      }),
    [profile, attendance, overtime, salaryRecords, payments, expenses, currentMonthISO]
  );

  const handleAddPreviousMonthData = useCallback(() => {
    setSelectedMonth(prevMonth);
    onNavigateTab('salary');
  }, [prevMonth, setSelectedMonth, onNavigateTab]);

  const activeBudgetLimit = savings[0]?.monthlyBudget || 9000;
  const budgetAlert = useMemo(
    () => evaluateBudgetAlert(financeSummary.totalExpenses, activeBudgetLimit),
    [financeSummary.totalExpenses, activeBudgetLimit]
  );

  const hourlyRate = getEffectiveHourlyOtRate(profile);
  const wageBaseVal =
    profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;

  const existingDayAtt = attendance.find((a) => a.date === quickDate);
  const existingDayOt = overtime.find((o) => o.date === quickDate);

  useEffect(() => {
    const existingAtt = attendance.find((a) => a.date === quickDate);
    const existingOt = overtime.find((o) => o.date === quickDate);

    if (existingAtt) {
      setQuickDraftStatus(existingAtt.status);
      setQuickDraftBonus(existingAtt.hasAttendanceBonus ?? true);
      setQuickHasBonus(existingAtt.hasAttendanceBonus ?? true);
    } else if (getPublicHolidayForDate(quickDate)) {
      setQuickDraftStatus('public_holiday');
      setQuickDraftBonus(true);
      setQuickHasBonus(true);
    } else if (new Date(`${quickDate}T00:00:00`).getDay() === 5) {
      setQuickDraftStatus('weekly_holiday');
      setQuickDraftBonus(true);
      setQuickHasBonus(true);
    } else {
      setQuickDraftStatus('present');
      setQuickDraftBonus(true);
      setQuickHasBonus(true);
    }

    setQuickDraftOtHours(existingOt ? existingOt.approvedHours : 0);
    setQuickOtResetNotice('');
  }, [quickDate, attendance, overtime, isEditingQuickCalc]);

  const isQuickEntryCompleted = isDailyQuickEntryCompleted({
    attendanceRecord: existingDayAtt,
    overtimeRecord: existingDayOt,
    noOvertimeConfirmed: Boolean(noOtConfirmedDates[quickDate]),
  });
  const showQuickDailyActions = shouldShowQuickDailyActions({
    isCompleted: isQuickEntryCompleted,
    isEditing: isEditingQuickCalc,
  });

  const quickBonusLock = useMemo(() => {
    const targetMonth = quickDate.slice(0, 7);
    const recordsForQuickMonth = attendance.filter((a) => a.month === targetMonth || a.date.startsWith(targetMonth));
    return evaluateMonthlyBonusLockForDate({
      targetDate: quickDate,
      recordsForMonth: recordsForQuickMonth,
      profile,
    });
  }, [quickDate, attendance, profile]);

  const quickDraftCrossesLateLimit = useMemo(
    () =>
      willDraftCrossLateBonusLimit({
        lock: quickBonusLock,
        draftStatus: quickDraftStatus,
        targetDate: quickDate,
        profile,
      }),
    [quickBonusLock, quickDraftStatus, quickDate, profile]
  );

  const handleSelectQuickStatus = (st: AttendanceStatus) => {
    setQuickDraftStatus(st);

    if (st === 'present' || st === 'late') {
      setQuickDraftBonus(true);
      setQuickHasBonus(true);
    } else if (st === 'absent') {
      setQuickDraftBonus(false);
      setQuickHasBonus(false);
    } else if (st === 'weekly_holiday' || st === 'public_holiday') {
      setQuickDraftBonus(true);
      setQuickHasBonus(true);
    }

    const isNonWorking =
      st === 'approved_leave' ||
      st === 'weekly_holiday' ||
      st === 'public_holiday' ||
      st === 'absent';

    const existingOt = overtime.find((o) => o.date === quickDate);
    const prevOtVal = quickDraftOtHours > 0 ? quickDraftOtHours : existingOt ? existingOt.approvedHours : 0;

    if (isNonWorking && prevOtVal > 0) {
      setQuickDraftOtHours(0);
      const label = HOME_STATUS_LABELS[st]?.bn || st;
      setQuickOtResetNotice(
        lang === 'bn'
          ? `স্ট্যাটাস পরিবর্তন করে '${label}' করায় পূর্বের ${formatNumber(prevOtVal, 'bn', 1)} ঘণ্টা ওভারটাইম স্বয়ংক্রিয়ভাবে ০ ঘণ্টা করা হয়েছে।`
          : `Status changed to '${HOME_STATUS_LABELS[st]?.en || st}' — previous ${prevOtVal}h overtime automatically reset to 0h.`
      );
    } else if (!isNonWorking) {
      setQuickOtResetNotice('');
    }
  };

  const handleSelectQuickOt = (hours: number) => {
    if (quickDraftStatus !== 'present' && quickDraftStatus !== 'late') {
      setQuickFeedback(
        lang === 'bn'
          ? 'ছুটি বা অনুপস্থিতির দিনে ওভারটাইম যোগ করা সম্ভব নয়।'
          : 'Cannot add overtime on leave, holiday or absent days.'
      );
      return;
    }
    setQuickDraftOtHours(Math.max(0, Math.min(24, hours)));
    setQuickOtResetNotice('');
  };

  const handleSaveQuickEntry = async () => {
    if (isProfileSetupIncomplete) {
      try {
        localStorage.setItem(
          'shromik_sathi_pending_quick_entry_v1',
          JSON.stringify({
            source: 'dashboard',
            date: quickDate,
            status: quickDraftStatus,
            otHours: quickDraftOtHours,
            hasBonus: quickDraftBonus,
          })
        );
      } catch {
        // ignore storage errors
      }
      reopenOnboarding();
      return;
    }
    if (isFutureMonth(quickDate.slice(0, 7), currentMonthISO) || isFutureDate(quickDate, todayISO)) {
      setQuickFeedback(
        lang === 'bn'
          ? 'আসন্ন মাস বা ভবিষ্যতের তারিখে হিসাব যোগ বা এডিট করা যাবে না।'
          : 'Cannot save for future dates.'
      );
      return;
    }

    const existingAtt = attendance.find((a) => a.date === quickDate);
    const existingOt = overtime.find((o) => o.date === quickDate);
    const isWorkingStatus = quickDraftStatus === 'present' || quickDraftStatus === 'late';
    const pubHol = getPublicHolidayForDate(quickDate);
    const clampedHours = isWorkingStatus ? Math.min(24, Math.max(0, quickDraftOtHours)) : 0;

    let computedEndTime = '';
    if (isWorkingStatus && clampedHours > 0) {
      computedEndTime = `${String((17 + Math.round(clampedHours)) % 24).padStart(2, '0')}:00`;
    } else if (isWorkingStatus) {
      computedEndTime = '17:00';
    }

    // 1. Save Attendance (keep hasAttendanceBonus neutral=true when another date already locked the month, so editing that original date restores eligibility cleanly)
    const effectiveBonusToSave = isWorkingStatus
      ? quickBonusLock.isAlreadyMissedInMonth || quickDraftCrossesLateLimit
        ? true
        : quickDraftBonus
      : undefined;

    await saveAttendance(
      {
        date: quickDate,
        month: quickDate.slice(0, 7),
        status: quickDraftStatus,
        leaveCategory: quickDraftStatus === 'approved_leave' ? 'casual' : 'none',
        checkIn: isWorkingStatus ? '08:00' : '',
        checkOut: computedEndTime,
        hasAttendanceBonus: effectiveBonusToSave,
        notes:
          quickDraftStatus === 'public_holiday' && pubHol
            ? pubHol.titleBn
            : lang === 'bn'
            ? `হোম থেকে চিহ্নিত (${HOME_STATUS_LABELS[quickDraftStatus].bn})`
            : `Marked ${HOME_STATUS_LABELS[quickDraftStatus].en}`,
      },
      existingAtt?.id
    );

    // 2. Save or Delete Overtime
    if (isWorkingStatus && clampedHours > 0) {
      const { estimatedEarnings } = calculateOvertimeEstimate(
        wageBaseVal,
        profile.otDivisor,
        profile.otMultiplier,
        clampedHours,
        hourlyRate
      );

      await saveOvertime(
        {
          date: quickDate,
          month: quickDate.slice(0, 7),
          startTime: existingOt?.startTime || '17:00',
          endTime: computedEndTime,
          breakMinutes: existingOt?.breakMinutes || 0,
          totalMinutes: Math.round(clampedHours * 60),
          approvedHours: clampedHours,
          basicSalarySnapshot: wageBaseVal,
          divisorSnapshot: profile.otDivisor || 208,
          multiplierSnapshot: profile.otMultiplier || 2,
          hourlyRateSnapshot: hourlyRate,
          estimatedEarnings,
          notes:
            existingOt?.notes ||
            (lang === 'bn' ? 'হোম ওভারভিউ থেকে দ্রুত যোগ' : 'Quick OT from Home Overview'),
        },
        existingOt?.id
      );
    } else if (existingOt) {
      await deleteOvertime(existingOt.id);
    }

    if (isWorkingStatus && clampedHours > 0) {
      localActionTimestampsRef.current[`ot_${quickDate}`] = Date.now();
      setNowMs(Date.now());
    }

    setNoOtConfirmedDates((prev) => ({ ...prev, [quickDate]: clampedHours === 0 }));
    setIsEditingQuickCalc(false);

    const statusLabel = HOME_STATUS_LABELS[quickDraftStatus].bn;
    const statusLabelEn = HOME_STATUS_LABELS[quickDraftStatus].en;
    setQuickFeedback(
      lang === 'bn'
        ? `${formatDateWithWeekday(quickDate, 'bn')} তারিখের হিসাব '${statusLabel}'${
            isWorkingStatus && clampedHours > 0
              ? ` এবং ${formatNumber(clampedHours, 'bn', 1)} ঘণ্টা ওভারটাইম`
              : ''
          } সফলভাবে সংরক্ষণ করা হয়েছে!`
        : `${formatDateWithWeekday(quickDate, 'en')} saved as ${statusLabelEn}${
            isWorkingStatus && clampedHours > 0 ? ` with ${clampedHours}h overtime` : ''
          }!`
    );
  };

  // Auto-complete any queued quick entry immediately after initial setup finishes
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
      localStorage.removeItem('shromik_sathi_pending_quick_entry_v1');
      const pending = JSON.parse(raw) as {
        source?: string;
        date?: string;
        status?: AttendanceStatus;
        otHours?: number;
        hasBonus?: boolean;
      };
      const targetDate = pending.date || quickDate;
      const targetStatus: AttendanceStatus = pending.status || 'present';
      const targetOtHours = Number(pending.otHours) || 0;
      const targetBonus = typeof pending.hasBonus === 'boolean' ? pending.hasBonus : true;

      if (isFutureMonth(targetDate.slice(0, 7), currentMonthISO) || isFutureDate(targetDate, todayISO)) {
        return;
      }

      const existingAtt = attendance.find((a) => a.date === targetDate);
      const existingOt = overtime.find((o) => o.date === targetDate);
      const isWorkingStatus = targetStatus === 'present' || targetStatus === 'late';
      const pubHol = getPublicHolidayForDate(targetDate);
      const clampedHours = isWorkingStatus ? Math.min(24, Math.max(0, targetOtHours)) : 0;

      let computedEndTime = '';
      if (isWorkingStatus && clampedHours > 0) {
        computedEndTime = `${String((17 + Math.round(clampedHours)) % 24).padStart(2, '0')}:00`;
      } else if (isWorkingStatus) {
        computedEndTime = '17:00';
      }

      void (async () => {
        await saveAttendance(
          {
            date: targetDate,
            month: targetDate.slice(0, 7),
            status: targetStatus,
            leaveCategory: targetStatus === 'approved_leave' ? 'casual' : 'none',
            checkIn: isWorkingStatus ? '08:00' : '',
            checkOut: computedEndTime,
            hasAttendanceBonus: targetBonus,
            notes:
              targetStatus === 'public_holiday' && pubHol
                ? pubHol.titleBn
                : lang === 'bn'
                ? `হোম থেকে চিহ্নিত (${HOME_STATUS_LABELS[targetStatus].bn})`
                : `Marked ${HOME_STATUS_LABELS[targetStatus].en}`,
          },
          existingAtt?.id
        );

        if (isWorkingStatus && clampedHours > 0) {
          const { estimatedEarnings } = calculateOvertimeEstimate(
            wageBaseVal,
            profile.otDivisor,
            profile.otMultiplier,
            clampedHours,
            hourlyRate
          );

          await saveOvertime(
            {
              date: targetDate,
              month: targetDate.slice(0, 7),
              startTime: existingOt?.startTime || '17:00',
              endTime: computedEndTime,
              breakMinutes: existingOt?.breakMinutes || 0,
              totalMinutes: Math.round(clampedHours * 60),
              approvedHours: clampedHours,
              basicSalarySnapshot: wageBaseVal,
              divisorSnapshot: profile.otDivisor || 208,
              multiplierSnapshot: profile.otMultiplier || 2,
              hourlyRateSnapshot: hourlyRate,
              estimatedEarnings,
              notes:
                existingOt?.notes ||
                (lang === 'bn' ? 'হোম ওভারভিউ থেকে দ্রুত যোগ' : 'Quick OT from Home Overview'),
            },
            existingOt?.id
          );
        } else if (existingOt) {
          await deleteOvertime(existingOt.id);
        }

        setNoOtConfirmedDates((prev) => ({ ...prev, [targetDate]: clampedHours === 0 }));
        setIsEditingQuickCalc(false);
        const statusLabel = HOME_STATUS_LABELS[targetStatus]?.bn || targetStatus;
        setQuickFeedback(
          lang === 'bn'
            ? `সেটআপ সম্পন্ন হয়েছে এবং ${formatDateWithWeekday(targetDate, 'bn')} তারিখের হিসাব '${statusLabel}'${
                isWorkingStatus && clampedHours > 0
                  ? ` ও ${formatNumber(clampedHours, 'bn', 1)} ঘণ্টা ওভারটাইম`
                  : ''
              } সফলভাবে সংরক্ষণ করা হয়েছে!`
            : `Setup completed and ${formatDateWithWeekday(targetDate, 'en')} entry saved!`
        );
      })();
    } catch {
      // ignore parse errors
    }
  }, [
    isProfileSetupIncomplete,
    quickDate,
    currentMonthISO,
    todayISO,
    attendance,
    overtime,
    saveAttendance,
    saveOvertime,
    deleteOvertime,
    wageBaseVal,
    profile.otDivisor,
    profile.otMultiplier,
    hourlyRate,
    lang,
  ]);

  const handleQuickAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = newReminderTitle.trim();
    if (!trimmedTitle) return;
    const createdNow = Date.now();
    localActionTimestampsRef.current[`rem_${trimmedTitle}_${quickDate}`] = createdNow;
    setNowMs(createdNow);
    await saveReminder({
      title: trimmedTitle,
      category: 'salary_date',
      dueDate: quickDate,
      isCompleted: false,
      notes: '',
    });
    setNewReminderTitle('');
    setQuickFeedback(
      lang === 'bn' ? 'নতুন রিমাইন্ডার সংরক্ষিত হয়েছে!' : 'New reminder added!'
    );
  };

  // Calendar grid data for Home Attendance Overview (Saturday to Friday week)
  const [yearNum, monthNum] = selectedMonth.split('-').map(Number);
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const firstDayJsDay = new Date(`${selectedMonth}-01T00:00:00`).getDay();
  // Sat=0, Sun=1, Mon=2, Tue=3, Wed=4, Thu=5, Fri=6
  const firstDayOffset = (firstDayJsDay + 1) % 7;

  // Combine recent transactions (payments + expenses + overtime) with real timestamps
  const recentActivity = useMemo(
    () =>
      [
        ...overtime
          .filter((o) => o.month === selectedMonth)
          .map((o) => ({
            id: `ot_${o.id}`,
            rawId: o.id,
            date: o.date,
            timestamp:
              o.updatedAt ?? o.createdAt ?? localActionTimestampsRef.current[`ot_${o.date}`],
            title:
              lang === 'bn'
                ? `ওভারটাইম: ${formatNumber(o.approvedHours, 'bn', 1)} ঘণ্টা`
                : `Overtime: ${o.approvedHours} hrs`,
            subtitle: o.notes || (lang === 'bn' ? 'দৈনিক ওভারটাইম' : 'Daily overtime'),
            amountText: `+ ${formatBDT(o.estimatedEarnings, lang)}`,
            type: 'overtime' as const,
          })),
        ...monthPayments.map((p) => ({
          id: `pay_${p.id}`,
          rawId: p.id,
          date: p.paymentDate,
          timestamp: p.updatedAt ?? p.createdAt,
          title:
            lang === 'bn'
              ? `বেতন প্রাপ্তি (${
                  p.paymentMethod === 'bkash'
                    ? 'বিকাশ'
                    : p.paymentMethod === 'nagad'
                    ? 'নগদ'
                    : p.paymentMethod === 'rocket'
                    ? 'রকেট'
                    : p.paymentMethod === 'bank'
                    ? 'ব্যাংক'
                    : 'ক্যাশ'
                })`
              : `Salary Received (${p.paymentMethod.toUpperCase()})`,
          subtitle: p.referenceNote || (lang === 'bn' ? 'বেতন জমা' : 'Salary payment'),
          amountText: `+ ${formatBDT(p.amountReceived, lang)}`,
          type: 'payment' as const,
        })),
        ...monthExpenses.map((e) => ({
          id: `exp_${e.id}`,
          rawId: e.id,
          date: e.date,
          timestamp: e.updatedAt ?? e.createdAt,
          title:
            lang === 'bn'
              ? `খরচ (${
                  e.category === 'food'
                    ? 'খাবার'
                    : e.category === 'rent'
                    ? 'বাসা ভাড়া'
                    : e.category === 'transport'
                    ? 'যাতায়াত'
                    : e.category === 'family'
                    ? 'পরিবার'
                    : e.category === 'medical'
                    ? 'চিকিৎসা'
                    : e.category === 'education'
                    ? 'পড়াশোনা'
                    : 'অন্যান্য'
                })`
              : `Expense (${e.category})`,
          subtitle: e.description || '',
          amountText: `- ${formatBDT(e.amount, lang)}`,
          type: 'expense' as const,
        })),
      ]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 8),
    [overtime, selectedMonth, lang, monthPayments, monthExpenses]
  );

  const recentActivityPie = useMemo(
    () =>
      buildRecentActivityPieAnalytics({
        selectedMonth,
        overtime,
        payments,
        expenses,
      }),
    [selectedMonth, overtime, payments, expenses]
  );

  return (
    <div data-testid="dashboard-view" className="space-y-6">
      {/* Mandatory Initial Setup Prompt on Home when User Skipped Onboarding ("পরে করব") */}
      {isProfileSetupIncomplete && (
        <section
          data-testid="home-onboarding-setup-prompt"
          className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-2xs"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-extrabold text-amber-950 dark:text-amber-200">
                {lang === 'bn'
                  ? 'প্রথমে আপনার বেতন, ওভারটাইম ও কর্মস্থল সেটআপ করুন'
                  : 'Complete Your Salary, Overtime & Workplace Setup First'}
              </h2>
              <p className="text-xs text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                {lang === 'bn'
                  ? 'ওভারটাইম হিসাব, দৈনিক হাজিরা এবং নতুন চাকরি/গার্মেন্টস যুক্ত করার আগে আপনার মূল বেতন, ওভারটাইম হার ও কর্মস্থলের তথ্য সেটআপ করা আবশ্যক।'
                  : 'Please set up your salary, overtime rate, and workplace details before adding overtime, attendance, or job records.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="home-complete-setup-btn"
            onClick={reopenOnboarding}
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0 shadow-xs cursor-pointer"
          >
            <span>
              {lang === 'bn'
                ? 'প্রথমে সেটআপ সম্পন্ন করুন'
                : 'Complete Setup Now'}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </section>
      )}

      {/* Worker Identity & Primary Action Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Logged-in User Profile Photo next to Welcome */}
            <div className="flex items-center shrink-0">

              <button
                type="button"
                data-testid="dashboard-user-avatar"
                onClick={() => onNavigateTab('more', 'profile')}
                title={
                  lang === 'bn'
                    ? 'প্রোফাইল ছবি পরিবর্তন বা প্রোফাইল দেখুন'
                    : 'Change profile photo or view profile'
                }
                aria-label={
                  lang === 'bn'
                    ? 'প্রোফাইল ছবি পরিবর্তন বা প্রোফাইল দেখুন'
                    : 'Change profile photo or view profile'
                }
                className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 shadow-2xs flex items-center justify-center overflow-hidden shrink-0 group cursor-pointer"
              >
                {profile.photoUrl || user?.photoURL ? (
                  <img
                    src={profile.photoUrl || user?.photoURL || ''}
                    alt={workerDisplayName}
                    data-testid="dashboard-user-photo-img"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    data-testid="dashboard-user-photo-fallback"
                    className="text-sm sm:text-base font-extrabold text-emerald-800 dark:text-emerald-200"
                  >
                    {(workerDisplayName || 'স').trim().charAt(0)}
                  </span>
                )}
                <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-emerald-700 text-white flex items-center justify-center shadow-2xs">
                  <Camera className="w-2.5 h-2.5" />
                </span>
              </button>
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <p
                data-testid="dashboard-greeting-line"
                className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 truncate"
              >
                {timeGreeting}
              </p>
              <h1
                data-testid="dashboard-user-name"
                className="text-base sm:text-2xl font-bold text-slate-900 dark:text-white leading-tight truncate"
              >
                {workerDisplayName}
              </h1>
            </div>
          </div>

          {/* Compact "This Month at a Glance" Summary Strip */}
          <div
            data-testid="home-month-at-a-glance"
            className="space-y-2 pt-0.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] sm:text-xs font-extrabold tracking-tight text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'এই মাস এক নজরে' : 'This Month at a Glance'}
              </span>
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                {formatMonthLabel(selectedMonth, lang)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
              <div className="rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-800/60 px-2.5 py-2 sm:px-3 sm:py-2.5 min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-800/85 dark:text-emerald-300/85 truncate">
                  {lang === 'bn' ? 'অর্জিত বেতন' : 'Earned'}
                </p>
                <p
                  data-testid="glance-earned-salary"
                  className="mt-0.5 text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-emerald-100 tabular-nums truncate"
                >
                  {formatBDT(earnedSalaryBreakdown.totalEarnedSalary, lang)}
                </p>
              </div>

              <div className="rounded-xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/70 dark:border-teal-800/60 px-2.5 py-2 sm:px-3 sm:py-2.5 min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-teal-800/85 dark:text-teal-300/85 truncate">
                  {lang === 'bn' ? 'প্রাপ্ত বেতন' : 'Received'}
                </p>
                <p
                  data-testid="glance-received-salary"
                  className="mt-0.5 text-xs sm:text-sm font-extrabold text-teal-950 dark:text-teal-100 tabular-nums truncate"
                >
                  {formatBDT(paymentSummary.totalReceived, lang)}
                </p>
              </div>

              <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/35 border border-amber-200/70 dark:border-amber-800/60 px-2.5 py-2 sm:px-3 sm:py-2.5 min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-amber-800/85 dark:text-amber-300/85 truncate">
                  {lang === 'bn' ? 'বকেয়া' : 'Due'}
                </p>
                <p
                  data-testid="glance-due-salary"
                  className="mt-0.5 text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-100 tabular-nums truncate"
                >
                  {formatBDT(earnedOutstandingBalance, lang)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-2 sm:px-3 sm:py-2.5 min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {lang === 'bn' ? 'উপস্থিত দিন' : 'Present Days'}
                </p>
                <p
                  data-testid="glance-present-days"
                  className="mt-0.5 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate"
                >
                  {formatNumber(attendanceSummary.workingDays, lang)}{' '}
                  {lang === 'bn' ? 'দিন' : 'days'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <HomeSmartSearchBar
          onNavigateTab={onNavigateTab}
          onOpenVoiceModal={onOpenVoiceModal}
          isProfileSetupIncomplete={isProfileSetupIncomplete}
          reopenOnboarding={reopenOnboarding}
        />
      </section>

      {/* Dynamic Colored Earned Salary Card (Below Voice Entry & Add Overtime) */}
      {(() => {
        const earnedAmount = earnedSalaryBreakdown.totalEarnedSalary;
        const grossAmount = monthlyWageBase;
        const otAmount = earnedSalaryBreakdown.overtimeEarnings;
        const bonusAmount = earnedSalaryBreakdown.earnedAttendanceBonus;
        const earnedPct =
          grossAmount > 0 ? Math.min(100, Math.round((earnedAmount / grossAmount) * 100)) : 0;

        return (
          <section
            data-testid="home-earned-salary-hero-card"
            onClick={() => onNavigateTab('salary')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigateTab('salary');
              }
            }}
            aria-label={
              lang === 'bn' ? 'চলতি মাসের অর্জিত বেতন বিবরণী দেখুন' : 'View current month earned salary details'
            }
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 dark:from-emerald-900 dark:via-emerald-800 dark:to-teal-900 text-white p-4 sm:p-5 shadow-md cursor-pointer transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-emerald-500"
          >
            {/* Lightweight decorative accent without costly mobile GPU blur */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-12 -left-8 w-32 h-32 rounded-full bg-teal-300/10"
            />

            <div className="relative space-y-3">
              {/* Primary Row: Current Month Earned Salary */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs sm:text-sm font-semibold text-emerald-100/95">
                    {lang === 'bn' ? 'চলতি মাসের অর্জিত বেতন' : 'Current Month Earned Salary'}
                  </p>
                  <p
                    data-testid="home-earned-salary-amount"
                    className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums leading-none"
                  >
                    {formatBDT(earnedAmount, lang)}
                  </p>
                </div>

                <span className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
                  <ChevronRight className="w-5 h-5 text-white" aria-hidden="true" />
                </span>
              </div>

              {/* Dynamic Progress Bar + Total Monthly Salary */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                  <span className="font-medium text-emerald-100/90">
                    {lang === 'bn' ? 'মোট বেতন' : 'Total Salary'}
                  </span>
                  <span
                    data-testid="home-gross-salary-amount"
                    className="font-bold text-white tabular-nums"
                  >
                    {formatBDT(grossAmount, lang)}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-200 via-white to-teal-200 transition-all duration-300"
                    style={{ width: `${earnedPct}%` }}
                  />
                </div>
              </div>

              {/* Compact Bottom Breakdown: OT Money + Bonus Money */}
              <div className="pt-2.5 border-t border-white/15 flex items-center justify-between gap-3 text-[11px] sm:text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-emerald-100/85 font-medium">
                    {lang === 'bn' ? 'ওটি টাকা:' : 'OT Pay:'}
                  </span>
                  <span
                    data-testid="home-card-ot-amount"
                    className="font-bold text-white tabular-nums truncate"
                  >
                    {formatBDT(otAmount, lang)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-emerald-100/85 font-medium">
                    {lang === 'bn' ? 'বোনাস:' : 'Bonus:'}
                  </span>
                  <span
                    data-testid="home-card-bonus-amount"
                    className="font-bold text-white tabular-nums truncate"
                  >
                    {formatBDT(bonusAmount, lang)}
                  </span>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Today's Record Summary Card */}
      {(() => {
        const todayAttRec = attendance.find((a) => a.date === todayISO);
        const todayOtRec = overtime.find((o) => o.date === todayISO);
        const todayOtHours = todayOtRec ? todayOtRec.approvedHours : 0;
        const todayOtEarnings = todayOtRec ? todayOtRec.estimatedEarnings : 0;
        const todayOutTime = todayOtRec?.endTime || todayAttRec?.checkOut || '';
        const todayPubHol = getPublicHolidayForDate(todayISO);
        const isTodayFri = new Date(`${todayISO}T00:00:00`).getDay() === 5;

        let statusLabel = lang === 'bn' ? 'হাজিরা দেওয়া হয়নি' : 'Not marked';
        let statusColor = 'text-slate-500 bg-slate-100 dark:bg-slate-800 dark:text-slate-400';

        if (todayAttRec) {
          const meta = HOME_STATUS_LABELS[todayAttRec.status];
          statusLabel = lang === 'bn' ? meta.bn : meta.en;
          statusColor =
            todayAttRec.status === 'present'
              ? 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950/80 dark:text-emerald-300'
              : todayAttRec.status === 'late'
              ? 'text-amber-800 bg-amber-100 dark:bg-amber-950/80 dark:text-amber-300'
              : todayAttRec.status === 'absent'
              ? 'text-rose-800 bg-rose-100 dark:bg-rose-950/80 dark:text-rose-300'
              : 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300';
        } else if (todayPubHol) {
          statusLabel = lang === 'bn' ? 'সরকারি ছুটি' : 'Govt Holiday';
          statusColor = 'text-orange-800 bg-orange-100 dark:bg-orange-950 dark:text-orange-300';
        } else if (isTodayFri) {
          statusLabel = lang === 'bn' ? 'শুক্রবার ছুটি' : 'Friday Off';
          statusColor = 'text-slate-800 bg-slate-200 dark:bg-slate-800 dark:text-slate-300';
        }

        return (
          <div
            data-testid="today-quick-summary-card"
            className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200/90 dark:border-emerald-800/80 shadow-xs space-y-2"
          >
            <div className="flex items-center justify-between gap-2 flex-nowrap">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <h3
                  data-testid="today-status-date-heading"
                  className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug"
                >
                  {lang === 'bn' ? 'আজকের হিসাব' : "Today's Status"} ·{' '}
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    {formatDateWithWeekday(todayISO, lang)}
                  </span>
                </h3>
              </div>

              <button
                type="button"
                data-testid="edit-today-status-btn"
                onClick={() => {
                  setQuickDate(todayISO);
                  if (showQuickDailyActions && isEditingQuickCalc) {
                    setIsEditingQuickCalc(false);
                  } else {
                    setIsEditingQuickCalc(true);
                  }
                }}
                title={lang === 'bn' ? 'আজকের দ্রুত হিসাব এডিট করুন' : "Edit Today's Quick Record"}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  showQuickDailyActions && isEditingQuickCalc
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <Edit2
                  className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                    showQuickDailyActions && isEditingQuickCalc
                      ? 'text-white'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                />
                <span>
                  {showQuickDailyActions && isEditingQuickCalc
                    ? lang === 'bn'
                      ? 'সম্পন্ন'
                      : 'Done'
                    : lang === 'bn'
                    ? 'এডিট করুন'
                    : 'Edit'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className={`px-2 py-0.5 rounded-md text-[11px] sm:text-xs font-bold ${statusColor} shrink-0 whitespace-nowrap`}>
                {statusLabel}
              </span>
              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium">
                {todayOtHours > 0 ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    {lang === 'bn'
                      ? `${todayOutTime ? `আউট: ${toBengaliDigits(todayOutTime)} · ` : ''}ওভারটাইম: ${formatNumber(todayOtHours, 'bn', 1)} ঘণ্টা (${formatBDT(todayOtEarnings, 'bn')})`
                      : `${todayOutTime ? `Out: ${todayOutTime} · ` : ''}Overtime: ${todayOtHours} hrs (${formatBDT(todayOtEarnings, 'en')})`}
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? `${todayOutTime ? `আউট: ${toBengaliDigits(todayOutTime)} · ` : ''}ওভারটাইম: ০ ঘণ্টা (ওভারটাইম করা হয়নি)`
                      : `${todayOutTime ? `Out: ${todayOutTime} · ` : ''}Overtime: 0 hrs`}
                  </span>
                )}
              </p>
            </div>
          </div>
        );
      })()}

      {quickFeedback && (
        <div
          role="status"
          data-testid="quick-action-feedback"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm font-medium text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>{quickFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setQuickFeedback('')}
            className="text-xs font-bold text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {/* Interactive Home Quick-Action Bar ("আজকের দ্রুত হিসাব"):
          - Automatically shown when today's attendance + out-time/overtime has NOT been added yet.
          - Automatically hidden once today's attendance + out-time/overtime IS added.
          - Shown inline right here on Home when clicking "এডিট করুন" on the "আজকের হিসাব" card above. */}
      {showQuickDailyActions && (
        <section
          id="quick-daily-actions-section"
          data-testid="quick-daily-actions-section"
          className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl p-3.5 sm:p-5 space-y-3.5 shadow-xs"
        >
          <div className="flex items-center justify-between gap-1.5 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex-nowrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                {lang === 'bn' ? 'আজকের দ্রুত হিসাব' : 'Quick Daily Actions'}
              </h2>
              {isEditingQuickCalc && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold whitespace-nowrap shrink-0">
                  {lang === 'bn' ? 'এডিট' : 'Edit'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label
                htmlFor="home-quick-date"
                className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0"
              >
                {lang === 'bn' ? 'তারিখ:' : 'Date:'}
              </label>
              <DateInputDMY
                id="home-quick-date"
                data-testid="home-quick-date"
                value={quickDate}
                max={todayISO}
                disabled={isUpcomingMonth}
                onChange={(val) => setQuickDate(val)}
                lang={lang}
                className="min-w-[125px] sm:min-w-[138px]"
              />
              {(isEditingQuickCalc || isQuickEntryCompleted) && (
                <button
                  type="button"
                  data-testid="close-quick-daily-actions-btn"
                  onClick={() => setIsEditingQuickCalc(false)}
                  className="min-h-[32px] px-2.5 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] sm:text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
                </button>
              )}
            </div>
          </div>

          {isQuickActionLocked && (
            <div
              data-testid="home-future-lock-banner"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2"
            >
              <span>
                {isUpcomingMonth
                  ? lang === 'bn'
                    ? `${formatMonthLabel(selectedMonth, 'bn')} একটি আসন্ন মাস — আসন্ন মাসে ওভারটাইম বা উপস্থিতি যোগ ও এডিট করা যাবে না।`
                    : `${formatMonthLabel(selectedMonth, 'en')} is an upcoming month — overtime and attendance cannot be added or edited.`
                  : lang === 'bn'
                  ? `${formatDateWithWeekday(quickDate, 'bn')} ভবিষ্যতের তারিখ — শুধুমাত্র আজ (${formatDateWithWeekday(todayISO, 'bn')}) বা পূর্ববর্তী তারিখে হিসাব যোগ করা যাবে।`
                  : `${formatDateWithWeekday(quickDate, 'en')} is a future date — you can only add records for today or past dates.`}
              </span>
              {!isUpcomingMonth && isQuickDateFuture && (
                <button
                  type="button"
                  onClick={() => setQuickDate(todayISO)}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  {lang === 'bn' ? 'আজকের তারিখ নিন' : 'Select Today'}
                </button>
              )}
            </div>
          )}

          {quickOtResetNotice && (
            <div
              data-testid="ot-auto-reset-alert"
              className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/80 border-2 border-rose-400 dark:border-rose-700 text-rose-900 dark:text-rose-100 text-xs font-bold flex items-start gap-2.5 shadow-2xs"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-extrabold text-xs text-rose-800 dark:text-rose-200">
                  {lang === 'bn' ? 'সতর্কতা: ওভারটাইম ০ ঘণ্টা করা হয়েছে' : 'Notice: Overtime Reset to 0h'}
                </p>
                <p className="text-[11px] leading-relaxed font-semibold opacity-95">
                  {quickOtResetNotice}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {/* Quick Attendance Mark */}
            <div className="p-3 sm:p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  data-testid="quick-actions-date-with-weekday"
                  className="text-[11px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-200 leading-snug"
                >
                  {lang === 'bn' ? '১. হাজিরা' : '1. Attendance'} · {formatDateWithWeekday(quickDate, lang)}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/80 text-[11px] sm:text-xs font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0">
                  {lang === 'bn'
                    ? `নির্বাচন: ${HOME_STATUS_LABELS[quickDraftStatus].bn}`
                    : `Selected: ${HOME_STATUS_LABELS[quickDraftStatus].en}`}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {(
                  [
                    'present',
                    'late',
                    'approved_leave',
                    'weekly_holiday',
                    'public_holiday',
                    'absent',
                  ] as AttendanceStatus[]
                ).map((st) => {
                  const active = quickDraftStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={isQuickActionLocked}
                      data-testid={`quick-attendance-${st}`}
                      onClick={() => handleSelectQuickStatus(st)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-emerald-50'
                      }`}
                    >
                      {lang === 'bn' ? HOME_STATUS_LABELS[st].bn : HOME_STATUS_LABELS[st].en}
                    </button>
                  );
                })}
              </div>

              {/* Attendance Bonus Toggle Checkbox or Clean Monthly Missed Notice */}
              {quickBonusLock.isAlreadyMissedInMonth ? (
                <div
                  data-testid="quick-bonus-missed-notice"
                  className="pt-1 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  {lang === 'bn' ? quickBonusLock.noticeBn : quickBonusLock.noticeEn}
                </div>
              ) : quickDraftCrossesLateLimit ? (
                <div
                  data-testid="quick-bonus-late-limit-notice"
                  className="pt-1 text-xs font-semibold text-rose-700 dark:text-rose-300"
                >
                  {lang === 'bn'
                    ? `${toBengaliDigits(quickBonusLock.maxLateDaysLimit)} দিন দেরি হওয়ায় এই মাসের হাজিরা বোনাস মিস হয়েছে`
                    : `Attendance bonus missed (${quickBonusLock.maxLateDaysLimit} late days reached this month)`}
                </div>
              ) : quickDraftStatus === 'present' || quickDraftStatus === 'late' ? (
                <label className="flex items-center gap-2 pt-1 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="quick-bonus-checkbox"
                    checked={quickDraftBonus}
                    disabled={isQuickActionLocked}
                    onChange={(e) => setQuickDraftBonus(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                  <span>{lang === 'bn' ? 'হাজিরা বোনাস বহাল (টিক দিন)' : 'Attendance Bonus Active'}</span>
                </label>
              ) : null}
            </div>

            {/* Quick Out-Time & Overtime Add / Edit */}
            <div className="p-3 sm:p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/60 space-y-2.5">
              <div className="flex items-center justify-between gap-1.5 flex-nowrap">
                <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  {lang === 'bn' ? '২. আউট টাইম ও ওভারটাইম সেট করুন' : '2. Set Out-Time & Overtime'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/80 text-[11px] sm:text-xs font-bold text-emerald-800 dark:text-emerald-300 tabular-nums whitespace-nowrap shrink-0">
                  {lang === 'bn'
                    ? `ওভারটাইম: ${formatNumber(quickDraftOtHours, 'bn', 1)} ঘণ্টা`
                    : `Overtime: ${quickDraftOtHours} hrs`}
                </span>
              </div>

              {quickDraftStatus !== 'present' && quickDraftStatus !== 'late' ? (
                <div className="p-3 rounded-xl bg-white/85 dark:bg-slate-900/85 border border-emerald-200/60 dark:border-emerald-800/50 text-xs space-y-2">
                  <p className="font-bold text-slate-800 dark:text-slate-200">
                    {quickDraftStatus === 'absent'
                      ? lang === 'bn'
                        ? 'অনুপস্থিতির দিনে ওভারটাইম প্রযোজ্য নয়।'
                        : 'Overtime not applicable on absent days.'
                      : quickDraftStatus === 'weekly_holiday'
                      ? lang === 'bn'
                        ? 'সাপ্তাহিক ছুটি নির্বাচিত আছে। ডিউটি করলে উপস্থিত দিয়ে ওভারটাইম যোগ করতে পারবেন।'
                        : 'Weekly holiday selected. If you worked today, switch to Present to add overtime.'
                      : lang === 'bn'
                      ? 'ছুটির দিনে নিয়মিত কর্মঘণ্টার ওভারটাইম প্রযোজ্য নয়।'
                      : 'Regular overtime not applicable on leaves or holidays.'}
                  </p>
                  {quickDraftStatus === 'weekly_holiday' && !isQuickActionLocked ? (
                    <button
                      type="button"
                      data-testid="friday-duty-switch-btn"
                      onClick={() => handleSelectQuickStatus('present')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'bn'
                          ? 'শুক্রবার ডিউটি ছিল? উপস্থিত ও ওটি যোগ করুন'
                          : 'Worked on Friday? Mark Present & Add OT'}
                      </span>
                    </button>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? 'ওভারটাইম লিখতে ১ নম্বরে ‘উপস্থিত’ অথবা ‘দেরি’ সিলেক্ট করুন।'
                        : 'To set overtime, select "Present" or "Late" in step 1.'}
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-6 gap-1">
                  <button
                    type="button"
                    data-testid="quick-ot-0"
                    disabled={isQuickActionLocked}
                    onClick={() => handleSelectQuickOt(0)}
                    className={`min-h-[40px] px-1 py-1 rounded-xl border text-[10px] sm:text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-col items-center justify-center leading-tight ${
                      quickDraftOtHours === 0
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                        : 'bg-white hover:bg-emerald-700 hover:text-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{lang === 'bn' ? '০ ঘঃ' : '0h'}</span>
                    <span className="text-[9px] opacity-80">{lang === 'bn' ? '৫টা' : '5PM'}</span>
                  </button>
                  {[
                    { h: 1, outBn: '৬টা', outEn: '6PM' },
                    { h: 2, outBn: '৭টা', outEn: '7PM' },
                    { h: 3, outBn: '৮টা', outEn: '8PM' },
                  ].map(({ h, outBn, outEn }) => {
                    const isActiveOt = quickDraftOtHours === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        data-testid={`quick-ot-${h}`}
                        disabled={isQuickActionLocked}
                        onClick={() => handleSelectQuickOt(h)}
                        className={`min-h-[40px] px-1 py-1 rounded-xl border text-[10px] sm:text-xs font-bold transition-all tabular-nums cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex flex-col items-center justify-center leading-tight ${
                          isActiveOt
                            ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                            : 'bg-white hover:bg-emerald-700 hover:text-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        <span>{lang === 'bn' ? `+${formatNumber(h, 'bn')} ঘঃ` : `+${h}h`}</span>
                        <span className="text-[9px] opacity-80">{lang === 'bn' ? outBn : outEn}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    data-testid="quick-ot-minus"
                    onClick={() => handleSelectQuickOt(quickDraftOtHours - 1)}
                    disabled={isQuickActionLocked || quickDraftOtHours <= 0}
                    className="min-h-[40px] px-1 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer flex flex-col items-center justify-center leading-tight"
                  >
                    <span>− ১ {lang === 'bn' ? 'ঘঃ' : 'h'}</span>
                    <span className="text-[9px] opacity-75">{lang === 'bn' ? 'কমান' : 'Less'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="quick-ot-plus"
                    onClick={() => handleSelectQuickOt(quickDraftOtHours + 1)}
                    disabled={isQuickActionLocked || quickDraftOtHours >= 24}
                    className="min-h-[40px] px-1 py-1 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950 text-[10px] sm:text-xs font-bold text-emerald-900 dark:text-emerald-200 disabled:opacity-40 cursor-pointer flex flex-col items-center justify-center leading-tight"
                  >
                    <span>+ ১ {lang === 'bn' ? 'ঘঃ' : 'h'}</span>
                    <span className="text-[9px] opacity-80">{lang === 'bn' ? 'যোগ' : 'Add'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Explicit Complete / Save Action Footer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              {lang === 'bn'
                ? '* সব নির্বাচন শেষে সম্পূর্ণ বাটনে চাপ দিলে হিসাব চূড়ান্তভাবে সংরক্ষিত হবে।'
                : '* Click "Complete" to save attendance and overtime changes.'}
            </span>
            <button
              type="button"
              data-testid="save-quick-entry-submit-btn"
              disabled={isQuickActionLocked}
              onClick={handleSaveQuickEntry}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4.5 h-4.5" />
              <span>{lang === 'bn' ? 'সম্পূর্ণ' : 'Complete & Save'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Dismissible Smart Alerts: Hajira Bonus Risk Warning (Late OR 1 Absence Away) + Salary Day Reminder */}
      {(() => {
        const showBonusRiskAlert = bonusRisk.status !== 'safe' || Boolean(bonusRisk.isOneAbsenceAway);
        const riskDismissKey = `bonus_risk_${selectedMonth}_${bonusRisk.status}_${bonusRisk.riskType || 'none'}`;
        if (!showBonusRiskAlert || dismissedAlerts[riskDismissKey]) return null;

        const isLost = bonusRisk.status === 'lost';
        const isBoth = Boolean(bonusRisk.isOneAbsenceAway && bonusRisk.isOneLateAway);
        const isAbsenceRisk = Boolean(bonusRisk.isOneAbsenceAway);
        const bonusBdt = formatBDT(bonusRisk.bonusAmount, lang);

        const alertMessage = isLost
          ? lang === 'bn'
            ? `এই মাসের হাজিরা বোনাস (${bonusBdt}) আর প্রযোজ্য নয়`
            : `Attendance bonus (${bonusBdt}) is no longer eligible this month`
          : isBoth
          ? lang === 'bn'
            ? `সতর্কতা: আর ১ দিন অনুপস্থিত বা ১ দিন দেরি হলে হাজিরা বোনাস (${bonusBdt}) বাদ পড়বে`
            : `Warning: 1 more absence or 1 more late day will cancel your attendance bonus (${bonusBdt})`
          : isAbsenceRisk
          ? lang === 'bn'
            ? `সতর্কতা: আর ১ দিন অনুপস্থিত হলে হাজিরা বোনাস (${bonusBdt}) বাদ পড়বে`
            : `Warning: 1 more absence will cancel your attendance bonus (${bonusBdt})`
          : lang === 'bn'
          ? `সতর্কতা: আর ১ দিন দেরি হলে হাজিরা বোনাস (${bonusBdt}) বাদ পড়বে`
          : `Warning: 1 more late day will cancel your attendance bonus (${bonusBdt})`;

        return (
          <section
            data-testid="bonus-risk-alert-card"
            data-risk-type={bonusRisk.riskType || (isLost ? 'lost' : 'none')}
            className={`rounded-2xl p-3.5 sm:p-4 border flex items-start justify-between gap-3 shadow-2xs ${
              !isLost
                ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300/90 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  !isLost
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <p className="text-xs sm:text-sm font-bold leading-snug">{alertMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissAlert(riskDismissKey)}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </section>
        );
      })()}

      {salaryDayReminder.shouldShow && !dismissedAlerts[salaryDayReminder.dismissKey] && (
        <section
          data-testid="salary-day-reminder-card"
          className="rounded-2xl p-3.5 sm:p-4 bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <p className="text-xs sm:text-sm font-bold text-emerald-950 dark:text-emerald-100">
              {lang === 'bn'
                ? `আগামীকাল বেতনের তারিখ (${toBengaliDigits(salaryDayReminder.expectedPayDay)} তারিখ)`
                : `Salary day is tomorrow (Day ${salaryDayReminder.expectedPayDay})`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('more', 'salary')}
              className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'bn' ? 'বেতন হিসাব দেখুন' : 'Check Salary'}
            </button>
            <button
              type="button"
              onClick={() => dismissAlert(salaryDayReminder.dismissKey)}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
              className="p-1 rounded-lg text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Compact Active Savings Goal Card (Shown only when an active goal exists) */}
      {activeSavingsGoalCard && (
        <section
          data-testid="home-active-savings-goal-card"
          onClick={() => onNavigateTab('more', 'finance')}
          className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-800/70 rounded-2xl p-3.5 sm:p-4 space-y-2.5 cursor-pointer hover:border-emerald-400 transition-colors"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PiggyBank className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {activeSavingsGoalCard.goal.title}
              </span>
            </div>
            <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
              {formatNumber(activeSavingsGoalCard.plan.progressPct, lang)}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${activeSavingsGoalCard.plan.progressPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              {formatBDT(activeSavingsGoalCard.plan.effectiveSaved, lang)} /{' '}
              {formatBDT(activeSavingsGoalCard.goal.targetAmount, lang)}
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
              {lang === 'bn'
                ? `প্রতি মাসে ${formatBDT(activeSavingsGoalCard.plan.monthlyTargetNeeded, 'bn')}`
                : `${formatBDT(activeSavingsGoalCard.plan.monthlyTargetNeeded, 'en')}/mo`}
            </span>
          </div>
        </section>
      )}

      {/* 2. Monthly Summary Cards — Logical Mobile Single-Column Order: Salary → Due → Overtime → Attendance → Expenses */}
      <section aria-label={lang === 'bn' ? 'মাসিক সারসংক্ষেপ' : 'Monthly Summary'} className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            {lang === 'bn' ? 'মাসিক সারসংক্ষেপ' : 'Monthly Summary'}
          </h2>
          <button
            type="button"
            data-testid="home-family-share-btn"
            onClick={() => setShowFamilyShareModal(true)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'শেয়ার করুন' : 'Share'}</span>
          </button>
        </div>

        <div
          data-testid="home-monthly-summary-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
        >
          {/* 1. Salary (Earned + Received + Full Monthly) */}
          <div
            data-testid="home-summary-card-salary"
            className="bg-white dark:bg-slate-900 border border-emerald-200/75 dark:border-emerald-800/60 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                    {lang === 'bn' ? 'বেতন (অর্জিত ও প্রাপ্ত)' : 'Salary (Earned & Paid)'}
                  </span>
                </div>
                {(profile.attendanceBonus || 0) > 0 && profile.hasAttendanceBonus !== false && (
                  !attBonusEval.isEligible ? (
                    <span
                      data-testid="bonus-missed-badge"
                      title={lang === 'bn' ? attBonusEval.reasonBn : attBonusEval.reasonEn}
                      className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[10px] font-bold whitespace-nowrap shrink-0"
                    >
                      {lang === 'bn' ? 'বোনাস মিস' : 'Bonus Missed'}
                    </span>
                  ) : (
                    <span
                      data-testid="bonus-active-badge"
                      className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold whitespace-nowrap shrink-0"
                    >
                      {lang === 'bn' ? 'বোনাস বহাল' : 'Bonus Active'}
                    </span>
                  )
                )}
              </div>

              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'চলতি অর্জিত বেতন' : 'Earned Salary'}
                  </p>
                  <p
                    data-testid="dashboard-expected-salary"
                    className="mt-0.5 text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums"
                  >
                    {formatBDT(earnedSalaryBreakdown.totalEarnedSalary, lang)}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {dict.receivedSalary}
                  </p>
                  <p
                    data-testid="dashboard-received-salary"
                    className="mt-0.5 text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums"
                  >
                    {formatBDT(paymentSummary.totalReceived, lang)}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <p className="truncate">
                  {lang === 'bn'
                    ? `উপস্থিতি: ${formatNumber(earnedSalaryBreakdown.attendedDaysCount, 'bn')} দিন · দৈনিক ${formatBDT(salarySummary.dailyWageRate, 'bn')}`
                    : `Attended: ${earnedSalaryBreakdown.attendedDaysCount}d · ${formatBDT(salarySummary.dailyWageRate, 'en')}/d`}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span>
                    {lang === 'bn' ? 'পূর্ণ বেতন:' : 'Full:'}{' '}
                    <strong className="font-bold text-slate-700 dark:text-slate-200">
                      {formatBDT(earnedSalaryBreakdown.fullExpectedMonthlySalary, lang)}
                    </strong>
                  </span>
                  <span>
                    {lang === 'bn'
                      ? `${formatNumber(monthPayments.length, 'bn')}টি পেমেন্ট`
                      : `${monthPayments.length} payment(s)`}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('salary')}
              className="mt-3.5 min-h-[44px] w-full px-3 py-2 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
            >
              <span className="truncate">{lang === 'bn' ? 'বেতনের বিস্তারিত ও প্রাপ্তি' : 'Salary & Payments'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* 2. Due (Outstanding Salary Balance) */}
          <div
            data-testid="home-summary-card-due"
            className="bg-white dark:bg-slate-900 border border-amber-200/75 dark:border-amber-800/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                  {dict.outstandingBalance}
                </span>
              </div>
              <p
                data-testid="dashboard-outstanding-balance"
                className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums"
              >
                {formatBDT(earnedOutstandingBalance, lang)}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {earnedOutstandingBalance === 0
                  ? lang === 'bn'
                    ? 'চলতি অর্জিত বেতন সম্পূর্ণ পরিশোধিত'
                    : 'All earned salary paid'
                  : lang === 'bn'
                  ? 'চলতি অর্জিত বেতন হতে বকেয়া'
                  : 'Outstanding from earned pay'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('salary')}
              className="mt-3.5 min-h-[44px] w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/75 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
            >
              <span className="truncate">{lang === 'bn' ? 'বকেয়া ও প্রাপ্তি লিখুন' : 'Balance & Record Pay'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* 3. Overtime Hours & Est. Earnings */}
          <div
            data-testid="home-summary-card-overtime"
            className="bg-white dark:bg-slate-900 border border-sky-200/75 dark:border-sky-800/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                  {dict.overtimeSummary}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <p
                  data-testid="dashboard-ot-hours"
                  className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums"
                >
                  {formatNumber(effectiveOvertimeHours, lang, 1)}{' '}
                  <span className="text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300">
                    {lang === 'bn' ? 'ঘঃ' : 'h'}
                  </span>
                </p>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  ({formatBDT(effectiveOvertimeEarnings, lang)})
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {lang === 'bn'
                  ? `বার্ষিক: ${formatNumber(otSummary.yearlyHours, 'bn', 1)} ঘঃ (${formatBDT(otSummary.yearlyEarnings, 'bn')})`
                  : `Yearly: ${otSummary.yearlyHours}h (${formatBDT(otSummary.yearlyEarnings, 'en')})`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('overtime')}
              className="mt-3.5 min-h-[44px] w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/75 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
            >
              <span className="truncate">{lang === 'bn' ? 'ওভারটাইম খাতা' : 'OT Tracker'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* 4. Attendance & Working Days */}
          <div
            data-testid="home-summary-card-attendance"
            className="bg-white dark:bg-slate-900 border border-indigo-200/70 dark:border-indigo-800/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs"
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                  {dict.attendanceSummary}
                </span>
              </div>
              <p
                data-testid="dashboard-working-days"
                className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums"
              >
                {formatNumber(attendanceSummary.workingDays, lang)}{' '}
                <span className="text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'দিন' : 'days'}
                </span>
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {lang === 'bn'
                  ? `ছুটি: ${formatNumber(attendanceSummary.approvedLeaveDays, 'bn')} · অনুপস্থিত: ${formatNumber(attendanceSummary.absentDays, 'bn')} · দেরি: ${formatNumber(attendanceSummary.lateDays, 'bn')}`
                  : `Leave: ${attendanceSummary.approvedLeaveDays}d · Absent: ${attendanceSummary.absentDays}d · Late: ${attendanceSummary.lateDays}d`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('attendance')}
              className="mt-3.5 min-h-[44px] w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/75 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
            >
              <span className="truncate">{lang === 'bn' ? 'হাজিরা ক্যালেন্ডার' : 'Attendance Calendar'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {/* 5. Monthly Expenses & Savings */}
          <div
            data-testid="home-summary-card-expenses"
            className="bg-white dark:bg-slate-900 border border-rose-200/70 dark:border-rose-800/50 rounded-2xl p-4 sm:p-5 flex flex-col justify-between shadow-2xs sm:col-span-2 lg:col-span-2"
          >
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <PiggyBank className="w-4 h-4" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                  {dict.monthlySavings}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <p
                  data-testid="dashboard-monthly-expenses"
                  className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums"
                >
                  {formatBDT(financeSummary.totalExpenses, lang)}
                </p>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'মাসিক খরচ' : 'spent this month'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {lang === 'bn'
                  ? `সঞ্চয়: ${formatBDT(financeSummary.totalSaved, 'bn')} · ঋণ বাকি: ${formatBDT(loanSummary.totalRemaining, 'bn')}`
                  : `Saved: ${formatBDT(financeSummary.totalSaved, 'en')} · Loan Due: ${formatBDT(loanSummary.totalRemaining, 'en')}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('expenses')}
              className="mt-3.5 min-h-[44px] w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/75 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
            >
              <span className="truncate">{lang === 'bn' ? 'খরচ ও ঋণ খাতা' : 'Expenses & Loans'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* 2B. Earned Salary, Payable & Overtime Breakdown Pie Chart */}
      <EarnedSalarySummaryPieCard
        selectedMonth={selectedMonth}
        lang={lang}
        totalEarnedSalary={earnedSalaryBreakdown.totalEarnedSalary}
        earnedBasePay={earnedSalaryBreakdown.earnedBaseSalary}
        attendedDaysCount={earnedSalaryBreakdown.attendedDaysCount}
        dailyWageRate={salarySummary.dailyWageRate}
        receivedSalary={paymentSummary.totalReceived}
        outstandingBalance={earnedOutstandingBalance}
        otHours={effectiveOvertimeHours}
        otEarnings={effectiveOvertimeEarnings}
        bonusAndAllowances={
          earnedSalaryBreakdown.earnedAttendanceBonus +
          earnedSalaryBreakdown.otherAllowancesTotal
        }
        isAttendanceBonusEligible={attBonusEval.isEligible}
      />

      {/* 3. Inline Missing Records Section */}
      <MissingRecordsSection onSelectDate={() => onNavigateTab('attendance')} />

      {/* 4. Quick Access: My Garment & Contact Book Banner */}
      <section className="bg-gradient-to-r from-emerald-50 via-teal-50 to-slate-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-slate-900 border border-emerald-200/80 dark:border-emerald-800/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
              {lang === 'bn' ? 'আমার গার্মেন্টস ও কন্ট্যাক্ট বুক' : 'My Garment & Contact Book'}
            </h3>
          </div>
        </div>

        <button
          type="button"
          data-testid="open-garment-contacts-hub-btn"
          onClick={() => onNavigateTab('more', 'contacts')}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <BookOpen className="w-4 h-4" />
          <span>{lang === 'bn' ? 'কন্ট্যাক্ট বুক খুলুন' : 'Open Contacts'}</span>
          <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
        </button>
      </section>

      {/* 5. Smart Salary Comparison & Best Performance Month (Strictly Real Data — Zero Fabricated Numbers) */}
      <section
        data-testid="smart-salary-comparison"
        className="bg-white dark:bg-slate-900 border border-emerald-200/75 dark:border-emerald-800/50 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex-nowrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {lang === 'bn'
                ? 'স্মার্ট তুলনা ও আর্থিক বিশ্লেষণ'
                : 'Smart Comparison & Insights'}
            </h2>
          </div>

          {hasPreviousMonthData && (
            <button
              type="button"
              onClick={() => setSelectedMonth(prevMonth)}
              className="min-h-[34px] px-2.5 sm:px-3 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800 text-[11px] sm:text-xs font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {lang === 'bn'
                ? `${formatShortMonthName(selectedMonth, 'bn')} বনাম ${formatShortMonthName(prevMonth, 'bn')}`
                : `${formatShortMonthName(selectedMonth, 'en')} vs ${formatShortMonthName(prevMonth, 'en')}`}
            </button>
          )}
        </div>

        {!hasPreviousMonthData ? (
          <div
            data-testid="smart-comparison-empty-state"
            className="rounded-2xl bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-slate-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-slate-800/50 border border-emerald-200/70 dark:border-emerald-800/60 p-5 sm:p-6 text-center space-y-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-100/90 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn'
                  ? 'আগের মাসের সাথে স্মার্ট তুলনা দেখুন'
                  : 'Compare with Your Previous Month'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'bn'
                  ? `${formatMonthLabel(prevMonth, 'bn')}-এর বেতন বা হাজিরার তথ্য যোগ করলে গত মাসের তুলনা ও সেরা পারফরম্যান্স মাস এখানে দেখা যাবে।`
                  : `Add your real salary or attendance data for ${formatMonthLabel(prevMonth, 'en')} to unlock month-over-month comparison and Best Performance Month.`}
              </p>
            </div>
            <button
              type="button"
              data-testid="add-previous-month-data-btn"
              onClick={handleAddPreviousMonthData}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn' ? 'আগের মাসের ডেটা যোগ করুন' : 'Add Previous Month Data'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Comparison 1: Net Salary Difference */}
              <div className="p-3.5 rounded-xl bg-emerald-50/55 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/50">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'গত মাসের তুলনায় বেতন পার্থক্য' : 'Net Salary vs Last Month'}
                </p>
                <p
                  data-testid="smart-net-diff"
                  className={`mt-1 text-base sm:text-lg font-extrabold tabular-nums ${
                    smartComparison.netDiff >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {smartComparison.netDiff >= 0 ? '+' : '-'}
                  {formatBDT(Math.abs(smartComparison.netDiff), lang)} (
                  {smartComparison.netDiffPercent >= 0 ? '+' : ''}
                  {formatNumber(smartComparison.netDiffPercent, lang, 1)}%)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {lang === 'bn' ? 'গত মাস:' : 'Prev:'} {formatBDT(previousMonthNetValue, lang)}
                </p>
              </div>

              {/* Comparison 2: Overtime Hours Comparison */}
              <div className="p-3.5 rounded-xl bg-sky-50/55 dark:bg-sky-950/25 border border-sky-200/70 dark:border-sky-800/50">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'ওভারটাইম ঘণ্টার তুলনা' : 'Overtime Hours Change'}
                </p>
                <p className="mt-1 text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {smartComparison.otHoursDiff >= 0 ? '+' : ''}
                  {formatNumber(smartComparison.otHoursDiff, lang, 1)}{' '}
                  {lang === 'bn' ? 'ঘণ্টা' : 'hrs'}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {lang === 'bn' ? 'আয়ের পার্থক্য:' : 'OT Pay Diff:'}{' '}
                  {smartComparison.otEarningsDiff >= 0 ? '+' : '-'}
                  {formatBDT(Math.abs(smartComparison.otEarningsDiff), lang)}
                </p>
              </div>

              {/* Comparison 3: Attendance Bonus Eligibility */}
              <div className="p-3.5 rounded-xl bg-teal-50/55 dark:bg-teal-950/25 border border-teal-200/70 dark:border-teal-800/50">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'হাজিরা বোনাস যোগ্যতা' : 'Attendance Bonus Status'}
                </p>
                {effectiveAttendanceBonusAmount <= 0 ? (
                  <p className="mt-1 text-sm sm:text-base font-extrabold text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'চালু নেই' : 'Disabled'}
                  </p>
                ) : (
                  <p
                    className={`mt-1 text-sm sm:text-base font-extrabold ${
                      smartComparison.attendanceBonusSafe
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {smartComparison.attendanceBonusSafe
                      ? lang === 'bn'
                        ? `✓ প্রাপ্য (${formatBDT(effectiveAttendanceBonusAmount, 'bn')})`
                        : `✓ Eligible (${formatBDT(effectiveAttendanceBonusAmount, 'en')})`
                      : lang === 'bn'
                      ? 'ঝুঁকিতে (অনুপস্থিতি/দেরি)'
                      : 'At Risk (Absent/Late)'}
                  </p>
                )}
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? `অনুপস্থিত: ${formatNumber(attendanceSummary.absentDays, 'bn')} দিন · দেরি: ${formatNumber(attendanceSummary.lateDays, 'bn')} দিন`
                    : `Absent: ${attendanceSummary.absentDays}d · Late: ${attendanceSummary.lateDays}d`}
                </p>
              </div>

              {/* Comparison 4: Monthly Budget & Loan Snapshot */}
              <div className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/50">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {lang === 'bn' ? 'মাসিক বাজেট ও কিস্তি স্থিতি' : 'Budget & Loan Status'}
                </p>
                <p
                  className={`mt-1 text-sm sm:text-base font-extrabold tabular-nums ${
                    budgetAlert.status === 'exceeded'
                      ? 'text-rose-600 dark:text-rose-400'
                      : budgetAlert.status === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {lang === 'bn'
                    ? `বাজেট ব্যবহার: ${formatNumber(budgetAlert.usagePercent, 'bn')}%`
                    : `Budget Used: ${budgetAlert.usagePercent}%`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {lang === 'bn'
                    ? `মাসিক ঋণের কিস্তি: ${formatBDT(loanSummary.monthlyInstallmentTotal, 'bn')}`
                    : `Loan Installment: ${formatBDT(loanSummary.monthlyInstallmentTotal, 'en')}`}
                </p>
              </div>
            </div>

            {/* Best Performance Month ("সেরা পারফরম্যান্স মাস") — ONLY when >= 2 full months of real data exist */}
            {bestPerformanceMonth ? (
              <div
                data-testid="best-performance-month-card"
                className="rounded-xl bg-gradient-to-r from-amber-50/85 via-emerald-50/60 to-teal-50/60 dark:from-amber-950/30 dark:via-emerald-950/25 dark:to-teal-950/25 border border-amber-200/80 dark:border-amber-800/60 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      {lang === 'bn' ? 'সেরা পারফরম্যান্স মাস' : 'Best Performance Month'}
                    </p>
                    <p className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {formatMonthLabel(bestPerformanceMonth.monthISO, lang)} ·{' '}
                      <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatBDT(bestPerformanceMonth.netSalary, lang)}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      {lang === 'bn'
                        ? `ওভারটাইম: ${formatNumber(bestPerformanceMonth.otHours, 'bn', 1)} ঘণ্টা · মোট ${formatNumber(bestPerformanceMonth.qualifiedMonthsCount, 'bn')}টি পূর্ণ মাসের মধ্যে সেরা`
                        : `OT: ${bestPerformanceMonth.otHours}h · Top across ${bestPerformanceMonth.qualifiedMonthsCount} full months`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(bestPerformanceMonth.monthISO)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 shrink-0 cursor-pointer transition-colors"
                >
                  {lang === 'bn' ? 'এই মাস দেখুন' : 'View Month'}
                </button>
              </div>
            ) : (
              <div
                data-testid="best-performance-empty-state"
                className="rounded-xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {lang === 'bn' ? 'সেরা পারফরম্যান্স মাস' : 'Best Performance Month'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? 'সেরা মাস নির্ণয়ের জন্য কমপক্ষে ২টি পূর্ণ মাসের বাস্তব বেতন বা হাজিরার তথ্য প্রয়োজন।'
                      : 'Needs at least 2 full months of real salary or attendance data.'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="add-previous-month-data-btn"
                  onClick={handleAddPreviousMonthData}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'আগের মাসের ডেটা যোগ করুন' : 'Add Previous Month Data'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 6. Contextual Zone 1: Monthly Salary & Financial Analytics + Factory Pie & Comparison Graph */}
      <Suspense fallback={null}>
        <HomeAnalyticsSection
          zone="salary_overview"
          selectedMonth={selectedMonth}
          lang={lang}
          profile={profile}
          attendance={attendance}
          overtime={overtime}
          salaryRecords={salaryRecords}
          payments={payments}
          expenses={expenses}
          savings={savings}
          loans={loans}
          workplaces={workplaces}
          anonymousBenchmark={anonymousBenchmark}
          todayISO={todayISO}
          isReadOnlyDemo={isReadOnlyDemo}
          onSeedSampleData={handleSeedSampleData}
          onSelectMonth={setSelectedMonth}
          onNavigateTab={onNavigateTab}
        />
      </Suspense>

      {/* Dedicated Attendance & Public Holidays Overview right inside Home (হোমের ভিতরে হাজিরা ও ছুটি ওভারভিউ) */}
      <section
        data-testid="home-attendance-overview"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 space-y-4"
      >
        <div
          data-testid="home-attendance-header-row"
          className="flex items-center justify-between gap-1 sm:gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800 flex-nowrap"
        >
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <h2 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white inline-flex items-center gap-1 shrink-0">
              <CalendarCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>{lang === 'bn' ? 'তারিখ' : 'Date'}</span>
            </h2>
            <div className="inline-flex items-center gap-0.5 sm:gap-1 shrink-0">
              <button
                type="button"
                data-testid="home-cal-prev-month-btn"
                onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, -1))}
                title={lang === 'bn' ? 'পূর্বের মাস' : 'Previous Month'}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
              <span
                data-testid="home-attendance-month-label"
                className="text-[11px] sm:text-sm font-bold text-emerald-800 dark:text-emerald-300 px-1.5 sm:px-2.5 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/80 whitespace-nowrap shrink-0"
              >
                {formatMonthLabel(selectedMonth, lang)}
              </span>
              <button
                type="button"
                data-testid="home-cal-next-month-btn"
                onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, 1))}
                title={lang === 'bn' ? 'পরের মাস (আগামী রিমাইন্ডার সেট করুন)' : 'Next Month'}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>

          <button
            type="button"
            data-testid="home-go-to-attendance-btn"
            onClick={() => onNavigateTab('attendance')}
            className="min-h-[28px] sm:min-h-[36px] px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-[11px] sm:text-xs font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>{lang === 'bn' ? 'হাজিরা পাতায় দেখুন' : 'Go to Attendance'}</span>
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          </button>
        </div>

        {/* Real 7-Day Monthly Calendar Grid on Home Overview */}
        <div className="space-y-2">
          {/* Weekday Column Headers: Saturday to Friday */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {WEEKDAY_NAMES.map((w, idx) => (
              <div
                key={idx}
                className={`py-1.5 text-center text-xs font-bold rounded-lg ${
                  w.isWeekend
                    ? 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50'
                    : 'text-slate-600 dark:text-slate-400 bg-slate-100/70 dark:bg-slate-800/60'
                }`}
              >
                {lang === 'bn' ? w.bn : w.en}
              </div>
            ))}
          </div>

          {/* Monthly Day Grid with Leading Blank Padding */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {/* Leading blanks for start of month */}
            {Array.from({ length: firstDayOffset }).map((_, idx) => (
              <div
                key={`blank-${idx}`}
                className="min-h-[48px] sm:min-h-[56px] rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-dashed border-slate-200/50 dark:border-slate-800/50"
              />
            ))}

            {/* Days in Month */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dNum = idx + 1;
              const dPad = String(dNum).padStart(2, '0');
              const fullDate = `${selectedMonth}-${dPad}`;
              const rec = monthAttendance.find((a) => a.date === fullDate);
              const pubHol = getPublicHolidayForDate(fullDate);
              const isFri = new Date(`${fullDate}T00:00:00`).getDay() === 5;
              const isSelected = quickDate === fullDate;
              const isTodayCell = fullDate === todayISO;
              const isFutureCell = isUpcomingMonth || isFutureDate(fullDate, todayISO);
              const dayOtHours = overtime
                .filter((o) => o.date === fullDate)
                .reduce((sum, o) => sum + (Number(o.approvedHours) || 0), 0);

              let bg =
                'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400';
              let statusShort = '';

              if (rec) {
                statusShort = HOME_STATUS_LABELS[rec.status].shortBn;
                if (rec.status === 'present') {
                  bg =
                    'bg-emerald-600 text-white border-emerald-700 dark:bg-emerald-600 dark:text-white dark:border-emerald-500 shadow-2xs';
                } else if (rec.status === 'absent') {
                  bg =
                    'bg-red-700 text-white border-red-800 dark:bg-red-800 dark:text-white dark:border-red-600 shadow-2xs';
                } else if (rec.status === 'late') {
                  bg =
                    'bg-amber-500 text-white border-amber-600 dark:bg-amber-600 dark:text-white dark:border-amber-500 shadow-2xs';
                } else if (rec.status === 'approved_leave') {
                  bg =
                    'bg-indigo-600 text-white border-indigo-700 dark:bg-indigo-600 dark:text-white dark:border-indigo-500 shadow-2xs';
                } else if (rec.status === 'public_holiday') {
                  bg =
                    'bg-purple-600 text-white border-purple-700 dark:bg-purple-700 dark:text-white dark:border-purple-500 shadow-2xs';
                } else if (rec.status === 'weekly_holiday') {
                  bg =
                    'bg-sky-600 text-white border-sky-700 dark:bg-sky-700 dark:text-white dark:border-sky-500 shadow-2xs';
                }
              } else if (pubHol) {
                const isPastHol = fullDate < todayISO;
                bg = isPastHol
                  ? 'bg-slate-500 text-white border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-600 shadow-2xs'
                  : 'bg-purple-600 text-white border-purple-700 dark:bg-purple-700 dark:text-white dark:border-purple-500 shadow-2xs';
                statusShort = 'সরকারি';
              } else if (isFri) {
                bg =
                  'bg-sky-100 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border-sky-300 dark:border-sky-800';
                statusShort = 'শুক্র';
              } else if (isFutureCell) {
                bg =
                  'bg-slate-100/60 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 border-dashed border-slate-200 dark:border-slate-800';
                statusShort = lang === 'bn' ? 'আসন্ন' : 'Next';
              }

              const dayReminders = getRemindersForCalendarDate(reminders, fullDate);
              const hasDayReminder = dayReminders.length > 0;

              return (
                <button
                  key={fullDate}
                  type="button"
                  data-testid={`home-cal-day-${fullDate}`}
                  data-has-reminder={hasDayReminder ? 'true' : 'false'}
                  data-status={
                    rec?.status ||
                    (pubHol
                      ? 'public_holiday'
                      : isFri
                      ? 'weekly_holiday'
                      : isFutureCell
                      ? 'future'
                      : 'unmarked')
                  }
                  onClick={() => setQuickDate(fullDate)}
                  title={
                    hasDayReminder
                      ? `${fullDate} — নোট/রিমাইন্ডার: ${dayReminders.map((r) => r.title).join(', ')}`
                      : pubHol
                      ? pubHol.titleBn
                      : fullDate
                  }
                  className={`min-h-[48px] sm:min-h-[56px] rounded-xl border p-1 flex flex-col items-center justify-center transition-all cursor-pointer relative ${bg} ${
                    isSelected
                      ? 'ring-2 ring-offset-1 ring-emerald-500 dark:ring-white font-bold scale-[1.03] shadow-xs z-10'
                      : hasDayReminder
                      ? 'ring-2 ring-indigo-500/80 dark:ring-indigo-400'
                      : ''
                  }`}
                >
                  {isTodayCell && (
                    <span className="absolute -top-1.5 right-1 px-1 rounded bg-emerald-900 text-white text-[8px] font-bold leading-tight">
                      {lang === 'bn' ? 'আজ' : 'Today'}
                    </span>
                  )}
                  {hasDayReminder && (() => {
                    const cellBadge = getCalendarCellBadgeMeta(dayReminders);
                    return (
                      <span
                        data-testid={`home-cal-rem-badge-${fullDate}`}
                        className={`absolute -top-1.5 left-1 px-1 py-0.2 rounded-full ${cellBadge.cellBadgeColor} text-[8px] font-extrabold leading-tight inline-flex items-center gap-0.5 shadow-2xs`}
                      >
                        <Bell className="w-2 h-2" />
                        <span>{lang === 'bn' ? cellBadge.labelBn : cellBadge.labelEn}</span>
                      </span>
                    );
                  })()}
                  <span className="text-xs sm:text-sm font-bold tabular-nums leading-none">
                    {formatNumber(dNum, lang)}
                  </span>
                  {statusShort && (
                    <span className="text-[10px] sm:text-[11px] leading-tight font-semibold truncate max-w-full mt-0.5">
                      {statusShort}
                    </span>
                  )}
                  {dayOtHours > 0 && (
                    <span className="text-[8px] font-extrabold px-1 rounded bg-black/25 text-white leading-tight mt-0.5">
                      +{formatNumber(dayOtHours, lang, 1)}ঘঃ
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Attendance & Overtime Details Card (Shows when clicking any date on Home Calendar, matching AttendanceView) */}
        {(() => {
          const clickedHoliday = getPublicHolidayForDate(quickDate);
          const clickedIsFri = new Date(`${quickDate}T00:00:00`).getDay() === 5;
          const clickedOtHours = overtime
            .filter((o) => o.date === quickDate)
            .reduce((sum, o) => sum + (Number(o.approvedHours) || 0), 0);
          const clickedOtEarnings = overtime
            .filter((o) => o.date === quickDate)
            .reduce((sum, o) => sum + (Number(o.estimatedEarnings) || 0), 0);

          return (
            <div
              data-testid="home-selected-date-details-card"
              className="mt-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {lang === 'bn' ? 'নির্বাচিত তারিখের বিস্তারিত' : 'Selected Date Details'}
                  </p>
                  <h4
                    data-testid="home-selected-date-heading"
                    className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5"
                  >
                    {formatDateWithWeekday(quickDate, lang)}
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isQuickActionLocked ? (
                    <span
                      data-testid="home-selected-date-future-badge"
                      className="inline-flex items-center px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-xs font-bold"
                    >
                      {lang === 'bn' ? 'আসন্ন তারিখ (লক)' : 'Future Date (Locked)'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      data-testid="home-selected-date-edit-btn"
                      onClick={() => {
                        setIsEditingQuickCalc(true);
                        window.setTimeout(() => {
                          document
                            .getElementById('quick-daily-actions-section')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 60);
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3 shrink-0" />
                      <span>
                        {lang === 'bn' ? 'হাজিরা / ওটি এডিট' : 'Mark / Edit'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="home-goto-attendance-btn"
                    onClick={() => onNavigateTab('attendance', undefined, quickDate)}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {lang === 'bn' ? 'হাজিরা পাতায় গিয়ে দেখুন' : 'Go to Attendance'}
                    </span>
                    <span>→</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Attendance Status Box */}
                <div
                  data-testid="home-selected-date-attendance-box"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                      {lang === 'bn' ? 'হাজিরা অবস্থা' : 'Attendance Status'}
                    </span>
                    {existingDayAtt ? (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          data-testid="home-selected-date-status-badge"
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-extrabold ${
                            existingDayAtt.status === 'present'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                              : existingDayAtt.status === 'absent'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300'
                              : existingDayAtt.status === 'late'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                              : existingDayAtt.status === 'approved_leave'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300'
                              : existingDayAtt.status === 'public_holiday'
                              ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300'
                          }`}
                        >
                          {lang === 'bn'
                            ? HOME_STATUS_LABELS[existingDayAtt.status].bn
                            : HOME_STATUS_LABELS[existingDayAtt.status].en}
                        </span>
                        {(existingDayAtt.checkIn || existingDayAtt.checkOut) && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {existingDayAtt.checkIn} - {existingDayAtt.checkOut}
                          </span>
                        )}
                      </div>
                    ) : clickedHoliday ? (
                      <span
                        data-testid="home-selected-date-status-badge"
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300 mt-0.5"
                      >
                        {lang === 'bn' ? `সরকারি ছুটি (${clickedHoliday.titleBn})` : 'Govt Holiday'}
                      </span>
                    ) : clickedIsFri ? (
                      <span
                        data-testid="home-selected-date-status-badge"
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 mt-0.5"
                      >
                        {lang === 'bn' ? 'শুক্রবার সাপ্তাহিক ছুটি' : 'Friday Weekly Off'}
                      </span>
                    ) : isQuickActionLocked ? (
                      <span
                        data-testid="home-selected-date-status-badge"
                        className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-0.5 block"
                      >
                        {lang === 'bn'
                          ? 'আসন্ন তারিখ — এখনো উপস্থিতি বা ওভারটাইম দেওয়া যাবে না'
                          : 'Future date — attendance cannot be marked yet'}
                      </span>
                    ) : (
                      <span
                        data-testid="home-selected-date-status-badge"
                        className="text-xs font-semibold text-slate-400 mt-0.5 block"
                      >
                        {lang === 'bn' ? 'এখনো হাজিরা বসানো হয়নি' : 'Not marked yet'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Overtime Hours on Selected Date Box */}
                <div
                  data-testid="home-selected-date-overtime-box"
                  className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                      {lang === 'bn' ? 'ওভারটাইম ডিটেইলস' : 'Overtime on this Date'}
                    </span>
                    {clickedOtHours > 0 ? (
                      <div className="mt-0.5">
                        <span className="text-xs sm:text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                          {formatNumber(clickedOtHours, lang, 1)}{' '}
                          {lang === 'bn' ? 'ঘণ্টা ওভারটাইম' : 'hrs OT'}
                        </span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-1.5">
                          ({formatBDT(clickedOtEarnings, lang)})
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-semibold text-slate-400 mt-0.5 block">
                        {lang === 'bn'
                          ? '০ ঘণ্টা (কোনো ওভারটাইম নেই)'
                          : '0 hrs (No overtime recorded)'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Calendar Date Notes, Birthdays, Events & Tasks (View-Only on Home Calendar) */}
              <CalendarDateReminderSection
                selectedDate={quickDate}
                selectedMonth={selectedMonth}
                onSelectDate={(newDate) => {
                  const targetM = newDate.slice(0, 7);
                  if (targetM !== selectedMonth) {
                    setSelectedMonth(targetM);
                  }
                  setQuickDate(newDate);
                }}
                testIdPrefix="home-cal"
                readOnly={true}
              />
            </div>
          );
        })()}

        {/* Distinct Color Legend for Home Attendance Calendar */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs font-medium text-slate-700 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-600 inline-block" />
            <span>{lang === 'bn' ? 'উপস্থিত' : 'Present'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-red-700 inline-block" />
            <span>{lang === 'bn' ? 'অনুপস্থিত (গাঢ় লাল)' : 'Absent'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" />
            <span>{lang === 'bn' ? 'দেরি' : 'Late'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-indigo-600 inline-block" />
            <span>{lang === 'bn' ? 'অনুমোদিত ছুটি' : 'Approved Leave'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-sky-600 inline-block" />
            <span>{lang === 'bn' ? 'সাপ্তাহিক ছুটি (শুক্র)' : 'Weekly Holiday'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-purple-600 inline-block" />
            <span>{lang === 'bn' ? 'আসন্ন সরকারি ছুটি' : 'Upcoming Holiday'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-500 inline-block" />
            <span>{lang === 'bn' ? 'পার হওয়া ছুটি' : 'Passed Holiday'}</span>
          </span>
        </div>

        {/* Tentative & Public Holidays Section inside Home — Distinct Colors for Past vs Upcoming Holidays */}
        <div
          data-testid="home-month-holidays-section"
          className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Star className="w-4 h-4 text-emerald-600 fill-emerald-200 dark:fill-emerald-900 shrink-0" />
              <span>
                {lang === 'bn' ? 'এই মাসের সরকারি ও উৎসব ছুটি' : 'Public & Festival Holidays this Month'}
              </span>
            </h3>
            <div className="flex items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                {lang === 'bn' ? 'পার হয়েছে' : 'Passed'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                {lang === 'bn' ? 'আসন্ন ছুটি' : 'Upcoming'}
              </span>
            </div>
          </div>

          {monthHolidays.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {monthHolidays.map((h) => {
                const isPastHoliday = h.date < todayISO;
                return (
                  <button
                    key={h.date}
                    type="button"
                    data-testid={`home-holiday-card-${h.date}`}
                    data-holiday-state={isPastHoliday ? 'past' : 'upcoming'}
                    onClick={() => {
                      setQuickDate(h.date);
                      setQuickDraftStatus('public_holiday');
                      if (!isFutureMonth(h.date.slice(0, 7), currentMonthISO) && !isFutureDate(h.date, todayISO)) {
                        setIsEditingQuickCalc(true);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 group shadow-2xs cursor-pointer ${
                      isPastHoliday
                        ? 'bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/60 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700'
                        : 'bg-emerald-50/90 hover:bg-emerald-100/90 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 border-emerald-300 dark:border-emerald-700'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform ${
                        isPastHoliday
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          : 'bg-emerald-200/80 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${
                          isPastHoliday
                            ? 'fill-slate-400 text-slate-600 dark:text-slate-300'
                            : 'fill-emerald-500 text-emerald-700 dark:text-emerald-300'
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p
                          className={`text-[11px] font-bold tracking-wide ${
                            isPastHoliday
                              ? 'text-slate-600 dark:text-slate-400'
                              : 'text-emerald-800 dark:text-emerald-300'
                          }`}
                        >
                          {formatDateWithWeekday(h.date, lang)}
                        </p>
                        <span
                          data-testid={`home-holiday-badge-${h.date}`}
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                            isPastHoliday
                              ? 'bg-slate-300/80 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {isPastHoliday
                            ? lang === 'bn'
                              ? 'পার হয়েছে'
                              : 'Passed'
                            : lang === 'bn'
                            ? 'আসন্ন ছুটি'
                            : 'Upcoming'}
                        </span>
                      </div>
                      <h4
                        className={`mt-1 text-sm font-bold leading-snug ${
                          isPastHoliday
                            ? 'text-slate-700 dark:text-slate-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {lang === 'bn' ? h.titleBn : h.titleEn}
                      </h4>
                      <span
                        className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                          isPastHoliday
                            ? 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-700 dark:text-slate-300'
                            : 'bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-200'
                        }`}
                      >
                        {isPastHoliday
                          ? lang === 'bn'
                            ? 'ছুটি সম্পন্ন · ১-ট্যাপে হাজিরায় যোগ করুন'
                            : 'Past Holiday · Tap to mark'
                          : lang === 'bn'
                          ? 'আসন্ন ছুটি · বিস্তারিত দেখতে ট্যাপ করুন'
                          : 'Upcoming Holiday · Tap to view'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              {lang === 'bn'
                ? 'এই মাসে কোনো নির্ধারিত বা সম্ভাব্য সরকারি ছুটি নেই।'
                : 'No tentative or official public holidays scheduled for this month.'}
            </div>
          )}
        </div>
      </section>

      {/* Contextual Zone 3: Attendance & Holiday Pie Chart + Overtime Analytics Pie Chart (Directly below Home Calendar) */}
      <Suspense fallback={null}>
        <HomeAnalyticsSection
          zone="attendance_overtime"
          selectedMonth={selectedMonth}
          lang={lang}
          profile={profile}
          attendance={attendance}
          overtime={overtime}
          salaryRecords={salaryRecords}
          payments={payments}
          expenses={expenses}
          savings={savings}
          loans={loans}
          workplaces={workplaces}
          todayISO={todayISO}
          isReadOnlyDemo={isReadOnlyDemo}
          onSeedSampleData={handleSeedSampleData}
          onSelectMonth={setSelectedMonth}
          onNavigateTab={onNavigateTab}
        />

        {/* Contextual Zone 4: Monthly Expenses & Rent Pie/Graph + Personal Loans Pie/Graph */}
        <HomeAnalyticsSection
          zone="expense_loans"
          selectedMonth={selectedMonth}
          lang={lang}
          profile={profile}
          attendance={attendance}
          overtime={overtime}
          salaryRecords={salaryRecords}
          payments={payments}
          expenses={expenses}
          savings={savings}
          loans={loans}
          workplaces={workplaces}
          todayISO={todayISO}
          isReadOnlyDemo={isReadOnlyDemo}
          onSeedSampleData={handleSeedSampleData}
          onSelectMonth={setSelectedMonth}
          onNavigateTab={onNavigateTab}
        />
      </Suspense>

      {/* Bottom 2-Column Section: Recent Activity (+ Recent Activity Pie Chart) & Reminders */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Transactions + Recent Activity Pie Chart directly below */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সাম্প্রতিক হিসাব ও লেনদেন' : 'Recent Activity & Records'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('more', 'reports')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline min-h-[36px] inline-flex items-center"
              >
                {lang === 'bn' ? 'সব রিপোর্ট দেখুন' : 'All Reports'}
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'এই মাসে এখনো কোনো লেনদেন বা ওভারটাইম যোগ করা হয়নি।'
                  : 'No transactions or overtime entries recorded for this month yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center justify-between gap-4 min-h-[56px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                        {item.type === 'overtime' ? (
                          <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                        ) : item.type === 'payment' ? (
                          <Banknote className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                        ) : (
                          <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {formatDateWithWeekday(item.date, lang)}
                          {(() => {
                            const rel = formatRelativeTime(item.timestamp, lang, nowMs);
                            return rel ? ` · ${rel}` : '';
                          })()}
                          {item.subtitle ? ` · ${item.subtitle}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          item.type === 'expense'
                            ? 'text-slate-800 dark:text-slate-200'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {item.amountText}
                      </span>
                      {item.type === 'overtime' && (
                        <button
                          type="button"
                          onClick={() => deleteOvertime(item.rawId)}
                          title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <RecentActivityPieChartCard
            selectedMonth={selectedMonth}
            lang={lang}
            analytics={recentActivityPie}
            onSelectMonth={setSelectedMonth}
            onAddOvertimeClick={() => onNavigateTab('overtime')}
            onAddExpenseClick={() => onNavigateTab('expenses')}
          />
        </div>

        {/* Upcoming Reminders with Direct Quick-Add */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'আসন্ন রিমাইন্ডার ও করণীয়' : 'Upcoming Reminders'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('more', 'reminders')}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline min-h-[36px] inline-flex items-center"
              >
                {lang === 'bn' ? 'সব রিমাইন্ডার' : 'Manage All'}
              </button>
            </div>

            {/* Quick Add Reminder Form */}
            <form onSubmit={handleQuickAddReminder} className="mt-3 flex items-center gap-2">
              <input
                type="text"
                value={newReminderTitle}
                onChange={(e) => setNewReminderTitle(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'নতুন রিমাইন্ডার লিখুন (যেমন: ১০ তারিখ বেতন)...'
                    : 'Add a quick reminder...'
                }
                className="flex-1 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shrink-0"
              >
                {lang === 'bn' ? 'যোগ' : 'Add'}
              </button>
            </form>

            {reminders.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn' ? 'কোনো রিমাইন্ডার নেই।' : 'No reminders configured.'}
              </div>
            ) : (
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                {reminders.slice(0, 5).map((rem) => {
                  const parsed = parseCalendarReminderMeta(rem);
                  return (
                    <div
                      key={rem.id}
                      className="py-2.5 flex items-start justify-between gap-2 min-h-[50px]"
                    >
                      <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={rem.isCompleted}
                          onChange={(e) => toggleReminder(rem.id, e.target.checked)}
                          className="mt-1 w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`text-sm font-medium ${
                                rem.isCompleted
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {rem.title}
                            </p>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${parsed.eventBadgeColor}`}
                            >
                              {lang === 'bn' ? parsed.eventKindLabelBn : parsed.eventKindLabelEn}
                            </span>
                          </div>
                          {parsed.cleanNotes && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                              {parsed.cleanNotes}
                            </p>
                          )}
                          {(() => {
                            const remRelTime = formatRelativeTime(
                              rem.updatedAt ??
                                rem.createdAt ??
                                localActionTimestampsRef.current[`rem_${rem.title}_${rem.dueDate}`],
                              lang,
                              nowMs
                            );
                            return (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>{formatDateWithWeekday(rem.dueDate, lang)}</span>
                                {remRelTime && (
                                  <span
                                    data-testid="reminder-relative-time"
                                    className="text-emerald-700 dark:text-emerald-400 font-semibold"
                                  >
                                    · {remRelTime}
                                  </span>
                                )}
                                {parsed.hasTime && parsed.alarmEnabled && (
                                  <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                                    ·{' '}
                                    {lang === 'bn'
                                      ? `অ্যালার্ম: ${parsed.offsetLabelBn}`
                                      : `Alarm: ${parsed.offsetLabelEn}`}
                                  </span>
                                )}
                              </p>
                            );
                          })()}
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteReminder(rem.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                        title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>


      <FamilyShareModal
        isOpen={showFamilyShareModal}
        onClose={() => setShowFamilyShareModal(false)}
        lang={lang}
        monthISO={selectedMonth}
        presentDays={attendanceSummary.presentDays + attendanceSummary.lateDays}
        otHours={otSummary.monthlyHours}
        earnedSalary={earnedSalaryBreakdown.totalEarnedSalary}
        receivedSalary={paymentSummary.totalReceived}
        totalExpenses={financeSummary.totalExpenses}
        totalSaved={savings.reduce((sum, g) => sum + (Number(g.savedAmount) || 0), 0)}
      />
    </div>
  );
};
