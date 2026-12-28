import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  Banknote,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gift,
  Mic,
  Minus,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { AttendanceStatus, MoreSubView, NavTab } from '../types';
import type { XonaHighlightTarget } from '../utils/xonaSourceTag';
import {
  calculateSmartSalaryComparison,
  computeMonthlySalarySummary,
  formatBDT,
  formatNumber,
  getDefaultDateForMonth,
  getPreviousMonth,
  summarizeAttendanceForMonth,
  summarizeMonthlyPayments,
  summarizeOvertimeRecords,
  toBengaliDigits,
} from '../utils/calculations';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import { evaluateBonusRiskWarning } from '../utils/featureHelpers';
import { computeExactPiePercentages } from '../utils/homeAnalytics';
import {
  computeHomeEidBonusPlan,
  computeMonthDaysRemaining,
  computeSalaryDayCountdown,
  computeTodayLiveEarning,
} from '../utils/homeDashboardV2';
import {
  buildAttendanceCalendarGrid,
  type AttendanceCalendarCell,
} from '../utils/attendanceV2';
import {
  getCalendarCellBadgeMeta,
  getRemindersForCalendarMonth,
  stepMonthISO,
} from '../utils/calendarReminders';
import { CalendarDateReminderSection } from './CalendarDateReminderSection';
import { MissingRecordsSection } from './MissingRecordsSection';

const HOME_WEEKDAY_HEADERS: Array<{ bn: string; en: string; isFriday?: boolean }> = [
  { bn: 'শনি', en: 'Sat' },
  { bn: 'রবি', en: 'Sun' },
  { bn: 'সোম', en: 'Mon' },
  { bn: 'মঙ্গল', en: 'Tue' },
  { bn: 'বুধ', en: 'Wed' },
  { bn: 'বৃহঃ', en: 'Thu' },
  { bn: 'শুক্র', en: 'Fri', isFriday: true },
];

function getHomeCalendarCellStyle(cell: AttendanceCalendarCell): string {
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
}

interface DashboardViewProps {
  onNavigateTab: (tab: NavTab, sub?: MoreSubView, targetDateISO?: string) => void;
  onOpenVoiceModal: () => void;
  highlightTarget?: XonaHighlightTarget | null;
}

const HOME_STATUS_LABELS: Record<AttendanceStatus, { bn: string; en: string }> = {
  present: { bn: 'উপস্থিত', en: 'Present' },
  late: { bn: 'দেরি', en: 'Late' },
  approved_leave: { bn: 'ছুটি', en: 'Leave' },
  weekly_holiday: { bn: 'শুক্রবার ছুটি', en: 'Weekly Off' },
  public_holiday: { bn: 'সরকারি ছুটি', en: 'Public Holiday' },
  absent: { bn: 'অনুপস্থিত', en: 'Absent' },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function useCountUpNumber(target: number, durationMs = 600): number {
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion() ? target : 0
  );
  const currentRef = useRef<number>(prefersReducedMotion() ? target : 0);

  useEffect(() => {
    const startVal = currentRef.current;
    if (typeof window === 'undefined' || prefersReducedMotion() || startVal === target) {
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplayValue(target);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, durationMs]);

  return displayValue;
}

function formatClockTime(hhmm: string, lang: 'bn' | 'en'): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return hhmm;
  const h24 = Number(match[1]);
  const mStr = match[2];
  if (h24 < 0 || h24 > 23) return hhmm;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  if (lang === 'en') {
    const suffix = h24 >= 12 ? 'PM' : 'AM';
    return `${h12}:${mStr} ${suffix}`;
  }

  let periodBn = 'সকাল';
  if (h24 >= 12 && h24 < 16) periodBn = 'দুপুর';
  else if (h24 >= 16 && h24 < 18) periodBn = 'বিকেল';
  else if (h24 >= 18 && h24 < 20) periodBn = 'সন্ধ্যা';
  else if (h24 >= 20 || h24 < 5) periodBn = 'রাত';

  return `${periodBn} ${toBengaliDigits(h12)}:${toBengaliDigits(mStr)}`;
}

