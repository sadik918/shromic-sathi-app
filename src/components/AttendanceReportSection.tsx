import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import type { Language } from '../types';
import { formatBDT, toBengaliDigits } from '../utils/calculations';
import { formatMonthLabel } from '../utils/i18n';
import { printElementSafely } from '../utils/printHelper';
import {
  type DailyAttendanceReportRow,
  type DailyAttendanceReportStatus,
  type MonthlyDailyAttendanceReport,
  buildAttendanceReportCsv,
  buildAttendanceReportPrintHtml,
} from '../utils/reportsV2';

type RowFilterId =
  | 'all'
  | 'present'
  | 'late'
  | 'absent'
  | 'leave'
  | 'public_holiday'
  | 'weekly_holiday';

interface AttendanceReportSectionProps {
  report: MonthlyDailyAttendanceReport;
  lang: Language;
  isLoading: boolean;
  factoryName?: string;
  workerName?: string;
  onOpenAttendance?: () => void;
  leaveReportSlot?: React.ReactNode;
}

function triggerCsvDownload(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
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

function getStatusVisual(status: DailyAttendanceReportStatus): {
  badgeClass: string;
  rowAccentClass: string;
} {
  switch (status) {
    case 'present':
      return {
        badgeClass:
          'bg-[#ECFDF5] text-[#064E3B] border-[#A7F3D0] dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
        rowAccentClass: 'bg-white dark:bg-slate-900',
      };
    case 'late':
      return {
        badgeClass:
          'bg-[#ECFDF5] text-[#047857] border-[#6EE7B7] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        rowAccentClass: 'bg-white dark:bg-slate-900',
      };
    case 'absent':
      return {
        badgeClass:
          'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] dark:bg-red-950/60 dark:text-red-300 dark:border-red-900',
        rowAccentClass: 'bg-[#FEF2F2]/35 dark:bg-red-950/15',
      };
    case 'approved_leave':
      return {
        badgeClass:
          'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-900',
        rowAccentClass: 'bg-[#FFFBEB]/40 dark:bg-amber-950/15',
      };
    case 'weekly_holiday':
    case 'default_weekly_holiday':
      return {
        badgeClass:
          'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
        rowAccentClass: 'bg-[#F8FAFC] dark:bg-slate-800/40',
      };
    case 'public_holiday':
      return {
        badgeClass:
          'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-900',
        rowAccentClass: 'bg-[#EEF2FF]/35 dark:bg-indigo-950/15',
      };
    case 'no_data':
    default:
      return {
        badgeClass:
          'bg-[#FFFBF2] text-[#374151] border-[#D1FAE5] dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700',
        rowAccentClass: 'bg-[#FFFBF2]/45 dark:bg-slate-900/70',
      };
  }
}

export const AttendanceReportSection: React.FC<AttendanceReportSectionProps> = ({
  report,
  lang,
  isLoading,
  factoryName,
  workerName,
  onOpenAttendance,
  leaveReportSlot,
}) => {
  const isBn = lang === 'bn';
  const fmt = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));
  const [filter, setFilter] = useState<RowFilterId>('all');
  const [showAllMonthDays, setShowAllMonthDays] = useState<boolean>(true);
  const [exportFeedback, setExportFeedback] = useState<null | {
    busy: null | 'csv' | 'print';
    status: null | { kind: 'success' | 'error'; text: string };
  }>(null);

  const monthLabel = formatMonthLabel(report.month, lang);

  const visibleBaseRows: DailyAttendanceReportRow[] = useMemo(() => {
    if (showAllMonthDays) return report.rows;
    return report.rows.filter(
      (r) => r.status !== 'no_data' && !r.isDefaultWeeklyHoliday
    );
  }, [report.rows, showAllMonthDays]);

  const filteredRows: DailyAttendanceReportRow[] = useMemo(() => {
    if (filter === 'all') return visibleBaseRows;
    if (filter === 'present') {
      return visibleBaseRows.filter((r) => r.status === 'present');
    }
    if (filter === 'late') {
      return visibleBaseRows.filter((r) => r.status === 'late');
    }
    if (filter === 'absent') {
      return visibleBaseRows.filter((r) => r.status === 'absent');
    }
    if (filter === 'leave') {
      return visibleBaseRows.filter((r) => r.status === 'approved_leave');
    }
    if (filter === 'public_holiday') {
      return visibleBaseRows.filter((r) => r.status === 'public_holiday');
    }
    return visibleBaseRows.filter(
      (r) => r.status === 'weekly_holiday' || r.status === 'default_weekly_holiday'
    );
  }, [visibleBaseRows, filter]);

  const pctSegments = useMemo(
    () => [
      {
        key: 'present',
        label: isBn ? 'উপস্থিত' : 'Present',
        pct: report.percentages.present,
        color: '#059669',
      },
      {
        key: 'absent',
        label: isBn ? 'অনুপস্থিত' : 'Absent',
        pct: report.percentages.absent,
        color: '#DC2626',
      },
      {
        key: 'leave',
        label: isBn ? 'ছুটি' : 'Leave',
        pct: report.percentages.leave,
        color: '#D97706',
      },
      {
        key: 'weekly',
        label: isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Off',
        pct: report.percentages.weeklyHoliday,
        color: '#475569',
      },
      {
        key: 'public',
        label: isBn ? 'সরকারি ছুটি' : 'Public Holiday',
        pct: report.percentages.publicHoliday,
        color: '#4F46E5',
      },
      {
        key: 'noData',
        label: isBn ? 'তথ্য নেই' : 'No data',
        pct: report.percentages.noData,
        color: '#CBD5E1',
      },
    ],
    [report.percentages, isBn]
  );

  // SVG Donut ring geometry (r = 38, circumference = 2 * PI * 38)
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const ringSegments = useMemo(() => {
    let offset = 0;
    return pctSegments
      .filter((s) => s.pct > 0)
      .map((s) => {
        const dash = (s.pct / 100) * circumference;
        const currentOffset = offset;
        offset += dash;
        return {
          ...s,
          dashArray: `${dash} ${circumference}`,
          dashOffset: -currentOffset,
        };
      });
  }, [pctSegments, circumference]);

  const handleExportCsv = () => {
    if (!report.hasAnySavedData) {
      setExportFeedback({
        busy: null,
        status: {
          kind: 'error',
          text: isBn
            ? 'এই মাসে সংরক্ষিত কোনো হাজিরা নেই — CSV তৈরি করা যায়নি।'
            : 'No saved attendance entries for this month — CSV export skipped.',
        },
      });
      return;
    }
    setExportFeedback({ busy: 'csv', status: null });
    try {
      const csv = buildAttendanceReportCsv(report, lang);
      triggerCsvDownload(csv, `shromik-sathi-attendance-${report.month}.csv`);
      setExportFeedback({
        busy: null,
        status: {
          kind: 'success',
          text: isBn
            ? `${monthLabel} মাসের হাজিরা CSV ডাউনলোড হয়েছে।`
            : `Attendance CSV for ${monthLabel} downloaded.`,
        },
      });
    } catch {
      setExportFeedback({
        busy: null,
        status: {
          kind: 'error',
          text: isBn
            ? 'হাজিরা CSV তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not generate attendance CSV. Please try again.',
        },
      });
    }
  };

  const handlePrint = async () => {
    if (!report.hasAnySavedData) {
      setExportFeedback({
        busy: null,
        status: {
          kind: 'error',
          text: isBn
            ? 'এই মাসে সংরক্ষিত কোনো হাজিরা নেই — প্রিন্ট করা হয়নি।'
            : 'No saved attendance entries for this month — print skipped.',
        },
      });
      return;
    }
    setExportFeedback({ busy: 'print', status: null });
    try {
      const html = buildAttendanceReportPrintHtml({
        report,
        lang,
        factoryName,
        workerName,
      });
      await printElementSafely({
        title: isBn
          ? `হাজিরা রিপোর্ট — ${monthLabel}`
          : `Attendance Report — ${monthLabel}`,
        fallbackHtml: html,
      });
      setExportFeedback({
        busy: null,
        status: {
          kind: 'success',
          text: isBn
            ? 'হাজিরা রিপোর্ট প্রিন্ট ভিউ চালু হয়েছে।'
            : 'Attendance report print view opened.',
        },
      });
    } catch {
      setExportFeedback({
        busy: null,
        status: {
          kind: 'error',
          text: isBn
            ? 'প্রিন্ট ভিউ চালু করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not open print preview. Please try again.',
        },
      });
    }
  };

  const renderBonusStatusLine = () => {
    const b = report.bonusState;
    if (!b.isEnabled) {
      return (
        <div
          data-testid="attendance-report-bonus-line"
          className="rounded-[16px] px-4 py-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 text-[14px] text-[#374151] dark:text-slate-300 flex items-center gap-2"
        >
          <Award className="w-4 h-4 text-[#475569] dark:text-slate-400 shrink-0" aria-hidden="true" />
          <span>
            {isBn
              ? 'হাজিরা বোনাস: প্রোফাইলে চালু করা নেই'
              : 'Attendance bonus: Not enabled in profile'}
          </span>
        </div>
      );
    }

    if (!report.hasAnySavedData) {
      return (
        <div
          data-testid="attendance-report-bonus-line"
          className="rounded-[16px] px-4 py-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 text-[14px] text-[#374151] dark:text-slate-300 flex items-center gap-2"
        >
          <Award className="w-4 h-4 text-[#B45309] dark:text-amber-300 shrink-0" aria-hidden="true" />
          <span>
            {isBn
              ? `হাজিরা বোনাস (${formatBDT(b.bonusAmount, lang)}): তথ্য নেই`
              : `Attendance bonus (${formatBDT(b.bonusAmount, lang)}): No data`}
          </span>
        </div>
      );
    }

    if (b.status === 'safe' || b.isEligible) {
      return (
        <div
          data-testid="attendance-report-bonus-line"
          className="rounded-[16px] px-4 py-3 bg-[#ECFDF5] dark:bg-emerald-950/45 border border-[#A7F3D0] dark:border-emerald-800 text-[14px] font-medium text-[#064E3B] dark:text-emerald-200 flex items-center gap-2"
        >
          <Award className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>
            {isBn
              ? `হাজিরা বোনাস: যোগ্য (${formatBDT(b.earnedAmount || b.bonusAmount, lang)})`
              : `Attendance bonus: Eligible (${formatBDT(b.earnedAmount || b.bonusAmount, lang)})`}
          </span>
        </div>
      );
    }

    if (b.status === 'at_risk') {
      return (
        <div
          data-testid="attendance-report-bonus-line"
          className="rounded-[16px] px-4 py-3 bg-[#FFFBEB] dark:bg-amber-950/45 border border-[#FDE68A] dark:border-amber-800 text-[14px] font-medium text-[#92400E] dark:text-amber-200 flex items-center gap-2"
        >
          <Award className="w-4 h-4 text-[#D97706] dark:text-amber-400 shrink-0" aria-hidden="true" />
          <span>
            {isBn
              ? `হাজিরা বোনাস: ঝুঁকিতে (${b.reasonBn || `${fmt(b.activeDays)}/${fmt(b.requiredDays)} দিন`})`
              : `Attendance bonus: At risk (${b.reasonEn || `${b.activeDays}/${b.requiredDays} days`})`}
          </span>
        </div>
      );
    }

    return (
      <div
        data-testid="attendance-report-bonus-line"
        className="rounded-[16px] px-4 py-3 bg-[#FEF2F2] dark:bg-red-950/45 border border-[#FECACA] dark:border-red-900 text-[14px] font-medium text-[#B91C1C] dark:text-red-300 flex items-center gap-2"
      >
        <Award className="w-4 h-4 text-[#DC2626] dark:text-red-400 shrink-0" aria-hidden="true" />
        <span>
          {isBn
            ? `হাজিরা বোনাস: প্রাপ্য নয় (${b.reasonBn || 'শর্ত পূরণ হয়নি'})`
            : `Attendance bonus: Not earned (${b.reasonEn || 'Criteria not met'})`}
        </span>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-[14px]" aria-busy="true">
        <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3">
          <div className="h-6 w-44 rounded-lg bg-slate-200 dark:bg-slate-800 wow-shimmer" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-[74px] rounded-[16px] bg-slate-100 dark:bg-slate-800 wow-shimmer"
              />
            ))}
          </div>
        </section>
        <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-2.5">
          <div className="h-6 w-52 rounded-lg bg-slate-200 dark:bg-slate-800 wow-shimmer" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-12 rounded-[14px] bg-slate-100 dark:bg-slate-800 wow-shimmer"
            />
          ))}
        </section>
      </div>
    );
  }

  const s = report.summary;
  const pctSum =
    report.percentages.present +
    report.percentages.absent +
    report.percentages.leave +
    report.percentages.weeklyHoliday +
    report.percentages.publicHoliday +
    report.percentages.noData;

  const filterItems: Array<{ id: RowFilterId; bn: string; en: string; count: number }> = [
    { id: 'all', bn: 'সবগুলো', en: 'All', count: visibleBaseRows.length },
    {
      id: 'present',
      bn: 'উপস্থিত',
      en: 'Present',
      count: visibleBaseRows.filter((r) => r.status === 'present').length,
    },
    {
      id: 'late',
      bn: 'দেরি',
      en: 'Late',
      count: visibleBaseRows.filter((r) => r.status === 'late').length,
    },
    {
      id: 'absent',
      bn: 'অনুপস্থিত',
      en: 'Absent',
      count: visibleBaseRows.filter((r) => r.status === 'absent').length,
    },
    {
      id: 'leave',
      bn: 'ছুটি',
      en: 'Leave',
      count: visibleBaseRows.filter((r) => r.status === 'approved_leave').length,
    },
    {
      id: 'public_holiday',
      bn: 'সরকারি',
      en: 'Govt Off',
      count: visibleBaseRows.filter((r) => r.status === 'public_holiday').length,
    },
    {
      id: 'weekly_holiday',
      bn: 'সাপ্তাহিক',
      en: 'Weekly Off',
      count: visibleBaseRows.filter(
        (r) => r.status === 'weekly_holiday' || r.status === 'default_weekly_holiday'
      ).length,
    },
  ];

  return (
    <div data-testid="attendance-report-section" className="space-y-[14px]">
      {/* 1. Desktop 2-col row: হাজিরা সারসংক্ষেপ + optional ছুটির রিপোর্ট slot */}
      <div className={leaveReportSlot ? 'grid grid-cols-1 lg:grid-cols-2 gap-[14px] items-start' : ''}>
      <section
        data-testid="attendance-report-summary-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4 h-full"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
          <h2 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
            <span>{isBn ? 'হাজিরা সারসংক্ষেপ' : 'Attendance Summary'}</span>
          </h2>
          <span className="text-[14px] font-medium text-[#374151] dark:text-slate-300">
            {monthLabel}
          </span>
        </div>

        {!report.hasAnySavedData ? (
          <div data-testid="attendance-report-summary-empty" className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {[
                { key: 'present', label: isBn ? 'উপস্থিত' : 'Present', tone: 'bg-[#ECFDF5] dark:bg-emerald-950/35 border-[#A7F3D0] dark:border-emerald-900/70' },
                { key: 'absent', label: isBn ? 'অনুপস্থিত' : 'Absent', tone: 'bg-[#FEF2F2] dark:bg-red-950/30 border-[#FECACA] dark:border-red-900/70' },
                { key: 'leave', label: isBn ? 'ছুটি' : 'Leave', tone: 'bg-[#FFFBEB] dark:bg-amber-950/30 border-[#FDE68A] dark:border-amber-900/70' },
                { key: 'weekly', label: isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday', tone: 'bg-[#F1F5F9] dark:bg-slate-800 border-[#CBD5E1] dark:border-slate-700' },
                { key: 'ot', label: isBn ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours', tone: 'col-span-2 sm:col-span-1 bg-[#FFFBF2] dark:bg-slate-800/80 border-[#A7F3D0] dark:border-emerald-900/70' },
              ].map((tile) => (
                <div key={tile.key} className={`rounded-[16px] p-3 border space-y-1 ${tile.tone}`}>
                  <p className="text-[14px] font-medium text-[#374151] dark:text-slate-300">
                    {tile.label}
                  </p>
                  <p className="text-[16px] font-bold text-slate-500 dark:text-slate-400">
                    {isBn ? 'তথ্য নেই' : 'No data'}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-[18px] p-4 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                {isBn
                  ? `${monthLabel} মাসে এখনো কোনো হাজিরা বা ওভারটাইম সংরক্ষিত নেই। তাই কোনো ভুয়া শূন্য হিসাব দেখানো হচ্ছে না।`
                  : `No attendance or overtime records are saved for ${monthLabel}.`}
              </p>
              {onOpenAttendance && (
                <button
                  type="button"
                  data-testid="attendance-report-go-attendance-btn"
                  onClick={onOpenAttendance}
                  className="min-h-[48px] px-5 rounded-[14px] bg-[#064E3B] hover:bg-[#047857] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{isBn ? 'হাজিরা ট্যাবে যান' : 'Go to Attendance'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* 5 Core Summary Tiles: 2-col on mobile 375px, 5-col on desktop */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              <div className="rounded-[16px] p-3 bg-[#ECFDF5] dark:bg-emerald-950/45 border border-[#A7F3D0] dark:border-emerald-900 space-y-1">
                <p className="text-[14px] font-medium text-[#374151] dark:text-slate-200">
                  {isBn ? 'উপস্থিত' : 'Present'}
                </p>
                <p
                  data-testid="att-report-present"
                  className="text-[20px] font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums"
                >
                  {isBn ? `${fmt(s.presentDays)} দিন` : `${s.presentDays} d`}
                </p>
                {s.lateDays > 0 && (
                  <p className="text-[13px] text-[#047857] dark:text-emerald-300 tabular-nums">
                    {isBn ? `দেরি: ${fmt(s.lateDays)} দিন` : `Late: ${s.lateDays} d`}
                  </p>
                )}
              </div>

              <div className="rounded-[16px] p-3 bg-[#FEF2F2] dark:bg-red-950/40 border border-[#FECACA] dark:border-red-900 space-y-1">
                <p className="text-[14px] font-medium text-[#374151] dark:text-slate-200">
                  {isBn ? 'অনুপস্থিত' : 'Absent'}
                </p>
                <p
                  data-testid="att-report-absent"
                  className="text-[20px] font-bold text-[#DC2626] dark:text-red-300 tabular-nums"
                >
                  {isBn ? `${fmt(s.absentDays)} দিন` : `${s.absentDays} d`}
                </p>
              </div>

              <div className="rounded-[16px] p-3 bg-[#FFFBEB] dark:bg-amber-950/40 border border-[#FDE68A] dark:border-amber-900 space-y-1">
                <p className="text-[14px] font-medium text-[#374151] dark:text-slate-200">
                  {isBn ? 'ছুটি' : 'Leave'}
                </p>
                <p
                  data-testid="att-report-leave"
                  className="text-[20px] font-bold text-[#B45309] dark:text-amber-300 tabular-nums"
                >
                  {isBn ? `${fmt(s.approvedLeaveDays)} দিন` : `${s.approvedLeaveDays} d`}
                </p>
                {s.publicHolidays > 0 && (
                  <p className="text-[13px] text-[#3730A3] dark:text-indigo-300 tabular-nums">
                    {isBn
                      ? `সরকারি ছুটি: ${fmt(s.publicHolidays)}`
                      : `Govt off: ${s.publicHolidays}`}
                  </p>
                )}
              </div>

              <div className="rounded-[16px] p-3 bg-[#F1F5F9] dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 space-y-1">
                <p className="text-[14px] font-medium text-[#374151] dark:text-slate-200">
                  {isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday'}
                </p>
                <p
                  data-testid="att-report-weekly"
                  className="text-[20px] font-bold text-[#334155] dark:text-slate-100 tabular-nums"
                >
                  {isBn ? `${fmt(s.weeklyHolidays)} দিন` : `${s.weeklyHolidays} d`}
                </p>
                {s.defaultWeeklyHolidayDays > 0 && (
                  <p className="text-[13px] text-[#475569] dark:text-slate-300 tabular-nums">
                    {isBn
                      ? `ডিফল্ট: ${fmt(s.defaultWeeklyHolidayDays)}`
                      : `Default: ${s.defaultWeeklyHolidayDays}`}
                  </p>
                )}
              </div>

              <div className="col-span-2 sm:col-span-1 rounded-[16px] p-3 bg-[#FFFBF2] dark:bg-slate-800/90 border border-[#A7F3D0] dark:border-emerald-900 space-y-1">
                <p className="text-[14px] font-medium text-[#374151] dark:text-slate-200 flex items-center gap-1">
                  <Clock className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                  <span>{isBn ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours'}</span>
                </p>
                <p
                  data-testid="att-report-ot"
                  className="text-[20px] font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums"
                >
                  {isBn ? `${fmt(s.otHours)} ঘণ্টা` : `${s.otHours} hrs`}
                </p>
              </div>
            </div>

            {/* Percentage Ring + Exact 100% Stacked Bar */}
            <div className="rounded-[18px] p-4 bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-[96px] h-[96px] shrink-0">
                <svg
                  viewBox="0 0 96 96"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={
                    isBn
                      ? `উপস্থিতির হার ${fmt(report.percentages.present)} শতাংশ`
                      : `Present rate ${report.percentages.present} percent`
                  }
                >
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-slate-200 dark:text-slate-700"
                  />
                  {ringSegments.map((seg) => (
                    <circle
                      key={seg.key}
                      cx="48"
                      cy="48"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    data-testid="att-report-present-pct"
                    className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums leading-none"
                  >
                    {fmt(report.percentages.present)}%
                  </span>
                  <span className="text-[11px] font-medium text-[#374151] dark:text-slate-300 mt-0.5">
                    {isBn ? 'উপস্থিত' : 'Present'}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[14px] text-[#374151] dark:text-slate-200">
                  <span className="font-semibold">
                    {isBn ? 'মাসের দিনভিত্তিক অনুপাত' : 'Monthly Distribution'}
                  </span>
                  <span className="tabular-nums font-medium">
                    {isBn
                      ? `মোট ${fmt(pctSum)}% (${fmt(report.daysInMonth)} দিন)`
                      : `Total ${pctSum}% (${report.daysInMonth} days)`}
                  </span>
                </div>

                <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700">
                  {pctSegments
                    .filter((seg) => seg.pct > 0)
                    .map((seg) => (
                      <div
                        key={seg.key}
                        style={{
                          width: `${seg.pct}%`,
                          backgroundColor: seg.color,
                        }}
                        className="h-full"
                      />
                    ))}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14px] text-[#374151] dark:text-slate-300 tabular-nums">
                  {pctSegments
                    .filter((seg) => seg.pct > 0)
                    .map((seg) => (
                      <span key={seg.key} className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: seg.color }}
                          aria-hidden="true"
                        />
                        <span>
                          {seg.label}: {fmt(seg.pct)}%
                        </span>
                      </span>
                    ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Consistent Bonus Status Line (Home/Salary/Attendance unified) */}
        {renderBonusStatusLine()}
      </section>
      {leaveReportSlot}
      </div>

      {/* 2. হাজিরা রিপোর্ট টেবিল Card (Desktop sticky table + Mobile compact day cards) */}
      <section
        data-testid="attendance-report-table-card"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
          <div>
            <h2 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300">
              {isBn ? 'হাজিরা রিপোর্ট টেবিল' : 'Attendance Report Table'}
            </h2>
            <p className="text-[14px] text-[#374151] dark:text-slate-300 tabular-nums">
              {isBn
                ? `${monthLabel} · মোট ${fmt(report.daysInMonth)} দিন (সংরক্ষিত: ${fmt(s.trackedDays)} দিন)`
                : `${monthLabel} · ${report.daysInMonth} days (saved: ${s.trackedDays})`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="att-report-csv-btn"
              disabled={
                !report.hasAnySavedData ||
                (exportFeedback?.busy !== null && exportFeedback?.busy !== undefined)
              }
              onClick={handleExportCsv}
              className="min-h-[44px] px-4 rounded-[14px] border border-[#059669] bg-[#ECFDF5] hover:bg-[#D1FAE5] dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-[#064E3B] dark:text-emerald-200 text-[14px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{exportFeedback?.busy === 'csv' ? '...' : 'CSV'}</span>
            </button>
            <button
              type="button"
              data-testid="att-report-print-btn"
              disabled={
                !report.hasAnySavedData ||
                (exportFeedback?.busy !== null && exportFeedback?.busy !== undefined)
              }
              onClick={handlePrint}
              className="min-h-[44px] px-4 rounded-[14px] bg-[#064E3B] hover:bg-[#047857] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[14px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {exportFeedback?.busy === 'print'
                  ? '...'
                  : isBn
                    ? 'প্রিন্ট'
                    : 'Print'}
              </span>
            </button>
          </div>
        </div>

        {!report.hasAnySavedData && (
          <p
            data-testid="att-report-export-disabled-note"
            className="text-sm text-[#374151] dark:text-slate-300 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 rounded-[14px] px-3.5 py-2.5"
          >
            {isBn
              ? 'এই মাসে সংরক্ষিত হাজিরা না থাকায় CSV ও প্রিন্ট বন্ধ রাখা হয়েছে।'
              : 'CSV and Print are disabled because no attendance entries are saved for this month.'}
          </p>
        )}

        {exportFeedback?.status && (
          <div
            role="status"
            data-testid="att-report-export-status"
            className={`rounded-[16px] px-4 py-3 text-[14px] font-medium flex items-start gap-2 border ${
              exportFeedback.status.kind === 'success'
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#064E3B] dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-200'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626] dark:bg-red-950/50 dark:border-red-900 dark:text-red-300'
            }`}
          >
            {exportFeedback.status.kind === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{exportFeedback.status.text}</span>
          </div>
        )}

        {/* Filter Controls (7 distinct statuses) + Show All Month Days toggle */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div
            role="group"
            aria-label={isBn ? 'অবস্থা অনুযায়ী ছাঁকুন' : 'Filter by status'}
            className="flex flex-wrap gap-2"
          >
            {filterItems.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`att-report-filter-${item.id}`}
                  aria-pressed={active}
                  onClick={() => setFilter(item.id)}
                  className={`min-h-[42px] px-3 rounded-[12px] text-[13px] sm:text-[14px] font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-[#064E3B] border-[#064E3B] text-white dark:bg-emerald-600 dark:border-emerald-600'
                      : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] hover:bg-[#ECFDF5] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isBn ? item.bn : item.en} ({fmt(item.count)})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="att-report-show-all-toggle"
            aria-pressed={showAllMonthDays}
            onClick={() => setShowAllMonthDays((v) => !v)}
            className={`min-h-[42px] px-3.5 rounded-[12px] text-[13px] sm:text-[14px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              showAllMonthDays
                ? 'bg-[#ECFDF5] border-[#059669] text-[#064E3B] dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-200'
                : 'bg-white border-slate-300 text-[#374151] dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200'
            }`}
          >
            {showAllMonthDays
              ? isBn
                ? 'মাসের সব দিন দেখুন: চালু'
                : 'Show all days: On'
              : isBn
                ? 'মাসের সব দিন দেখুন: বন্ধ'
                : 'Show all days: Off'}
          </button>
        </div>

        {/* Empty filter result */}
        {filteredRows.length === 0 ? (
          <div className="rounded-[18px] p-5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 text-center space-y-2">
            <p className="text-[15px] font-bold text-[#1F2937] dark:text-white">
              {isBn ? 'এই ক্যাটাগরিতে কোনো দিন নেই' : 'No days match this filter'}
            </p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="min-h-[44px] px-4 rounded-[12px] border border-[#059669] text-[#064E3B] dark:text-emerald-300 text-[14px] font-semibold cursor-pointer"
            >
              {isBn ? 'সব দিন দেখুন' : 'Show all days'}
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Full Table (sticky header, zero column clipping) */}
            <div className="hidden md:block rounded-[18px] border border-[#D1FAE5] dark:border-slate-700 overflow-hidden">
              <div className="max-h-[560px] overflow-auto">
                <table
                  data-testid="attendance-report-desktop-table"
                  className="w-full text-left border-collapse"
                >
                  <thead className="sticky top-0 z-10 bg-[#ECFDF5] dark:bg-slate-800 border-b border-[#A7F3D0] dark:border-slate-700">
                    <tr className="text-[14px] font-bold text-[#064E3B] dark:text-emerald-200">
                      <th className="py-3 px-2.5 xl:px-4 whitespace-nowrap">{isBn ? 'তারিখ' : 'Date'}</th>
                      <th className="py-3 px-2.5 xl:px-4 whitespace-nowrap">{isBn ? 'অবস্থা' : 'Status'}</th>
                      <th className="py-3 px-2.5 xl:px-4 whitespace-nowrap">{isBn ? 'ঢোকা' : 'In'}</th>
                      <th className="py-3 px-2.5 xl:px-4 whitespace-nowrap">{isBn ? 'বেরোনো' : 'Out'}</th>
                      <th className="py-3 px-2.5 xl:px-4 text-right whitespace-nowrap">{isBn ? 'ওটি' : 'OT'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECFDF5] dark:divide-slate-800">
                    {filteredRows.map((row) => {
                      const vis = getStatusVisual(row.status);
                      const statusLabel = isBn ? row.statusLabelBn : row.statusLabelEn;
                      return (
                        <tr
                          key={row.dateISO}
                          data-testid={`att-row-${row.dateISO}`}
                          className={`${vis.rowAccentClass} text-[14px] text-[#1F2937] dark:text-slate-100`}
                        >
                          <td
                            title={row.dateLabel}
                            className="py-2.5 px-2.5 xl:px-4 font-semibold whitespace-nowrap tabular-nums"
                          >
                            {row.shortDateLabel}
                          </td>
                          <td className="py-2.5 px-2.5 xl:px-4">
                            <span
                              className={`inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-[10px] border text-[13px] xl:text-[14px] font-semibold ${vis.badgeClass}`}
                            >
                              <span>{statusLabel}</span>
                              {row.isDefaultWeeklyHoliday && (
                                <span className="text-[12px] font-normal opacity-80">
                                  ({isBn ? 'ডিফল্ট' : 'Default'})
                                </span>
                              )}
                            </span>
                            {row.notes && (
                              <p className="text-[13px] text-[#374151] dark:text-slate-400 mt-0.5">
                                {row.notes}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 xl:px-4 tabular-nums text-[#374151] dark:text-slate-200 whitespace-nowrap">
                            {row.checkInDisplay}
                          </td>
                          <td className="py-2.5 px-2.5 xl:px-4 tabular-nums text-[#374151] dark:text-slate-200 whitespace-nowrap">
                            {row.checkOutDisplay}
                          </td>
                          <td className="py-2.5 px-2.5 xl:px-4 text-right font-semibold tabular-nums whitespace-nowrap">
                            {row.otDisplay}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Compact Day Cards (zero horizontal squeeze, zero truncated status) */}
            <div
              data-testid="attendance-report-mobile-list"
              className="md:hidden space-y-2.5"
            >
              {filteredRows.map((row) => {
                const vis = getStatusVisual(row.status);
                const statusLabel = isBn ? row.statusLabelBn : row.statusLabelEn;
                return (
                  <article
                    key={row.dateISO}
                    data-testid={`att-card-${row.dateISO}`}
                    className={`rounded-[16px] p-3.5 border border-[#D1FAE5] dark:border-slate-700 ${vis.rowAccentClass} space-y-2`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[15px] font-bold text-[#1F2937] dark:text-white tabular-nums">
                        {row.dateLabel}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] border text-[14px] font-semibold ${vis.badgeClass}`}
                      >
                        <span>{statusLabel}</span>
                        {row.isDefaultWeeklyHoliday && (
                          <span className="text-[12px] font-normal opacity-80">
                            ({isBn ? 'ডিফল্ট' : 'Default'})
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#ECFDF5] dark:border-slate-800 text-[14px]">
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-400">
                          {isBn ? 'ঢোকা' : 'In'}
                        </p>
                        <p className="font-semibold text-[#1F2937] dark:text-slate-100 tabular-nums">
                          {row.checkInDisplay}
                        </p>
                      </div>
                      <div>
                        <p className="text-[13px] text-[#374151] dark:text-slate-400">
                          {isBn ? 'বেরোনো' : 'Out'}
                        </p>
                        <p className="font-semibold text-[#1F2937] dark:text-slate-100 tabular-nums">
                          {row.checkOutDisplay}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[13px] text-[#374151] dark:text-slate-400">
                          {isBn ? 'ওটি' : 'OT'}
                        </p>
                        <p className="font-semibold text-[#064E3B] dark:text-emerald-300 tabular-nums">
                          {row.otDisplay}
                        </p>
                      </div>
                    </div>

                    {row.notes && (
                      <p className="text-[14px] text-[#374151] dark:text-slate-300 pt-0.5">
                        {row.notes}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
