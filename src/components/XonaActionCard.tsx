import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BellRing,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  HandCoins,
  RotateCcw,
  ShoppingBasket,
  StickyNote,
  Trash2,
  Wallet,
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
  recomputeXonaProposalForDate,
  type XonaActionProposal,
  type XonaDataSnapshot,
} from '../utils/xonaActions';

interface XonaActionCardProps {
  proposal: XonaActionProposal;
  todayISO: string;
  lang: Language;
  profile: WorkerProfile;
  snapshot?: XonaDataSnapshot;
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

function isBazarProposal(p: XonaActionProposal): boolean {
  if (p.kind !== 'expense') return false;
  if (p.items && p.items.length >= 2) return true;
  return (
    p.expenseCategory === 'food' &&
    /(বাজার|চাল|ডাল|সবজি|মাছ|মাংস|bazar|grocery)/i.test(`${p.title || ''} ${p.rawTranscript || ''}`)
  );
}

function getKindMeta(proposal: XonaActionProposal, isBn: boolean): {
  title: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
} {
  if (proposal.operation === 'delete') {
    return {
      title: isBn ? 'এন্ট্রি মুছবেন?' : 'Delete entry?',
      subtitle: isBn ? 'নিশ্চিত করার আগে যাচাই করুন' : 'Review before deleting',
      Icon: Trash2,
    };
  }
  if (proposal.kind === 'overtime') {
    return {
      title: isBn ? 'ওভারটাইম' : 'Overtime',
      subtitle: isBn ? 'নিশ্চিত করলে ওভারটাইমে যোগ হবে' : 'Confirm to save overtime',
      Icon: Clock,
    };
  }
  if (isBazarProposal(proposal)) {
    return {
      title: isBn ? 'বাজার' : 'Bazar / Grocery',
      subtitle:
        proposal.items && proposal.items.length >= 2
          ? isBn
            ? `${toBengaliDigits(proposal.items.length)}টি পণ্যের তালিকা`
            : `${proposal.items.length} items listed`
          : isBn
          ? 'নিশ্চিত করলে খরচে যোগ হবে'
          : 'Confirm to save grocery expense',
      Icon: ShoppingBasket,
    };
  }
  if (proposal.kind === 'expense') {
    return {
      title: isBn ? 'খরচ' : 'Expense',
      subtitle: getExpenseCategoryLabel(proposal.expenseCategory || 'other', isBn ? 'bn' : 'en'),
      Icon: Wallet,
    };
  }
  if (proposal.kind === 'attendance') {
    return {
      title: isBn ? 'হাজিরা' : 'Attendance',
      subtitle: isBn ? 'দৈনিক উপস্থিতির রেকর্ড' : 'Daily attendance record',
      Icon: CalendarCheck2,
    };
  }
  if (proposal.kind === 'income') {
    return {
      title: isBn ? 'বেতন ও আয়' : 'Income',
      subtitle: getPaymentMethodLabel(proposal.paymentMethod || 'cash', isBn ? 'bn' : 'en'),
      Icon: Banknote,
    };
  }
  if (proposal.kind === 'loan') {
    return {
      title: isBn ? 'ধার-দেনা' : 'Loan',
      subtitle: isBn
        ? proposal.loanDirection === 'borrowed'
          ? 'ধার নিলাম (আমি দেব)'
          : 'ধার দিলাম (আমি পাব)'
        : proposal.loanDirection === 'borrowed'
        ? 'Borrowed (I owe)'
        : 'Lent (Owed to me)',
      Icon: HandCoins,
    };
  }
  if (proposal.kind === 'alarm') {
    return {
      title: isBn ? 'অ্যালার্ম' : 'Alarm',
      subtitle: isBn ? 'ডিউটির রিমাইন্ডার সময়' : 'Duty wake-up alarm',
      Icon: AlarmClock,
    };
  }
  if (proposal.kind === 'reminder') {
    return {
      title: isBn ? 'রিমাইন্ডার' : 'Reminder',
      subtitle: isBn ? 'সময়মতো মনে করিয়ে দেবে' : 'Scheduled reminder',
      Icon: BellRing,
    };
  }
  return {
    title: isBn ? 'নোট' : 'Note',
    subtitle: isBn ? 'ব্যক্তিগত হিসাবের নোট' : 'Personal note',
    Icon: StickyNote,
  };
}

export const XonaActionCard: React.FC<XonaActionCardProps> = ({
  proposal,
  todayISO,
  lang,
  profile,
  snapshot,
  isBusy = false,
  onConfirm,
  onCancel,
  onFridayHolidayChoice,
}) => {
  const isBn = lang === 'bn';
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<XonaActionProposal>(proposal);
  const [fridayChoice, setFridayChoice] = useState<'work' | 'holiday'>(
    proposal.attendanceStatus === 'weekly_holiday' ? 'holiday' : 'work'
  );

  const effectiveSnapshot = useMemo<XonaDataSnapshot>(
    () =>
      snapshot || {
        todayISO,
        currentMonthISO: todayISO.slice(0, 7),
        selectedMonth: todayISO.slice(0, 7),
        profile,
        overtime: [],
        salaryRecords: [],
        payments: [],
        attendance: [],
        expenses: [],
        loans: [],
        reminders: [],
        alarms: [],
      },
    [profile, snapshot, todayISO]
  );

  // Sync draft when proposal updates externally (e.g. chat date correction "তারিখ ভুল, গতকাল ছিল")
  useEffect(() => {
    setDraft(proposal);
    setFridayChoice(proposal.attendanceStatus === 'weekly_holiday' ? 'holiday' : 'work');
  }, [proposal]);

  const isDelete = draft.operation === 'delete';
  const isUpdate = draft.operation === 'update';
  const isFutureBlocked = Boolean(
    draft.isFutureRestricted && !draft.plannedFutureConfirmed && !isDelete
  );
  const duplicateWarn = isBn ? draft.duplicateWarningBn : draft.duplicateWarningEn;
  const oldSummary = isBn ? draft.oldValueSummaryBn : draft.oldValueSummaryEn;
  const futureWarn = isBn ? draft.futureWarningBn : draft.futureWarningEn;
  const dateWithWeekday = formatXonaShortDate(draft.date, todayISO, lang);
  const { title: kindTitle, subtitle: kindSubtitle, Icon: KindIcon } = getKindMeta(draft, isBn);
  const confirmText = formatProposalConfirmQuestion(draft, todayISO, lang);

  const hasBazarItems = Boolean(draft.items && draft.items.length >= 2 && !isDelete);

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
    if (isFutureBlocked) return;
    if (draft.fridayChoiceNeeded && !isDelete) {
      if (fridayChoice === 'holiday') {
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
        return;
      }
      if (draft.kind === 'attendance') {
        onConfirm({ ...draft, attendanceStatus: 'present', fridayChoiceNeeded: false });
      } else {
        onConfirm({ ...draft, fridayChoiceNeeded: false });
      }
      return;
    }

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
      ? 'হ্যাঁ, মুছুন'
      : 'Yes, Delete'
    : draft.isFutureRestricted && draft.plannedFutureConfirmed
    ? isBn
      ? 'হ্যাঁ, পরিকল্পিত যোগ করুন'
      : 'Yes, Add Planned'
    : isUpdate
    ? isBn
      ? 'হ্যাঁ, বদলান'
      : 'Yes, Update'
    : isBn
    ? 'হ্যাঁ, যোগ করুন'
    : 'Yes, Add';

  const heroValue =
    draft.kind === 'overtime'
      ? formatExactHours(draft.hours || 0, lang)
      : draft.kind === 'expense' || draft.kind === 'income' || draft.kind === 'loan'
      ? formatBDT(draft.amount || 0, lang)
      : draft.kind === 'attendance'
      ? getAttendanceStatusLabel(
          draft.fridayChoiceNeeded
            ? fridayChoice === 'holiday'
              ? 'weekly_holiday'
              : 'present'
            : draft.attendanceStatus || 'present',
          lang
        )
      : draft.kind === 'alarm'
      ? formatTime12hSimple(draft.alarmTime || '07:00', lang)
      : '';

  const heroSubLabel =
    draft.kind === 'overtime'
      ? isBn
        ? `আনুমানিক ওটি আয়: ${formatBDT(draft.estimatedEarnings || 0, lang)} (${formatBDT(
            draft.hourlyRate || 0,
            lang
          )}/ঘণ্টা)`
        : `Est. OT pay: ${formatBDT(draft.estimatedEarnings || 0, lang)} (${formatBDT(
            draft.hourlyRate || 0,
            lang
          )}/hr)`
      : draft.kind === 'expense'
      ? hasBazarItems
        ? isBn
          ? `মোট ${toBengaliDigits(draft.items!.length)}টি পণ্যের খরচ`
          : `Total for ${draft.items!.length} items`
        : isBn
        ? `খাত: ${getExpenseCategoryLabel(draft.expenseCategory || 'other', lang)}`
        : `Category: ${getExpenseCategoryLabel(draft.expenseCategory || 'other', lang)}`
      : draft.kind === 'income'
      ? isBn
        ? `মাধ্যম: ${getPaymentMethodLabel(draft.paymentMethod || 'cash', lang)}`
        : `Method: ${getPaymentMethodLabel(draft.paymentMethod || 'cash', lang)}`
      : draft.kind === 'loan'
      ? `${draft.personName || (isBn ? 'অজানা ব্যক্তি' : 'Unknown')}`
      : draft.kind === 'alarm'
      ? draft.title || (isBn ? 'ডিউটি অ্যালার্ম' : 'Duty Alarm')
      : draft.kind === 'attendance'
      ? isBn
        ? 'উপস্থিতির অবস্থা'
        : 'Attendance status'
      : '';

  const smallNoteText = (() => {
    if (draft.kind === 'reminder' || draft.kind === 'note') {
      return draft.title || draft.notes || confirmText;
    }
    if (hasBazarItems) {
      return isBn ? 'নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।' : 'Nothing saves until you confirm.';
    }
    const raw = (draft.notes || draft.title || '').trim();
    if (raw && raw !== kindTitle && raw.length <= 96) {
      return isBn ? `নোট: ${raw}` : `Note: ${raw}`;
    }
    return isBn ? 'নিশ্চিত না করা পর্যন্ত কিছুই সেভ হবে না।' : 'Nothing saves until you confirm.';
  })();

  return (
    <div
      data-testid="xona-confirm-card"
      className={`rounded-[20px] overflow-hidden border transition-colors ${
        isDelete
          ? 'bg-white dark:bg-slate-800 border-rose-200 dark:border-rose-900/80 shadow-[0_14px_34px_-14px_rgba(190,18,60,0.28)] dark:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)]'
          : 'bg-white dark:bg-slate-800 border-emerald-200/90 dark:border-emerald-800/70 shadow-[0_14px_34px_-14px_rgba(6,78,59,0.3)] dark:shadow-[0_14px_34px_-14px_rgba(0,0,0,0.55)]'
      }`}
    >
      {/* Gradient Emerald Header (Icon + Title + Date/Weekday Chip) */}
      <div
        className={`px-4 py-3.5 text-white ${
          isDelete
            ? 'bg-gradient-to-br from-rose-800 via-rose-700 to-rose-600'
            : 'bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669]'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-white/18 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0">
              <KindIcon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h4 className="text-[16px] font-extrabold leading-tight tracking-tight truncate">
                {kindTitle}
              </h4>
              <p className="text-[11.5px] font-medium text-emerald-50/90 leading-snug truncate mt-0.5">
                {kindSubtitle}
              </p>
            </div>
          </div>

          <span
            data-testid="xona-confirm-date-chip"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/16 border border-white/22 text-[11.5px] font-bold text-white leading-none whitespace-nowrap max-w-full"
          >
            <Calendar className="w-3.5 h-3.5 shrink-0 text-emerald-100" />
            <span className="truncate">{dateWithWeekday}</span>
          </span>
        </div>
      </div>

      {/* Balanced Card Body */}
      <div className="p-4 space-y-3.5">
        {/* Centered Big Amount / Hours / Status */}
        <div className="text-center py-2 px-2">
          {heroValue ? (
            <>
              <div
                data-testid="xona-confirm-hero"
                className={`text-[30px] sm:text-[34px] font-black leading-[1.12] tracking-tight tabular-nums break-words ${
                  isDelete
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-[#064E3B] dark:text-emerald-300'
                }`}
              >
                {heroValue}
              </div>
              {heroSubLabel && (
                <p className="mt-1.5 text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {heroSubLabel}
                </p>
              )}
            </>
          ) : (
            <p
              data-testid="xona-confirm-question"
              className="text-[15.5px] font-extrabold text-slate-900 dark:text-white leading-[1.45] break-words"
            >
              {confirmText}
            </p>
          )}
          {/* Accessible full question text for screen readers & assertions when hero is shown */}
          {heroValue && (
            <p
              data-testid="xona-confirm-question"
              className="mt-1 text-[12px] text-slate-500 dark:text-slate-400 leading-snug break-words"
            >
              {confirmText}
            </p>
          )}
        </div>

        {/* Itemized Bazar List Rows + Total */}
        {hasBazarItems && draft.items && (
          <div
            data-testid="xona-bazar-items"
            className="rounded-[14px] bg-[#FFFBF2] dark:bg-slate-900/60 border border-emerald-100 dark:border-slate-700/80 overflow-hidden"
          >
            <div className="divide-y divide-emerald-100/80 dark:divide-slate-700/70">
              {draft.items.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-[13.5px]"
                >
                  <span className="font-semibold text-slate-800 dark:text-slate-100 min-w-0 break-words">
                    {isBn ? `${toBengaliDigits(idx + 1)}. ` : `${idx + 1}. `}
                    {item.label}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-emerald-200 tabular-nums whitespace-nowrap shrink-0">
                    {formatBDT(item.amount, lang)}
                  </span>
                </div>
              ))}
            </div>
            <div className="px-3 py-2.5 bg-emerald-50/90 dark:bg-emerald-950/50 border-t border-emerald-200/70 dark:border-emerald-800/60 flex items-center justify-between gap-2">
              <span className="text-[13px] font-extrabold text-[#064E3B] dark:text-emerald-200">
                {isBn ? 'মোট' : 'Total'}
              </span>
              <span className="text-[15px] font-black text-[#064E3B] dark:text-emerald-200 tabular-nums whitespace-nowrap">
                {formatBDT(draft.amount || 0, lang)}
              </span>
            </div>
          </div>
        )}

        {/* Old vs New Two Mini Boxes with Center Arrow */}
        {oldSummary && !isDelete && heroValue && (
          <div
            data-testid="xona-old-vs-new"
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch gap-2"
          >
            <div className="rounded-[12px] bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-2.5 py-2 min-w-0 flex flex-col justify-center">
              <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 leading-none">
                {isBn ? 'আগের মান' : 'Old'}
              </span>
              <span className="mt-1 text-[13px] font-bold text-slate-700 dark:text-slate-300 line-through break-words leading-snug tabular-nums">
                {oldSummary}
              </span>
            </div>

            <div className="flex items-center justify-center shrink-0">
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-slate-700 border border-emerald-200 dark:border-slate-600 text-[#059669] dark:text-emerald-300 flex items-center justify-center"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="rounded-[12px] bg-emerald-50/90 dark:bg-emerald-950/55 border border-emerald-200 dark:border-emerald-800/70 px-2.5 py-2 min-w-0 flex flex-col justify-center">
              <span className="text-[11px] font-bold text-[#047857] dark:text-emerald-300 leading-none">
                {isBn ? 'নতুন মান' : 'New'}
              </span>
              <span className="mt-1 text-[13.5px] font-extrabold text-[#064E3B] dark:text-emerald-200 break-words leading-snug tabular-nums">
                {heroValue}
              </span>
            </div>
          </div>
        )}

        {/* Delete Previous Value or Duplicate Warning */}
        {(duplicateWarn || (oldSummary && isDelete)) && (
          <div
            data-testid="xona-duplicate-warning"
            className="rounded-[12px] px-3 py-2.5 bg-amber-50 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-800/80 text-[12.5px] text-amber-900 dark:text-amber-200 space-y-1.5"
          >
            {oldSummary && isDelete && (
              <div className="flex items-start gap-2 font-bold leading-snug">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span className="min-w-0 break-words">
                  {isBn ? 'মুছে ফেলা হবে: ' : 'Will delete: '}
                  {oldSummary}
                </span>
              </div>
            )}
            {duplicateWarn && (
              <div className="flex items-start gap-2 leading-snug">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span className="min-w-0 break-words">{duplicateWarn}</span>
              </div>
            )}
          </div>
        )}

        {/* Friday Weekly Holiday Choice Chips (Designed Selected State, NEVER blocked!) */}
        {draft.fridayChoiceNeeded && !isDelete && (
          <div
            data-testid="xona-friday-choice"
            className="rounded-[14px] p-3 bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200/90 dark:border-sky-800/80 space-y-2.5"
          >
            <p className="text-[12.5px] font-bold text-sky-950 dark:text-sky-200 leading-snug">
              {isBn
                ? 'শুক্রবার সাধারণত সাপ্তাহিক ছুটি — কীভাবে সেভ করবেন বেছে নিন:'
                : 'Friday is usually a weekly holiday — choose how to save:'}
            </p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={isBn ? 'শুক্রবারের ধরন' : 'Friday mode'}>
              <button
                type="button"
                role="radio"
                aria-checked={fridayChoice === 'work'}
                data-testid="xona-friday-work-chip"
                onClick={() => setFridayChoice('work')}
                className={`min-h-[48px] px-2.5 rounded-[12px] text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all leading-tight ${
                  fridayChoice === 'work'
                    ? 'bg-[#064E3B] text-white border border-[#064E3B] shadow-[0_6px_14px_-6px_rgba(6,78,59,0.55)] ring-2 ring-[#059669]/35'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:border-emerald-400'
                }`}
              >
                {fridayChoice === 'work' && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{isBn ? 'উপস্থিত + ওটি' : 'Present + OT'}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={fridayChoice === 'holiday'}
                data-testid="xona-friday-holiday-chip"
                onClick={() => setFridayChoice('holiday')}
                className={`min-h-[48px] px-2.5 rounded-[12px] text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all leading-tight ${
                  fridayChoice === 'holiday'
                    ? 'bg-[#064E3B] text-white border border-[#064E3B] shadow-[0_6px_14px_-6px_rgba(6,78,59,0.55)] ring-2 ring-[#059669]/35'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 hover:border-emerald-400'
                }`}
              >
                {fridayChoice === 'holiday' && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Future Overtime/Attendance Warning + Explicit Block or Planned Choice */}
        {draft.isFutureRestricted && !isDelete && (
          <div
            data-testid="xona-future-warning"
            className="rounded-[14px] p-3 bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/80 space-y-2.5"
          >
            <div className="flex items-start gap-2 text-[12.5px] font-bold text-rose-900 dark:text-rose-200 leading-snug">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span className="min-w-0 break-words">
                {futureWarn ||
                  (isBn
                    ? 'ভবিষ্যতের তারিখে সাধারণ হাজিরা/ওভারটাইম যোগ করা যায় না।'
                    : 'Cannot normally save attendance/overtime for a future date.')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="xona-future-use-today-btn"
                onClick={() => {
                  setDraft((prev) =>
                    recomputeXonaProposalForDate(prev, todayISO, effectiveSnapshot)
                  );
                  setFridayChoice('work');
                }}
                className="min-h-[44px] px-3 rounded-[12px] bg-white dark:bg-slate-800 border border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-100 text-[12.5px] font-extrabold cursor-pointer hover:bg-rose-100/60 dark:hover:bg-rose-900/40 transition-colors"
              >
                {isBn ? 'আজকের তারিখ দিন' : 'Use Today’s Date'}
              </button>
              <button
                type="button"
                data-testid="xona-future-planned-btn"
                aria-pressed={Boolean(draft.plannedFutureConfirmed)}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    plannedFutureConfirmed: !prev.plannedFutureConfirmed,
                  }))
                }
                className={`min-h-[44px] px-3 rounded-[12px] text-[12.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  draft.plannedFutureConfirmed
                    ? 'bg-[#064E3B] text-white border border-[#064E3B] ring-2 ring-[#059669]/35'
                    : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 hover:border-emerald-400'
                }`}
              >
                {draft.plannedFutureConfirmed && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{isBn ? 'পরিকল্পিত হিসেবে যোগ করবো' : 'Add as Planned'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Small Note Line */}
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 text-center leading-snug break-words px-1">
          {smallNoteText}
        </p>

        {/* Inline Quick Editor when [বদলান] is tapped */}
        {isEditing && !isDelete && (
          <div
            data-testid="xona-edit-fields"
            className="pt-3 border-t border-slate-100 dark:border-slate-700/80 space-y-2.5 text-[14px]"
          >
            {draft.kind !== 'alarm' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'তারিখ' : 'Date'}
                </span>
                <input
                  type="date"
                  data-testid="xona-edit-date-input"
                  value={draft.date}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    if (!nextDate) return;
                    setDraft((prev) =>
                      recomputeXonaProposalForDate(prev, nextDate, effectiveSnapshot)
                    );
                    setFridayChoice('work');
                  }}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
            )}

            {draft.kind === 'overtime' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'ওভারটাইম ঘণ্টা' : 'Overtime Hours'}
                </span>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="16"
                  value={draft.hours ?? ''}
                  onChange={(e) => updateOvertimeHours(e.target.value)}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
                <span className="text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatExactHours(draft.hours || 0, lang)} ·{' '}
                  {formatBDT(draft.estimatedEarnings || 0, lang)}
                </span>
              </label>
            )}

            {draft.kind === 'attendance' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'হাজিরার ধরন' : 'Attendance Status'}
                </span>
                <select
                  value={draft.attendanceStatus || 'present'}
                  onChange={(e) => {
                    const nextStatus = e.target.value as AttendanceStatus;
                    setDraft((prev) =>
                      recomputeXonaProposalForDate(
                        { ...prev, attendanceStatus: nextStatus },
                        prev.date,
                        effectiveSnapshot
                      )
                    );
                    setFridayChoice(nextStatus === 'weekly_holiday' ? 'holiday' : 'work');
                  }}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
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
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'টাকার পরিমাণ (পয়সাসহ)' : 'Amount (exact paisa)'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={draft.amount ?? ''}
                  onChange={(e) => {
                    const amt = roundCurrency(Math.max(0, Number(e.target.value) || 0));
                    setDraft((prev) =>
                      recomputeXonaProposalForDate(
                        { ...prev, amount: amt },
                        prev.date,
                        effectiveSnapshot
                      )
                    );
                  }}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
              </label>
            )}

            {draft.kind === 'expense' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'খরচের খাত' : 'Category'}
                </span>
                <select
                  value={draft.expenseCategory || 'other'}
                  onChange={(e) => {
                    const cat = e.target.value as ExpenseCategory;
                    setDraft((prev) =>
                      recomputeXonaProposalForDate(
                        { ...prev, expenseCategory: cat },
                        prev.date,
                        effectiveSnapshot
                      )
                    );
                  }}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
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
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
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
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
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
                  <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                    {isBn ? 'ব্যক্তির নাম' : 'Person Name'}
                  </span>
                  <input
                    type="text"
                    value={draft.personName || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, personName: e.target.value }))
                    }
                    className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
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
                    className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="borrowed">
                      {isBn ? 'ধার নিলাম (আমি দেব)' : 'Borrowed (I owe)'}
                    </option>
                    <option value="lent">
                      {isBn ? 'ধার দিলাম (আমি পাব)' : 'Lent (Owed to me)'}
                    </option>
                  </select>
                </label>
              </>
            )}

            {draft.kind === 'alarm' && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'সময়' : 'Time'}
                </span>
                <input
                  type="time"
                  value={draft.alarmTime || '07:00'}
                  onChange={(e) => setDraft((prev) => ({ ...prev, alarmTime: e.target.value }))}
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
            )}

            {(draft.kind === 'reminder' ||
              draft.kind === 'note' ||
              draft.kind === 'alarm' ||
              draft.kind === 'expense') && (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-bold text-slate-700 dark:text-slate-300">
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
                  className="w-full min-h-[48px] px-3 rounded-[12px] border border-slate-300 dark:border-slate-600 bg-[#FFFBF2] dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </label>
            )}
          </div>
        )}

        {/* Action Buttons Row: Full Primary Emerald + Secondary Outline Edit & No (48px targets) */}
        <div className="space-y-2.5 pt-0.5">
          <button
            type="button"
            data-testid="xona-confirm-yes-btn"
            disabled={isBusy || isFutureBlocked}
            onClick={handleConfirmClick}
            className={`w-full min-h-[48px] px-4 rounded-[14px] text-white font-extrabold text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.98] whitespace-nowrap ${
              isDelete
                ? 'bg-gradient-to-r from-rose-700 to-rose-600 hover:from-rose-800 hover:to-rose-700 shadow-[0_8px_18px_-8px_rgba(190,18,60,0.5)]'
                : 'bg-gradient-to-r from-[#064E3B] via-[#047857] to-[#059669] hover:from-[#064E3B] hover:to-[#047857] shadow-[0_8px_18px_-8px_rgba(6,78,59,0.55)]'
            }`}
          >
            {isDelete ? (
              <Trash2 className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            <span>{primaryLabel}</span>
          </button>

          <div className={`grid gap-2.5 ${isDelete ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {!isDelete && (
              <button
                type="button"
                data-testid="xona-confirm-edit-btn"
                disabled={isBusy}
                onClick={() => setIsEditing((v) => !v)}
                className="min-h-[48px] px-3 rounded-[14px] bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200 font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Edit3 className="w-4 h-4 shrink-0" />
                <span>
                  {isEditing ? (isBn ? 'সম্পাদনা শেষ' : 'Done') : isBn ? 'বদলান' : 'Edit'}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="xona-confirm-no-btn"
              disabled={isBusy}
              onClick={onCancel}
              className="min-h-[48px] px-3 rounded-[14px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/70 text-slate-800 dark:text-slate-100 font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <X className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'না' : 'No'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface XonaSavedCardProps {
  title: string;
  summary: string;
  lang: Language;
  canUndo: boolean;
  isUndone?: boolean;
  secondsLeft?: number;
  onUndo?: () => void;
}

/** Inline green success confirmation card shown right in the chat after confirming an action. */
export const XonaSavedCard: React.FC<XonaSavedCardProps> = ({
  title,
  summary,
  lang,
  canUndo,
  isUndone = false,
  secondsLeft,
  onUndo,
}) => {
  const isBn = lang === 'bn';
  return (
    <div
      data-testid="xona-saved-card"
      className={`rounded-[20px] p-3.5 border transition-colors ${
        isUndone
          ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
          : 'bg-emerald-50/95 dark:bg-emerald-950/55 border-emerald-300/90 dark:border-emerald-700/80 shadow-[0_8px_22px_-12px_rgba(6,78,59,0.28)]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
            isUndone
              ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              : 'bg-[#059669] text-white shadow-sm'
          }`}
        >
          {isUndone ? (
            <RotateCcw className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-bold text-[#047857] dark:text-emerald-300 leading-tight">
            {isUndone
              ? isBn
                ? 'ফেরানো হয়েছে'
                : 'Undone'
              : isBn
              ? 'সফলভাবে সেভ হয়েছে'
              : 'Saved successfully'}
            {title ? ` · ${title}` : ''}
          </div>
          <p className="mt-1 text-[14.5px] font-extrabold text-slate-900 dark:text-white leading-snug break-words tabular-nums">
            {summary}
          </p>
          {canUndo && onUndo && !isUndone && (
            <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
              {typeof secondsLeft === 'number' && secondsLeft > 0 && (
                <span className="text-[11.5px] font-semibold text-[#047857] dark:text-emerald-300 tabular-nums">
                  {isBn
                    ? `${toBengaliDigits(secondsLeft)} সেকেন্ড বাকি`
                    : `${secondsLeft}s left`}
                </span>
              )}
              <button
                type="button"
                data-testid="xona-saved-card-undo-btn"
                onClick={onUndo}
                className="min-h-[44px] px-4 rounded-[12px] bg-white dark:bg-slate-800 border border-emerald-400 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 text-[#064E3B] dark:text-emerald-200 font-extrabold text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{isBn ? 'ফেরান' : 'Undo'}</span>
              </button>
            </div>
          )}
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
          className="min-h-[44px] px-3.5 rounded-[12px] bg-[#059669] hover:bg-[#047857] text-white font-extrabold text-[13px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isBn ? 'ফেরান' : 'Undo'}</span>
        </button>
        <button
          type="button"
          aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
          onClick={onDismiss}
          className="w-10 h-10 rounded-[12px] hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
