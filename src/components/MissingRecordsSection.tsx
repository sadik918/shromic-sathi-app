import React, { useState } from 'react';
import { AlertCircle, Check, Clock, CalendarCheck, Sparkles, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { useData } from '../context/DataContext';
import type { AttendanceStatus } from '../types';
import {
  getMissingRecordsForMonth,
  getEffectiveHourlyOtRate,
  calculateOvertimeEstimate,
  resolveWorkerShiftForDate,
} from '../utils/calculations';
import { formatDateWithWeekday } from '../utils/i18n';

interface MissingRecordsSectionProps {
  onSelectDate?: (dateStr: string) => void;
  className?: string;
}

const ATTENDANCE_DROPDOWN_OPTIONS: Array<{ value: AttendanceStatus; labelBn: string; labelEn: string }> = [
  { value: 'present', labelBn: 'উপস্থিত', labelEn: 'Present' },
  { value: 'late', labelBn: 'দেরি', labelEn: 'Late' },
  { value: 'absent', labelBn: 'অনুপস্থিত', labelEn: 'Absent' },
  { value: 'approved_leave', labelBn: 'অনুমোদিত ছুটি', labelEn: 'Leave' },
  { value: 'weekly_holiday', labelBn: 'সাপ্তাহিক ছুটি', labelEn: 'Weekly Off' },
  { value: 'public_holiday', labelBn: 'সরকারি ছুটি', labelEn: 'Govt Holiday' },
];

export const MissingRecordsSection: React.FC<MissingRecordsSectionProps> = ({
  onSelectDate,
  className = '',
}) => {
  const {
    profile,
    lang,
    todayISO,
    selectedMonth,
    attendance,
    overtime,
    saveAttendance,
    saveOvertime,
  } = useData();

  const [isExpanded, setIsExpanded] = useState(false);

  // Per-date state for quick inline fill
  const [formState, setFormState] = useState<
    Record<
      string,
      {
        status: AttendanceStatus;
        otHours: number;
        hasBonus: boolean;
      }
    >
  >({});

  const [savedNotice, setSavedNotice] = useState('');

  const missingEntries = getMissingRecordsForMonth(
    selectedMonth,
    attendance,
    overtime,
    profile.joiningDate,
    todayISO
  );

  if (missingEntries.length === 0) {
    return null;
  }

  const getItemState = (dateStr: string, existingStatus?: AttendanceStatus) => {
    if (formState[dateStr]) return formState[dateStr];
    const isFriday = new Date(`${dateStr}T00:00:00`).getDay() === 5;
    if (existingStatus) {
      return {
        status: existingStatus,
        otHours: existingStatus === 'present' || existingStatus === 'late' ? 2 : 0,
        hasBonus: existingStatus !== 'absent' && existingStatus !== 'late',
      };
    }
    if (isFriday) {
      return {
        status: 'weekly_holiday' as AttendanceStatus,
        otHours: 0,
        hasBonus: true,
      };
    }
    return {
      status: 'present' as AttendanceStatus,
      otHours: 2,
      hasBonus: true,
    };
  };

  const updateItemState = (
    dateStr: string,
    updates: Partial<{ status: AttendanceStatus; otHours: number; hasBonus: boolean }>,
    existingStatus?: AttendanceStatus
  ) => {
    setFormState((prev) => ({
      ...prev,
      [dateStr]: {
        ...getItemState(dateStr, existingStatus),
        ...updates,
      },
    }));
  };

  const handleSaveItem = async (
    dateStr: string,
    _isAttMissing: boolean,
    isOtMissing: boolean,
    existingStatus?: AttendanceStatus
  ) => {
    const item = getItemState(dateStr, existingStatus);

    // Save attendance if missing or changed
    await saveAttendance({
      date: dateStr,
      month: dateStr.slice(0, 7),
      status: item.status,
      leaveCategory: item.status === 'approved_leave' ? 'casual' : 'none',
      checkIn: item.status === 'present' || item.status === 'late' ? '08:00' : '',
      checkOut: item.status === 'present' || item.status === 'late' ? '17:00' : '',
      hasAttendanceBonus: item.status === 'present' || item.status === 'late' ? item.hasBonus : undefined,
      notes: lang === 'bn' ? 'মিসিং রেকর্ড হতে সংরক্ষিত' : 'Saved from missing records',
    });

    // Save overtime only for working statuses (present/late) when hours > 0
    if ((item.status === 'present' || item.status === 'late') && (item.otHours > 0 || isOtMissing)) {
      const activeRate = getEffectiveHourlyOtRate(profile);
      const wageBase = profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;
      const computed = calculateOvertimeEstimate(
        wageBase,
        profile.otDivisor || 208,
        profile.otMultiplier || 2,
        item.otHours,
        activeRate
      );
      const shiftInfo = resolveWorkerShiftForDate(profile, dateStr, item.otHours);

      await saveOvertime({
        date: dateStr,
        month: dateStr.slice(0, 7),
        startTime: shiftInfo.officeStartTime,
        endTime: shiftInfo.defaultEndTime,
        breakMinutes: 0,
        totalMinutes: Math.round(item.otHours * 60),
        approvedHours: item.otHours,
        basicSalarySnapshot: wageBase,
        divisorSnapshot: profile.otDivisor || 208,
        multiplierSnapshot: profile.otMultiplier || 2,
        hourlyRateSnapshot: computed.hourlyRate,
        estimatedEarnings: computed.estimatedEarnings,
        notes: lang === 'bn' ? 'মিসিং রেকর্ড হতে যোগকৃত' : 'Added from missing records',
      });
    }

    setSavedNotice(
      lang === 'bn'
        ? `${formatDateWithWeekday(dateStr, 'bn')} তারিখের তথ্য সফলভাবে জমা হয়েছে!`
        : `Record saved for ${formatDateWithWeekday(dateStr, 'en')}`
    );
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const displayEntries = isExpanded ? missingEntries : missingEntries.slice(0, 3);
  const remainingCount = missingEntries.length - 3;

  return (
    <section
      data-testid="missing-records-section"
      className={`p-4 sm:p-5 rounded-[24px] bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/90 dark:border-amber-800/70 space-y-3.5 shadow-[0_6px_22px_-12px_rgba(217,119,6,0.18)] ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertCircle className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-amber-950 dark:text-amber-100 flex items-center gap-2 flex-wrap">
              <span>{lang === 'bn' ? 'মিসিং রেকর্ড' : 'Missing Records'}</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-200/90 dark:bg-amber-900/80 text-amber-950 dark:text-amber-200 text-xs font-extrabold tabular-nums">
                {lang === 'bn'
                  ? missingEntries.length.toLocaleString('bn-BD')
                  : missingEntries.length}
              </span>
            </h2>
            <p className="text-[11.5px] font-medium text-amber-900/75 dark:text-amber-200/75">
              {lang === 'bn'
                ? 'বিগত দিনের বাকি হাজিরা ও ওভারটাইম দ্রুত যোগ করুন'
                : 'Quickly fill unmarked past attendance & overtime'}
            </p>
          </div>
        </div>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="p-2.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Missing Items List */}
      <div className="space-y-3">
        {displayEntries.map((entry) => {
          const state = getItemState(entry.date, entry.existingAttendanceStatus);
          const isFriEntry = new Date(`${entry.date}T00:00:00`).getDay() === 5;

          return (
            <div
              key={entry.date}
              data-testid={`missing-item-${entry.date}`}
              className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 space-y-3 shadow-2xs"
            >
              {/* Date with Weekday, Badges & Edit Link Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <CalendarCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    {formatDateWithWeekday(entry.date, lang)}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {entry.isAttendanceMissing && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/70 border border-rose-200/70 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-[10px] sm:text-[11px] font-bold shrink-0">
                        {lang === 'bn' ? 'হাজিরা বাকি' : 'Att'}
                      </span>
                    )}
                    {entry.isOvertimeMissing && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/70 border border-amber-200/70 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-[10px] sm:text-[11px] font-bold shrink-0">
                        {lang === 'bn' ? 'ওভারটাইম বাকি' : 'OT'}
                      </span>
                    )}
                  </div>
                </div>

                {onSelectDate && (
                  <button
                    type="button"
                    onClick={() => onSelectDate(entry.date)}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold shrink-0 inline-flex items-center gap-1 border border-emerald-200/80 dark:border-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
                    title={lang === 'bn' ? 'ভিতরে গিয়ে বিস্তারিত লিখুন' : 'Edit details in main view'}
                  >
                    <span>{lang === 'bn' ? 'ভিতরে যান' : 'Edit'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Inline Controls: Stacked clean layout so nothing clips or overlaps at narrow column widths */}
              <div className="flex flex-col gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                {/* Attendance Status Dropdown */}
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor={`att-drop-${entry.date}`}
                    className="text-xs font-bold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
                  >
                    {lang === 'bn' ? 'হাজিরা:' : 'Status:'}
                  </label>
                  <select
                    id={`att-drop-${entry.date}`}
                    value={state.status}
                    onChange={(e) => {
                      const nextSt = e.target.value as AttendanceStatus;
                      let autoBonus = true;
                      if (nextSt === 'late' || nextSt === 'absent') {
                        autoBonus = false;
                      }
                      updateItemState(entry.date, {
                        status: nextSt,
                        hasBonus: autoBonus,
                        otHours: nextSt === 'present' || nextSt === 'late' ? state.otHours : 0,
                      });
                    }}
                    className="flex-1 min-w-0 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-600"
                  >
                    {ATTENDANCE_DROPDOWN_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {lang === 'bn' ? opt.labelBn : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Overtime OT Select Buttons + Bonus Checkbox */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {state.status === 'present' || state.status === 'late' ? (
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400 shrink-0 mr-0.5 whitespace-nowrap">
                        {lang === 'bn' ? 'ওটি:' : 'OT:'}
                      </span>
                      {[0, 1, 2, 3, 4].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => updateItemState(entry.date, { otHours: h })}
                          className={`min-h-[32px] min-w-[36px] px-2 rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                            state.otHours === h
                              ? 'bg-emerald-700 text-white shadow-2xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          {lang === 'bn' ? `${h.toLocaleString('bn-BD')}ঘঃ` : `${h}h`}
                        </button>
                      ))}
                    </div>
                  ) : isFriEntry && state.status === 'weekly_holiday' ? (
                    <button
                      type="button"
                      onClick={() => updateItemState(entry.date, { status: 'present', otHours: 2 })}
                      className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline text-left cursor-pointer"
                    >
                      {lang === 'bn'
                        ? 'শুক্রবার ডিউটি ছিল? উপস্থিত ও ওটি যোগ করুন'
                        : 'Worked Friday? Mark Present & Add OT'}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {state.status === 'absent'
                        ? lang === 'bn'
                          ? 'অনুপস্থিতিতে ওটি নেই'
                          : 'No OT on absent'
                        : lang === 'bn'
                        ? 'ছুটিতে ওটি প্রযোজ্য নয়'
                        : 'No OT on leave'}
                    </span>
                  )}

                  {/* Bonus Toggle Checkbox */}
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer shrink-0 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={state.hasBonus !== false}
                      onChange={(e) => updateItemState(entry.date, { hasBonus: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 dark:border-slate-700"
                    />
                    <span>{lang === 'bn' ? 'বোনাস' : 'Bonus'}</span>
                  </label>
                </div>

                {/* Save Action */}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveItem(
                        entry.date,
                        entry.isAttendanceMissing,
                        entry.isOvertimeMissing,
                        entry.existingAttendanceStatus
                      )
                    }
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 w-full sm:w-auto transition-colors shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'bn' ? 'সংরক্ষণ' : 'Save'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline See More / C More Toggle */}
      {missingEntries.length > 3 && (
        <div className="pt-1 text-center">
          <button
            type="button"
            data-testid="missing-records-see-more-btn"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-amber-100/70 dark:hover:bg-slate-800 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>{lang === 'bn' ? 'কমিয়ে আনুন' : 'Show Less'}</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>
                  {lang === 'bn'
                    ? `আরও দেখুন (আরও ${remainingCount.toLocaleString('bn-BD')}টি তারিখ)`
                    : `See More (${remainingCount} more)`}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </section>
  );
};
