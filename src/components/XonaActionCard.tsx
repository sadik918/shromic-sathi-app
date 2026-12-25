import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AttendanceStatus,
  ExpenseCategory,
  Language,
  PaymentMethod,
  PersonalLoanDirection,
  WorkerProfile,
} from '../types';
import {
  calculateOvertimeEstimate,
  formatBDT,
  getEffectiveHourlyOtRate,
  roundCurrency,
  toBengaliDigits,
} from '../utils/calculations';
import {
  formatExactHours,
  formatProposalConfirmQuestion,
  formatTime12hSimple,
  formatXonaShortDate,
  getAttendanceStatusLabel,
  getExpenseCategoryLabel,
  getPaymentMethodLabel,
  type XonaActionProposal,
} from '../utils/xonaActions';

interface XonaActionCardProps {
  proposal: XonaActionProposal;
  todayISO: string;
  lang: Language;
  profile: WorkerProfile;
  isBusy?: boolean;
  onConfirm: (finalProposal: XonaActionProposal) => void;
  onCancel: () => void;
  onFridayHolidayChoice?: (proposal: XonaActionProposal) => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'food',
  'rent',
  'transport',
  'family',
  'medical',
  'education',
  'other',
];

const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'present',
  'absent',
  'late',
  'approved_leave',
  'weekly_holiday',
  'public_holiday',
];

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bkash', 'nagad', 'rocket', 'bank'];

const KIND_LABELS_BN: Record<XonaActionProposal['kind'], string> = {
  overtime: 'ওভারটাইম হিসাব',
  attendance: 'দৈনিক হাজিরা',
  expense: 'খরচের হিসাব',
  income: 'বেতন ও আয়',
  loan: 'ধার-দেনার হিসাব',
  reminder: 'রিমাইন্ডার',
  alarm: 'অ্যালার্ম',
  note: 'ব্যক্তিগত নোট',
};

const KIND_LABELS_EN: Record<XonaActionProposal['kind'], string> = {
  overtime: 'Overtime Entry',
  attendance: 'Daily Attendance',
  expense: 'Expense Entry',
  income: 'Salary / Income',
  loan: 'Loan Entry',
  reminder: 'Reminder',
  alarm: 'Alarm',
  note: 'Personal Note',
};

