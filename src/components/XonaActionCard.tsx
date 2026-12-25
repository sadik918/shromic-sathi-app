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
      ? 'হ্যাঁ আপডেট করুন'
      : 'Yes, Update'
    : isBn
    ? 'হ্যাঁ যোগ করুন'
    : 'Yes, Add';

  return (
    <div
      data-testid="xona-confirm-card"
      className={`rounded-[18px] border p-3.5 shadow-sm space-y-2.5 ${
        isDelete
          ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900'
          : 'bg-emerald-50/90 dark:bg-slate-800 border-[#A7F3D0] dark:border-emerald-800'
      }`}
    >
      {/* Question Heading */}
      <div className="flex items-start gap-2">
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
            isDelete
              ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200'
              : 'bg-[#059669] text-white'
          }`}
        >
          {isDelete ? <Trash2 className="w-3.5 h-3.5" /> : <Calendar className="w-3.5 h-3.5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p
            data-testid="xona-confirm-question"
            className="text-[14px] font-extrabold text-slate-900 dark:text-white leading-snug break-words"
          >
            {confirmText}
          </p>
          <p className="text-[11.5px] font-medium text-slate-600 dark:text-slate-300 mt-0.5">
            {isBn ? 'নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।' : 'Nothing is saved until you confirm.'}
          </p>
        </div>
      </div>

      {/* Exact Calculation / Preview Line */}
      {draft.kind === 'overtime' && !isDelete && (
        <div className="px-2.5 py-2 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-[12.5px]">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn ? 'আনুমানিক ওটি আয়' : 'Est. OT pay'} (
            {formatBDT(draft.hourlyRate || 0, lang)}/
            {isBn ? 'ঘণ্টা' : 'hr'})
          </span>
          <strong className="text-[#064E3B] dark:text-emerald-300 font-extrabold">
            {formatBDT(draft.estimatedEarnings || 0, lang)}
          </strong>
        </div>
      )}

      {draft.kind === 'income' && !isDelete && (
        <div className="px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-[12.5px]">
          <span className="text-slate-600 dark:text-slate-300">
            {isBn ? 'মাধ্যম' : 'Method'}:{' '}
            <strong>{getPaymentMethodLabel(draft.paymentMethod || 'cash', lang)}</strong>
          </span>
          <strong className="text-[#064E3B] dark:text-emerald-300">
            {formatBDT(draft.amount || 0, lang)}
          </strong>
        </div>
      )}

      {draft.kind === 'alarm' && !isDelete && (
        <div className="px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-900/70 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-[12.5px]">
          <span className="text-slate-600 dark:text-slate-300">{draft.title}</span>
          <strong className="text-[#064E3B] dark:text-emerald-300">
            {formatTime12hSimple(draft.alarmTime || '07:00', lang)}
          </strong>
        </div>
      )}

      {/* Old Value / Duplicate Warning Banner */}
      {(duplicateWarn || oldSummary) && (
        <div
          data-testid="xona-duplicate-warning"
          className="px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-[12px] text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="min-w-0 leading-snug">
            {oldSummary && (
              <div className="font-bold">
                {isBn ? 'আগের মান: ' : 'Old value: '}
                {oldSummary}
              </div>
            )}
            {duplicateWarn && <div>{duplicateWarn}</div>}
          </div>
        </div>
      )}

      {/* Friday Weekly Holiday Choice (NEVER blocked!) */}
      {draft.fridayChoiceNeeded && !isDelete && (
        <div
          data-testid="xona-friday-choice"
          className="px-2.5 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/45 border border-sky-200 dark:border-sky-800 space-y-2 text-[12px] text-sky-900 dark:text-sky-200"
        >
          <p className="font-bold leading-snug">
            {isBn
              ? 'শুক্রবার সাপ্তাহিক ছুটি — এটি বন্ধ করা হয়নি। কীভাবে রেকর্ড করবেন?'
              : 'Friday is your weekly holiday (not blocked). How should it be saved?'}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (draft.kind === 'attendance') {
                  onConfirm({ ...draft, attendanceStatus: 'present', fridayChoiceNeeded: false });
                } else {
                  onConfirm({ ...draft, fridayChoiceNeeded: false });
                }
              }}
              className="min-h-[38px] px-2 rounded-lg bg-[#059669] text-white font-bold text-[12px] cursor-pointer"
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
              className="min-h-[38px] px-2 rounded-lg bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-100 font-bold text-[12px] cursor-pointer"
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
          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-2 text-[12.5px]"
        >
          {draft.kind !== 'alarm' && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'তারিখ' : 'Date'}
              </span>
              <input
                type="date"
                value={draft.date}
                max={
                  draft.kind === 'reminder' || draft.kind === 'note' ? undefined : todayISO
                }
                onChange={(e) => setDraft((prev) => ({ ...prev, date: e.target.value }))}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </label>
          )}

          {draft.kind === 'overtime' && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours'}
              </span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="16"
                value={draft.hours ?? ''}
                onChange={(e) => updateOvertimeHours(e.target.value)}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <span className="text-[11px] text-slate-500">
                {formatExactHours(draft.hours || 0, lang)} · {formatBDT(draft.estimatedEarnings || 0, lang)}
              </span>
            </label>
          )}

          {draft.kind === 'attendance' && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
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
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
              <span className="font-bold text-slate-700 dark:text-slate-300">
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
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </label>
          )}

          {draft.kind === 'expense' && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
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
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
              <span className="font-bold text-slate-700 dark:text-slate-300">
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
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'ব্যক্তির নাম' : 'Person Name'}
                </span>
                <input
                  type="text"
                  value={draft.personName || ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, personName: e.target.value }))
                  }
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">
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
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="borrowed">{isBn ? 'ধার নিলাম (আমি দেব)' : 'Borrowed (I owe)'}</option>
                  <option value="lent">{isBn ? 'ধার দিলাম (আমি পাব)' : 'Lent (Owed to me)'}</option>
                </select>
              </label>
            </>
          )}

          {draft.kind === 'alarm' && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'সময়' : 'Time'}
              </span>
              <input
                type="time"
                value={draft.alarmTime || '07:00'}
                onChange={(e) => setDraft((prev) => ({ ...prev, alarmTime: e.target.value }))}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </label>
          )}

          {(draft.kind === 'reminder' ||
            draft.kind === 'note' ||
            draft.kind === 'alarm' ||
            draft.kind === 'expense') && (
            <label className="block space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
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
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </label>
          )}
        </div>
      )}

      {/* Action Buttons: [হ্যাঁ যোগ করুন] [বদলান] [না] */}
      <div className={`grid gap-2 ${isDelete ? 'grid-cols-2' : 'grid-cols-3'}`}>
        <button
          type="button"
          data-testid="xona-confirm-yes-btn"
          disabled={isBusy}
          onClick={handleConfirmClick}
          className={`min-h-[44px] px-2 rounded-xl text-white font-extrabold text-[12.5px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 ${
            isDelete ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#059669] hover:bg-[#064E3B]'
          }`}
        >
          {isDelete ? <Trash2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
          <span className="truncate">{primaryLabel}</span>
        </button>

        {!isDelete && (
          <button
            type="button"
            data-testid="xona-confirm-edit-btn"
            disabled={isBusy}
            onClick={() => setIsEditing((v) => !v)}
            className="min-h-[44px] px-2 rounded-xl bg-white dark:bg-slate-900 border border-[#A7F3D0] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 font-bold text-[12.5px] flex items-center justify-center gap-1 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditing ? (isBn ? 'বন্ধ' : 'Done') : isBn ? 'বদলান' : 'Edit'}</span>
          </button>
        )}

        <button
          type="button"
          data-testid="xona-confirm-no-btn"
          disabled={isBusy}
          onClick={onCancel}
          className="min-h-[44px] px-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[12.5px] flex items-center justify-center gap-1 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>{isBn ? 'না' : 'No'}</span>
        </button>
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
  const mobilePosClass = isSheetOpen ? 'top-12 md:top-auto md:bottom-6' : 'bottom-[84px] md:bottom-6';
  return (
    <div
      role="status"
      data-testid="xona-undo-toast"
      className={`fixed left-3 right-3 md:left-auto md:right-5 md:max-w-sm ${mobilePosClass} z-[60] rounded-[16px] bg-slate-900 dark:bg-slate-800 border border-emerald-500/40 text-white shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 no-print`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-bold leading-snug break-words">{message}</p>
        <p className="text-[11px] text-emerald-300">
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
          className="min-h-[38px] px-3 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-extrabold text-[12px] inline-flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isBn ? 'Undo' : 'Undo'}</span>
        </button>
        <button
          type="button"
          aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
          onClick={onDismiss}
          className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
