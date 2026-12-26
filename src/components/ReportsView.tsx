import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Minus,
  Printer,
  Share2,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { DateInputDMY } from './DateInputDMY';
import { formatBDT, formatNumber, toBengaliDigits } from '../utils/calculations';
import { stepMonthISO } from '../utils/calendarReminders';
import { buildAnonymousComparisonData } from '../utils/featureHelpers';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import { printElementSafely } from '../utils/printHelper';
import {
  buildExpenseRentTrend,
  buildFactoryComparisonAnalytics,
  buildHomeOverviewAnalytics,
  buildLoanPortfolioAnalytics,
  buildOvertimePieAnalytics,
  buildRecentActivityPieAnalytics,
  computeBestPerformanceMonth,
} from '../utils/homeAnalytics';
import {
  ExpenseCashflowAnalyticsCard,
  ExpenseRentTrendChartCard,
  FactoryComparisonChartsCard,
  LoanPortfolioChartsCard,
  OvertimeAnalyticsPieCard,
  RecentActivityPieChartCard,
} from './AnalyticsChartCards';
import { AttendanceReportSection } from './AttendanceReportSection';
import {
  PeriodPaymentsLedgerCard,
  SalaryIncrementHistoryCard,
  SmartMonthlySalarySummaryCard,
  YearOrRangeAttendanceSummaryCard,
} from './ReportsSmartAnalyticsPanels';
import {
  buildMonthlyLeaveReport,
  buildMonthlySalaryReport,
} from '../utils/reportsEngine';
import {
  type ReportMonthSnapshot,
  type ReportPeriodMode,
  buildCanonicalReportMonth,
  buildCanonicalReportYear,
  buildCustomRangeReportSummary,
  buildMonthlyDailyAttendanceReport,
  buildPayslipBundleHtml,
  buildRealReportCsv,
  buildSmartMonthComparison,
  buildYearReviewShareCanvasPayload,
  computeExactPercentages,
  getShortMonthLabel,
  parseSalaryIncrementsFromDocs,
  renderShareCardPngBlob,
} from '../utils/reportsV2';

type ReportSectionTab = 'overview' | 'attendance' | 'cashflow' | 'career' | 'export';

interface ReportsViewProps {
  onExportCSV?: () => void;
  onOpenAttendance?: (targetDateISO?: string) => void;
}