export const XonaActionCard: React.FC<XonaActionCardProps> = ({
  proposal,
  todayISO,
  lang,
  profile,
  isBusy = false,
  onConfirm,
  onCancel,
  onFridayHolidayChoice,
}) => {
  const isBn = lang === 'bn';
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<XonaActionProposal>(proposal);

  const confirmText = formatProposalConfirmQuestion(draft, todayISO, lang);
  const isDelete = draft.operation === 'delete';
  const isUpdate = draft.operation === 'update';
  const duplicateWarn = isBn ? draft.duplicateWarningBn : draft.duplicateWarningEn;
  const oldSummary = isBn ? draft.oldValueSummaryBn : draft.oldValueSummaryEn;
  const dateWithWeekday = formatXonaShortDate(draft.date, todayISO, lang);
  const kindTitle = isBn ? KIND_LABELS_BN[draft.kind] : KIND_LABELS_EN[draft.kind];

  const updateOvertimeHours = (raw: string) => {
    const num = Math.max(0, Math.min(16, Number(raw) || 0));
    const wageBase = profile.otWageBase === 'gross' ? profile.grossSalary : profile.basicSalary;
    const customRate =
      profile.otCalculationMode === 'manual' && Number(profile.otCustomHourlyRate) > 0
        ? Number(profile.otCustomHourlyRate)
        : undefined;
    const est = calculateOvertimeEstimate(
      wageBase,
      profile.otDivisor || 208,
      profile.otMultiplier || 2,
      num,
      customRate
    );
    const rate = est.hourlyRate > 0 ? est.hourlyRate : getEffectiveHourlyOtRate(profile);
    const earn = est.estimatedEarnings > 0 ? est.estimatedEarnings : roundCurrency(rate * num);
    setDraft((prev) => ({
      ...prev,
      hours: roundCurrency(num),
      hourlyRate: rate,
      estimatedEarnings: earn,
    }));
  };

  const handleConfirmClick = () => {
    if (draft.kind === 'overtime' && (!draft.hours || draft.hours <= 0)) return;
    if (
      (draft.kind === 'expense' || draft.kind === 'income' || draft.kind === 'loan') &&
      (!draft.amount || draft.amount <= 0)
    ) {
      return;
    }
    onConfirm(draft);
  };

  const primaryLabel = isDelete
    ? isBn
      ? 'হ্যাঁ মুছুন'
      : 'Yes, Delete'
    : isUpdate
    ? isBn
      ? 'হ্যাঁ বদলান'
      : 'Yes, Update'
    : isBn
    ? 'হ্যাঁ যোগ করুন'
    : 'Yes, Add';

  const heroValue =
    draft.kind === 'overtime'
      ? formatExactHours(draft.hours || 0, lang)
      : draft.kind === 'expense' || draft.kind === 'income' || draft.kind === 'loan'
      ? formatBDT(draft.amount || 0, lang)
      : draft.kind === 'attendance'
      ? getAttendanceStatusLabel(draft.attendanceStatus || 'present', lang)
      : draft.kind === 'alarm'
      ? formatTime12hSimple(draft.alarmTime || '07:00', lang)
      : '';

  return (
    <div
      data-testid="xona-confirm-card"
      className={`rounded-[22px] p-4 shadow-[0_12px_32px_-12px_rgba(6,78,59,0.22)] border space-y-3 ${
        isDelete
          ? 'bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-900'
          : 'bg-white dark:bg-slate-800 border-[#A7F3D0] dark:border-emerald-800/80'
      }`}
    >
      {/* Top quiet kicker + date & weekday */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              isDelete
                ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200'
                : 'bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-300'
            }`}
          >
            {isDelete ? <Trash2 className="w-5 h-5" /> : <Calendar className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-semibold text-[#047857] dark:text-emerald-300 leading-snug">
              {kindTitle} · {dateWithWeekday}
            </p>
            <p
              data-testid="xona-confirm-question"
              className="text-[15.5px] font-extrabold text-slate-900 dark:text-white leading-[1.48] mt-0.5 break-words"
            >
              {confirmText}
            </p>
          </div>
        </div>
      </div>

      {/* Prominent Amount / Hours / Status Summary Strip */}
      {!isDelete && (heroValue || draft.kind === 'overtime') && (
        <div className="pt-2.5 pb-2 border-t border-b border-slate-100 dark:border-slate-700/80 flex items-baseline justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              {draft.kind === 'overtime'
                ? isBn
                  ? `আনুমানিক ওটি আয় (${formatBDT(draft.hourlyRate || 0, lang)}/ঘণ্টা)`
                  : `Est. OT pay (${formatBDT(draft.hourlyRate || 0, lang)}/hr)`
                : draft.kind === 'expense'
                ? isBn
                  ? `খাত: ${getExpenseCategoryLabel(draft.expenseCategory || 'other', lang)}`
                  : `Category: ${getExpenseCategoryLabel(draft.expenseCategory || 'other', lang)}`
                : draft.kind === 'income'
                ? isBn
                  ? `মাধ্যম: ${getPaymentMethodLabel(draft.paymentMethod || 'cash', lang)}`
                  : `Method: ${getPaymentMethodLabel(draft.paymentMethod || 'cash', lang)}`
                : draft.kind === 'loan'
                ? isBn
                  ? `${draft.personName || 'অজানা ব্যক্তি'} · ${draft.loanDirection === 'borrowed' ? 'ধার নিলাম' : 'ধার দিলাম'}`
                  : `${draft.personName || 'Unknown'} · ${draft.loanDirection === 'borrowed' ? 'Borrowed' : 'Lent'}`
                : draft.kind === 'alarm'
                ? draft.title || (isBn ? 'ডিউটি অ্যালার্ম' : 'Duty Alarm')
                : isBn
                ? 'রেকর্ডের অবস্থা'
                : 'Selected status'}
            </p>
            {draft.kind === 'overtime' && (
              <p className="text-[15px] font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums mt-0.5">
                {formatBDT(draft.estimatedEarnings || 0, lang)}
              </p>
            )}
          </div>
          {heroValue && (
            <strong className="text-[20px] font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums leading-none shrink-0">
              {heroValue}
            </strong>
          )}
        </div>
      )}

      {/* Safety reminder */}
      <p className="text-[12px] text-slate-500 dark:text-slate-400">
        {isBn
          ? 'আপনি নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।'
          : 'Nothing will be saved until you confirm.'}
      </p>

      {/* Old vs New Comparison / Duplicate Warning */}
      {(duplicateWarn || oldSummary) && (
        <div
          data-testid="xona-duplicate-warning"
          className="px-3 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/80 space-y-2 text-[13px] text-amber-900 dark:text-amber-200"
        >
          {oldSummary && !isDelete && heroValue ? (
            <div className="grid grid-cols-2 gap-2" data-testid="xona-old-vs-new">
              <div className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200/70 dark:border-amber-800/60 px-2.5 py-2 min-w-0">
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {isBn ? 'আগের মান' : 'Old'}
                </div>
                <div className="text-[13px] font-bold text-slate-700 dark:text-slate-300 line-through break-words leading-snug mt-0.5 tabular-nums">
                  {oldSummary}
                </div>
              </div>
              <div className="rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800/70 px-2.5 py-2 min-w-0">
                <div className="text-[11px] font-bold text-[#047857] dark:text-emerald-300">
                  {isBn ? 'নতুন মান' : 'New'}
                </div>
                <div className="text-[14px] font-extrabold text-[#064E3B] dark:text-emerald-200 break-words leading-snug mt-0.5 tabular-nums">
                  {heroValue}
                </div>
              </div>
            </div>
          ) : (
            oldSummary && (
              <div className="flex items-start gap-2 leading-snug font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                  {isBn ? 'আগের মান: ' : 'Previous value: '}
                  {oldSummary}
                </div>
              </div>
            )
          )}
          {duplicateWarn && (
            <div className="flex items-start gap-2 leading-snug">
              {!(oldSummary && isDelete) && (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              )}
              <div className="min-w-0">{duplicateWarn}</div>
            </div>
          )}
        </div>
      )}

      {/* Friday Weekly Holiday Choice (NEVER blocked!) */}
      {draft.fridayChoiceNeeded && !isDelete && (
        <div
          data-testid="xona-friday-choice"
          className="px-3 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-950/45 border border-sky-200 dark:border-sky-800 space-y-2.5 text-[13px] text-sky-900 dark:text-sky-200"
        >
          <p className="font-bold leading-snug">
            {isBn
              ? 'শুক্রবার সাধারণত সাপ্তাহিক ছুটি — তবে বন্ধ করা হয়নি। কীভাবে সেভ করবেন?'
              : 'Friday is usually a weekly holiday (not blocked). How should it be saved?'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (draft.kind === 'attendance') {
                  onConfirm({ ...draft, attendanceStatus: 'present', fridayChoiceNeeded: false });
                } else {
                  onConfirm({ ...draft, fridayChoiceNeeded: false });
                }
              }}
              className="min-h-[44px] px-2.5 rounded-xl bg-[#059669] hover:bg-[#064E3B] text-white font-bold text-[13px] cursor-pointer transition-colors"
            >
              {isBn ? 'উপস্থিত + ওটি' : 'Present + OT'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (onFridayHolidayChoice) {
                  onFridayHolidayChoice(draft);
                } else {
                  onConfirm({
                    ...draft,
                    kind: 'attendance',
                    attendanceStatus: 'weekly_holiday',
                    fridayChoiceNeeded: false,
                  });
                }
              }}
              className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-100 font-bold text-[13px] cursor-pointer transition-colors"
            >
              {isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday'}
            </button>
          </div>
        </div>
      )}

      {/* Inline Quick Editor when [বদলান] is tapped */}
      {isEditing && !isDelete && (
        <div
          data-testid="xona-edit-fields"
          className="pt-3 border-t border-slate-100 dark:border-slate-700/80 space-y-2.5 text-[14px]"
        >
          {draft.kind !== 'alarm' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'তারিখ' : 'Date'}
              </span>
              <input
                type="date"
                value={draft.date}
                max={
                  draft.kind === 'reminder' || draft.kind === 'note' ? undefined : todayISO
                }
                onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
          )}

          {draft.kind === 'overtime' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours'}
              </span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="16"
                value={draft.hours ?? ''}
                onChange={(e) => updateOvertimeHours(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
              />
              <span className="text-[12px] text-slate-500 dark:text-slate-400">
                {formatExactHours(draft.hours || 0, lang)} · {formatBDT(draft.estimatedEarnings || 0, lang)}
              </span>
            </label>
          )}

          {draft.kind === 'attendance' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'হাজিরার ধরন' : 'Attendance Status'}
              </span>
              <select
                value={draft.attendanceStatus || 'present'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    attendanceStatus: e.target.value as AttendanceStatus,
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {ATTENDANCE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {getAttendanceStatusLabel(st, lang)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {(draft.kind === 'expense' || draft.kind === 'income' || draft.kind === 'loan') && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'টাকার পরিমাণ (পয়সাসহ)' : 'Amount (exact paisa)'}
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={draft.amount ?? ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    amount: roundCurrency(Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
              />
            </label>
          )}

          {draft.kind === 'expense' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'খরচের খাত' : 'Category'}
              </span>
              <select
                value={draft.expenseCategory || 'other'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    expenseCategory: e.target.value as ExpenseCategory,
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getExpenseCategoryLabel(cat, lang)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {draft.kind === 'income' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
              </span>
              <select
                value={draft.paymentMethod || 'cash'}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    paymentMethod: e.target.value as PaymentMethod,
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {getPaymentMethodLabel(m, lang)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {draft.kind === 'loan' && (
            <>
              <label className="block space-y-1">
                <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'ব্যক্তির নাম' : 'Person Name'}
                </span>
                <input
                  type="text"
                  value={draft.personName || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, personName: e.target.value }))
                  }
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'ধরন' : 'Direction'}
                </span>
                <select
                  value={draft.loanDirection || 'borrowed'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      loanDirection: e.target.value as PersonalLoanDirection,
                    }))
                  }
                  className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="borrowed">{isBn ? 'ধার নিলাম (আমি দেব)' : 'Borrowed (I owe)'}</option>
                  <option value="lent">{isBn ? 'ধার দিলাম (আমি পাব)' : 'Lent (Owed to me)'}</option>
                </select>
              </label>
            </>
          )}

          {draft.kind === 'alarm' && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'সময়' : 'Time'}
              </span>
              <input
                type="time"
                value={draft.alarmTime || '07:00'}
                onChange={(e) => setDraft((prev) => ({ ...prev, alarmTime: e.target.value }))}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
          )}

          {(draft.kind === 'reminder' ||
            draft.kind === 'note' ||
            draft.kind === 'alarm' ||
            draft.kind === 'expense') && (
            <label className="block space-y-1">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'বিবরণ / শিরোনাম' : 'Title / Note'}
              </span>
              <input
                type="text"
                value={draft.title || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    title: e.target.value,
                    notes: draft.kind === 'expense' ? e.target.value : prev.notes,
                  }))
                }
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </label>
          )}
        </div>
      )}

      {/* Primary Action Row: 48px touch targets, crystal-clear Bangla labels */}
      <div className="space-y-2 pt-0.5">
        <button
          type="button"
          data-testid="xona-confirm-yes-btn"
          disabled={isBusy}
          onClick={handleConfirmClick}
          className={`w-full min-h-[48px] px-4 rounded-2xl text-white font-extrabold text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors active:scale-[0.98] ${
            isDelete
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-gradient-to-r from-[#064E3B] to-[#059669] hover:from-[#064E3B] hover:to-[#047857]'
          }`}
        >
          {isDelete ? <Trash2 className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
          <span>{primaryLabel}</span>
        </button>

        <div className={`grid gap-2 ${isDelete ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {!isDelete && (
            <button
              type="button"
              data-testid="xona-confirm-edit-btn"
              disabled={isBusy}
              onClick={() => setIsEditing((v) => !v)}
              className="min-h-[48px] px-3 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200 font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Edit3 className="w-4 h-4 shrink-0" />
              <span>{isEditing ? (isBn ? 'সম্পাদনা শেষ' : 'Done') : isBn ? 'বদলান' : 'Edit'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="xona-confirm-no-btn"
            disabled={isBusy}
            onClick={onCancel}
            className="min-h-[48px] px-3 rounded-2xl bg-slate-100 dark:bg-slate-700/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'না' : 'No'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface XonaUndoToastProps {
  message: string;
  lang: Language;
  secondsLeft: number;
  isSheetOpen?: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}

export const XonaUndoToast: React.FC<XonaUndoToastProps> = ({
  message,
  lang,
  secondsLeft,
  isSheetOpen = false,
  onUndo,
  onDismiss,
}) => {
  const isBn = lang === 'bn';
  const mobilePosClass = isSheetOpen ? 'top-12 md:top-auto md:bottom-6' : 'bottom-[88px] md:bottom-6';
  return (
    <div
      role="status"
      data-testid="xona-undo-toast"
      className={`fixed left-3 right-3 md:left-auto md:right-5 md:max-w-sm ${mobilePosClass} z-[60] rounded-[20px] bg-slate-900 dark:bg-slate-800 border border-emerald-500/40 text-white shadow-2xl px-4 py-3 flex items-center justify-between gap-3 no-print`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold leading-snug break-words">{message}</p>
        <p className="text-[12px] text-emerald-300 mt-0.5 tabular-nums">
          {isBn
            ? `${toBengaliDigits(secondsLeft)} সেকেন্ডের মধ্যে ফেরানো যাবে`
            : `Undo available (${secondsLeft}s)`}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="xona-undo-btn"
          onClick={onUndo}
          className="min-h-[42px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-extrabold text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isBn ? 'ফেরান' : 'Undo'}</span>
        </button>
        <button
          type="button"
          aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
          onClick={onDismiss}
          className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
