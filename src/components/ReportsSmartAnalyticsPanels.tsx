import React from 'react';
import {
  ArrowUpRight,
  Banknote,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import type { Language, PaymentMethod, SalaryPayment } from '../types';
import { formatBDT, formatNumber, toBengaliDigits } from '../utils/calculations';
import { formatDateReadable, formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import type { MonthlySalaryReport } from '../utils/reportsEngine';
import type { SalaryIncrementEntry } from '../utils/salaryV2';

function getPaymentMethodLabel(method: PaymentMethod, isBn: boolean): string {
  switch (method) {
    case 'cash':
      return isBn ? 'নগদ (Cash)' : 'Cash';
    case 'bkash':
      return isBn ? 'বিকাশ (bKash)' : 'bKash';
    case 'nagad':
      return isBn ? 'নগদ মোবাইল (Nagad)' : 'Nagad';
    case 'rocket':
      return isBn ? 'রকেট (Rocket)' : 'Rocket';
    case 'bank':
      return isBn ? 'ব্যাংক ট্রান্সফার' : 'Bank';
    default:
      return isBn ? 'অন্যান্য' : 'Other';
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Salary Increment / Promotion History (real Vault increment docs only)   */
/* -------------------------------------------------------------------------- */
export const SalaryIncrementHistoryCard: React.FC<{
  increments: SalaryIncrementEntry[];
  lang: Language;
}> = ({ increments, lang }) => {
  const isBn = lang === 'bn';
  if (!increments || increments.length === 0) return null;

  const sortedDesc = [...increments].sort((a, b) =>
    b.effectiveDate.localeCompare(a.effectiveDate)
  );
  const totalBasicGain = increments.reduce(
    (sum, item) => sum + Math.max(0, Number(item.deltaBasic) || item.newBasic - item.oldBasic || 0),
    0
  );

  return (
    <section
      data-testid="reports-increment-history-card"
      className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ECFDF5] dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white leading-snug">
              {isBn ? 'বেতন বৃদ্ধি ও ইনক্রিমেন্ট ইতিহাস' : 'Salary Increment History'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? `মোট ${formatNumber(increments.length, lang)}টি সংরক্ষিত ইনক্রিমেন্ট`
                : `${increments.length} recorded increment${increments.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>
        {totalBasicGain > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-xs font-extrabold text-[#065F46] dark:text-emerald-300 tabular-nums">
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isBn
                ? `মোট বৃদ্ধি +${formatBDT(totalBasicGain, lang)}`
                : `+${formatBDT(totalBasicGain, lang)}`}
            </span>
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {sortedDesc.map((inc) => {
          const basicDiff = inc.deltaBasic || inc.newBasic - inc.oldBasic;
          const grossDiff = inc.newGross - inc.oldGross;
          return (
            <div
              key={inc.id}
              className="rounded-[16px] p-3.5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 flex flex-wrap items-start justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-bold text-[#059669] dark:text-emerald-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{formatDateWithWeekday(inc.effectiveDate, lang)}</span>
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
                  {inc.newGross > 0 && (
                    <span className="font-bold text-[#1F2937] dark:text-white">
                      {isBn ? 'মোট: ' : 'Gross: '}
                      {formatBDT(inc.oldGross, lang)} → {formatBDT(inc.newGross, lang)}
                    </span>
                  )}
                  {inc.newBasic > 0 && (
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {isBn ? 'মূল: ' : 'Basic: '}
                      {formatBDT(inc.oldBasic, lang)} → {formatBDT(inc.newBasic, lang)}
                    </span>
                  )}
                </div>
                {inc.note && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {inc.note}
                  </p>
                )}
              </div>

              {(basicDiff !== 0 || grossDiff !== 0) && (
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-extrabold tabular-nums shrink-0 ${
                    (grossDiff || basicDiff) >= 0
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#065F46] dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {(grossDiff || basicDiff) > 0 ? '+' : ''}
                  {formatBDT(grossDiff !== 0 ? grossDiff : basicDiff, lang)}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Structured Monthly Salary Sheet (reuses reportsEngine.ts)               */
/* -------------------------------------------------------------------------- */
export const SmartMonthlySalarySummaryCard: React.FC<{
  report: MonthlySalaryReport;
  lang: Language;
}> = ({ report, lang }) => {
  const isBn = lang === 'bn';
  const fmt = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));

  const statusMeta =
    report.paymentStatus === 'paid'
      ? {
          label: isBn ? 'পরিশোধিত' : 'Paid',
          cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        }
      : report.paymentStatus === 'partial'
      ? {
          label: isBn ? 'আংশিক প্রাপ্ত' : 'Partial',
          cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
        }
      : {
          label: isBn ? 'বাকি / অপরিশোধিত' : 'Unpaid',
          cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
        };

  const earningItems = [
    { label: isBn ? 'মূল বেতন (Basic)' : 'Basic Salary', value: report.basicSalary },
    { label: isBn ? 'বাসা ভাড়া ভাতা' : 'House Rent Allowance', value: report.houseRentAllowance },
    { label: isBn ? 'চিকিৎসা ভাতা' : 'Medical Allowance', value: report.medicalAllowance },
    { label: isBn ? 'যাতায়াত ভাতা' : 'Transport Allowance', value: report.transportAllowance },
    { label: isBn ? 'খাদ্য ভাতা' : 'Food Allowance', value: report.foodAllowance },
    { label: isBn ? 'হাজিরা বোনাস' : 'Attendance Bonus', value: report.attendanceBonus },
    {
      label: isBn
        ? `ওভারটাইম (${fmt(report.overtimeHours)} ঘ. × ${formatBDT(report.overtimeHourlyRate, lang)})`
        : `Overtime (${report.overtimeHours}h × ${formatBDT(report.overtimeHourlyRate, lang)})`,
      value: report.overtimeEarnings,
    },
    { label: isBn ? 'উৎসব বোনাস' : 'Festival Bonus', value: report.festivalBonus },
    { label: isBn ? 'অন্যান্য ভাতা' : 'Other Allowances', value: report.otherAllowances },
  ].filter((i) => i.value > 0);

  const deductionItems = [
    { label: isBn ? 'অগ্রিম কর্তন' : 'Advance Deduction', value: report.advanceDeduction },
    { label: isBn ? 'অনুপস্থিতি কর্তন' : 'Absence Deduction', value: report.absenceDeduction },
    { label: isBn ? 'অন্যান্য কর্তন' : 'Other Deductions', value: report.otherDeductions },
  ].filter((i) => i.value > 0);

  return (
    <section
      data-testid="reports-monthly-salary-slip-card"
      className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ECFDF5] dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-center shrink-0">
            <ReceiptText className="w-5 h-5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white leading-snug">
              {isBn ? 'মাসিক বেতন বিবরণী (পে-স্লিপ সারাংশ)' : 'Monthly Salary Summary'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatMonthLabel(report.month, lang)} ·{' '}
              {report.attendanceBonusEligible
                ? isBn
                  ? 'হাজিরা বোনাসের যোগ্য'
                  : 'Bonus eligible'
                : isBn
                ? 'হাজিরা বোনাস প্রযোজ্য নয়'
                : 'Bonus ineligible'}
            </p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-bold ${statusMeta.cls}`}>
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{statusMeta.label}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <div className="rounded-[18px] p-3.5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#065F46] dark:text-emerald-300">
            {isBn ? 'আয়ের খাতসমূহ' : 'Earnings Breakdown'}
          </h3>
          <div className="divide-y divide-[#D1FAE5]/70 dark:divide-slate-700/70 text-sm">
            {earningItems.map((item) => (
              <div key={item.label} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-700 dark:text-slate-300 truncate">{item.label}</span>
                <span className="font-bold text-[#1F2937] dark:text-white tabular-nums shrink-0">
                  {formatBDT(item.value, lang)}
                </span>
              </div>
            ))}
          </div>
          <div className="pt-2 border-t border-[#A7F3D0] dark:border-slate-600 flex items-center justify-between text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
            <span>{isBn ? 'মোট আয় (Gross)' : 'Gross Earnings'}</span>
            <span>{formatBDT(report.estimatedGross, lang)}</span>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-[18px] p-3.5 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2 flex-1">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-rose-700 dark:text-rose-300">
              {isBn ? 'কর্তনসমূহ' : 'Deductions'}
            </h3>
            {deductionItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                {isBn ? 'এই মাসে কোনো কর্তন নেই।' : 'No deductions recorded this month.'}
              </p>
            ) : (
              <div className="divide-y divide-rose-100 dark:divide-slate-700 text-sm">
                {deductionItems.map((item) => (
                  <div key={item.label} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">{item.label}</span>
                    <span className="font-bold text-rose-600 dark:text-rose-300 tabular-nums shrink-0">
                      -{formatBDT(item.value, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[18px] p-3.5 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800 grid grid-cols-3 gap-2 text-center tabular-nums">
            <div>
              <p className="text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                {isBn ? 'নিট প্রাপ্য' : 'Net Payable'}
              </p>
              <p className="text-sm font-extrabold text-[#064E3B] dark:text-white mt-0.5">
                {formatBDT(report.estimatedNetPayable, lang)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                {isBn ? 'প্রাপ্ত' : 'Received'}
              </p>
              <p className="text-sm font-extrabold text-[#059669] dark:text-emerald-300 mt-0.5">
                {formatBDT(report.totalReceived, lang)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                {report.overpaidAmount > 0
                  ? isBn
                    ? 'অতিরিক্ত'
                    : 'Overpaid'
                  : isBn
                  ? 'বাকি'
                  : 'Due'}
              </p>
              <p
                className={`text-sm font-extrabold mt-0.5 ${
                  report.overpaidAmount > 0
                    ? 'text-amber-700 dark:text-amber-300'
                    : report.outstandingBalance > 0
                    ? 'text-rose-600 dark:text-rose-300'
                    : 'text-[#059669] dark:text-emerald-300'
                }`}
              >
                {formatBDT(
                  report.overpaidAmount > 0 ? report.overpaidAmount : report.outstandingBalance,
                  lang
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Real Salary Payments Ledger for Active Period                           */
/* -------------------------------------------------------------------------- */
export const PeriodPaymentsLedgerCard: React.FC<{
  payments: SalaryPayment[];
  periodLabel: string;
  lang: Language;
}> = ({ payments, periodLabel, lang }) => {
  const isBn = lang === 'bn';
  const sorted = [...payments].sort((a, b) =>
    (b.paymentDate || b.month).localeCompare(a.paymentDate || a.month)
  );
  const total = sorted.reduce((sum, p) => sum + (Number(p.amountReceived) || 0), 0);

  return (
    <section
      data-testid="reports-payments-ledger-card"
      className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECFDF5] dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Banknote className="w-5 h-5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white leading-snug">
              {isBn ? 'প্রাপ্ত পেমেন্ট তালিকা' : 'Recorded Payments'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{periodLabel}</p>
          </div>
        </div>
        {total > 0 && (
          <span className="text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
            {isBn ? 'মোট: ' : 'Total: '}
            {formatBDT(total, lang)}
          </span>
        )}
      </div>

      {sorted.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
          {isBn
            ? 'এই সময়কালে কোনো পেমেন্ট প্রাপ্তির রেকর্ড নেই।'
            : 'No recorded salary payments for this period.'}
        </p>
      ) : (
        <div className="divide-y divide-[#ECFDF5] dark:divide-slate-800">
          {sorted.map((p) => (
            <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-[#1F2937] dark:text-white">
                    {p.paymentDate ? formatDateReadable(p.paymentDate, lang) : formatMonthLabel(p.month, lang)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                    {getPaymentMethodLabel(p.paymentMethod, isBn)}
                  </span>
                </div>
                {p.referenceNote && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {p.referenceNote}
                  </p>
                )}
              </div>
              <span className="text-sm font-extrabold text-[#059669] dark:text-emerald-300 tabular-nums shrink-0">
                +{formatBDT(Number(p.amountReceived) || 0, lang)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Attendance Summary Card for Year / Custom Range modes                   */
/* -------------------------------------------------------------------------- */
export const YearOrRangeAttendanceSummaryCard: React.FC<{
  title: string;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  weeklyHolidays: number;
  publicHolidays: number;
  otHours: number;
  hasRealData: boolean;
  lang: Language;
}> = ({
  title,
  presentDays,
  absentDays,
  leaveDays,
  weeklyHolidays,
  publicHolidays,
  otHours,
  hasRealData,
  lang,
}) => {
  const isBn = lang === 'bn';
  const fmt = (v: number | string) => (isBn ? toBengaliDigits(v) : String(v));
  const denom = presentDays + absentDays;
  const rate = denom > 0 ? Math.round((presentDays / denom) * 100) : 0;

  return (
    <section
      data-testid="reports-range-attendance-card"
      className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_20px_rgba(6,78,59,0.04)] space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ECFDF5] dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-bold text-[#064E3B] dark:text-white leading-snug">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'দৈনিক বিস্তারিত টেবিল দেখতে উপরের "এই মাস" বা "গত মাস" নির্বাচন করুন।'
                : 'Select "This Month" or "Last Month" above to inspect the full daily table.'}
            </p>
          </div>
        </div>
        {denom > 0 && (
          <span className="px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
            {isBn ? `উপস্থিতির হার ${fmt(rate)}%` : `Attendance ${rate}%`}
          </span>
        )}
      </div>

      {!hasRealData ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
          {isBn
            ? 'এই সময়কালে কোনো হাজিরার তথ্য সংরক্ষিত নেই।'
            : 'No attendance records saved for this period.'}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
          <div className="rounded-[16px] p-3 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800">
            <p className="text-xs font-semibold text-[#065F46] dark:text-emerald-300">
              {isBn ? 'উপস্থিত' : 'Present'}
            </p>
            <p className="text-xl font-extrabold text-[#064E3B] dark:text-white mt-0.5">
              {fmt(presentDays)}
            </p>
          </div>
          <div className="rounded-[16px] p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {isBn ? 'অনুপস্থিত' : 'Absent'}
            </p>
            <p className="text-xl font-extrabold text-rose-700 dark:text-rose-200 mt-0.5">
              {fmt(absentDays)}
            </p>
          </div>
          <div className="rounded-[16px] p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              {isBn ? 'অনুমোদিত ছুটি' : 'Leave'}
            </p>
            <p className="text-xl font-extrabold text-amber-800 dark:text-amber-200 mt-0.5">
              {fmt(leaveDays)}
            </p>
          </div>
          <div className="rounded-[16px] p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Off'}
            </p>
            <p className="text-xl font-extrabold text-slate-800 dark:text-white mt-0.5">
              {fmt(weeklyHolidays)}
            </p>
          </div>
          <div className="rounded-[16px] p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {isBn ? 'সরকারি ছুটি' : 'Public Off'}
            </p>
            <p className="text-xl font-extrabold text-indigo-700 dark:text-indigo-200 mt-0.5">
              {fmt(publicHolidays)}
            </p>
          </div>
          <div className="rounded-[16px] p-3 bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
            <p className="text-xs font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'মোট ওটি' : 'OT Hours'}</span>
            </p>
            <p className="text-xl font-extrabold text-teal-800 dark:text-teal-200 mt-0.5">
              {fmt(otHours)}
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