function useCountUpCurrency(target: number, enabled: boolean): number {
  const [val, setVal] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    const start = prevRef.current;
    prevRef.current = target;
    if (!enabled || start === target) {
      setVal(target);
      return;
    }
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setVal(target);
      return;
    }
    const startTime = performance.now();
    const duration = 340;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(start + (target - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled]);

  return val;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onOpenAttendance }) => {
  const {
    lang,
    user,
    isDemoMode,
    cloudDataLoaded,
    todayISO,
    selectedMonth,
    profile,
    attendance,
    overtime,
    salaryRecords,
    payments,
    expenses,
    savings,
    loans,
    workplaces,
    anonymousBenchmark,
    documents,
  } = useData();

  const isBn = lang === 'bn';
  const fmtNum = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));
  const currentMonthISO = todayISO.slice(0, 7);
  const currentYear = Number(todayISO.slice(0, 4)) || new Date().getFullYear();

  const [activeTab, setActiveTab] = useState<ReportSectionTab>('overview');
  const [periodMode, setPeriodMode] = useState<ReportPeriodMode>('this_month');
  // Local report month synced read-only from global header month — period tabs never silently mutate header month
  const [reportMonth, setReportMonth] = useState<string>(selectedMonth || currentMonthISO);
  useEffect(() => {
    if (selectedMonth) {
      setReportMonth(selectedMonth);
      setPeriodMode('this_month');
    }
  }, [selectedMonth]);

  const [activeYear, setActiveYear] = useState<number>(
    Number(selectedMonth.slice(0, 4)) || currentYear
  );
  const [customStart, setCustomStart] = useState<string>(`${currentMonthISO}-01`);
  const [customEnd, setCustomEnd] = useState<string>(todayISO);
  useEffect(() => {
    const nextYear = Number(selectedMonth.slice(0, 4)) || currentYear;
    setActiveYear(nextYear);
  }, [selectedMonth, currentYear]);
  useEffect(() => {
    setCustomEnd((prev) => (!prev || prev > todayISO ? todayISO : prev));
  }, [todayISO]);
  const [selectedBarMonth, setSelectedBarMonth] = useState<string | null>(null);
  const [chartMounted, setChartMounted] = useState(false);

  // Payslip bundle month selection (YYYY-MM strings)
  const [bundleSelection, setBundleSelection] = useState<string[]>([]);

  // Export feedback state (honest progress & result)
  const [exportState, setExportState] = useState<{
    busy: null | 'pdf' | 'csv' | 'share' | 'bundle';
    status: null | { kind: 'success' | 'error'; text: string };
  }>({ busy: null, status: null });

  const isLoading = !cloudDataLoaded && !isDemoMode && Boolean(user);

  const increments = useMemo(() => parseSalaryIncrementsFromDocs(documents), [documents]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setChartMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Derive active month for month-based modes (read-only local state)
  const effectiveMonth = useMemo(() => {
    if (periodMode === 'last_month') return stepMonthISO(currentMonthISO, -1);
    return reportMonth || currentMonthISO;
  }, [periodMode, reportMonth, currentMonthISO]);

  // Canonical monthly snapshot (100% same source as Salary & Attendance)
  const activeMonthSnap = useMemo(
    () =>
      buildCanonicalReportMonth({
        month: effectiveMonth,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [effectiveMonth, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // Canonical daily attendance report (exact single source of truth = Attendance tab)
  const dailyAttendanceReport = useMemo(
    () =>
      buildMonthlyDailyAttendanceReport({
        month: effectiveMonth,
        profile,
        attendance,
        overtime,
        salaryRecords,
        payments,
        increments,
        lang,
      }),
    [effectiveMonth, profile, attendance, overtime, salaryRecords, payments, increments, lang]
  );

  // Canonical leave report (reuses tested reportsEngine.buildMonthlyLeaveReport)
  const leaveReport = useMemo(
    () =>
      buildMonthlyLeaveReport({
        month: effectiveMonth,
        attendance,
        lang,
      }),
    [effectiveMonth, attendance, lang]
  );

  // Canonical monthly salary slip report (reuses tested reportsEngine.buildMonthlySalaryReport)
  const monthlySalaryReport = useMemo(
    () =>
      buildMonthlySalaryReport({
        month: effectiveMonth,
        profile,
        attendance,
        overtime,
        salaryRecords,
        payments,
      }),
    [effectiveMonth, profile, attendance, overtime, salaryRecords, payments]
  );

  // Canonical year summary
  const yearSummary = useMemo(
    () =>
      buildCanonicalReportYear({
        year: activeYear,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [activeYear, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // Sync default bundle selection whenever year real months change
  useEffect(() => {
    const realIds = yearSummary.months.filter((m) => m.hasRealData).map((m) => m.month);
    setBundleSelection((prev) => {
      const stillValid = prev.filter((id) => id.startsWith(`${activeYear}-`));
      if (stillValid.length > 0) return stillValid;
      return realIds;
    });
  }, [activeYear, yearSummary.months]);

  // Canonical custom range snapshot
  const customRangeSnap = useMemo(
    () =>
      buildCustomRangeReportSummary({
        startDate: customStart,
        endDate: customEnd,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [customStart, customEnd, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // Smart comparison against previous month REAL data only
  const comparison = useMemo(
    () =>
      buildSmartMonthComparison({
        month: effectiveMonth,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [effectiveMonth, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // Restored rich analytics builders (100% real user data, zero fake/mock entries)
  const homeOverview = useMemo(
    () =>
      buildHomeOverviewAnalytics({
        selectedMonth: effectiveMonth,
        lang,
        profile,
        attendance,
        overtime,
        salaryRecords,
        payments,
        expenses,
        savings,
        loans,
      }),
    [effectiveMonth, lang, profile, attendance, overtime, salaryRecords, payments, expenses, savings, loans]
  );

  const overtimePieAnalytics = useMemo(
    () =>
      buildOvertimePieAnalytics({
        selectedMonth: effectiveMonth,
        lang,
        overtime,
      }),
    [effectiveMonth, lang, overtime]
  );

  const expenseRentTrend = useMemo(
    () =>
      buildExpenseRentTrend({
        selectedMonth: effectiveMonth,
        lang,
        expenses,
        payments,
      }),
    [effectiveMonth, lang, expenses, payments]
  );

  const recentActivityAnalytics = useMemo(
    () =>
      buildRecentActivityPieAnalytics({
        selectedMonth: effectiveMonth,
        overtime,
        payments,
        expenses,
      }),
    [effectiveMonth, overtime, payments, expenses]
  );

  const factoryComparisonAnalytics = useMemo(
    () =>
      buildFactoryComparisonAnalytics({
        profile,
        workplaces,
        salaryRecords,
        payments,
        overtime,
        attendance,
        todayISO,
      }),
    [profile, workplaces, salaryRecords, payments, overtime, attendance, todayISO]
  );

  const anonymousComparisonData = useMemo(
    () =>
      buildAnonymousComparisonData({
        benchmark: anonymousBenchmark,
        userGross: profile.grossSalary || 0,
        userMonthlyOtHours: activeMonthSnap.overtimeHours,
        userAttendanceBonus: monthlySalaryReport.attendanceBonus,
      }),
    [anonymousBenchmark, profile.grossSalary, activeMonthSnap.overtimeHours, monthlySalaryReport.attendanceBonus]
  );

  const loanPortfolioAnalytics = useMemo(
    () => buildLoanPortfolioAnalytics(loans, todayISO),
    [loans, todayISO]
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

  // Real payments filtered for active period
  const activePeriodPayments = useMemo(() => {
    if (periodMode === 'this_year') {
      return payments.filter(
        (p) => (p.month || p.paymentDate?.slice(0, 7) || '').startsWith(`${activeYear}-`)
      );
    }
    if (periodMode === 'custom_range') {
      return payments.filter((p) => {
        const d = p.paymentDate || (p.month ? `${p.month}-01` : '');
        return d >= customStart && d <= customEnd;
      });
    }
    return payments.filter((p) => p.month === effectiveMonth);
  }, [payments, periodMode, activeYear, customStart, customEnd, effectiveMonth]);

  // Active hero values unified across all 4 period modes
  const activeHero = useMemo(() => {
    if (periodMode === 'this_year') {
      return {
        label: isBn ? `${fmtNum(activeYear)} সালের নিট আয়` : `${activeYear} Net Earned`,
        hasRealData: yearSummary.hasRealData,
        netEarned: yearSummary.totalEarned,
        received: yearSummary.totalReceived,
        due: yearSummary.totalOutstanding,
        overpaid: yearSummary.totalOverpaid,
        basic: yearSummary.basicEarned,
        allowances: yearSummary.allowancesEarned,
        otHours: yearSummary.overtimeHours,
        otEarnings: yearSummary.overtimeEarnings,
        bonuses: yearSummary.bonusesEarned,
        deductions: yearSummary.totalDeductions,
        presentDays: yearSummary.presentDays,
        absentDays: yearSummary.absentDays,
        leaveDays: yearSummary.approvedLeaveDays,
        weeklyHolidays: yearSummary.weeklyHolidays,
        publicHolidays: yearSummary.publicHolidays,
        holidayLeaveDays: yearSummary.holidayLeaveDays,
        totalDaysLabel: isBn
          ? `${fmtNum(yearSummary.realMonthsCount)} মাসের বাস্তব তথ্য`
          : `${yearSummary.realMonthsCount} recorded month${yearSummary.realMonthsCount === 1 ? '' : 's'}`,
        trackedDays: yearSummary.presentDays + yearSummary.absentDays + yearSummary.holidayLeaveDays,
        denominatorDays: 0,
      };
    }

    if (periodMode === 'custom_range') {
      return {
        label: isBn ? 'নির্বাচিত সময়ের নিট আয়' : 'Selected Range Net Earned',
        hasRealData: customRangeSnap.hasRealData,
        netEarned: customRangeSnap.netEarned,
        received: customRangeSnap.totalReceived,
        due: customRangeSnap.outstandingBalance,
        overpaid: customRangeSnap.overpaidAmount,
        basic: customRangeSnap.basicEarned,
        allowances: customRangeSnap.allowancesEarned,
        otHours: customRangeSnap.overtimeHours,
        otEarnings: customRangeSnap.overtimeEarnings,
        bonuses: customRangeSnap.bonusesEarned,
        deductions: customRangeSnap.totalDeductions,
        presentDays: customRangeSnap.presentDays,
        absentDays: customRangeSnap.absentDays,
        leaveDays: customRangeSnap.approvedLeaveDays,
        weeklyHolidays: customRangeSnap.weeklyHolidays,
        publicHolidays: customRangeSnap.publicHolidays,
        holidayLeaveDays: customRangeSnap.holidayLeaveDays,
        totalDaysLabel: isBn
          ? `${fmtNum(customRangeSnap.trackedDays)} / ${fmtNum(customRangeSnap.totalDaysInRange)} দিন`
          : `${customRangeSnap.trackedDays} / ${customRangeSnap.totalDaysInRange} days`,
        trackedDays: customRangeSnap.trackedDays,
        denominatorDays: customRangeSnap.totalDaysInRange,
      };
    }

    return {
      label: formatMonthLabel(effectiveMonth, lang),
      hasRealData: activeMonthSnap.hasRealData,
      netEarned: activeMonthSnap.netEarned,
      received: activeMonthSnap.totalReceived,
      due: activeMonthSnap.outstandingBalance,
      overpaid: activeMonthSnap.overpaidAmount,
      basic: activeMonthSnap.basicEarned,
      allowances: activeMonthSnap.allowancesEarned,
      otHours: activeMonthSnap.overtimeHours,
      otEarnings: activeMonthSnap.overtimeEarnings,
      bonuses: activeMonthSnap.bonusesEarned,
      deductions: activeMonthSnap.totalDeductions,
      presentDays: activeMonthSnap.presentDays,
      absentDays: activeMonthSnap.absentDays,
      leaveDays: activeMonthSnap.approvedLeaveDays,
      weeklyHolidays: activeMonthSnap.weeklyHolidays,
      publicHolidays: activeMonthSnap.publicHolidays,
      holidayLeaveDays: activeMonthSnap.holidayLeaveDays,
      totalDaysLabel: isBn
        ? `${fmtNum(activeMonthSnap.trackedDays)} / ${fmtNum(activeMonthSnap.daysInMonth)} দিন`
        : `${activeMonthSnap.trackedDays} / ${activeMonthSnap.daysInMonth} days`,
      trackedDays: activeMonthSnap.trackedDays,
      denominatorDays: activeMonthSnap.daysInMonth,
    };
  }, [periodMode, activeYear, yearSummary, customRangeSnap, activeMonthSnap, effectiveMonth, isBn, lang]);

  const animatedHeroNet = useCountUpCurrency(activeHero.netEarned, activeHero.hasRealData && !isLoading);

  // Earnings breakdown slices whose percentages strictly sum to 100%
  const earningsSlices = useMemo(() => {
    const raw = [
      { key: 'basic', label: isBn ? 'মূল বেতন' : 'Basic', value: activeHero.basic, color: '#064E3B' },
      { key: 'allowances', label: isBn ? 'ভাতা' : 'Allowances', value: activeHero.allowances, color: '#059669' },
      { key: 'ot', label: isBn ? 'ওভারটাইম' : 'Overtime', value: activeHero.otEarnings, color: '#F59E0B' },
      { key: 'bonus', label: isBn ? 'বোনাস ও অন্যান্য' : 'Bonuses', value: activeHero.bonuses, color: '#0EA5E9' },
    ].filter((s) => s.value > 0);
    const pcts = computeExactPercentages(raw.map((s) => s.value));
    return raw.map((s, idx) => ({ ...s, percent: pcts[idx] }));
  }, [activeHero, isBn]);

  // Quick KPI metrics computed from active real data
  const attendanceRate = useMemo(() => {
    const denom = activeHero.presentDays + activeHero.absentDays;
    return denom > 0 ? Math.round((activeHero.presentDays / denom) * 100) : null;
  }, [activeHero.presentDays, activeHero.absentDays]);

  const activePeriodExpensesTotal = useMemo(() => {
    if (periodMode === 'this_year') {
      return expenses
        .filter((e) => (e.month || '').startsWith(`${activeYear}-`))
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    }
    if (periodMode === 'custom_range') {
      return expenses
        .filter((e) => {
          const d = e.date || (e.month ? `${e.month}-01` : '');
          return d >= customStart && d <= customEnd;
        })
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    }
    return homeOverview.kpis.totalExpenses;
  }, [periodMode, activeYear, customStart, customEnd, expenses, homeOverview.kpis.totalExpenses]);

  // Max value for bar chart scaling
  const maxYearBarVal = useMemo(() => {
    const vals = yearSummary.months.filter((m) => m.hasRealData).map((m) => m.netEarned);
    return Math.max(1, ...vals);
  }, [yearSummary.months]);

  const selectedBarSnap: ReportMonthSnapshot | null = useMemo(() => {
    if (!selectedBarMonth) return null;
    return yearSummary.months.find((m) => m.month === selectedBarMonth) || null;
  }, [selectedBarMonth, yearSummary.months]);

  const setStatus = (kind: 'success' | 'error', text: string) => {
    setExportState({ busy: null, status: { kind, text } });
  };

  const handleSelectPeriod = (mode: ReportPeriodMode) => {
    setPeriodMode(mode);
    setSelectedBarMonth(null);
    if (mode === 'this_month') {
      setReportMonth(selectedMonth || currentMonthISO);
    } else if (mode === 'last_month') {
      setReportMonth(stepMonthISO(currentMonthISO, -1));
    } else if (mode === 'this_year') {
      setActiveYear(currentYear);
    }
  };

  // Switch local month cleanly from inside Analytics cards without breaking header sync
  const handleSelectAnalyticsMonth = (monthISO: string) => {
    setReportMonth(monthISO);
    setPeriodMode('this_month');
  };

  // Real CSV Export
  const handleExportCsvReal = () => {
    setExportState({ busy: 'csv', status: null });
    try {
      const monthsForExport =
        periodMode === 'this_year' ? yearSummary.months : [activeMonthSnap];
      const csv = buildRealReportCsv({
        title: activeHero.label,
        lang,
        months: monthsForExport,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const slug = periodMode === 'this_year' ? `${activeYear}` : effectiveMonth;
      triggerBlobDownload(blob, `shromik-sathi-report-${slug}.csv`);
      setStatus(
        'success',
        isBn ? 'CSV ফাইল সফলভাবে তৈরি ও ডাউনলোড হয়েছে।' : 'CSV file downloaded successfully.'
      );
    } catch {
      setStatus(
        'error',
        isBn ? 'CSV ফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন।' : 'Could not generate CSV file. Please try again.'
      );
    }
  };

  // Real PDF Export (single active report)
  const handleExportPdfReal = async () => {
    setExportState({ busy: 'pdf', status: null });
    try {
      const monthsForPdf =
        periodMode === 'this_year'
          ? yearSummary.months
          : periodMode === 'custom_range'
            ? [
                {
                  ...activeMonthSnap,
                  month: customStart.slice(0, 7),
                  hasRealData: customRangeSnap.hasRealData,
                  netEarned: customRangeSnap.netEarned,
                  totalReceived: customRangeSnap.totalReceived,
                  outstandingBalance: customRangeSnap.outstandingBalance,
                  overpaidAmount: customRangeSnap.overpaidAmount,
                  basicEarned: customRangeSnap.basicEarned,
                  allowancesEarned: customRangeSnap.allowancesEarned,
                  overtimeHours: customRangeSnap.overtimeHours,
                  overtimeEarnings: customRangeSnap.overtimeEarnings,
                  bonusesEarned: customRangeSnap.bonusesEarned,
                  totalDeductions: customRangeSnap.totalDeductions,
                  presentDays: customRangeSnap.presentDays,
                  absentDays: customRangeSnap.absentDays,
                  holidayLeaveDays: customRangeSnap.holidayLeaveDays,
                },
              ]
            : [activeMonthSnap];

      const html = buildPayslipBundleHtml({
        months: monthsForPdf,
        lang,
        factoryName: profile.factoryName || undefined,
      });

      await printElementSafely({
        title: `${isBn ? 'রিপোর্ট' : 'Report'} — ${activeHero.label}`,
        fallbackHtml: html,
      });

      setStatus(
        'success',
        isBn ? 'PDF প্রিন্ট ভিউ চালু করা হয়েছে।' : 'PDF print view opened.'
      );
    } catch {
      setStatus(
        'error',
        isBn ? 'PDF তৈরি করা যায়নি। আবার চেষ্টা করুন।' : 'Could not prepare PDF. Please try again.'
      );
    }
  };

  // Real Payslip Bundle PDF
  const handleGenerateBundlePdf = async () => {
    if (bundleSelection.length === 0) {
      setStatus(
        'error',
        isBn ? 'পে-স্লিপ বান্ডেলের জন্য অন্তত একটি মাস নির্বাচন করুন।' : 'Select at least one month for the payslip bundle.'
      );
      return;
    }
    setExportState({ busy: 'bundle', status: null });
    try {
      const selectedMonths = yearSummary.months.filter((m) => bundleSelection.includes(m.month));
      const html = buildPayslipBundleHtml({
        months: selectedMonths,
        lang,
        factoryName: profile.factoryName || undefined,
      });
      await printElementSafely({
        title: isBn ? `পে-স্লিপ বান্ডেল — ${fmtNum(activeYear)}` : `Payslip Bundle — ${activeYear}`,
        fallbackHtml: html,
      });
      setStatus(
        'success',
        isBn
          ? `${fmtNum(selectedMonths.length)} মাসের পে-স্লিপ বান্ডেল প্রস্তুত হয়েছে।`
          : `Payslip bundle for ${selectedMonths.length} month(s) prepared.`
      );
    } catch {
      setStatus(
        'error',
        isBn ? 'পে-স্লিপ বান্ডেল তৈরি করা যায়নি।' : 'Could not generate payslip bundle PDF.'
      );
    }
  };

  // Real Privacy-Safe Year-in-Review PNG Share
  const handleShareYearReview = async () => {
    if (!yearSummary.hasRealData) {
      setStatus(
        'error',
        isBn
          ? 'শেয়ার করার মতো পর্যাপ্ত বাস্তব তথ্য নেই।'
          : 'Not enough recorded data to create a share card.'
      );
      return;
    }
    setExportState({ busy: 'share', status: null });
    try {
      const payload = buildYearReviewShareCanvasPayload(yearSummary, lang);
      const blob = await renderShareCardPngBlob(payload);
      const file = new File([blob], `shromik-sathi-${activeYear}-review.png`, {
        type: 'image/png',
      });

      if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: payload.title,
        });
        setStatus(
          'success',
          isBn ? 'সারাংশ কার্ড শেয়ার করা হয়েছে।' : 'Review card shared.'
        );
      } else {
        triggerBlobDownload(blob, file.name);
        setStatus(
          'success',
          isBn
            ? 'সারাংশ কার্ড ছবি হিসেবে ডাউনলোড হয়েছে।'
            : 'Review card downloaded as PNG image.'
        );
      }
    } catch (err) {
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'AbortError') {
        setExportState({ busy: null, status: null });
        return;
      }
      setStatus(
        'error',
        isBn
          ? 'ছবি শেয়ার বা ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not share or download the image. Please try again.'
      );
    }
  };

  const toggleBundleMonth = (monthISO: string) => {
    setBundleSelection((prev) =>
      prev.includes(monthISO) ? prev.filter((m) => m !== monthISO) : [...prev, monthISO].sort()
    );
  };

  const renderDeltaBadge = (
    delta: { diff: number; direction: 'up' | 'down' | 'flat' },
    formattedDiff: string
  ) => {
    if (delta.direction === 'up') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#065F46] dark:text-emerald-300 border border-[#A7F3D0] dark:border-emerald-800 text-[13px] font-bold">
          <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>+{formattedDiff}</span>
        </span>
      );
    }
    if (delta.direction === 'down') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-50 dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 border border-red-200 dark:border-red-800 text-[13px] font-bold">
          <ArrowDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>-{formattedDiff}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#374151] dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[13px] font-bold">
        <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isBn ? 'অপরিবর্তিত' : 'No change'}</span>
      </span>
    );
  };

  const sectionTabs: Array<{
    id: ReportSectionTab;
    labelBn: string;
    labelEn: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'overview', labelBn: 'সারসংক্ষেপ', labelEn: 'Overview', icon: LayoutGrid },
    { id: 'attendance', labelBn: 'হাজিরা ও ছুটি', labelEn: 'Attendance', icon: CalendarCheck },
    { id: 'cashflow', labelBn: 'ওটি ও আয়-ব্যয়', labelEn: 'OT & Money', icon: TrendingUp },
    { id: 'career', labelBn: 'ঋণ ও কারখানা', labelEn: 'Loans & Factory', icon: Briefcase },
    { id: 'export', labelBn: 'এক্সপোর্ট ও বান্ডেল', labelEn: 'Exports', icon: Download },
  ];

  return (
    <div
      data-testid="reports-view"
      className="w-full space-y-[14px] pb-6 text-[#1F2937] dark:text-slate-100"
    >
      {/* 1. Smart Header & Period Selector Card */}
      <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_rgba(6,78,59,0.05)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[18px] sm:text-[21px] font-extrabold text-[#064E3B] dark:text-white leading-tight truncate">
                {isBn ? 'রিপোর্ট ও বিশ্লেষণ' : 'Reports & Analytics'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'শুধু দেখার জন্য · আপনার বাস্তব সংরক্ষিত তথ্যের ভিত্তিতে'
                  : 'Read-only · Computed strictly from your saved records'}
              </p>
            </div>
          </div>

          {/* Quick Export Actions on Tablet/Desktop */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportState.busy !== null || !activeHero.hasRealData}
              onClick={handleExportPdfReal}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#A7F3D0] dark:border-emerald-800 bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition hover:bg-[#D1FAE5]"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportState.busy === 'pdf' ? '...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              disabled={exportState.busy !== null || !activeHero.hasRealData}
              onClick={handleExportCsvReal}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#A7F3D0] dark:border-emerald-800 bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition hover:bg-[#D1FAE5]"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exportState.busy === 'csv' ? '...' : 'CSV'}</span>
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={isBn ? 'সময়কাল নির্বাচন' : 'Select period'}
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-4 sm:gap-2"
        >
          {(
            [
              { id: 'this_month', bn: 'এই মাস', en: 'This Month' },
              { id: 'last_month', bn: 'গত মাস', en: 'Last Month' },
              { id: 'this_year', bn: 'এই বছর', en: 'This Year' },
              { id: 'custom_range', bn: 'নিজের তারিখ', en: 'Custom Dates' },
            ] as const
          ).map((item) => {
            const active = periodMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`reports-period-${item.id}`}
                onClick={() => handleSelectPeriod(item.id)}
                className={`min-h-[44px] sm:min-h-[46px] px-3 rounded-[14px] text-[13px] sm:text-[14px] font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 flex-1 ${
                  active
                    ? 'bg-[#064E3B] border-[#064E3B] text-white shadow-[0_4px_12px_rgba(6,78,59,0.2)] dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] hover:bg-[#ECFDF5] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                {isBn ? item.bn : item.en}
              </button>
            );
          })}
        </div>

        {/* Active month display synced read-only from global header month (no duplicate stepper) */}
        {(periodMode === 'this_month' || periodMode === 'last_month') && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5]/80 dark:border-slate-700 min-w-0">
            <p
              data-testid="reports-active-month-label"
              className="text-[13px] sm:text-[14px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Calendar className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span>{formatMonthLabel(effectiveMonth, lang)}</span>
            </p>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate text-right min-w-0">
              {isBn
                ? 'মাস বদলাতে উপরের মাস বাটন ব্যবহার করুন'
                : 'Use the month selector above to switch months'}
            </p>
          </div>
        )}

        {periodMode === 'this_year' && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedBarMonth(null);
                setActiveYear((y) => y - 1);
              }}
              aria-label={isBn ? 'আগের বছর' : 'Previous year'}
              className="min-w-[46px] min-h-[46px] rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <p className="text-[16px] font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
              {isBn ? `${fmtNum(activeYear)} সাল` : `${activeYear}`}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedBarMonth(null);
                setActiveYear((y) => y + 1);
              }}
              aria-label={isBn ? 'পরের বছর' : 'Next year'}
              className="min-w-[46px] min-h-[46px] rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {periodMode === 'custom_range' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
            <div className="space-y-1">
              <label className="block text-[13px] font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'শুরুর তারিখ' : 'Start Date'}
              </label>
              <DateInputDMY
                value={customStart}
                lang={lang}
                onChange={setCustomStart}
                className="w-full min-h-[46px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[15px] font-semibold"
              />
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {formatDateWithWeekday(customStart, lang)}
              </p>
            </div>
            <div className="space-y-1">
              <label className="block text-[13px] font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'শেষ তারিখ' : 'End Date'}
              </label>
              <DateInputDMY
                value={customEnd}
                lang={lang}
                onChange={setCustomEnd}
                className="w-full min-h-[46px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[15px] font-semibold"
              />
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {formatDateWithWeekday(customEnd, lang)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Export Status Feedback (always visible immediately after any export/share action) */}
      {exportState.status && (
        <div
          role="status"
          data-testid="reports-export-status"
          className={`rounded-[18px] px-4 py-3 text-[14px] font-semibold flex items-start justify-between gap-2 border ${
            exportState.status.kind === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 border-red-200 text-[#DC2626] dark:bg-red-950/50 dark:border-red-800 dark:text-red-300'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {exportState.status.kind === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{exportState.status.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportState({ busy: null, status: null })}
            aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
            className="w-7 h-7 rounded-lg hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Hero Net Earnings + 3 Smart Quick KPIs */}
      <div className="ss-split-stretch">
        <section
          data-testid="reports-hero-card"
          className="rounded-[24px] p-5 text-white shadow-[0_10px_28px_rgba(6,78,59,0.2)] space-y-3 flex flex-col justify-center"
          style={{
            background: 'linear-gradient(135deg, #064E3B 0%, #047857 58%, #059669 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-emerald-100 text-[13px] sm:text-[14px] font-semibold min-w-0">
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{activeHero.label}</span>
            </span>
            {!isLoading && activeHero.hasRealData && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 text-emerald-50 text-xs font-bold whitespace-nowrap shrink-0">
                {activeHero.totalDaysLabel}
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2 py-2" aria-busy="true">
              <div className="h-9 w-48 rounded-lg bg-white/20 wow-shimmer" />
              <div className="h-5 w-60 rounded-lg bg-white/15 wow-shimmer" />
            </div>
          ) : !activeHero.hasRealData ? (
            <div className="py-1 space-y-1" data-testid="reports-hero-no-data">
              <p className="text-[26px] font-extrabold tracking-tight">
                {isBn ? 'তথ্য নেই' : 'No data'}
              </p>
              <p className="text-[14px] text-emerald-100">
                {isBn
                  ? 'এই সময়কালে কোনো হাজিরা, ওভারটাইম বা বেতন এন্ট্রি সংরক্ষিত নেই।'
                  : 'No attendance, overtime, or salary records are saved for this period.'}
              </p>
            </div>
          ) : (
            <>
              <p
                data-testid="reports-hero-net"
                className="text-[34px] sm:text-[38px] font-extrabold tracking-tight leading-none tabular-nums"
              >
                {formatBDT(animatedHeroNet, lang)}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs min-[380px]:text-[14px] text-emerald-50 tabular-nums pt-1">
                <span className="whitespace-nowrap">
                  {isBn ? 'গৃহীত' : 'Received'}:{' '}
                  <strong data-testid="reports-hero-received" className="text-white">
                    {formatBDT(activeHero.received, lang)}
                  </strong>
                </span>
                {activeHero.overpaid > 0 ? (
                  <span className="text-amber-200 font-bold whitespace-nowrap">
                    {isBn ? 'অতিরিক্ত প্রাপ্ত' : 'Overpaid'}: {formatBDT(activeHero.overpaid, lang)}
                  </span>
                ) : (
                  <span className="whitespace-nowrap">
                    {isBn ? 'বাকি' : 'Due'}:{' '}
                    <strong data-testid="reports-hero-due" className="text-white">
                      {formatBDT(activeHero.due, lang)}
                    </strong>
                  </span>
                )}
              </div>
            </>
          )}
        </section>

        {/* Smart Quick KPI Strip */}
        <div className="grid grid-cols-3 min-[1120px]:grid-cols-1 gap-2 sm:gap-2.5">
          <div className="rounded-[20px] p-2.5 sm:p-3.5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_rgba(6,78,59,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1 sm:gap-2 text-[11px] sm:text-xs font-bold text-[#065F46] dark:text-emerald-300 min-w-0">
              <CalendarCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span className="truncate">{isBn ? 'উপস্থিতি' : 'Attend.'}</span>
            </div>
            <div className="lg:text-right tabular-nums min-w-0">
              <p className="text-[15px] sm:text-[18px] font-extrabold text-[#064E3B] dark:text-white leading-tight whitespace-nowrap truncate">
                {attendanceRate !== null ? `${fmtNum(attendanceRate)}%` : '—'}
              </p>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {isBn
                  ? `${fmtNum(activeHero.presentDays)} উপস্থিত`
                  : `${activeHero.presentDays} present`}
              </p>
            </div>
          </div>

          <div className="rounded-[20px] p-2.5 sm:p-3.5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_rgba(6,78,59,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1 sm:gap-2 text-[11px] sm:text-xs font-bold text-amber-800 dark:text-amber-300 min-w-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span className="truncate">{isBn ? 'ওভারটাইম' : 'Overtime'}</span>
            </div>
            <div className="lg:text-right tabular-nums min-w-0">
              <p className="text-[15px] sm:text-[18px] font-extrabold text-[#064E3B] dark:text-white leading-tight whitespace-nowrap truncate">
                {isBn
                  ? `${fmtNum(activeHero.otHours)} ঘ.`
                  : `${activeHero.otHours}h`}
              </p>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {formatBDT(activeHero.otEarnings, lang)}
              </p>
            </div>
          </div>

          <div className="rounded-[20px] p-2.5 sm:p-3.5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_rgba(6,78,59,0.04)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1 sm:gap-2 text-[11px] sm:text-xs font-bold text-rose-700 dark:text-rose-300 min-w-0">
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500 shrink-0" aria-hidden="true" />
              <span className="truncate">{isBn ? 'মোট খরচ' : 'Expenses'}</span>
            </div>
            <div className="lg:text-right tabular-nums min-w-0">
              <p className="text-[15px] sm:text-[18px] font-extrabold text-[#064E3B] dark:text-white leading-tight whitespace-nowrap truncate">
                {activePeriodExpensesTotal > 0 ? formatBDT(activePeriodExpensesTotal, lang) : '—'}
              </p>
              <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {activePeriodExpensesTotal > 0 && activeHero.netEarned > 0
                  ? `${isBn ? 'আয়ের' : 'of earned'} ${fmtNum(
                      Math.min(999, Math.round((activePeriodExpensesTotal / activeHero.netEarned) * 100))
                    )}%`
                  : isBn
                  ? 'খরচ নেই'
                  : 'None'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Smart Organized Section Tabs */}
      <nav
        aria-label={isBn ? 'রিপোর্ট বিভাগসমূহ' : 'Report sections'}
        className="rounded-[20px] p-1.5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_16px_rgba(6,78,59,0.04)]"
      >
        <div
          role="tablist"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5"
        >
          {sectionTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`reports-tab-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[44px] px-3 sm:px-2.5 rounded-[14px] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#059669] text-white shadow-[0_4px_12px_rgba(5,150,105,0.25)]'
                    : 'text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isBn ? t.labelBn : t.labelEn}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================================================================= */}
      {/* TAB 1: OVERVIEW (সারসংক্ষেপ)                                      */}
      {/* ================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-[14px]">
          {/* Earnings Breakdown Card */}
          {!isLoading && activeHero.hasRealData && (
            <section
              data-testid="reports-breakdown-card"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800 min-w-0">
                <h2 className="text-[15px] sm:text-[16px] font-bold text-[#064E3B] dark:text-white truncate">
                  {isBn ? 'বেতন ও আয়ের বিবরণ' : 'Earnings Breakdown'}
                </h2>
                <span className="text-xs sm:text-[13px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                  {activeHero.totalDaysLabel}
                </span>
              </div>

              {earningsSlices.length > 0 && (
                <div className="space-y-3">
                  <div
                    className="w-full h-4 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800"
                    aria-label={isBn ? 'আয়ের অংশ' : 'Earnings distribution'}
                  >
                    {earningsSlices.map((s) => (
                      <div
                        key={s.key}
                        style={{ width: `${s.percent}%`, backgroundColor: s.color }}
                        className="h-full transition-all duration-500"
                      />
                    ))}
                  </div>
                  <div className="ss-kpi-grid-4">
                    {earningsSlices.map((s) => (
                      <div
                        key={s.key}
                        className="rounded-[16px] p-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-1"
                      >
                        <p className="text-[13px] font-medium text-[#374151] dark:text-slate-300 flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate">{s.label}</span>
                        </p>
                        <p className="text-[16px] font-extrabold text-[#1F2937] dark:text-white tabular-nums">
                          {formatBDT(s.value, lang)}
                        </p>
                        <p className="text-[13px] font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                          {fmtNum(s.percent)}%
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeHero.deductions > 0 && (
                <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-[16px] bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-[14px]">
                  <span className="font-semibold text-[#374151] dark:text-slate-200">
                    {isBn ? 'মোট কর্তন' : 'Total Deductions'}
                  </span>
                  <span className="font-bold text-[#DC2626] dark:text-red-300 tabular-nums">
                    -{formatBDT(activeHero.deductions, lang)}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Monthly Bars Chart (Year View) */}
          {periodMode === 'this_year' && !isLoading && (
            <section
              data-testid="reports-year-bars-card"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white">
                  {isBn
                    ? `${fmtNum(activeYear)} সালের মাসভিত্তিক আয়`
                    : `${activeYear} Monthly Earnings`}
                </h2>
                {yearSummary.hasRealData && (
                  <span className="text-[13px] text-slate-500 dark:text-slate-400">
                    {isBn ? 'বার ট্যাপ করে বিবরণ দেখুন' : 'Tap bar for details'}
                  </span>
                )}
              </div>

              {!yearSummary.hasRealData ? (
                <div
                  data-testid="reports-year-bars-empty"
                  className="rounded-[18px] p-6 bg-[#FFFBF2] dark:bg-slate-800/70 border border-dashed border-[#A7F3D0] dark:border-slate-700 text-center space-y-1.5"
                >
                  <p className="text-base font-bold text-[#1F2937] dark:text-white">
                    {isBn ? 'তথ্য নেই' : 'No data'}
                  </p>
                  <p className="text-sm text-[#374151] dark:text-slate-300">
                    {isBn
                      ? `${fmtNum(activeYear)} সালে এখনো কোনো সংরক্ষিত আয়ের তথ্য নেই।`
                      : `No recorded earnings yet for ${activeYear}.`}
                  </p>
                </div>
              ) : (
                <div className="ss-table-scroll pb-2 -mx-1 px-1">
                  <div className="grid grid-cols-12 gap-2 min-w-[600px] lg:min-w-0 items-end pt-4">
                    {yearSummary.months.map((m) => {
                      const isSelected = selectedBarMonth === m.month;
                      const isBestMonth = yearSummary.bestMonth?.month === m.month;
                      const heightPct = m.hasRealData
                        ? Math.max(10, Math.round((m.netEarned / maxYearBarVal) * 100))
                        : 0;
                      return (
                        <div key={m.month} className="flex flex-col items-center gap-1.5">
                          {m.hasRealData ? (
                            <button
                              type="button"
                              data-testid={`reports-bar-${m.month}`}
                              onClick={() =>
                                setSelectedBarMonth((prev) => (prev === m.month ? null : m.month))
                              }
                              aria-label={`${formatMonthLabel(m.month, lang)}: ${formatBDT(m.netEarned, lang)}${
                                isBestMonth ? (isBn ? ' (সেরা মাস)' : ' (Best Month)') : ''
                              }`}
                              className="w-full h-[148px] flex flex-col justify-end items-center group cursor-pointer focus:outline-none relative"
                            >
                              {isBestMonth && (
                                <span
                                  data-testid="reports-best-month-bar-badge"
                                  className="mb-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-[#B45309] dark:text-amber-300"
                                >
                                  <Award className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
                                  {isBn ? 'সেরা' : 'Best'}
                                </span>
                              )}
                              <div
                                className={`w-full max-w-[38px] rounded-t-[10px] transition-all duration-500 ${
                                  isSelected
                                    ? 'bg-[#F59E0B]'
                                    : isBestMonth
                                      ? 'bg-[#047857] ring-2 ring-[#F59E0B]/70 dark:bg-emerald-400'
                                      : 'bg-[#059669] group-hover:bg-[#064E3B] dark:bg-emerald-500'
                                }`}
                                style={{
                                  height: chartMounted ? `${heightPct}%` : '4%',
                                }}
                              />
                            </button>
                          ) : (
                            <div
                              data-testid={`reports-bar-empty-${m.month}`}
                              className="w-full h-[148px] flex flex-col justify-end items-center"
                            >
                              <div className="w-full max-w-[38px] h-[54px] rounded-[10px] border border-dashed border-slate-300 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800/50 flex items-center justify-center p-1">
                                <span className="text-[11px] leading-tight text-center text-[#374151] dark:text-slate-400">
                                  {isBn ? 'তথ্য নেই' : 'No data'}
                                </span>
                              </div>
                            </div>
                          )}

                          <span
                            className={`text-[13px] font-semibold ${
                              isSelected
                                ? 'text-[#B45309] dark:text-amber-300'
                                : 'text-[#374151] dark:text-slate-300'
                            }`}
                          >
                            {getShortMonthLabel(m.month, lang)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedBarSnap && selectedBarSnap.hasRealData && (
                <div
                  data-testid="reports-bar-detail"
                  className="rounded-[18px] p-4 bg-[#FFFBF2] dark:bg-slate-800/80 border border-[#A7F3D0] dark:border-emerald-800 space-y-2 wow-fade-rise"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-[#064E3B] dark:text-emerald-300">
                      {formatMonthLabel(selectedBarSnap.month, lang)}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedBarMonth(null)}
                      aria-label={isBn ? 'বিবরণ বন্ধ করুন' : 'Close detail'}
                      className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[14px] tabular-nums">
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'নিট আয়' : 'Net Earned'}</p>
                      <p className="font-bold text-[#064E3B] dark:text-emerald-300">
                        {formatBDT(selectedBarSnap.netEarned, lang)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'গৃহীত' : 'Received'}</p>
                      <p className="font-bold">{formatBDT(selectedBarSnap.totalReceived, lang)}</p>
                    </div>
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'বাকি' : 'Due'}</p>
                      <p className="font-bold">{formatBDT(selectedBarSnap.outstandingBalance, lang)}</p>
                    </div>
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'উপস্থিত' : 'Present'}</p>
                      <p className="font-bold">
                        {isBn
                          ? `${fmtNum(selectedBarSnap.presentDays)} দিন`
                          : `${selectedBarSnap.presentDays} d`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'ওভারটাইম' : 'Overtime'}</p>
                      <p className="font-bold">
                        {isBn
                          ? `${fmtNum(selectedBarSnap.overtimeHours)} ঘণ্টা`
                          : `${selectedBarSnap.overtimeHours} hrs`}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#374151] dark:text-slate-400">{isBn ? 'কর্তন' : 'Deductions'}</p>
                      <p className="font-bold text-[#DC2626] dark:text-red-300">
                        {formatBDT(selectedBarSnap.totalDeductions, lang)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Smart Month Comparison + Year-in-Review Share Card */}
          {!isLoading && (
            <div
              className={
                periodMode === 'this_month' || periodMode === 'last_month'
                  ? 'grid grid-cols-1 lg:grid-cols-2 gap-[14px] items-stretch'
                  : ''
              }
            >
              {(periodMode === 'this_month' || periodMode === 'last_month') && (
                <section
                  data-testid="reports-comparison-card"
                  className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3"
                >
                  <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                    <span>
                      {isBn
                        ? `আগের মাসের সাথে তুলনা (${formatMonthLabel(comparison.previousMonth, 'bn')})`
                        : `Comparison vs ${formatMonthLabel(comparison.previousMonth, 'en')}`}
                    </span>
                  </h2>

                  {!comparison.hasPreviousData || !comparison.hasCurrentData || !comparison.netEarned ? (
                    <div data-testid="reports-comparison-empty" className="space-y-3 py-1">
                      <p className="text-[14px] text-[#374151] dark:text-slate-300">
                        {isBn
                          ? 'তুলনা করার জন্য আগের মাসের বাস্তব তথ্য নেই।'
                          : 'No real data from the previous month to compare yet.'}
                      </p>
                      {onOpenAttendance && (
                        <button
                          type="button"
                          data-testid="reports-add-prev-month-btn"
                          onClick={() => onOpenAttendance(`${comparison.previousMonth}-01`)}
                          className="min-h-[44px] px-4 rounded-[14px] bg-[#ECFDF5] hover:bg-[#D1FAE5] dark:bg-emerald-950/60 border border-[#059669] text-[#064E3B] dark:text-emerald-200 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <span>
                            {isBn ? 'আগের মাসের ডেটা যোগ করুন' : 'Add previous month data'}
                          </span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#ECFDF5] dark:divide-slate-800">
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[14px] font-semibold text-[#1F2937] dark:text-white">
                            {isBn ? 'নিট আয়' : 'Net Earned'}
                          </p>
                          <p className="text-[13px] text-[#374151] dark:text-slate-300 tabular-nums">
                            {formatBDT(comparison.netEarned.previous, lang)} →{' '}
                            {formatBDT(comparison.netEarned.current, lang)}
                          </p>
                        </div>
                        {renderDeltaBadge(
                          comparison.netEarned,
                          formatBDT(Math.abs(comparison.netEarned.diff), lang)
                        )}
                      </div>

                      {comparison.overtimeHours && (
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[14px] font-semibold text-[#1F2937] dark:text-white">
                              {isBn ? 'ওভারটাইম' : 'Overtime'}
                            </p>
                            <p className="text-[13px] text-[#374151] dark:text-slate-300 tabular-nums">
                              {fmtNum(comparison.overtimeHours.previous)} →{' '}
                              {fmtNum(comparison.overtimeHours.current)} {isBn ? 'ঘণ্টা' : 'hrs'}
                            </p>
                          </div>
                          {renderDeltaBadge(
                            comparison.overtimeHours,
                            isBn
                              ? `${fmtNum(Math.abs(comparison.overtimeHours.diff))} ঘণ্টা`
                              : `${Math.abs(comparison.overtimeHours.diff)} hrs`
                          )}
                        </div>
                      )}

                      {comparison.presentDays && (
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-[14px] font-semibold text-[#1F2937] dark:text-white">
                              {isBn ? 'উপস্থিত দিন' : 'Present Days'}
                            </p>
                            <p className="text-[13px] text-[#374151] dark:text-slate-300 tabular-nums">
                              {fmtNum(comparison.presentDays.previous)} →{' '}
                              {fmtNum(comparison.presentDays.current)} {isBn ? 'দিন' : 'd'}
                            </p>
                          </div>
                          {renderDeltaBadge(
                            comparison.presentDays,
                            isBn
                              ? `${fmtNum(Math.abs(comparison.presentDays.diff))} দিন`
                              : `${Math.abs(comparison.presentDays.diff)} d`
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Year-in-Review + Best Performance Month Card */}
              <section
                data-testid="reports-year-review-section"
                className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#F59E0B]" aria-hidden="true" />
                    <span>
                      {isBn
                        ? `${fmtNum(activeYear)} সালের সারাংশ কার্ড`
                        : `${activeYear} Year-in-Review Card`}
                    </span>
                  </h2>
                  {bestPerformanceMonth && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      <Award className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isBn ? 'সেরা: ' : 'Best: '}
                        {formatMonthLabel(bestPerformanceMonth.monthISO, lang)}
                      </span>
                    </span>
                  )}
                </div>

                {!yearSummary.hasRealData ? (
                  <p
                    data-testid="reports-year-review-empty"
                    className="text-[14px] text-[#374151] dark:text-slate-300"
                  >
                    {isBn
                      ? 'বছর-পর্যালোচনা কার্ড তৈরি করতে পর্যাপ্ত বাস্তব তথ্য নেই।'
                      : 'Not enough real data yet to generate a year-in-review card.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div
                      data-testid="reports-year-review-card"
                      className="rounded-[20px] p-4 bg-[#FFFBF2] dark:bg-slate-800/80 border border-[#A7F3D0] dark:border-emerald-800 grid grid-cols-2 sm:grid-cols-4 gap-3"
                    >
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-300">
                          {isBn ? 'মোট আয়' : 'Total Earned'}
                        </p>
                        <p className="text-[15px] font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
                          {formatBDT(yearSummary.totalEarned, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-300">
                          {isBn ? 'মোট ওটি' : 'Total OT'}
                        </p>
                        <p className="text-[15px] font-extrabold text-[#1F2937] dark:text-white tabular-nums">
                          {isBn
                            ? `${fmtNum(yearSummary.overtimeHours)} ঘণ্টা`
                            : `${yearSummary.overtimeHours} hrs`}
                        </p>
                      </div>
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-300">
                          {isBn ? 'মোট উপস্থিত' : 'Present Days'}
                        </p>
                        <p className="text-[15px] font-extrabold text-[#1F2937] dark:text-white tabular-nums">
                          {isBn ? `${fmtNum(yearSummary.presentDays)} দিন` : `${yearSummary.presentDays} d`}
                        </p>
                      </div>
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-300 flex items-center gap-1">
                          <Award className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                          <span>{isBn ? 'সেরা মাস' : 'Best Month'}</span>
                        </p>
                        {yearSummary.bestMonth ? (
                          <div>
                            <p
                              data-testid="reports-best-month-label"
                              className="text-[14px] font-extrabold text-[#064E3B] dark:text-emerald-300"
                            >
                              {formatMonthLabel(yearSummary.bestMonth.month, lang)}
                            </p>
                            <p className="text-[12px] font-semibold text-[#374151] dark:text-slate-300 tabular-nums">
                              {formatBDT(yearSummary.bestMonth.netEarned, lang)}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[13px] text-[#374151] dark:text-slate-400">
                            {isBn ? 'অন্তত ২টি পূর্ণ মাস দরকার' : 'Needs 2+ full months'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={exportState.busy !== null}
                        onClick={handleShareYearReview}
                        className="w-full sm:w-auto min-h-[46px] px-5 rounded-[14px] bg-[#064E3B] hover:bg-[#047857] disabled:opacity-60 text-white font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {exportState.busy === 'share'
                            ? isBn
                              ? 'ছবি তৈরি হচ্ছে...'
                              : 'Preparing image...'
                            : isBn
                              ? 'ছবি হিসেবে শেয়ার করুন'
                              : 'Share as Image'}
                        </span>
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isBn
                          ? 'কোনো ইমেইল, ফোন নম্বর বা আইডি যুক্ত হয় না।'
                          : 'No email, phone, or private ID is included.'}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Restored: Salary Increment / Promotion History (real increment docs only) */}
          <SalaryIncrementHistoryCard increments={increments} lang={lang} />

          {/* Restored: Recent Activity Pie Breakdown */}
          {!isLoading && (
            <RecentActivityPieChartCard
              selectedMonth={effectiveMonth}
              lang={lang}
              analytics={recentActivityAnalytics}
              onSelectMonth={handleSelectAnalyticsMonth}
              dataTestId="reports-recent-activity-pie-card"
            />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ATTENDANCE & LEAVE (হাজিরা ও ছুটি)                         */}
      {/* ================================================================= */}
      {activeTab === 'attendance' && (
        <div className="space-y-[14px]">
          {periodMode === 'this_month' || periodMode === 'last_month' ? (
            <AttendanceReportSection
              report={dailyAttendanceReport}
              lang={lang}
              isLoading={isLoading}
              factoryName={profile.factoryName || undefined}
              workerName={profile.fullName || undefined}
              onOpenAttendance={() => onOpenAttendance?.(`${effectiveMonth}-01`)}
              leaveReportSlot={
                <section
                  data-testid="reports-leave-card"
                  className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4 h-full"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
                    <h2 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
                      <span>{isBn ? 'ছুটির রিপোর্ট' : 'Leave Report'}</span>
                    </h2>
                    <span className="text-[14px] font-medium text-[#374151] dark:text-slate-300">
                      {formatMonthLabel(effectiveMonth, lang)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-[16px] p-3 bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-900 space-y-0.5">
                      <p className="text-[13px] font-medium text-[#374151] dark:text-slate-200">
                        {isBn ? 'অনুমোদিত ছুটি' : 'Approved Leave'}
                      </p>
                      <p className="text-[19px] font-bold text-[#B45309] dark:text-amber-300 tabular-nums">
                        {isBn
                          ? `${fmtNum(leaveReport.monthlySummary.approvedLeaveDays)} দিন`
                          : `${leaveReport.monthlySummary.approvedLeaveDays} d`}
                      </p>
                    </div>
                    <div className="rounded-[16px] p-3 bg-[#EEF2FF] dark:bg-indigo-950/40 border border-[#C7D2FE] dark:border-indigo-900 space-y-0.5">
                      <p className="text-[13px] font-medium text-[#374151] dark:text-slate-200">
                        {isBn ? 'সরকারি ছুটি' : 'Public Holiday'}
                      </p>
                      <p className="text-[19px] font-bold text-[#3730A3] dark:text-indigo-300 tabular-nums">
                        {isBn
                          ? `${fmtNum(leaveReport.monthlySummary.publicHolidays)} দিন`
                          : `${leaveReport.monthlySummary.publicHolidays} d`}
                      </p>
                    </div>
                  </div>

                  {/* Annual Statutory Balance (Bangladesh Labour Act baseline: Casual 10, Sick 14, Earned 1/18d) */}
                  <div className="rounded-[16px] p-3.5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2 text-[14px]">
                    <p className="font-bold text-[#064E3B] dark:text-emerald-300">
                      {isBn
                        ? `বার্ষিক ছুটির হিসাব (${fmtNum(leaveReport.year)})`
                        : `Annual Leave Balance (${leaveReport.year})`}
                    </p>
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      <div>
                        <p className="text-xs text-[#374151] dark:text-slate-400">
                          {isBn ? 'নৈমিত্তিক' : 'Casual'}
                        </p>
                        <p className="font-bold text-[#1F2937] dark:text-white">
                          {fmtNum(leaveReport.annualSummary.casualRemaining)}/{fmtNum(leaveReport.annualSummary.casualEntitled)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#374151] dark:text-slate-400">
                          {isBn ? 'অসুস্থতা' : 'Sick'}
                        </p>
                        <p className="font-bold text-[#1F2937] dark:text-white">
                          {fmtNum(leaveReport.annualSummary.sickRemaining)}/{fmtNum(leaveReport.annualSummary.sickEntitled)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#374151] dark:text-slate-400">
                          {isBn ? 'অর্জিত (আনু.)' : 'Earned (est.)'}
                        </p>
                        <p className="font-bold text-[#1F2937] dark:text-white">
                          {fmtNum(leaveReport.annualSummary.earnedRemaining)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {leaveReport.rows.length === 0 ? (
                    <p
                      data-testid="reports-leave-empty"
                      className="text-sm text-[#374151] dark:text-slate-300 py-2"
                    >
                      {isBn
                        ? 'এই মাসে কোনো ছুটি বা অনুপস্থিতির তথ্য নেই।'
                        : 'No leave or absence records for this month.'}
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-[#ECFDF5] dark:divide-slate-800 pr-1">
                      {leaveReport.rows.slice(0, 12).map((row) => (
                        <div
                          key={`${row.date}-${row.status}`}
                          className="py-2 flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="font-semibold text-[#1F2937] dark:text-slate-100 tabular-nums">
                            {row.dateLabel}
                          </span>
                          <span className="text-[#374151] dark:text-slate-300 whitespace-nowrap">
                            {isBn ? row.categoryLabelBn || row.typeLabelBn : row.categoryLabelEn || row.typeLabelEn}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              }
            />
          ) : (
            <YearOrRangeAttendanceSummaryCard
              title={
                periodMode === 'this_year'
                  ? isBn
                    ? `${fmtNum(activeYear)} সালের হাজিরা সারাংশ`
                    : `${activeYear} Attendance Summary`
                  : isBn
                  ? 'নির্বাচিত সময়ের হাজিরা সারাংশ'
                  : 'Selected Range Attendance Summary'
              }
              presentDays={activeHero.presentDays}
              absentDays={activeHero.absentDays}
              leaveDays={activeHero.leaveDays}
              weeklyHolidays={activeHero.weeklyHolidays}
              publicHolidays={activeHero.publicHolidays}
              otHours={activeHero.otHours}
              hasRealData={activeHero.hasRealData}
              lang={lang}
            />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: OT & CASHFLOW (ওটি ও আয়-ব্যয়)                              */}
      {/* ================================================================= */}
      {activeTab === 'cashflow' && (
        <div className="space-y-[14px]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-[14px] items-stretch">
            <OvertimeAnalyticsPieCard
              selectedMonth={effectiveMonth}
              lang={lang}
              analytics={overtimePieAnalytics}
              onSelectMonth={handleSelectAnalyticsMonth}
              dataTestId="reports-overtime-pie-card"
            />
            <ExpenseCashflowAnalyticsCard
              selectedMonth={effectiveMonth}
              lang={lang}
              expenseCategorySlices={homeOverview.expenseCategorySlices}
              salaryCollectionPct={homeOverview.kpis.salaryCollectionPct}
              savingsProgressPct={homeOverview.kpis.savingsProgressPct}
              latestPopulatedExpenseMonth={homeOverview.latestPopulatedExpenseMonth}
              onSelectMonth={handleSelectAnalyticsMonth}
              dataTestId="reports-expense-cashflow-card"
            />
          </div>

          <ExpenseRentTrendChartCard
            lang={lang}
            rentTrend={expenseRentTrend}
            dataTestId="reports-expense-rent-trend-card"
          />

          {(periodMode === 'this_month' || periodMode === 'last_month') && (
            <SmartMonthlySalarySummaryCard report={monthlySalaryReport} lang={lang} />
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: LOANS & FACTORY (ঋণ ও কারখানা)                             */}
      {/* ================================================================= */}
      {activeTab === 'career' && (
        <div className="space-y-[14px]">
          <FactoryComparisonChartsCard
            lang={lang}
            analytics={factoryComparisonAnalytics}
            anonymousComparison={anonymousComparisonData}
            dataTestId="reports-factory-comparison-card"
          />
          <LoanPortfolioChartsCard
            lang={lang}
            portfolio={loanPortfolioAnalytics}
            dataTestId="reports-loan-portfolio-card"
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: EXPORTS, BUNDLE & PAYMENTS (এক্সপোর্ট ও বান্ডেল)            */}
      {/* ================================================================= */}
      {activeTab === 'export' && (
        <div className="space-y-[14px]">
          {/* Export & Share Hub */}
          <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3">
            <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white">
              {isBn ? 'এক্সপোর্ট ও শেয়ার' : 'Export & Share'}
            </h2>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                data-testid="reports-print-pdf-btn"
                disabled={exportState.busy !== null || !activeHero.hasRealData}
                onClick={handleExportPdfReal}
                className="min-h-[48px] px-3 rounded-[16px] border border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 font-bold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exportState.busy === 'pdf' ? '...' : 'PDF'}</span>
              </button>

              <button
                type="button"
                data-testid="reports-export-csv-btn"
                disabled={exportState.busy !== null || !activeHero.hasRealData}
                onClick={handleExportCsvReal}
                className="min-h-[48px] px-3 rounded-[16px] border border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 font-bold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exportState.busy === 'csv' ? '...' : 'CSV'}</span>
              </button>

              <button
                type="button"
                data-testid="reports-share-btn"
                disabled={exportState.busy !== null || !yearSummary.hasRealData}
                onClick={handleShareYearReview}
                className="min-h-[48px] px-3 rounded-[16px] bg-[#064E3B] hover:bg-[#047857] text-white font-bold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{exportState.busy === 'share' ? '...' : isBn ? 'শেয়ার' : 'Share'}</span>
              </button>
            </div>

            {!activeHero.hasRealData && (
              <p
                data-testid="reports-export-disabled-note"
                className="text-sm text-[#374151] dark:text-slate-300 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 rounded-[14px] px-3.5 py-2.5"
              >
                {isBn
                  ? 'এই সময়কালে কোনো সংরক্ষিত তথ্য না থাকায় PDF, CSV ও শেয়ার বন্ধ রাখা হয়েছে।'
                  : 'PDF, CSV, and Share are disabled because there are no saved records for this period.'}
              </p>
            )}
          </section>

          {/* Payslip Bundle Generator */}
          {!isLoading && (
            <section
              data-testid="reports-bundle-section"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                  <span>
                    {isBn
                      ? `পে-স্লিপ বান্ডেল (${fmtNum(activeYear)})`
                      : `Payslip Bundle (${activeYear})`}
                  </span>
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setBundleSelection(
                        yearSummary.months.filter((m) => m.hasRealData).map((m) => m.month)
                      )
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 text-[13px] font-bold text-[#064E3B] dark:text-emerald-300 cursor-pointer"
                  >
                    {isBn ? 'তথ্যযুক্ত মাস' : 'Recorded'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBundleSelection([])}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-[13px] font-bold text-[#374151] dark:text-slate-300 cursor-pointer"
                  >
                    {isBn ? 'মুছুন' : 'Clear'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {yearSummary.months.map((m) => {
                  const checked = bundleSelection.includes(m.month);
                  return (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() => toggleBundleMonth(m.month)}
                      aria-pressed={checked}
                      className={`min-h-[48px] px-2 py-1.5 rounded-[14px] border text-[14px] font-semibold flex flex-col items-center justify-center leading-tight transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#064E3B] border-[#064E3B] text-white dark:bg-emerald-600 dark:border-emerald-600'
                          : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span>{getShortMonthLabel(m.month, lang)}</span>
                      {!m.hasRealData && (
                        <span
                          className={`text-[11px] font-normal ${
                            checked ? 'text-emerald-100' : 'text-[#374151] dark:text-slate-400'
                          }`}
                        >
                          {isBn ? 'তথ্য নেই' : 'No data'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={exportState.busy !== null || bundleSelection.length === 0}
                onClick={handleGenerateBundlePdf}
                className="w-full sm:w-auto min-h-[48px] px-5 rounded-[16px] bg-[#064E3B] hover:bg-[#047857] disabled:opacity-60 text-white font-bold text-[14px] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>
                  {exportState.busy === 'bundle'
                    ? isBn
                      ? 'বান্ডেল তৈরি হচ্ছে...'
                      : 'Building bundle...'
                    : isBn
                      ? `${fmtNum(bundleSelection.length)} মাসের PDF বান্ডেল তৈরি করুন`
                      : `Generate PDF Bundle (${bundleSelection.length})`}
                </span>
              </button>
            </section>
          )}

          {/* Recorded Payments Ledger for Active Period */}
          <PeriodPaymentsLedgerCard
            payments={activePeriodPayments}
            periodLabel={activeHero.label}
            lang={lang}
          />
        </div>
      )}
    </div>
  );
};