const HomeSkeletonView: React.FC = () => (
  <div data-testid="home-loading-skeleton" className="space-y-[14px]">
    <div className="h-[172px] rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="h-[118px] rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="h-[108px] rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-[14px]">
      <div className="h-14 rounded-2xl wow-shimmer" />
      <div className="h-14 rounded-2xl wow-shimmer" />
      <div className="h-14 rounded-2xl wow-shimmer" />
      <div className="h-14 rounded-2xl wow-shimmer" />
    </div>
  </div>
);

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigateTab,
  onOpenVoiceModal,
  highlightTarget,
}) => {
  const {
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
    leaveApplications,
    reminders,
    expenses,
    cloudDataLoaded,
    isDemoMode,
    isProfileSetupIncomplete,
    reopenOnboarding,
  } = useData();

  const [isEidPlannerOpen, setIsEidPlannerOpen] = useState(false);
  const [homeCalendarDate, setHomeCalendarDate] = useState<string>(() =>
    getDefaultDateForMonth(selectedMonth, todayISO)
  );

  const lastHighlightTokenRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      highlightTarget?.dateISO &&
      /^\d{4}-\d{2}-\d{2}$/.test(highlightTarget.dateISO) &&
      lastHighlightTokenRef.current !== highlightTarget.token
    ) {
      lastHighlightTokenRef.current = highlightTarget.token;
      const m = highlightTarget.dateISO.slice(0, 7);
      if (m !== selectedMonth) {
        setSelectedMonth(m);
      }
      setHomeCalendarDate(highlightTarget.dateISO);
      if (typeof document !== 'undefined') {
        window.setTimeout(() => {
          document
            .getElementById('home-calendar-reminder-anchor')
            ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 120);
      }
      return;
    }
    if (!homeCalendarDate || !homeCalendarDate.startsWith(selectedMonth)) {
      setHomeCalendarDate(getDefaultDateForMonth(selectedMonth, todayISO));
    }
  }, [highlightTarget?.token, highlightTarget?.dateISO, selectedMonth, todayISO, homeCalendarDate, setSelectedMonth]);

  const homeCalendarGrid = useMemo(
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

  const homeReminderByDateMap = useMemo(() => {
    const entries = getRemindersForCalendarMonth(reminders, selectedMonth);
    const map = new Map<string, typeof reminders>();
    for (const { item, effectiveDate } of entries) {
      const list = map.get(effectiveDate) || [];
      list.push(item);
      map.set(effectiveDate, list);
    }
    return map;
  }, [reminders, selectedMonth]);

  const selectedHomeCell = useMemo(
    () => homeCalendarGrid.cells.find((c) => c.dateISO === homeCalendarDate) || null,
    [homeCalendarGrid.cells, homeCalendarDate]
  );

  const monthAttendance = useMemo(
    () => attendance.filter((a) => a.month === selectedMonth),
    [attendance, selectedMonth]
  );
  const monthPayments = useMemo(
    () => payments.filter((p) => p.month === selectedMonth),
    [payments, selectedMonth]
  );
  const monthExpenses = useMemo(
    () => expenses.filter((e) => e.month === selectedMonth),
    [expenses, selectedMonth]
  );
  const otSummary = useMemo(
    () => summarizeOvertimeRecords(overtime, selectedMonth),
    [overtime, selectedMonth]
  );
  const savedSalaryRecord = useMemo(
    () => salaryRecords.find((s) => s.month === selectedMonth),
    [salaryRecords, selectedMonth]
  );

  // Canonical single source of truth matching Salary tab & Attendance calculations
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

  const earnedSalaryBreakdown = salarySummary.earnedSalaryBreakdown;
  const attBonusEval = salarySummary.attBonusEval;
  const effectiveOvertimeHours = salarySummary.overtimeHours;

  const paymentSummary = useMemo(
    () => summarizeMonthlyPayments(earnedSalaryBreakdown.totalEarnedSalary, monthPayments),
    [earnedSalaryBreakdown.totalEarnedSalary, monthPayments]
  );
  const earnedOutstandingBalance = Math.max(
    0,
    Math.round(earnedSalaryBreakdown.totalEarnedSalary - paymentSummary.totalReceived)
  );
  const attendanceSummary = useMemo(
    () => summarizeAttendanceForMonth(monthAttendance),
    [monthAttendance]
  );

  // Hero animated count-up (600ms)
  const animatedEarnedSalary = useCountUpNumber(
    Math.round(earnedSalaryBreakdown.totalEarnedSalary),
    600
  );

  // Salary-day countdown (never fabricates date if setup incomplete or unset)
  const salaryCountdown = useMemo(
    () =>
      computeSalaryDayCountdown({
        expectedPayDay: profile.expectedPayDay,
        todayISO,
        isProfileSetupIncomplete,
      }),
    [profile.expectedPayDay, todayISO, isProfileSetupIncomplete]
  );

  // Days remaining in the current calendar month (shown clearly in hero ring)
  const monthCountdown = useMemo(() => computeMonthDaysRemaining(todayISO), [todayISO]);

  // Today's live earning
  const todayLive = useMemo(
    () =>
      computeTodayLiveEarning({
        todayISO,
        attendance,
        overtime,
        dailyWageRate: salarySummary.dailyWageRate,
      }),
    [todayISO, attendance, overtime, salarySummary.dailyWageRate]
  );

  // Attendance bonus risk (single source of truth)
  const configuredBonusAmount =
    profile.hasAttendanceBonus === false
      ? 0
      : Number(profile.attendanceBonusAmount) > 0
      ? Number(profile.attendanceBonusAmount)
      : Math.max(0, Number(profile.attendanceBonus) || 0);
  const isBonusEnabled = profile.hasAttendanceBonus !== false && configuredBonusAmount > 0;
  const bonusRisk = useMemo(
    () =>
      evaluateBonusRiskWarning({
        profile,
        attendanceForMonth: monthAttendance,
      }),
    [profile, monthAttendance]
  );

  // Previous month comparison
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

  const smartComparison = useMemo(
    () =>
      calculateSmartSalaryComparison({
        currentMonthNet: earnedSalaryBreakdown.totalEarnedSalary,
        previousMonthNet: previousMonthNetValue,
        currentOtHours: effectiveOvertimeHours,
        previousOtHours: prevSalarySummary ? prevSalarySummary.overtimeHours : 0,
        currentOtEarnings: salarySummary.overtimeEarnings,
        previousOtEarnings: prevSalarySummary ? prevSalarySummary.overtimeEarnings : 0,
        absentDays: attendanceSummary.absentDays,
        lateDays: attendanceSummary.lateDays,
        attendanceBonusAmount: configuredBonusAmount,
      }),
    [
      earnedSalaryBreakdown.totalEarnedSalary,
      previousMonthNetValue,
      effectiveOvertimeHours,
      salarySummary.overtimeEarnings,
      prevSalarySummary,
      attendanceSummary.absentDays,
      attendanceSummary.lateDays,
      configuredBonusAmount,
    ]
  );

  // Latest 5 transactions (single appearance)
  const recentTransactions = useMemo(
    () =>
      [
        ...overtime
          .filter((o) => o.month === selectedMonth)
          .map((o) => ({
            id: `ot_${o.id}`,
            date: o.date,
            sortTime: Number(o.updatedAt ?? o.createdAt ?? 0) || 0,
            title:
              lang === 'bn'
                ? `ওভারটাইম: ${formatNumber(o.approvedHours, 'bn', 1)} ঘণ্টা`
                : `Overtime: ${o.approvedHours} hrs`,
            amountText: `+ ${formatBDT(o.estimatedEarnings, lang)}`,
            tone: 'emerald' as const,
          })),
        ...monthPayments.map((p) => ({
          id: `pay_${p.id}`,
          date: p.paymentDate,
          sortTime: Number(p.updatedAt ?? p.createdAt ?? 0) || 0,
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
          amountText: `+ ${formatBDT(p.amountReceived, lang)}`,
          tone: 'teal' as const,
        })),
        ...monthExpenses.map((e) => ({
          id: `exp_${e.id}`,
          date: e.date,
          sortTime: Number(e.updatedAt ?? e.createdAt ?? 0) || 0,
          title:
            lang === 'bn'
              ? `খরচ (${
                  e.category === 'food'
                    ? 'খাবার'
                    : e.category === 'rent'
                    ? 'বাসা ভাড়া'
                    : e.category === 'transport'
                    ? 'যাতায়াত'
                    : e.category === 'family'
                    ? 'পরিবার'
                    : e.category === 'medical'
                    ? 'চিকিৎসা'
                    : e.category === 'education'
                    ? 'পড়াশোনা'
                    : 'অন্যান্য'
                })`
              : `Expense (${e.category})`,
          amountText: `- ${formatBDT(e.amount, lang)}`,
          tone: 'red' as const,
        })),
      ]
        .sort((a, b) => {
          const d = b.date.localeCompare(a.date);
          if (d !== 0) return d;
          return b.sortTime - a.sortTime;
        })
        .slice(0, 5),
    [overtime, selectedMonth, monthPayments, monthExpenses, lang]
  );

  // Single animated SVG donut slices for This-Month Summary card
  const summaryDonut = useMemo(() => {
    const base = Math.max(0, earnedSalaryBreakdown.earnedBaseSalary);
    const ot = Math.max(0, earnedSalaryBreakdown.overtimeEarnings);
    const bonusAndAllowances = Math.max(
      0,
      earnedSalaryBreakdown.earnedAttendanceBonus + earnedSalaryBreakdown.otherAllowancesTotal
    );

    const raw = [
      {
        key: 'base',
        label: lang === 'bn' ? 'মূল অর্জিত বেতন' : 'Earned Base',
        value: base,
        color: '#059669',
      },
      {
        key: 'ot',
        label: lang === 'bn' ? 'ওভারটাইম আয়' : 'Overtime Pay',
        value: ot,
        color: '#0D9488',
      },
      {
        key: 'bonus',
        label: lang === 'bn' ? 'বোনাস ও ভাতা' : 'Bonus & Allowances',
        value: bonusAndAllowances,
        color: '#F59E0B',
      },
    ].filter((s) => s.value > 0);

    if (raw.length === 0) return [];
    const percents = computeExactPiePercentages(raw.map((s) => s.value));
    const r = 34;
    const circ = 2 * Math.PI * r;
    let cumulative = 0;

    return raw.map((slice, idx) => {
      const pct = percents[idx] ?? 0;
      const segLen = (pct / 100) * circ;
      const rotation = (cumulative / 100) * 360 - 90;
      cumulative += pct;
      return {
        ...slice,
        percent: pct,
        circ,
        dashOffset: Math.max(0, circ - segLen),
        rotation,
      };
    });
  }, [earnedSalaryBreakdown, lang]);

  // Collapsible Eid Bonus Planner (uses saved profile only, never invents dates)
  const eidPlan = useMemo(
    () =>
      computeHomeEidBonusPlan({
        profile,
        todayISO,
        isProfileSetupIncomplete,
      }),
    [profile, todayISO, isProfileSetupIncomplete]
  );

  if (!cloudDataLoaded && !isDemoMode) {
    return <HomeSkeletonView />;
  }

  const isViewingCurrentMonth = selectedMonth === currentMonthISO;
  const heroTitle = isViewingCurrentMonth
    ? lang === 'bn'
      ? 'চলতি মাসের অর্জিত বেতন'
      : 'Current Month Earned Salary'
    : lang === 'bn'
    ? `${formatMonthLabel(selectedMonth, 'bn')} মাসের অর্জিত বেতন`
    : `${formatMonthLabel(selectedMonth, 'en')} Earned Salary`;

  const countdownRadius = 26;
  const countdownCirc = 2 * Math.PI * countdownRadius;
  const countdownOffset = salaryCountdown.hasSavedPayDay
    ? countdownCirc * (1 - monthCountdown.monthProgressPct / 100)
    : countdownCirc;

  const bonusRequiredDays = profile.attendanceBonusDays || 30;
  const bonusProgressPct = isBonusEnabled
    ? Math.min(100, Math.round((attBonusEval.activeDaysCount / Math.max(1, bonusRequiredDays)) * 100))
    : 0;
  const maxAbsentAllowed = Math.max(0, Number(profile.maxConsecutiveAbsences) || 0);
  const maxLateAllowed = Number(profile.maxLateDaysForBonus) > 0 ? Number(profile.maxLateDaysForBonus) : 3;

  return (
    <div data-testid="dashboard-view" className="space-y-[14px]">
      {/* Setup Prompt only if user previously skipped initial setup */}
      {isProfileSetupIncomplete && (
        <section
          data-testid="home-onboarding-setup-prompt"
          className="wow-fade-rise rounded-[24px] p-[18px] bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/80 shadow-[0_6px_24px_-10px_rgba(245,158,11,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/70 text-[#F59E0B] flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </span>
            <p className="text-sm font-bold text-amber-950 dark:text-amber-200 leading-snug">
              {lang === 'bn'
                ? 'সঠিক বেতন ও ওভারটাইম হিসাবের জন্য প্রথমে প্রোফাইল সেটআপ সম্পন্ন করুন।'
                : 'Complete your salary & workplace setup for accurate earnings.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="home-complete-setup-btn"
            onClick={reopenOnboarding}
            className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <span>{lang === 'bn' ? 'সেটআপ করুন' : 'Complete Setup'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </section>
      )}

      {/* Row 1 Desktop: Hero + Today's Earning (stacks smoothly below 1120px) */}
      <div className="ss-split-stretch">
      {/* 2. Distinct Deep Teal-Emerald Jewel Hero Card: ONE big number + 1 info line + Clear Salary Countdown */}
      <section
        data-testid="home-earned-salary-hero-card"
        style={{ animationDelay: '0ms' }}
        className="wow-fade-rise relative overflow-hidden rounded-[24px] sm:rounded-[26px] p-4 sm:p-6 bg-gradient-to-br from-[#063E34] via-[#0B5D4F] to-[#0D9488] border border-emerald-200/20 text-white shadow-[0_18px_42px_-16px_rgba(6,62,52,0.62)] flex flex-col justify-center"
      >
        {/* Subtle Luminous Depth Accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-12 w-48 h-48 rounded-full bg-amber-300/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-12 w-44 h-44 rounded-full bg-cyan-300/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-200/45 to-transparent"
        />

        <div className="relative ss-fluid-hero">
          <div
            role="button"
            tabIndex={0}
            onClick={() => onNavigateTab('salary')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigateTab('salary');
              }
            }}
            aria-label={heroTitle}
            className="min-w-[min(100%,210px)] flex-1 space-y-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded-2xl"
          >
            <p className="text-sm font-semibold text-emerald-100/95">{heroTitle}</p>
            <p
              data-testid="home-earned-salary-amount"
              className="ss-hero-figure font-black tracking-tight text-white"
            >
              {formatBDT(animatedEarnedSalary, lang)}
            </p>
            <p
              data-testid="home-hero-summary-line"
              className="text-xs min-[380px]:text-sm font-semibold text-emerald-100 tabular-nums pt-0.5 flex items-center gap-1 sm:gap-1.5 flex-nowrap overflow-hidden"
            >
              <span className="whitespace-nowrap truncate">
                {lang === 'bn'
                  ? `উপস্থিত ${formatNumber(earnedSalaryBreakdown.attendedDaysCount, 'bn')} দিন`
                  : `${earnedSalaryBreakdown.attendedDaysCount} days present`}
              </span>
              <span aria-hidden="true" className="shrink-0">•</span>
              <span className="whitespace-nowrap truncate">
                {lang === 'bn'
                  ? `ওভারটাইম ${formatNumber(effectiveOvertimeHours, 'bn', 1)} ঘণ্টা`
                  : `${formatNumber(effectiveOvertimeHours, 'en', 1)} hrs OT`}
              </span>
            </p>
          </div>

          {/* Fluid middle KPI strip so hero stays balanced on wide screens and wraps cleanly on smaller ones */}
          <div
            data-testid="home-hero-desktop-kpis"
            className="hidden sm:grid ss-hero-kpis"
          >
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[11px] font-semibold text-emerald-100/90 truncate">
                {lang === 'bn' ? 'মূল অর্জিত' : 'Base Earned'}
              </p>
              <p className="text-sm font-extrabold text-white tabular-nums mt-0.5 truncate">
                {formatBDT(Math.round(earnedSalaryBreakdown.earnedBaseSalary), lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[11px] font-semibold text-emerald-100/90 truncate">
                {lang === 'bn' ? 'ওভারটাইম আয়' : 'OT Pay'}
              </p>
              <p className="text-sm font-extrabold text-emerald-100 tabular-nums mt-0.5 truncate">
                {formatBDT(Math.round(earnedSalaryBreakdown.overtimeEarnings), lang)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2">
              <p className="text-[11px] font-semibold text-emerald-100/90 truncate">
                {paymentSummary.totalReceived > 0
                  ? lang === 'bn'
                    ? 'বাকি আছে'
                    : 'Balance Due'
                  : lang === 'bn'
                  ? 'হাতে পেয়েছেন'
                  : 'Received'}
              </p>
              <p className="text-sm font-extrabold text-amber-200 tabular-nums mt-0.5 truncate">
                {formatBDT(
                  paymentSummary.totalReceived > 0
                    ? earnedOutstandingBalance
                    : Math.round(paymentSummary.totalReceived),
                  lang
                )}
              </p>
            </div>
          </div>

          {/* Right Side: Salary-day countdown ring OR clean set-date prompt */}
          <div className="w-full sm:w-auto shrink-0">
            {salaryCountdown.hasSavedPayDay ? (
              <button
                type="button"
                data-testid="home-salary-countdown-ring"
                onClick={() => onNavigateTab('salary')}
                className="min-h-[64px] w-full sm:w-auto px-3.5 py-2.5 rounded-2xl bg-slate-950/24 hover:bg-slate-950/32 backdrop-blur-md border border-white/22 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center gap-3 active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                  <svg className="w-14 h-14 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                    <defs>
                      <linearGradient id="ssPaydayRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={monthCountdown.isLastDayOfMonth ? '#FBBF24' : '#5EEAD4'} />
                        <stop offset="100%" stopColor={monthCountdown.isLastDayOfMonth ? '#F59E0B' : '#FDE68A'} />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="32"
                      cy="32"
                      r={countdownRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.18)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={countdownRadius}
                      fill="none"
                      stroke="url(#ssPaydayRingGrad)"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={countdownCirc}
                      strokeDashoffset={countdownOffset}
                    />
                  </svg>
                  <span className="absolute text-sm font-black text-white tabular-nums">
                    {monthCountdown.isLastDayOfMonth
                      ? lang === 'bn'
                        ? 'শেষ'
                        : '0d'
                      : lang === 'bn'
                      ? toBengaliDigits(monthCountdown.daysLeftInMonth)
                      : monthCountdown.daysLeftInMonth}
                  </span>
                </div>
                <div className="text-left min-w-0 space-y-0.5">
                  <p
                    data-testid="home-salary-days-left"
                    className="text-sm font-extrabold text-white leading-tight whitespace-nowrap"
                  >
                    {monthCountdown.isLastDayOfMonth
                      ? lang === 'bn'
                        ? 'মাসের শেষ দিন'
                        : 'Last day of month'
                      : lang === 'bn'
                      ? `মাসের বাকি ${toBengaliDigits(monthCountdown.daysLeftInMonth)} দিন`
                      : `${monthCountdown.daysLeftInMonth} day${monthCountdown.daysLeftInMonth === 1 ? '' : 's'} left in month`}
                  </p>
                  <p
                    data-testid="home-salary-next-date"
                    className="text-[12px] font-semibold text-teal-50/95 tabular-nums leading-snug"
                  >
                    {salaryCountdown.isPayDayToday
                      ? lang === 'bn'
                        ? 'আজ বেতনের দিন'
                        : 'Pay Day Today'
                      : lang === 'bn'
                      ? `বেতন: ${formatDateWithWeekday(salaryCountdown.nextPayDateISO, lang)}`
                      : `Payday: ${formatDateWithWeekday(salaryCountdown.nextPayDateISO, lang)}`}
                  </p>
                  <p
                    data-testid="home-salary-for-month"
                    className="text-[11px] font-bold text-amber-200 leading-tight whitespace-nowrap"
                  >
                    {lang === 'bn'
                      ? `${formatMonthLabel(salaryCountdown.salaryForMonthISO, 'bn')}-এর বেতন`
                      : `${formatMonthLabel(salaryCountdown.salaryForMonthISO, 'en')} salary`}
                  </p>
                </div>
              </button>
            ) : (
              <button
                type="button"
                data-testid="home-add-payday-btn"
                onClick={() => onNavigateTab('more', 'profile')}
                className="min-h-[48px] w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-white text-[#064E3B] hover:bg-emerald-50 text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>{lang === 'bn' ? 'বেতনের তারিখ যোগ করুন' : 'Add Pay Day'}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. আজকের আয় (Today's Earning live counter) */}
      <section
        data-testid="home-today-earning-card"
        style={{ animationDelay: '60ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] sm:p-5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] flex flex-col justify-between space-y-3"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
              {lang === 'bn' ? 'আজকের আয়' : "Today's Earning"}
            </h2>
          </div>
          <span
            data-testid="home-today-weekday-date"
            className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap truncate min-w-0 text-right"
          >
            {formatDateWithWeekday(todayISO, lang)}
          </span>
        </div>

        {todayLive.hasTodayEntry ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  data-testid="home-today-earning-amount"
                  className="text-2xl font-black text-[#064E3B] dark:text-emerald-400 tabular-nums whitespace-nowrap shrink-0"
                >
                  {formatBDT(todayLive.todayTotalEarned, lang)}
                </span>
                {todayLive.todayStatus && (
                  <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800/80 text-xs font-bold text-[#064E3B] dark:text-emerald-300 whitespace-nowrap shrink-0">
                    {HOME_STATUS_LABELS[todayLive.todayStatus][lang]}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {todayLive.todayOtHours > 0
                  ? lang === 'bn'
                    ? `ওভারটাইম ${formatNumber(todayLive.todayOtHours, 'bn', 1)} ঘণ্টা${
                        todayLive.outTime
                          ? ` • ছুটি ${formatClockTime(todayLive.outTime, 'bn')}`
                          : ''
                      }`
                    : `${formatNumber(todayLive.todayOtHours, 'en', 1)} hrs overtime${
                        todayLive.outTime
                          ? ` • Out ${formatClockTime(todayLive.outTime, 'en')}`
                          : ''
                      }`
                  : todayLive.outTime
                  ? lang === 'bn'
                    ? `ছুটির সময়: ${formatClockTime(todayLive.outTime, 'bn')}`
                    : `Out time: ${formatClockTime(todayLive.outTime, 'en')}`
                  : lang === 'bn'
                  ? 'আজকের হাজিরা সংরক্ষিত আছে'
                  : "Today's attendance is logged"}
              </p>
            </div>

            <button
              type="button"
              data-testid="home-today-edit-btn"
              onClick={() => onNavigateTab('attendance', undefined, todayISO)}
              className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 hover:bg-[#D1FAE5]/40 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{lang === 'bn' ? 'হাজিরা দেখুন' : 'Edit Today'}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="space-y-1">
              <p
                data-testid="home-today-empty-text"
                className="text-sm font-bold text-slate-800 dark:text-slate-200"
              >
                {lang === 'bn'
                  ? 'আজকের হাজিরা এখনো দেওয়া হয়নি'
                  : 'No attendance marked for today yet'}
              </p>
              {todayLive.isFridayDefault && (
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'আজ শুক্রবার সাপ্তাহিক ছুটি — চাইলে উপস্থিত ও ওভারটাইম দিতে পারবেন।'
                    : 'Friday weekly off by default — present & overtime remain selectable.'}
                </p>
              )}
            </div>

            <button
              type="button"
              data-testid="home-today-mark-btn"
              onClick={() => onNavigateTab('attendance', undefined, todayISO)}
              className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 active:scale-[0.98] transition-all cursor-pointer"
            >
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'হাজিরা দিন' : 'Mark Attendance'}</span>
            </button>
          </div>
        )}
      </section>
      </div>

      {/* Missing Past Records Quick-Fill Card (restored on Home) */}
      <MissingRecordsSection
        onSelectDate={(d) => onNavigateTab('attendance', undefined, d)}
      />

      {/* 4. Bonus Risk Meter Card (Single source of truth) */}
      <section
        data-testid="home-bonus-risk-card"
        style={{ animationDelay: '120ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)]"
      >
        {!isBonusEnabled ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" />
              </span>
              <div className="space-y-0.5">
                <h2
                  data-testid="home-bonus-disabled-title"
                  className="text-base font-extrabold text-slate-900 dark:text-white"
                >
                  {lang === 'bn' ? 'হাজিরা বোনাস বন্ধ' : 'Attendance Bonus Disabled'}
                </h2>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'আপনার বেতন সেটিংসে হাজিরা বোনাস চালু করা নেই।'
                    : 'Attendance bonus is turned off in your salary settings.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="home-bonus-settings-btn"
              onClick={() => onNavigateTab('more', 'salary')}
              className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 hover:bg-[#D1FAE5]/40 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{lang === 'bn' ? 'বোনাস সেটিংস' : 'Bonus Settings'}</span>
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    bonusRisk.status === 'lost'
                      ? 'bg-red-50 dark:bg-red-950/50 text-[#DC2626]'
                      : bonusRisk.status === 'at_risk'
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-[#F59E0B]'
                      : 'bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#059669]'
                  }`}
                >
                  {bonusRisk.status === 'safe' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'হাজিরা বোনাস মিটার' : 'Attendance Bonus Meter'}
                  </h2>
                  <p className="text-sm font-bold tabular-nums text-slate-800 dark:text-slate-200">
                    {formatBDT(configuredBonusAmount, lang)}
                  </p>
                </div>
              </div>

              <span
                data-testid="home-bonus-status-label"
                className={`px-3 py-1 rounded-xl text-xs font-extrabold shrink-0 ${
                  bonusRisk.status === 'lost'
                    ? 'bg-red-100 dark:bg-red-950/70 text-[#DC2626] dark:text-red-300'
                    : bonusRisk.status === 'at_risk'
                    ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200'
                    : 'bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300'
                }`}
              >
                {bonusRisk.status === 'lost'
                  ? lang === 'bn'
                    ? 'বাতিল'
                    : 'Lost'
                  : bonusRisk.status === 'at_risk'
                  ? lang === 'bn'
                    ? 'ঝুঁকিতে'
                    : 'At Risk'
                  : lang === 'bn'
                  ? 'বহাল'
                  : 'Safe'}
              </span>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    bonusRisk.status === 'lost'
                      ? 'bg-[#DC2626]'
                      : bonusRisk.status === 'at_risk'
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#059669]'
                  }`}
                  style={{ width: `${bonusProgressPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums min-w-0">
                <span className="whitespace-nowrap shrink-0">
                  {lang === 'bn'
                    ? `${toBengaliDigits(attBonusEval.activeDaysCount)} / ${toBengaliDigits(
                        bonusRequiredDays
                      )} দিন পূর্ণ`
                    : `${attBonusEval.activeDaysCount} / ${bonusRequiredDays} days`}
                </span>
                <span className="text-right truncate min-w-0">
                  {bonusRisk.status === 'lost'
                    ? lang === 'bn'
                      ? bonusRisk.reasonBn || 'নির্ধারিত সীমা অতিক্রম করেছে'
                      : bonusRisk.reasonEn || 'Limit exceeded'
                    : lang === 'bn'
                    ? `সীমা: অনুপস্থিতি ${toBengaliDigits(attendanceSummary.absentDays)}/${toBengaliDigits(
                        maxAbsentAllowed
                      )}${
                        profile.latePenaltyEnabled
                          ? ` • দেরি ${toBengaliDigits(attendanceSummary.lateDays)}/${toBengaliDigits(
                              maxLateAllowed
                            )}`
                          : ''
                      }`
                    : `Limits: Absent ${attendanceSummary.absentDays}/${maxAbsentAllowed}${
                        profile.latePenaltyEnabled
                          ? ` • Late ${attendanceSummary.lateDays}/${maxLateAllowed}`
                          : ''
                      }`}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 5. Quick Actions Row (48px+ targets) */}
      <section
        data-testid="home-quick-actions"
        style={{ animationDelay: '180ms' }}
        aria-label={lang === 'bn' ? 'দ্রুত কাজ' : 'Quick Actions'}
        className="wow-fade-rise grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3"
      >
        <button
          type="button"
          data-testid="quick-action-salary"
          onClick={() => onNavigateTab('salary')}
          className="min-h-[52px] px-2.5 sm:px-3.5 py-3 rounded-[20px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_-8px_rgba(6,78,59,0.08)] hover:border-[#059669] text-[13px] sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center justify-center gap-1.5 sm:gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap min-w-0"
        >
          <Banknote className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-[#059669] shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'বেতন দেখুন' : 'Salary'}</span>
        </button>

        <button
          type="button"
          data-testid="quick-action-overtime"
          onClick={() => onNavigateTab('overtime')}
          className="min-h-[52px] px-2.5 sm:px-3.5 py-3 rounded-[20px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_-8px_rgba(6,78,59,0.08)] hover:border-[#059669] text-[13px] sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center justify-center gap-1.5 sm:gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap min-w-0"
        >
          <Clock className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-[#059669] shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'ওভারটাইম যোগ' : 'Add Overtime'}</span>
        </button>

        <button
          type="button"
          data-testid="quick-action-expense"
          onClick={() => onNavigateTab('expenses')}
          className="min-h-[52px] px-2.5 sm:px-3.5 py-3 rounded-[20px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_-8px_rgba(6,78,59,0.08)] hover:border-[#059669] text-[13px] sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center justify-center gap-1.5 sm:gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap min-w-0"
        >
          <Wallet className="w-[18px] h-[18px] sm:w-5 sm:h-5 text-[#059669] shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'খরচ যোগ' : 'Add Expense'}</span>
        </button>

        <button
          type="button"
          data-testid="quick-action-voice"
          onClick={onOpenVoiceModal}
          className="min-h-[52px] px-2.5 sm:px-3.5 py-3 rounded-[20px] bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-[0_6px_18px_-8px_rgba(5,150,105,0.45)] text-[13px] sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap min-w-0"
        >
          <Mic className="w-[18px] h-[18px] sm:w-5 sm:h-5 shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'ভয়েস এন্ট্রি' : 'Voice Entry'}</span>
        </button>
      </section>

      {/* Row 2 Desktop: Calendar + Monthly Breakdown (stacks smoothly below 1120px) */}
      <div className="ss-split-main">
      {/* 5B. Home Calendar Card (restored matching current emerald & warm-ivory UI) */}
      <section
        data-testid="home-calendar-card"
        style={{ animationDelay: '210ms' }}
        className="wow-fade-rise rounded-[24px] p-4 sm:p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-3.5 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/70 border border-[#D1FAE5] dark:border-emerald-800/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {lang === 'bn' ? 'মাসিক ক্যালেন্ডার' : 'Monthly Calendar'}
              </h2>
              <p className="text-xs font-semibold text-[#059669] dark:text-emerald-400 truncate">
                {formatMonthLabel(selectedMonth, lang)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="home-cal-prev-month-btn"
              onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, -1))}
              aria-label={lang === 'bn' ? 'আগের মাস' : 'Previous month'}
              className="lg:hidden min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 hover:border-[#059669] flex items-center justify-center cursor-pointer active:scale-[0.96] transition shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="home-cal-next-month-btn"
              onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, 1))}
              aria-label={lang === 'bn' ? 'পরের মাস' : 'Next month'}
              className="lg:hidden min-w-[36px] min-h-[36px] sm:min-w-[40px] sm:min-h-[40px] rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 hover:border-[#059669] flex items-center justify-center cursor-pointer active:scale-[0.96] transition shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="home-cal-manage-btn"
              onClick={() => onNavigateTab('attendance', undefined, homeCalendarDate)}
              className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-[#A7F3D0] dark:border-emerald-800 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-0.5 sm:gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{lang === 'bn' ? 'ম্যানেজ' : 'Manage'}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Saturday-first Weekday Header */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {HOME_WEEKDAY_HEADERS.map((h) => (
            <div
              key={h.en}
              className={`py-1.5 text-center text-[11px] sm:text-xs font-extrabold rounded-xl ${
                h.isFriday
                  ? 'text-[#F59E0B] dark:text-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {lang === 'bn' ? h.bn : h.en}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5" data-testid="home-calendar-grid">
          {Array.from({ length: homeCalendarGrid.leadingEmptyDays }).map((_, idx) => (
            <div key={`home-empty-${idx}`} aria-hidden="true" className="min-h-[46px] sm:min-h-[54px]" />
          ))}

          {homeCalendarGrid.cells.map((cell) => {
            const isSelected = homeCalendarDate === cell.dateISO;
            const cellReminders = homeReminderByDateMap.get(cell.dateISO) || [];
            const cellRemMeta =
              cellReminders.length > 0 ? getCalendarCellBadgeMeta(cellReminders) : null;
            return (
              <button
                key={cell.dateISO}
                type="button"
                data-testid={`home-cal-day-${cell.dateISO}`}
                aria-label={cell.weekdayDateLabel}
                onClick={() => setHomeCalendarDate(cell.dateISO)}
                className={`relative min-h-[46px] sm:min-h-[54px] rounded-xl sm:rounded-2xl border p-1 flex flex-col items-center justify-between transition-all cursor-pointer active:scale-[0.96] ${getHomeCalendarCellStyle(
                  cell
                )} ${
                  cell.isToday
                    ? 'ring-2 ring-[#064E3B] dark:ring-emerald-400 ring-offset-1 dark:ring-offset-slate-900'
                    : ''
                } ${isSelected ? 'ring-2 ring-[#F59E0B]' : ''}`}
              >
                <span className="text-xs sm:text-sm font-extrabold tabular-nums leading-none mt-0.5">
                  {lang === 'bn' ? toBengaliDigits(cell.day) : cell.day}
                </span>

                <div className="w-full flex items-center justify-center gap-0.5 min-h-[12px]">
                  {cell.otHours > 0 ? (
                    <span
                      className={`px-1 rounded text-[9px] sm:text-[10px] font-extrabold leading-tight tabular-nums truncate ${
                        cell.visualStatus === 'present'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-100 text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      +{formatNumber(cell.otHours, lang, 1)}
                    </span>
                  ) : null}
                  {cellRemMeta && (
                    <span
                      data-testid={`home-cal-reminder-dot-${cell.dateISO}`}
                      className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 ring-1 ring-white/80 dark:ring-slate-900/80 ${cellRemMeta.cellBadgeColor}`}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact Legend */}
        <div className="pt-2 border-t border-[#D1FAE5] dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" />
            <span>{lang === 'bn' ? 'উপস্থিত' : 'Present'}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-200 border border-[#DC2626]" />
            <span>{lang === 'bn' ? 'অনুপস্থিত' : 'Absent'}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-200 border border-[#F59E0B]" />
            <span>{lang === 'bn' ? 'ছুটি / দেরি' : 'Leave / Late'}</span>
          </span>
          {homeReminderByDateMap.size > 0 && (
            <>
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
            </>
          )}
        </div>

        {/* Selected Date Attendance Quick Summary */}
        {selectedHomeCell && (
          <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {formatDateWithWeekday(selectedHomeCell.dateISO, lang)}
              </p>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums truncate">
                {selectedHomeCell.savedRecord
                  ? `${
                      lang === 'bn'
                        ? HOME_STATUS_LABELS[selectedHomeCell.savedRecord.status].bn
                        : HOME_STATUS_LABELS[selectedHomeCell.savedRecord.status].en
                    }${
                      selectedHomeCell.otHours > 0
                        ? lang === 'bn'
                          ? ` • ওভারটাইম ${formatNumber(selectedHomeCell.otHours, 'bn', 1)} ঘণ্টা`
                          : ` • OT ${formatNumber(selectedHomeCell.otHours, 'en', 1)} hrs`
                        : ''
                    }`
                  : selectedHomeCell.visualStatus === 'default_weekly_holiday'
                  ? lang === 'bn'
                    ? 'সাপ্তাহিক ছুটি (শুক্রবার)'
                    : 'Weekly Holiday (Friday)'
                  : selectedHomeCell.visualStatus === 'default_public_holiday'
                  ? lang === 'bn'
                    ? 'সরকারি ছুটি'
                    : 'Public Holiday'
                  : lang === 'bn'
                  ? 'হাজিরা রেকর্ড নেই'
                  : 'No attendance marked'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('attendance', undefined, selectedHomeCell.dateISO)}
              className="min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-[0.98] transition"
            >
              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {selectedHomeCell.savedRecord
                  ? lang === 'bn'
                    ? 'বিস্তারিত / এডিট'
                    : 'View / Edit'
                  : lang === 'bn'
                  ? 'হাজিরা দিন'
                  : 'Mark Duty'}
              </span>
            </button>
          </div>
        )}

        {/* Read-only Calendar Date Reminders / Events / Birthdays / Notes */}
        <div id="home-calendar-reminder-anchor">
          <CalendarDateReminderSection
            selectedDate={homeCalendarDate}
            selectedMonth={selectedMonth}
            onSelectDate={(d) => {
              if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
                const m = d.slice(0, 7);
                if (m !== selectedMonth) {
                  setSelectedMonth(m);
                }
                setHomeCalendarDate(d);
              }
            }}
            testIdPrefix="home-cal"
            readOnly
          />
        </div>
      </section>

      {/* 6. This-Month Summary Card (One breakdown + AT MOST ONE small animated donut) */}
      <section
        data-testid="home-month-summary-card"
        style={{ animationDelay: '240ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-4"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
            {lang === 'bn' ? 'মাসিক আয়ের বিভাজন' : 'Monthly Breakdown'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('salary')}
            className="min-h-[40px] px-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {summaryDonut.length === 0 ? (
          <div className="py-4 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn'
                ? 'বেতন ও হাজিরা যোগ করলে এই মাসের আয়ের বিভাজন দেখা যাবে।'
                : 'Log attendance and salary settings to see your monthly breakdown.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('salary')}
              className="min-h-[48px] px-5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{lang === 'bn' ? 'বেতন পাতায় যান' : 'Open Salary'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {/* Single Animated Donut SVG */}
            <div className="sm:col-span-4 flex items-center justify-center">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg
                  data-testid="home-summary-donut"
                  className="w-28 h-28"
                  viewBox="0 0 88 88"
                  aria-hidden="true"
                >
                  <circle
                    cx="44"
                    cy="44"
                    r={34}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="12"
                  />
                  {summaryDonut.map((slice) => (
                    <circle
                      key={slice.key}
                      cx="44"
                      cy="44"
                      r={34}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth="12"
                      strokeDasharray={slice.circ}
                      className="wow-donut-segment"
                      style={
                        {
                          transform: `rotate(${slice.rotation}deg)`,
                          transformOrigin: '44px 44px',
                          '--wow-circ': String(slice.circ),
                          '--wow-offset': String(slice.dashOffset),
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </svg>
                <span className="absolute text-xs font-extrabold text-slate-800 dark:text-slate-200 text-center leading-tight">
                  {lang === 'bn' ? 'আয়\nবিভাজন' : 'Share'}
                </span>
              </div>
            </div>

            {/* Breakdown rows (no duplication of hero total) */}
            <div className="sm:col-span-8 space-y-2.5">
              {summaryDonut.map((slice) => (
                <div
                  key={slice.key}
                  className="flex items-center justify-between gap-3 text-sm font-semibold"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-slate-700 dark:text-slate-300 truncate">
                      {slice.label} ({formatNumber(slice.percent, lang)}%)
                    </span>
                  </div>
                  <span className="font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {formatBDT(slice.value, lang)}
                  </span>
                </div>
              ))}

              {earnedSalaryBreakdown.deductionsTotal > 0 && (
                <div className="flex items-center justify-between gap-3 text-sm font-semibold text-[#DC2626] dark:text-red-400">
                  <span>{lang === 'bn' ? 'মোট কর্তন' : 'Deductions'}</span>
                  <span className="font-extrabold tabular-nums">
                    - {formatBDT(earnedSalaryBreakdown.deductionsTotal, lang)}
                  </span>
                </div>
              )}

              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 font-medium block">
                    {lang === 'bn' ? 'প্রাপ্ত বেতন' : 'Received'}
                  </span>
                  <span className="font-extrabold text-[#064E3B] dark:text-emerald-400 tabular-nums">
                    {formatBDT(paymentSummary.totalReceived, lang)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-600 dark:text-slate-400 font-medium block">
                    {lang === 'bn' ? 'বাকি পাওনা' : 'Remaining Due'}
                  </span>
                  <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {formatBDT(earnedOutstandingBalance, lang)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
      </div>

      {/* Row 3 Desktop: Smart Comparison + Recent Transactions */}
      <div className="ss-split-even">
      {/* 7. Smart Comparison Card */}
      <section
        data-testid="home-smart-comparison-card"
        style={{ animationDelay: '300ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <TrendingUp className="w-5 h-5 text-[#059669] shrink-0" />
            <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {lang === 'bn' ? 'আগের মাসের সাথে তুলনা' : 'Previous Month Comparison'}
            </h2>
          </div>
          {hasPreviousMonthData && (
            <span className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
              {formatMonthLabel(prevMonth, lang)}
            </span>
          )}
        </div>

        {!hasPreviousMonthData ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn'
                ? 'তুলনা দেখার জন্য আগের মাসের বেতন বা হাজিরার তথ্য যোগ করুন।'
                : 'Add last month salary or attendance records to compare progress.'}
            </p>
            <button
              type="button"
              data-testid="home-add-prev-month-btn"
              onClick={() => {
                setSelectedMonth(prevMonth);
                onNavigateTab('salary');
              }}
              className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 hover:bg-[#D1FAE5]/40 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{lang === 'bn' ? 'আগের মাসের ডেটা যোগ করুন' : 'Add Previous Month'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3.5 flex items-center justify-between gap-2 min-w-0">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">
                  {lang === 'bn' ? 'আয়ের পার্থক্য' : 'Earnings Change'}
                </p>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums truncate">
                  {lang === 'bn'
                    ? `আগের মাস: ${formatBDT(previousMonthNetValue, 'bn')}`
                    : `Previous: ${formatBDT(previousMonthNetValue, 'en')}`}
                </p>
              </div>
              <span
                data-testid="home-compare-net-diff"
                className={`inline-flex items-center gap-1 text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                  smartComparison.netDiff > 0
                    ? 'text-[#059669] dark:text-emerald-400'
                    : smartComparison.netDiff < 0
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {smartComparison.netDiff > 0 ? (
                  <ArrowUp className="w-4 h-4 shrink-0" />
                ) : smartComparison.netDiff < 0 ? (
                  <ArrowDown className="w-4 h-4 shrink-0" />
                ) : (
                  <Minus className="w-4 h-4 shrink-0" />
                )}
                <span>{formatBDT(Math.abs(smartComparison.netDiff), lang)}</span>
              </span>
            </div>

            <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3.5 flex items-center justify-between gap-2 min-w-0">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">
                  {lang === 'bn' ? 'ওভারটাইম পার্থক্য' : 'Overtime Change'}
                </p>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums truncate">
                  {lang === 'bn'
                    ? `আগের মাস: ${formatNumber(
                        prevSalarySummary ? prevSalarySummary.overtimeHours : 0,
                        'bn',
                        1
                      )} ঘণ্টা`
                    : `Previous: ${formatNumber(
                        prevSalarySummary ? prevSalarySummary.overtimeHours : 0,
                        'en',
                        1
                      )} hrs`}
                </p>
              </div>
              <span
                data-testid="home-compare-ot-diff"
                className={`inline-flex items-center gap-1 text-sm font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                  smartComparison.otHoursDiff > 0
                    ? 'text-[#059669] dark:text-emerald-400'
                    : smartComparison.otHoursDiff < 0
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {smartComparison.otHoursDiff > 0 ? (
                  <ArrowUp className="w-4 h-4 shrink-0" />
                ) : smartComparison.otHoursDiff < 0 ? (
                  <ArrowDown className="w-4 h-4 shrink-0" />
                ) : (
                  <Minus className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {formatNumber(Math.abs(smartComparison.otHoursDiff), lang, 1)}{' '}
                  {lang === 'bn' ? 'ঘণ্টা' : 'hrs'}
                </span>
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 8. সাম্প্রতিক লেনদেন (Appears ONCE only, latest 5 entries with weekday names) */}
      <section
        data-testid="home-recent-transactions-card"
        style={{ animationDelay: '360ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {lang === 'bn' ? 'সাম্প্রতিক লেনদেন' : 'Recent Transactions'}
          </h2>
          <button
            type="button"
            data-testid="home-recent-see-all-btn"
            onClick={() => onNavigateTab('more', 'reports')}
            className="min-h-[40px] px-2.5 rounded-xl text-sm font-bold text-[#064E3B] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{lang === 'bn' ? 'সব দেখুন' : 'See All'}</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="py-4 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn'
                ? 'এই মাসে এখনো কোনো লেনদেন যোগ করা হয়নি।'
                : 'No transactions recorded this month yet.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('expenses')}
              className="min-h-[48px] px-5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>{lang === 'bn' ? 'হিসাব যোগ করুন' : 'Add Transaction'}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentTransactions.map((item) => (
              <li
                key={item.id}
                data-testid="home-recent-transaction-row"
                className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </p>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400 tabular-nums truncate">
                    {formatDateWithWeekday(item.date, lang)}
                  </p>
                </div>
                <span
                  className={`text-sm font-extrabold tabular-nums shrink-0 ${
                    item.tone === 'red'
                      ? 'text-[#DC2626] dark:text-red-400'
                      : 'text-[#059669] dark:text-emerald-400'
                  }`}
                >
                  {item.amountText}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>

      {/* 9. Eid Bonus Planner Card (Collapsible, below the fold, no fabricated Eid date) */}
      <section
        data-testid="home-eid-planner-card"
        style={{ animationDelay: '420ms' }}
        className="wow-fade-rise rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] overflow-hidden"
      >
        <button
          type="button"
          data-testid="home-eid-planner-toggle"
          aria-expanded={isEidPlannerOpen}
          onClick={() => setIsEidPlannerOpen((v) => !v)}
          className="w-full min-h-[56px] p-[18px] flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-[#F59E0B] flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'bn' ? 'ঈদ বোনাস পরিকল্পনা' : 'Eid Bonus Planner'}
              </h2>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 tabular-nums truncate">
                {eidPlan.hasRequiredData
                  ? lang === 'bn'
                    ? `প্রাপ্য হিসাব: ${formatBDT(eidPlan.estimatedBonusBDT, 'bn')} (${toBengaliDigits(
                        eidPlan.bonusPct
                      )}%)`
                    : `Estimated: ${formatBDT(eidPlan.estimatedBonusBDT, 'en')} (${
                        eidPlan.bonusPct
                      }%)`
                  : lang === 'bn'
                  ? 'মূল বেতন অনুযায়ী আনুমানিক বোনাস দেখুন'
                  : 'View bonus estimate from basic salary'}
              </p>
            </div>
          </div>

          <ChevronDown
            className={`w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
              isEidPlannerOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isEidPlannerOpen && (
          <div
            data-testid="home-eid-planner-body"
            className="px-[18px] pb-[18px] pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
          >
            {!eidPlan.hasRequiredData ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'সঠিক ঈদ বোনাস হিসাব দেখতে আপনার মূল বেতন সেটআপ করুন।'
                    : 'Set your basic salary in profile to calculate your Eid bonus.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    isProfileSetupIncomplete
                      ? reopenOnboarding()
                      : onNavigateTab('more', 'profile')
                  }
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'বেতন সেটআপ করুন' : 'Setup Salary'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3">
                    <span className="text-slate-600 dark:text-slate-400 font-medium block">
                      {lang === 'bn' ? 'মূল বেতন' : 'Basic Salary'}
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {formatBDT(eidPlan.basicSalary, lang)}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3">
                    <span className="text-slate-600 dark:text-slate-400 font-medium block">
                      {lang === 'bn' ? 'প্রাপ্য বোনাস' : 'Estimated Bonus'}
                    </span>
                    <span className="font-extrabold text-[#064E3B] dark:text-emerald-400 tabular-nums">
                      {formatBDT(eidPlan.estimatedBonusBDT, lang)}
                    </span>
                  </div>
                </div>

                {(eidPlan.serviceDurationBn || eidPlan.serviceDurationEn) && (
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'bn'
                      ? `চাকরিকাল: ${eidPlan.serviceDurationBn}`
                      : `Service duration: ${eidPlan.serviceDurationEn}`}
                  </p>
                )}

                <p className="text-sm font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'bn' ? eidPlan.legalNoteBn : eidPlan.legalNoteEn}
                </p>

                <button
                  type="button"
                  onClick={() => onNavigateTab('more', 'calculator')}
                  className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 hover:bg-[#D1FAE5]/40 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'পূর্ণ বোনাস ক্যালকুলেটর' : 'Full Bonus Calculator'}</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
