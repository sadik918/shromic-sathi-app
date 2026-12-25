import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit2,
  FileSearch,
  FileText,
  Lock,
  Plus,
  Printer,
  Share2,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useData } from '../context/DataContext';
import type { PaymentMethod, SalaryPayment } from '../types';
import {
  calculateAttendanceBonusEligibility,
  calculateSalaryTotals,
  computeDailyEarnedSalary,
  formatBDT,
  formatNumber,
  getPreviousMonth,
  getRecentMonthsList,
  isFutureMonth,
  isOtherIncomePayment,
  roundCurrency,
  toBengaliDigits,
  validateNotBeforeJoiningDate,
} from '../utils/calculations';
import { stepMonthISO } from '../utils/calendarReminders';
import {
  formatDateSlashDMY,
  formatDateWithWeekday,
  formatMonthLabel,
} from '../utils/i18n';
import { printElementSafely } from '../utils/printHelper';
import {
  compareManualPayslipLineByLine,
  computeCanonicalMonthSalaryAndPayments,
  computeYearlyEarnedAndReceivedSummary,
  formatShortSignedDiff,
  parseIncrementEntriesFromDocuments,
  prepareIncrementApplication,
  type ManualPayslipFieldKey,
  type ManualPayslipInputs,
} from '../utils/salaryV2';
import { DateInputDMY } from './DateInputDMY';
import { FamilyShareModal } from './FamilyShareModal';
import {
  isRecordAddedByXona,
  preserveXonaSourceMarkerOnEdit,
  stripXonaSourceMarker,
  XONA_SOURCE_BADGE_BN,
  XONA_SOURCE_BADGE_EN,
  type XonaHighlightTarget,
} from '../utils/xonaSourceTag';

const PAYMENT_METHODS: Array<{ id: PaymentMethod; labelBn: string; labelEn: string }> = [
  { id: 'bkash', labelBn: 'বিকাশ', labelEn: 'bKash' },
  { id: 'nagad', labelBn: 'নগদ', labelEn: 'Nagad' },
  { id: 'cash', labelBn: 'হাতে নগদ', labelEn: 'Cash' },
  { id: 'rocket', labelBn: 'রকেট', labelEn: 'Rocket' },
  { id: 'bank', labelBn: 'ব্যাংক', labelEn: 'Bank' },
];

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, { bn: string; en: string }> = {
  bkash: { bn: 'বিকাশ', en: 'bKash' },
  nagad: { bn: 'নগদ', en: 'Nagad' },
  cash: { bn: 'হাতে নগদ', en: 'Cash' },
  rocket: { bn: 'রকেট', en: 'Rocket' },
  bank: { bn: 'ব্যাংক', en: 'Bank' },
};

const CONFETTI_PIECES = [
  { left: '12%', delay: '0ms', dx: '-18px', color: '#F59E0B' },
  { left: '24%', delay: '80ms', dx: '14px', color: '#34D399' },
  { left: '38%', delay: '40ms', dx: '-10px', color: '#FDE68A' },
  { left: '52%', delay: '110ms', dx: '20px', color: '#A7F3D0' },
  { left: '66%', delay: '30ms', dx: '-14px', color: '#F59E0B' },
  { left: '78%', delay: '90ms', dx: '16px', color: '#6EE7B7' },
  { left: '88%', delay: '60ms', dx: '-12px', color: '#FCD34D' },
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
    if (from === safeTarget) {
      setValue(safeTarget);
      return;
    }

    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (safeTarget - from) * eased);
      setValue(next);
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        startValRef.current = safeTarget;
        setValue(safeTarget);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [target, durationMs, reducedMotion]);

  return value;
}

const SalarySkeletonView: React.FC = () => (
  <div data-testid="salary-loading-skeleton" className="space-y-[14px]">
    <div className="h-12 rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="h-44 rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="h-60 rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
    <div className="h-44 rounded-[24px] wow-shimmer border border-[#D1FAE5] dark:border-slate-800" />
  </div>
);

export interface SalaryViewProps {
  highlightTarget?: XonaHighlightTarget | null;
}

export const SalaryView: React.FC<SalaryViewProps> = ({ highlightTarget }) => {
  const {
    cloudDataLoaded,
    isDemoMode,
    profile,
    todayISO,
    selectedMonth,
    setSelectedMonth,
    currentMonthISO,
    lang,
    attendance,
    overtime,
    salaryRecords,
    payments,
    expenses,
    documents,
    payslipChecks,
    savePayslipCheck,
    deletePayslipCheck,
    saveSalaryRecord,
    savePayment,
    deletePayment,
    saveVaultDocument,
    deleteVaultDocument,
    updateProfile,
  } = useData();

  const reducedMotion = usePrefersReducedMotion();
  const isUpcomingMonth = isFutureMonth(selectedMonth, currentMonthISO);

  // Saved increment history (stored safely via vaultDocuments with increment MIME)
  const increments = useMemo(() => parseIncrementEntriesFromDocuments(documents), [documents]);

  // Canonical month snapshot (100% same net payable & received % basis as Home)
  const monthSnapshot = useMemo(
    () =>
      computeCanonicalMonthSalaryAndPayments({
        month: selectedMonth,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [selectedMonth, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // Month options pill list (recent 18 months + current month)
  const monthOptions = useMemo(() => {
    const base = getRecentMonthsList(currentMonthISO, 18);
    if (!base.includes(selectedMonth)) {
      return [selectedMonth, ...base].sort((a, b) => b.localeCompare(a));
    }
    return base;
  }, [currentMonthISO, selectedMonth]);

  // Local editable draft state for Breakdown (NEVER syncs to cloud until Save clicked)
  const [isEditingBreakdown, setIsEditingBreakdown] = useState(false);
  const [draftBasic, setDraftBasic] = useState(monthSnapshot.summary.basicSalary);
  const [draftHouseRent, setDraftHouseRent] = useState(monthSnapshot.summary.houseRentAllowance);
  const [draftMedical, setDraftMedical] = useState(monthSnapshot.summary.medicalAllowance);
  const [draftTransport, setDraftTransport] = useState(monthSnapshot.summary.transportAllowance);
  const [draftFood, setDraftFood] = useState(monthSnapshot.summary.foodAllowance);
  const [draftHasAttBonus, setDraftHasAttBonus] = useState(monthSnapshot.isBonusEnabled);
  const [draftAttBonus, setDraftAttBonus] = useState(monthSnapshot.summary.attendanceBonusConfigured);
  const [draftOtHours, setDraftOtHours] = useState(monthSnapshot.summary.overtimeHours);
  const [draftOtEarnings, setDraftOtEarnings] = useState(monthSnapshot.summary.overtimeEarnings);
  const [draftFestivalBonus, setDraftFestivalBonus] = useState(monthSnapshot.summary.festivalBonus);
  const [draftOtherAllowances, setDraftOtherAllowances] = useState(
    monthSnapshot.summary.otherAllowances
  );
  const [draftAdvanceDed, setDraftAdvanceDed] = useState(
    monthSnapshot.savedSalaryRecord?.advanceDeduction ?? 0
  );
  const [draftAbsenceDed, setDraftAbsenceDed] = useState(
    monthSnapshot.savedSalaryRecord?.absenceDeduction ?? 0
  );
  const [draftOtherDed, setDraftOtherDed] = useState(
    monthSnapshot.savedSalaryRecord?.otherDeductions ?? 0
  );
  const [draftAdjustments, setDraftAdjustments] = useState(monthSnapshot.summary.adjustments);
  const [draftNotes, setDraftNotes] = useState(monthSnapshot.savedSalaryRecord?.notes ?? '');

  // Reset draft whenever selected month or saved snapshot changes (only when not editing)
  useEffect(() => {
    setIsEditingBreakdown(false);
    setDraftBasic(monthSnapshot.summary.basicSalary);
    setDraftHouseRent(monthSnapshot.summary.houseRentAllowance);
    setDraftMedical(monthSnapshot.summary.medicalAllowance);
    setDraftTransport(monthSnapshot.summary.transportAllowance);
    setDraftFood(monthSnapshot.summary.foodAllowance);
    setDraftHasAttBonus(monthSnapshot.isBonusEnabled);
    setDraftAttBonus(monthSnapshot.summary.attendanceBonusConfigured);
    setDraftOtHours(monthSnapshot.summary.overtimeHours);
    setDraftOtEarnings(monthSnapshot.summary.overtimeEarnings);
    setDraftFestivalBonus(monthSnapshot.summary.festivalBonus);
    setDraftOtherAllowances(monthSnapshot.summary.otherAllowances);
    setDraftAdvanceDed(monthSnapshot.savedSalaryRecord?.advanceDeduction ?? 0);
    setDraftAbsenceDed(monthSnapshot.savedSalaryRecord?.absenceDeduction ?? 0);
    setDraftOtherDed(monthSnapshot.savedSalaryRecord?.otherDeductions ?? 0);
    setDraftAdjustments(monthSnapshot.summary.adjustments);
    setDraftNotes(monthSnapshot.savedSalaryRecord?.notes ?? '');
  }, [selectedMonth, monthSnapshot]);

  // Live preview calculation while editing Breakdown (falls back cleanly to canonical snapshot when locked)
  const draftComputed = useMemo(() => {
    if (!isEditingBreakdown) {
      return {
        wageBase: monthSnapshot.summary.wageBase,
        earnedBaseSalary: monthSnapshot.summary.earnedSalaryBreakdown.earnedBaseSalary,
        dailyWageRate: monthSnapshot.summary.dailyWageRate,
        attendedDaysCount: monthSnapshot.attendedDays,
        overtimeEarnings: monthSnapshot.summary.overtimeEarnings,
        effectiveAttendanceBonus: monthSnapshot.summary.effectiveAttendanceBonus,
        isBonusEligible: monthSnapshot.summary.attBonusEval.isEligible,
        otherAdditions: roundCurrency(
          monthSnapshot.summary.festivalBonus + monthSnapshot.summary.otherAllowances
        ),
        totalDeductions: monthSnapshot.summary.deductionsTotal,
        adjustments: monthSnapshot.summary.adjustments,
        earnedGross: monthSnapshot.earnedGross,
        netPayable: monthSnapshot.netPayable,
      };
    }

    const effectiveBonusDraft = draftHasAttBonus ? Math.max(0, draftAttBonus) : 0;
    const totals = calculateSalaryTotals({
      basicSalary: draftBasic,
      houseRentAllowance: draftHouseRent,
      medicalAllowance: draftMedical,
      transportAllowance: draftTransport,
      foodAllowance: draftFood,
      attendanceBonus: effectiveBonusDraft,
      overtimeEarnings: draftOtEarnings,
      festivalBonus: draftFestivalBonus,
      otherAllowances: draftOtherAllowances,
      advanceDeduction: draftAdvanceDed,
      absenceDeduction: draftAbsenceDed,
      otherDeductions: draftOtherDed,
      adjustments: draftAdjustments,
    });
    const bonusEval = calculateAttendanceBonusEligibility({
      recordsForMonth: monthSnapshot.dedupedAttendance,
      profile: {
        ...profile,
        hasAttendanceBonus: draftHasAttBonus && effectiveBonusDraft > 0,
        attendanceBonus: effectiveBonusDraft,
        attendanceBonusAmount: effectiveBonusDraft,
      },
    });
    const effBonus = bonusEval.isEligible ? effectiveBonusDraft : 0;
    const daily = computeDailyEarnedSalary({
      monthlyWage: totals.baseGross,
      attendanceRecords: monthSnapshot.dedupedAttendance,
      overtimeEarnings: draftOtEarnings,
      attendanceBonus: effBonus,
      isAttendanceBonusEligible: bonusEval.isEligible,
      otherAllowances: draftFestivalBonus + draftOtherAllowances,
      deductions: totals.totalDeductions,
      adjustments: draftAdjustments,
    });

    return {
      wageBase: totals.baseGross,
      earnedBaseSalary: daily.earnedBaseSalary,
      dailyWageRate: daily.dailyWageRate,
      attendedDaysCount: Math.min(monthSnapshot.daysInMonth, daily.attendedDaysCount),
      overtimeEarnings: draftOtEarnings,
      effectiveAttendanceBonus: effBonus,
      isBonusEligible: bonusEval.isEligible,
      otherAdditions: roundCurrency(draftFestivalBonus + draftOtherAllowances),
      totalDeductions: totals.totalDeductions,
      adjustments: draftAdjustments,
      earnedGross: daily.totalEarnedGross,
      netPayable: daily.totalEarnedSalary,
    };
  }, [
    isEditingBreakdown,
    monthSnapshot,
    profile,
    draftBasic,
    draftHouseRent,
    draftMedical,
    draftTransport,
    draftFood,
    draftHasAttBonus,
    draftAttBonus,
    draftOtEarnings,
    draftFestivalBonus,
    draftOtherAllowances,
    draftAdvanceDed,
    draftAbsenceDed,
    draftOtherDed,
    draftAdjustments,
  ]);

  const animatedHeroNetPayable = useCountUpNumber(Math.round(monthSnapshot.netPayable), 600);

  // Toast / status feedback & Confetti burst (ONLY once when full salary is marked received)
  const [statusMessage, setStatusMessage] = useState('');
  const [showConfetti, setShowConfetti] = useState(false);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleSaveBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedBonus = draftHasAttBonus ? Math.max(0, draftAttBonus) : 0;
    await saveSalaryRecord(
      {
        month: selectedMonth,
        effectiveDate: `${selectedMonth}-01`,
        basicSalary: Math.max(0, draftBasic),
        houseRentAllowance: Math.max(0, draftHouseRent),
        medicalAllowance: Math.max(0, draftMedical),
        transportAllowance: Math.max(0, draftTransport),
        foodAllowance: Math.max(0, draftFood),
        attendanceBonus: resolvedBonus,
        overtimeHours: Math.max(0, draftOtHours),
        overtimeEarnings: Math.max(0, draftOtEarnings),
        festivalBonus: Math.max(0, draftFestivalBonus),
        otherAllowances: Math.max(0, draftOtherAllowances),
        advanceDeduction: Math.max(0, draftAdvanceDed),
        absenceDeduction: Math.max(0, draftAbsenceDed),
        otherDeductions: Math.max(0, draftOtherDed),
        adjustments: draftAdjustments,
        estimatedGross: draftComputed.earnedGross,
        estimatedNetPayable: draftComputed.netPayable,
        notes: draftNotes,
      },
      monthSnapshot.savedSalaryRecord?.id
    );
    await updateProfile({
      basicSalary: Math.max(0, draftBasic),
      houseRentAllowance: Math.max(0, draftHouseRent),
      medicalAllowance: Math.max(0, draftMedical),
      transportAllowance: Math.max(0, draftTransport),
      foodAllowance: Math.max(0, draftFood),
      hasAttendanceBonus: draftHasAttBonus && resolvedBonus > 0,
      attendanceBonus: resolvedBonus,
      attendanceBonusAmount: resolvedBonus,
      grossSalary: draftComputed.wageBase,
    });
    setIsEditingBreakdown(false);
    showToast(
      lang === 'bn'
        ? `বেতন বিবরণী (${formatBDT(draftComputed.netPayable, 'bn')}) সংরক্ষিত হয়েছে`
        : `Salary breakdown (${formatBDT(draftComputed.netPayable, 'en')}) saved`
    );
  };

  const handleCancelBreakdownEdit = () => {
    setIsEditingBreakdown(false);
    setDraftBasic(monthSnapshot.summary.basicSalary);
    setDraftHouseRent(monthSnapshot.summary.houseRentAllowance);
    setDraftMedical(monthSnapshot.summary.medicalAllowance);
    setDraftTransport(monthSnapshot.summary.transportAllowance);
    setDraftFood(monthSnapshot.summary.foodAllowance);
    setDraftHasAttBonus(monthSnapshot.isBonusEnabled);
    setDraftAttBonus(monthSnapshot.summary.attendanceBonusConfigured);
    setDraftOtHours(monthSnapshot.summary.overtimeHours);
    setDraftOtEarnings(monthSnapshot.summary.overtimeEarnings);
    setDraftFestivalBonus(monthSnapshot.summary.festivalBonus);
    setDraftOtherAllowances(monthSnapshot.summary.otherAllowances);
    setDraftAdvanceDed(monthSnapshot.savedSalaryRecord?.advanceDeduction ?? 0);
    setDraftAbsenceDed(monthSnapshot.savedSalaryRecord?.absenceDeduction ?? 0);
    setDraftOtherDed(monthSnapshot.savedSalaryRecord?.otherDeductions ?? 0);
    setDraftAdjustments(monthSnapshot.summary.adjustments);
    setDraftNotes(monthSnapshot.savedSalaryRecord?.notes ?? '');
  };

  // ============================================================================
  // SECTION 3: RECEIVED PAYMENTS STATE
  // ============================================================================
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [paymentDate, setPaymentDate] = useState(
    todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`
  );
  const [amountReceived, setAmountReceived] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [shortfallReason, setShortfallReason] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);

  useEffect(() => {
    setShowPaymentForm(false);
    setEditingPaymentId(null);
    setConfirmDeletePaymentId(null);
    setPaymentDate(todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`);
  }, [selectedMonth, todayISO]);

  const openAddPaymentForm = () => {
    setEditingPaymentId(null);
    setPaymentDate(todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`);
    setAmountReceived(
      monthSnapshot.receivedMetrics.outstandingBalance > 0
        ? Math.round(monthSnapshot.receivedMetrics.outstandingBalance)
        : 0
    );
    setPaymentMethod('bkash');
    setShortfallReason('');
    setReferenceNote('');
    setShowPaymentForm(true);
  };

  const [highlightedPaymentId, setHighlightedPaymentId] = useState<string | null>(null);
  useEffect(() => {
    const targetId = highlightTarget?.id;
    if (!targetId) return;
    if (!payments.some((p) => p.id === targetId)) return;
    setHighlightedPaymentId(targetId);
    if (typeof window === 'undefined') return;
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(`[data-payment-id="${targetId}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
    const clearTimer = window.setTimeout(() => {
      setHighlightedPaymentId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTarget?.token, highlightTarget?.id, payments]);

  const openEditPaymentForm = (pay: SalaryPayment) => {
    setEditingPaymentId(pay.id);
    setPaymentDate(pay.paymentDate);
    setAmountReceived(pay.amountReceived);
    setPaymentMethod(pay.paymentMethod);
    const rawNote = stripXonaSourceMarker(pay.referenceNote);
    const match = rawNote.match(/\[(?:কর্তন\/কম|কম পাওয়ার কারণ):\s*([^\]]+)\]/);
    if (match) {
      setShortfallReason(match[1]);
      setReferenceNote(rawNote.replace(match[0], '').trim());
    } else {
      setShortfallReason('');
      setReferenceNote(rawNote);
    }
    setShowPaymentForm(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amountReceived <= 0) return;
    if (isUpcomingMonth) {
      showToast(
        lang === 'bn'
          ? 'আসন্ন মাসে অগ্রিম প্রাপ্তি যোগ করা যাবে না।'
          : 'Cannot record salary for upcoming months.'
      );
      return;
    }

    const joiningCheck = validateNotBeforeJoiningDate(paymentDate, profile.joiningDate, lang);
    if (!joiningCheck.valid) {
      showToast(joiningCheck.error || '');
      return;
    }

    const wasFullBefore = monthSnapshot.receivedMetrics.isFullyPaid;
    const prevWithoutEdited = editingPaymentId
      ? monthSnapshot.monthPayments
          .filter((p) => p.id !== editingPaymentId)
          .reduce((s, p) => s + (Number(p.amountReceived) || 0), 0)
      : monthSnapshot.receivedMetrics.totalReceived;
    const projectedTotal = roundCurrency(prevWithoutEdited + amountReceived);
    const becomesFullNow =
      !wasFullBefore &&
      monthSnapshot.netPayable > 0 &&
      projectedTotal >= monthSnapshot.netPayable;

    const isPartial = projectedTotal < monthSnapshot.netPayable;
    const finalNote = shortfallReason.trim()
      ? `[কর্তন/কম: ${shortfallReason.trim()}] ${referenceNote.trim()}`.trim()
      : referenceNote.trim();
    const editingPay = editingPaymentId
      ? payments.find((p) => p.id === editingPaymentId)
      : undefined;

    await savePayment(
      {
        month: selectedMonth,
        paymentDate,
        amountReceived,
        paymentMethod,
        isPartial,
        referenceNote: preserveXonaSourceMarkerOnEdit(
          finalNote,
          isRecordAddedByXona(editingPaymentId, editingPay?.referenceNote),
          240
        ),
      },
      editingPaymentId || undefined
    );

    setShowPaymentForm(false);
    setEditingPaymentId(null);
    setAmountReceived(0);
    setShortfallReason('');
    setReferenceNote('');

    if (becomesFullNow && !reducedMotion) {
      setShowConfetti(true);
      window.setTimeout(() => setShowConfetti(false), 2200);
    }

    showToast(
      lang === 'bn'
        ? becomesFullNow
          ? 'অভিনন্দন! এই মাসের সম্পূর্ণ বেতন প্রাপ্তি সংরক্ষিত হয়েছে'
          : `প্রাপ্ত বেতন (${formatBDT(amountReceived, 'bn')}) সংরক্ষিত হয়েছে`
        : becomesFullNow
        ? 'Full monthly salary received!'
        : `Payment (${formatBDT(amountReceived, 'en')}) saved`
    );
  };

  // ============================================================================
  // SECTION 4: COLLAPSIBLE MANUAL PAYSLIP CHECKER (Collapsed by Default)
  // ============================================================================
  const [isCheckerOpen, setIsCheckerOpen] = useState(false);
  const [payslipInputs, setPayslipInputs] = useState<ManualPayslipInputs>({});
  const [confirmDeleteCheckId, setConfirmDeleteCheckId] = useState<string | null>(null);

  const checkerResult = useMemo(
    () =>
      compareManualPayslipLineByLine({
        inputs: payslipInputs,
        appValues: {
          basicSalary: monthSnapshot.summary.basicSalary,
          houseRentAllowance: monthSnapshot.summary.houseRentAllowance,
          medicalAllowance: monthSnapshot.summary.medicalAllowance,
          transportAllowance: monthSnapshot.summary.transportAllowance,
          foodAllowance: monthSnapshot.summary.foodAllowance,
          overtimeEarnings: monthSnapshot.summary.overtimeEarnings,
          attendanceBonus: monthSnapshot.summary.effectiveAttendanceBonus,
          otherAllowances: roundCurrency(
            monthSnapshot.summary.festivalBonus + monthSnapshot.summary.otherAllowances
          ),
          totalDeductions: monthSnapshot.summary.deductionsTotal,
          netPayable: monthSnapshot.netPayable,
        },
      }),
    [payslipInputs, monthSnapshot]
  );

  const handleSaveManualCheckLog = async () => {
    if (checkerResult.enteredCount === 0) return;
    const valOrZero = (k: ManualPayslipFieldKey) => {
      const n = Number((payslipInputs[k] ?? '').trim());
      return Number.isFinite(n) && n >= 0 ? roundCurrency(n) : 0;
    };
    const payslipNet =
      (payslipInputs.netPayable ?? '').trim() !== ''
        ? valOrZero('netPayable')
        : roundCurrency(
            valOrZero('basicSalary') +
              valOrZero('houseRentAllowance') +
              valOrZero('medicalAllowance') +
              valOrZero('transportAllowance') +
              valOrZero('foodAllowance') +
              valOrZero('overtimeEarnings') +
              valOrZero('attendanceBonus') +
              valOrZero('otherAllowances') -
              valOrZero('totalDeductions')
          );

    const netRow = checkerResult.rows.find((r) => r.key === 'netPayable');
    const netDiff =
      netRow && netRow.diff !== null
        ? netRow.diff
        : roundCurrency(payslipNet - monthSnapshot.netPayable);

    const optNum = (k: ManualPayslipFieldKey): number | null => {
      const raw = (payslipInputs[k] ?? '').trim();
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? roundCurrency(n) : null;
    };

    const computedPayslipGross = roundCurrency(
      valOrZero('basicSalary') +
        valOrZero('houseRentAllowance') +
        valOrZero('medicalAllowance') +
        valOrZero('transportAllowance') +
        valOrZero('foodAllowance')
    );

    await savePayslipCheck({
      month: selectedMonth,
      checkedAtISO: todayISO,
      parsed: {
        grossSalary: computedPayslipGross > 0 ? computedPayslipGross : null,
        basicSalary: optNum('basicSalary'),
        houseRentAllowance: optNum('houseRentAllowance'),
        medicalAllowance: optNum('medicalAllowance'),
        transportAllowance: optNum('transportAllowance'),
        foodAllowance: optNum('foodAllowance'),
        presentDays: null,
        absentDays: null,
        otHours: null,
        otAmount: optNum('overtimeEarnings'),
        attendanceBonus: optNum('attendanceBonus'),
        otherAllowances: optNum('otherAllowances'),
        advanceDeduction: optNum('totalDeductions'),
        absentDeduction: null,
        otherDeductions: null,
        netPayable: payslipNet,
      },
      appNetPayable: monthSnapshot.netPayable,
      payslipNetPayable: payslipNet,
      netDifference: netDiff,
      notes: '',
    });

    showToast(
      lang === 'bn'
        ? 'পে-স্লিপ যাচাইয়ের হিসাব সংরক্ষিত হয়েছে'
        : 'Payslip verification log saved'
    );
  };

  // ============================================================================
  // SECTION 5: COLLAPSIBLE INCREMENT TRACKER (Collapsed by Default)
  // ============================================================================
  const [isIncrementOpen, setIsIncrementOpen] = useState(false);
  const [showIncrementForm, setShowIncrementForm] = useState(false);
  const [incEffectiveDate, setIncEffectiveDate] = useState(todayISO);
  const [incNewBasic, setIncNewBasic] = useState<string>('');
  const [incNote, setIncNote] = useState('');
  const [confirmDeleteIncId, setConfirmDeleteIncId] = useState<string | null>(null);

  const handleSaveIncrement = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericNewBasic = Number(incNewBasic);
    if (!Number.isFinite(numericNewBasic) || numericNewBasic <= 0) return;

    const prep = prepareIncrementApplication({
      profile,
      effectiveDate: incEffectiveDate || todayISO,
      newBasicSalary: numericNewBasic,
      note: incNote,
      salaryRecords,
      attendance,
      overtime,
      payments,
    });

    // Freeze any active past months before updating profile.basicSalary
    for (const pastRec of prep.pastMonthsToFreeze) {
      await saveSalaryRecord(pastRec);
    }

    await saveVaultDocument(prep.vaultDocPayload);

    const incMonth = (incEffectiveDate || todayISO).slice(0, 7);
    if (incMonth <= currentMonthISO) {
      await updateProfile(prep.profilePatch);
    }

    setShowIncrementForm(false);
    setIncNewBasic('');
    setIncNote('');
    showToast(
      lang === 'bn'
        ? 'নতুন ইনক্রিমেন্ট সংরক্ষিত হয়েছে (আগের মাসগুলো অপরিবর্তিত আছে)'
        : 'Increment saved (past months preserved unchanged)'
    );
  };

  // ============================================================================
  // SECTION 6: COLLAPSIBLE YEAR SUMMARY (Collapsed by Default)
  // ============================================================================
  const [isYearSummaryOpen, setIsYearSummaryOpen] = useState(false);
  const [historyYear, setHistoryYear] = useState<number>(
    () => Number(selectedMonth.slice(0, 4)) || Number(currentMonthISO.slice(0, 4)) || 2026
  );

  useEffect(() => {
    const y = Number(selectedMonth.slice(0, 4));
    if (Number.isFinite(y) && y > 2000) setHistoryYear(y);
  }, [selectedMonth]);

  const yearSummary = useMemo(
    () =>
      computeYearlyEarnedAndReceivedSummary({
        year: historyYear,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      }),
    [historyYear, profile, salaryRecords, attendance, overtime, payments, increments]
  );

  // ============================================================================
  // SECTION 7: COLLAPSIBLE REPORTS & ANALYTICS (Collapsed by Default)
  // ============================================================================
  const [isReportsOpen, setIsReportsOpen] = useState(false);
  const [historyPeriodCount, setHistoryPeriodCount] = useState<3 | 6 | 12>(6);
  const [showPayslipReportModal, setShowPayslipReportModal] = useState(false);
  const [isPrintingPayslip, setIsPrintingPayslip] = useState(false);
  const [showFamilyShareModal, setShowFamilyShareModal] = useState(false);

  // Past month record entry modal (kept reachable inside Reports & Analytics)
  const [showPastMonthModal, setShowPastMonthModal] = useState(false);
  const [pastMonthTarget, setPastMonthTarget] = useState<string>(() =>
    getPreviousMonth(currentMonthISO)
  );
  const [pastMonthBasic, setPastMonthBasic] = useState<number>(profile.basicSalary || 0);
  const [pastMonthGross, setPastMonthGross] = useState<number>(
    profile.grossSalary || profile.basicSalary || 0
  );
  const [pastMonthOtHours, setPastMonthOtHours] = useState<number>(0);
  const [pastMonthOtEarnings, setPastMonthOtEarnings] = useState<number>(0);
  const [pastMonthBonus, setPastMonthBonus] = useState<number>(profile.attendanceBonus || 0);
  const [pastMonthDeductions, setPastMonthDeductions] = useState<number>(0);
  const [pastMonthReceived, setPastMonthReceived] = useState<number>(0);
  const [pastMonthPaymentMethod, setPastMonthPaymentMethod] = useState<PaymentMethod>('bkash');
  const [pastMonthPaymentDate, setPastMonthPaymentDate] = useState<string>('');
  const [pastMonthNotes, setPastMonthNotes] = useState<string>('');

  const handleOpenPastMonthModal = (targetMonth?: string) => {
    const m = targetMonth || getPreviousMonth(currentMonthISO);
    setPastMonthTarget(m);
    const snap = computeCanonicalMonthSalaryAndPayments({
      month: m,
      profile,
      salaryRecords,
      attendance,
      overtime,
      payments,
      increments,
    });
    setPastMonthBasic(snap.summary.basicSalary);
    setPastMonthGross(snap.summary.wageBase);
    setPastMonthOtHours(snap.summary.overtimeHours);
    setPastMonthOtEarnings(snap.summary.overtimeEarnings);
    setPastMonthBonus(snap.summary.attendanceBonusConfigured);
    setPastMonthDeductions(snap.summary.deductionsTotal);
    setPastMonthReceived(snap.receivedMetrics.totalReceived);
    setPastMonthPaymentMethod(snap.monthPayments[0]?.paymentMethod || 'bkash');
    setPastMonthPaymentDate(snap.monthPayments[0]?.paymentDate || `${m}-10`);
    setPastMonthNotes(snap.savedSalaryRecord?.notes || '');
    setShowPastMonthModal(true);
  };

  const handleSavePastMonthRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastMonthTarget) return;
    const calcNet = Math.max(
      0,
      roundCurrency(pastMonthGross + pastMonthOtEarnings + pastMonthBonus - pastMonthDeductions)
    );
    const existingRec = salaryRecords.find((s) => s.month === pastMonthTarget);
    const existingPay = payments.find(
      (p) => p.month === pastMonthTarget && !isOtherIncomePayment(p)
    );

    await saveSalaryRecord(
      {
        month: pastMonthTarget,
        effectiveDate: `${pastMonthTarget}-01`,
        basicSalary: pastMonthBasic,
        houseRentAllowance: Math.max(0, roundCurrency(pastMonthGross - pastMonthBasic - (profile.medicalAllowance || 0) - (profile.transportAllowance || 0) - (profile.foodAllowance || 0))),
        medicalAllowance: profile.medicalAllowance || 0,
        transportAllowance: profile.transportAllowance || 0,
        foodAllowance: profile.foodAllowance || 0,
        attendanceBonus: pastMonthBonus,
        overtimeHours: pastMonthOtHours,
        overtimeEarnings: pastMonthOtEarnings,
        festivalBonus: 0,
        otherAllowances: 0,
        advanceDeduction: pastMonthDeductions,
        absenceDeduction: 0,
        otherDeductions: 0,
        adjustments: 0,
        estimatedGross: roundCurrency(pastMonthGross + pastMonthOtEarnings + pastMonthBonus),
        estimatedNetPayable: calcNet,
        notes: pastMonthNotes,
      },
      existingRec?.id
    );

    if (pastMonthReceived > 0) {
      await savePayment(
        {
          month: pastMonthTarget,
          paymentDate: pastMonthPaymentDate || `${pastMonthTarget}-10`,
          amountReceived: pastMonthReceived,
          paymentMethod: pastMonthPaymentMethod,
          isPartial: pastMonthReceived < calcNet,
          referenceNote: pastMonthNotes,
        },
        existingPay?.id
      );
    }

    setShowPastMonthModal(false);
    showToast(
      lang === 'bn'
        ? `${formatMonthLabel(pastMonthTarget, 'bn')} মাসের রেকর্ড সংরক্ষিত হয়েছে`
        : `Saved record for ${formatMonthLabel(pastMonthTarget, 'en')}`
    );
  };

  const reportTrendData = useMemo(() => {
    const months = getRecentMonthsList(selectedMonth, historyPeriodCount).reverse();
    return months.map((m) => {
      const snap = computeCanonicalMonthSalaryAndPayments({
        month: m,
        profile,
        salaryRecords,
        attendance,
        overtime,
        payments,
        increments,
      });
      return {
        month: m,
        monthLabel: formatMonthLabel(m, lang),
        netPayable: snap.netPayable,
        overtimeEarnings: snap.summary.overtimeEarnings,
        received: snap.receivedMetrics.totalReceived,
      };
    });
  }, [selectedMonth, historyPeriodCount, profile, salaryRecords, attendance, overtime, payments, increments, lang]);

  const monthExpensesTotal = useMemo(
    () =>
      roundCurrency(
        expenses
          .filter((e) => e.month === selectedMonth)
          .reduce((sum, e) => sum + (Number(e.amount) || 0), 0)
      ),
    [expenses, selectedMonth]
  );

  if (!cloudDataLoaded && !isDemoMode) {
    return <SalarySkeletonView />;
  }

  const isSalaryStatementConfigured = Boolean(
    monthSnapshot.savedSalaryRecord ||
      (Number(profile.basicSalary) || 0) > 0 ||
      (Number(profile.grossSalary) || 0) > 0
  );
  const isBreakdownLocked = isSalaryStatementConfigured && !isEditingBreakdown;
  const { receivedMetrics } = monthSnapshot;

  return (
    <div data-testid="salary-view" className="space-y-[14px] w-full min-w-0 max-w-full">
      {/* Status Banner */}
      {statusMessage && (
        <div
          role="status"
          className="wow-fade-rise rounded-[24px] p-4 bg-emerald-50 dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800 text-sm font-bold text-[#064E3B] dark:text-emerald-200 flex items-center gap-2.5 no-print"
        >
          <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* 1. Month Pill + Emerald Gradient Hero Card */}
      <section
        data-testid="salary-hero-card"
        className="wow-fade-rise relative overflow-hidden rounded-[24px] p-[18px] sm:p-6 bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-[0_14px_34px_-12px_rgba(6,78,59,0.55)]"
      >
        {/* Soft Mint Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 -right-10 w-44 h-44 rounded-full bg-[#6EE7B7]/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -left-10 w-36 h-36 rounded-full bg-emerald-300/15 blur-2xl"
        />

        {/* Lightweight CSS Confetti Burst ONLY when full salary is marked received */}
        {showConfetti && !reducedMotion && (
          <div
            data-testid="salary-confetti-burst"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 overflow-hidden z-10"
          >
            {CONFETTI_PIECES.map((piece, idx) => (
              <span
                key={idx}
                className="wow-confetti-piece absolute top-2 w-2.5 h-3.5 rounded-sm"
                style={
                  {
                    left: piece.left,
                    backgroundColor: piece.color,
                    animationDelay: piece.delay,
                    '--confetti-dx': piece.dx,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        <div className="relative space-y-4">
          {/* Top Row: Brand Logo + Month Pill */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white p-1 border border-white/30 shadow-xs flex items-center justify-center shrink-0">
                <img
                  src="/logo-128.png"
                  alt="শ্রমিক সাথী লোগো"
                  data-testid="salary-brand-logo"
                  width={32}
                  height={32}
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <p className="text-xs sm:text-sm font-bold text-emerald-100 truncate">
                {lang === 'bn' ? 'এই মাসের নিট বেতন' : "This Month's Net Salary"}
              </p>
            </div>

            {/* Read-only active month label (controlled from single unified month selector) */}
            <span
              data-testid="salary-month-pill"
              className="inline-flex items-center px-2.5 sm:px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap shrink-0"
            >
              {formatMonthLabel(selectedMonth, lang)}
            </span>
          </div>

          {/* ONE Big Count-Up Number */}
          <div className="space-y-2">
            <p
              data-testid="salary-estimated-net"
              className="text-4xl sm:text-5xl font-black tracking-tight text-white tabular-nums leading-none"
            >
              {formatBDT(animatedHeroNetPayable, lang)}
            </p>

            {/* Received % + Remaining Due / Explicit Overpayment Note */}
            <p
              data-testid="salary-hero-progress-line"
              className="text-xs min-[380px]:text-sm font-semibold text-emerald-100 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
            >
              <span data-testid="salary-actual-received" className="whitespace-nowrap">
                {lang === 'bn'
                  ? `পেয়েছি ${formatBDT(receivedMetrics.totalReceived, 'bn')} (${formatNumber(
                      receivedMetrics.receivedPct,
                      'bn'
                    )}%)`
                  : `Received ${formatBDT(receivedMetrics.totalReceived, 'en')} (${
                      receivedMetrics.receivedPct
                    }%)`}
              </span>
              <span aria-hidden="true">•</span>
              {receivedMetrics.hasOverpayment ? (
                <span
                  data-testid="salary-overpayment-note"
                  className="text-amber-200 font-extrabold whitespace-nowrap"
                >
                  {lang === 'bn'
                    ? `অতিরিক্ত প্রাপ্তি: ${formatBDT(receivedMetrics.overpaidAmount, 'bn')}`
                    : `Overpaid by ${formatBDT(receivedMetrics.overpaidAmount, 'en')}`}
                </span>
              ) : (
                <span data-testid="salary-outstanding" className="whitespace-nowrap">
                  {lang === 'bn'
                    ? `বাকি ${formatBDT(receivedMetrics.outstandingBalance, 'bn')}`
                    : `Due ${formatBDT(receivedMetrics.outstandingBalance, 'en')}`}
                </span>
              )}
            </p>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                receivedMetrics.hasOverpayment || receivedMetrics.isFullyPaid
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#6EE7B7]'
              }`}
              style={{ width: `${receivedMetrics.receivedPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Row 1 Desktop: Breakdown + Received */}
      <div className="ss-split-main">
      {/* 2. Breakdown Card (ONCE — Locked until Edit, never triggers cloud sync while typing) */}
      <section
        data-testid="salary-breakdown-card"
        style={{ animationDelay: '60ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-4"
      >
        <div className="flex items-center justify-between gap-2 sm:gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 min-w-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
              <FileText className="w-5 h-5 text-[#059669] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'বেতন বিভাজন' : 'Salary Breakdown'}</span>
            </h2>
            <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums mt-0.5 truncate">
              {lang === 'bn'
                ? `উপস্থিতি ${formatNumber(
                    draftComputed.attendedDaysCount,
                    'bn'
                  )}/${formatNumber(monthSnapshot.daysInMonth, 'bn')} দিন • দৈনিক ${formatBDT(
                    draftComputed.dailyWageRate,
                    'bn'
                  )}`
                : `Present ${draftComputed.attendedDaysCount}/${monthSnapshot.daysInMonth} days • Daily ${formatBDT(
                    draftComputed.dailyWageRate,
                    'en'
                  )}`}
            </p>
          </div>

          {!isEditingBreakdown && (
            <button
              type="button"
              data-testid="edit-salary-statement-btn"
              onClick={() => setIsEditingBreakdown(true)}
              className="min-h-[44px] sm:min-h-[48px] px-3 sm:px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:bg-[#D1FAE5]/40 text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 sm:gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit2 className="w-4 h-4 shrink-0" />
              <span>{isSalaryStatementConfigured ? (lang === 'bn' ? 'এডিট' : 'Edit') : lang === 'bn' ? 'সেট করুন' : 'Set Salary'}</span>
            </button>
          )}
        </div>

        {isBreakdownLocked ? (
          <div data-testid="saved-salary-statement-card" className="space-y-3">
            {/* Clean single-appearance breakdown rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'অর্জিত মূল বেতন' : 'Basic Earned'}
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                    {lang === 'bn'
                      ? `নির্ধারিত মাসিক: ${formatBDT(draftComputed.wageBase, 'bn')} (মূল ${formatBDT(
                          monthSnapshot.summary.basicSalary,
                          'bn'
                        )}, ভাড়া ${formatBDT(
                          monthSnapshot.summary.houseRentAllowance,
                          'bn'
                        )}, অন্যান্য ভাতা ${formatBDT(
                          roundCurrency(
                            monthSnapshot.summary.medicalAllowance +
                              monthSnapshot.summary.transportAllowance +
                              monthSnapshot.summary.foodAllowance
                          ),
                          'bn'
                        )})`
                      : `Monthly structure: ${formatBDT(draftComputed.wageBase, 'en')} (Basic ${formatBDT(
                          monthSnapshot.summary.basicSalary,
                          'en'
                        )})`}
                  </p>
                </div>
                <span
                  data-testid="statement-earned-base-salary"
                  className="font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0"
                >
                  {formatBDT(draftComputed.earnedBaseSalary, lang)}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {lang === 'bn'
                    ? `ওভারটাইম আয় (${formatNumber(
                        monthSnapshot.summary.overtimeHours,
                        'bn',
                        1
                      )} ঘণ্টা)`
                    : `Overtime Pay (${formatNumber(
                        monthSnapshot.summary.overtimeHours,
                        'en',
                        1
                      )} hrs)`}
                </span>
                <span className="font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums shrink-0">
                  {formatBDT(draftComputed.overtimeEarnings, lang)}
                </span>
              </div>

              <div
                data-testid="statement-attendance-bonus-box"
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'হাজিরা বোনাস' : 'Attendance Bonus'}
                  </span>
                  {!monthSnapshot.isBonusEnabled ? (
                    <span
                      data-testid="salary-bonus-state-badge"
                      className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
                    >
                      {lang === 'bn' ? 'বন্ধ' : 'Off'}
                    </span>
                  ) : !draftComputed.isBonusEligible ? (
                    <span
                      data-testid="salary-bonus-state-badge"
                      className="px-2.5 py-0.5 rounded-lg bg-red-50 dark:bg-red-950/60 text-[#DC2626] dark:text-red-300 text-xs font-bold"
                    >
                      {lang === 'bn' ? 'মিস (বাদ)' : 'Missed'}
                    </span>
                  ) : (
                    <span
                      data-testid="salary-bonus-state-badge"
                      className="px-2.5 py-0.5 rounded-lg bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-xs font-bold"
                    >
                      {lang === 'bn' ? 'চালু' : 'Active'}
                    </span>
                  )}
                </div>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {formatBDT(draftComputed.effectiveAttendanceBonus, lang)}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'অন্যান্য যোগ' : 'Other Additions'}
                  </p>
                  {(monthSnapshot.summary.festivalBonus > 0 ||
                    monthSnapshot.summary.otherAllowances > 0) && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                      {lang === 'bn'
                        ? `উৎসব বোনাস ${formatBDT(
                            monthSnapshot.summary.festivalBonus,
                            'bn'
                          )} • অন্যান্য ভাতা ${formatBDT(
                            monthSnapshot.summary.otherAllowances,
                            'bn'
                          )}`
                        : `Festival ${formatBDT(
                            monthSnapshot.summary.festivalBonus,
                            'en'
                          )} • Other ${formatBDT(monthSnapshot.summary.otherAllowances, 'en')}`}
                    </p>
                  )}
                </div>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {formatBDT(draftComputed.otherAdditions, lang)}
                </span>
              </div>

              {/* Itemised Deductions */}
              <div className="py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'কর্তনসমূহ' : 'Deductions'}
                  </span>
                  <span
                    className={`font-extrabold tabular-nums ${
                      draftComputed.totalDeductions > 0
                        ? 'text-[#DC2626] dark:text-red-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {draftComputed.totalDeductions > 0
                      ? `- ${formatBDT(draftComputed.totalDeductions, lang)}`
                      : formatBDT(0, lang)}
                  </span>
                </div>
                {draftComputed.totalDeductions > 0 && (
                  <div className="pl-3 space-y-1 text-sm text-slate-700 dark:text-slate-300 tabular-nums">
                    {(monthSnapshot.savedSalaryRecord?.advanceDeduction || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>{lang === 'bn' ? 'অগ্রিম কর্তন' : 'Advance deduction'}</span>
                        <span>
                          - {formatBDT(monthSnapshot.savedSalaryRecord?.advanceDeduction || 0, lang)}
                        </span>
                      </div>
                    )}
                    {(monthSnapshot.savedSalaryRecord?.absenceDeduction || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>{lang === 'bn' ? 'অনুপস্থিতি কর্তন' : 'Absence deduction'}</span>
                        <span>
                          - {formatBDT(monthSnapshot.savedSalaryRecord?.absenceDeduction || 0, lang)}
                        </span>
                      </div>
                    )}
                    {(monthSnapshot.savedSalaryRecord?.otherDeductions || 0) > 0 && (
                      <div className="flex justify-between">
                        <span>{lang === 'bn' ? 'অন্যান্য কর্তন' : 'Other deductions'}</span>
                        <span>
                          - {formatBDT(monthSnapshot.savedSalaryRecord?.otherDeductions || 0, lang)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {draftComputed.adjustments !== 0 && (
                  <div className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-300 tabular-nums">
                    <span>{lang === 'bn' ? 'সমন্বয়' : 'Adjustments'}</span>
                    <span>
                      {formatShortSignedDiff(draftComputed.adjustments, lang, formatBDT)}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-between gap-3">
                <span className="text-base font-black text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'নিট প্রাপ্য বেতন' : 'Net Payable'}
                </span>
                <span
                  data-testid="statement-net-payable-amount"
                  className="text-lg font-black text-[#064E3B] dark:text-emerald-400 tabular-nums"
                >
                  {formatBDT(draftComputed.netPayable, lang)}
                </span>
              </div>
            </div>
          </div>
        ) : !isSalaryStatementConfigured && !isEditingBreakdown ? (
          /* Clean Empty State (Zero fabricated 12500!) */
          <div data-testid="salary-empty-breakdown" className="py-5 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn'
                ? 'সঠিক হিসাবের জন্য আপনার মূল বেতন ও ভাতা যোগ করুন।'
                : 'Add your basic salary and allowances for accurate monthly calculation.'}
            </p>
            <button
              type="button"
              onClick={() => setIsEditingBreakdown(true)}
              className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'বেতন তথ্য যোগ করুন' : 'Set Up Salary'}</span>
            </button>
          </div>
        ) : (
          /* Edit Form (Draft only — cloud sync happens strictly on Submit) */
          <form onSubmit={handleSaveBreakdown} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'মূল বেতন (৳)' : 'Basic Salary (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftBasic}
                  onChange={(e) => setDraftBasic(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'বাড়ি ভাড়া ভাতা (৳)' : 'House Rent Allowance (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftHouseRent}
                  onChange={(e) => setDraftHouseRent(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'চিকিৎসা ভাতা (৳)' : 'Medical Allowance (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftMedical}
                  onChange={(e) => setDraftMedical(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'যাতায়াত ভাতা (৳)' : 'Transport Allowance (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftTransport}
                  onChange={(e) => setDraftTransport(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'খাদ্য ভাতা (৳)' : 'Food Allowance (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftFood}
                  onChange={(e) => setDraftFood(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'ওভারটাইম আয় (৳)' : 'Overtime Pay (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draftOtEarnings}
                  onChange={(e) => setDraftOtEarnings(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              {/* Attendance Bonus real toggle + amount */}
              <div className="sm:col-span-2 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'হাজিরা বোনাস চালু আছে' : 'Attendance Bonus Active'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftHasAttBonus}
                    onClick={() => setDraftHasAttBonus((v) => !v)}
                    className={`min-h-[44px] px-4 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                      draftHasAttBonus
                        ? 'bg-[#059669] text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {draftHasAttBonus
                      ? lang === 'bn'
                        ? 'চালু'
                        : 'On'
                      : lang === 'bn'
                      ? 'বন্ধ'
                      : 'Off'}
                  </button>
                </div>
                {draftHasAttBonus && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {lang === 'bn' ? 'হাজিরা বোনাসের পরিমাণ (৳)' : 'Bonus Amount (৳)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={draftAttBonus}
                      onChange={(e) => setDraftAttBonus(Number(e.target.value) || 0)}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'উৎসব / ঈদ বোনাস (৳)' : 'Festival Bonus (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftFestivalBonus}
                  onChange={(e) => setDraftFestivalBonus(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'অন্যান্য ভাতা (৳)' : 'Other Allowances (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftOtherAllowances}
                  onChange={(e) => setDraftOtherAllowances(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'অগ্রিম কর্তন (৳)' : 'Advance Deduction (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftAdvanceDed}
                  onChange={(e) => setDraftAdvanceDed(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'অনুপস্থিতি কর্তন (৳)' : 'Absence Deduction (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftAbsenceDed}
                  onChange={(e) => setDraftAbsenceDed(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'অন্যান্য কর্তন (৳)' : 'Other Deductions (৳)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={draftOtherDed}
                  onChange={(e) => setDraftOtherDed(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'সমন্বয় (+/− ৳)' : 'Adjustments (+/− ৳)'}
                </label>
                <input
                  type="number"
                  value={draftAdjustments}
                  onChange={(e) => setDraftAdjustments(Number(e.target.value) || 0)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 p-3.5 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {lang === 'bn' ? 'হিসাবকৃত নিট বেতন' : 'Calculated Net Payable'}
              </span>
              <span className="text-lg font-black text-[#064E3B] dark:text-emerald-400 tabular-nums">
                {formatBDT(draftComputed.netPayable, lang)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleCancelBreakdownEdit}
                className="min-h-[48px] px-5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="save-salary-statement-btn"
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 3. Received Card */}
      <section
        data-testid="salary-received-card"
        style={{ animationDelay: '120ms' }}
        className="wow-fade-rise rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] space-y-4 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'প্রাপ্ত বেতন' : 'Salary Received'}
              </h2>
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                {formatBDT(receivedMetrics.totalReceived, lang)}
              </p>
            </div>
          </div>

          {!isUpcomingMonth && !showPaymentForm && (
            <button
              type="button"
              data-testid="add-received-payment-btn"
              onClick={openAddPaymentForm}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 active:scale-[0.98] transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'প্রাপ্তি যোগ করুন' : 'Add Received'}</span>
            </button>
          )}
        </div>

        {/* Explicit Overpayment Banner */}
        {receivedMetrics.hasOverpayment && (
          <div
            data-testid="received-overpayment-alert"
            className="rounded-2xl p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-sm font-bold text-amber-950 dark:text-amber-200"
          >
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
            <span>
              {lang === 'bn'
                ? `অতিরিক্ত প্রাপ্তি: ${formatBDT(
                    receivedMetrics.overpaidAmount,
                    'bn'
                  )} — মোট প্রাপ্ত বেতন এই মাসের নিট প্রাপ্যের চেয়ে বেশি।`
                : `Overpaid by ${formatBDT(
                    receivedMetrics.overpaidAmount,
                    'en'
                  )} — total received exceeds net payable for this month.`}
            </span>
          </div>
        )}

        {isUpcomingMonth ? (
          <div className="py-4 text-center space-y-2">
            <Lock className="w-6 h-6 text-[#F59E0B] mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {lang === 'bn'
                ? `${formatMonthLabel(selectedMonth, 'bn')} আসন্ন মাস — অগ্রিম প্রাপ্তি যোগ করা যাবে না।`
                : `${formatMonthLabel(selectedMonth, 'en')} is an upcoming month.`}
            </p>
          </div>
        ) : (
          <>
            {showPaymentForm && (
              <form
                onSubmit={handleSavePayment}
                className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {editingPaymentId
                      ? lang === 'bn'
                        ? 'প্রাপ্ত বেতন সংশোধন'
                        : 'Edit Received Entry'
                      : lang === 'bn'
                      ? 'নতুন বেতন প্রাপ্তি লিখুন'
                      : 'Record Salary Received'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPaymentForm(false);
                      setEditingPaymentId(null);
                    }}
                    className="min-h-[40px] px-3 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="payment-date-input"
                      className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      {lang === 'bn' ? 'টাকা পাওয়ার তারিখ' : 'Payment Date'}
                    </label>
                    <DateInputDMY
                      id="payment-date-input"
                      dataTestId="payment-date-input"
                      value={paymentDate}
                      lang={lang}
                      onChange={setPaymentDate}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-semibold text-slate-900 dark:text-white"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="payment-amount-input"
                      className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      {lang === 'bn' ? 'প্রাপ্ত টাকার পরিমাণ (৳)' : 'Amount Received (৳)'}
                    </label>
                    <input
                      id="payment-amount-input"
                      type="number"
                      min={1}
                      step="1"
                      value={amountReceived || ''}
                      onChange={(e) => setAmountReceived(Number(e.target.value) || 0)}
                      placeholder={lang === 'bn' ? 'যেমন: ১২৫০০' : 'e.g. 12500'}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-base font-extrabold text-[#064E3B] dark:text-emerald-400 tabular-nums"
                      required
                    />
                  </div>
                </div>

                {amountReceived > 0 && amountReceived < monthSnapshot.receivedMetrics.outstandingBalance && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="shortfall-reason-input"
                      className="block text-sm font-bold text-slate-800 dark:text-slate-200"
                    >
                      {lang === 'bn' ? 'কম পাওয়ার কারণ (ঐচ্ছিক)' : 'Shortfall Reason (Optional)'}
                    </label>
                    <input
                      id="shortfall-reason-input"
                      type="text"
                      value={shortfallReason}
                      onChange={(e) => setShortfallReason(e.target.value)}
                      placeholder={lang === 'bn' ? 'যেমন: অগ্রিম সমন্বয়' : 'e.g. Advance adjusted'}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                    {lang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Method'}
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`min-h-[48px] px-2 rounded-2xl border text-sm font-bold transition-colors cursor-pointer ${
                          paymentMethod === pm.id
                            ? 'bg-[#064E3B] text-white border-[#064E3B]'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-[#D1FAE5] dark:border-slate-700'
                        }`}
                      >
                        {lang === 'bn' ? pm.labelBn : pm.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="payment-note-input"
                    className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                  >
                    {lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'}
                  </label>
                  <input
                    id="payment-note-input"
                    type="text"
                    value={referenceNote}
                    onChange={(e) => setReferenceNote(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: মূল বেতন প্রাপ্তি' : 'e.g. Monthly salary'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  data-testid="save-payment-btn"
                  className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {editingPaymentId
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Update Payment'
                      : lang === 'bn'
                      ? 'প্রাপ্তি সংরক্ষণ করুন'
                      : 'Save Payment'}
                  </span>
                </button>
              </form>
            )}

            {monthSnapshot.monthPayments.length === 0 ? (
              <div className="py-5 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn'
                    ? 'এই মাসে এখনো কোনো বেতন প্রাপ্তি যোগ করা হয়নি।'
                    : 'No salary received entries for this month yet.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {monthSnapshot.monthPayments.map((pay) => {
                  const cleanRefNote = stripXonaSourceMarker(pay.referenceNote);
                  const isAddedByXona = isRecordAddedByXona(pay.id, pay.referenceNote);
                  const isHighlighted = highlightedPaymentId === pay.id;
                  return (
                  <li
                    key={pay.id}
                    data-testid="salary-received-row"
                    data-payment-id={pay.id}
                    className={`py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                      isHighlighted
                        ? 'rounded-2xl px-2.5 bg-emerald-50/90 dark:bg-emerald-950/45 ring-2 ring-[#059669]'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatDateWithWeekday(pay.paymentDate, lang)}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-xs font-bold">
                          {PAYMENT_METHOD_LABEL[pay.paymentMethod]?.[lang] || pay.paymentMethod}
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
                      {cleanRefNote && (
                        <p className="text-sm text-slate-700 dark:text-slate-300 break-words">
                          {cleanRefNote}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      <span className="text-base font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums">
                        {formatBDT(pay.amountReceived, lang)}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditPaymentForm(pay)}
                          aria-label={lang === 'bn' ? 'প্রাপ্তি এডিট করুন' : 'Edit payment'}
                          className="min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        {confirmDeletePaymentId === pay.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`confirm-delete-payment-${pay.id}`}
                              onClick={() => {
                                void deletePayment(pay.id);
                                setConfirmDeletePaymentId(null);
                                showToast(
                                  lang === 'bn'
                                    ? 'প্রাপ্ত বেতনের এন্ট্রি মুছে ফেলা হয়েছে'
                                    : 'Payment entry deleted'
                                );
                              }}
                              className="min-h-[48px] px-3 rounded-2xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                            >
                              {lang === 'bn' ? 'মুছুন' : 'Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePaymentId(null)}
                              className="min-h-[48px] px-3 rounded-2xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-bold cursor-pointer"
                            >
                              {lang === 'bn' ? 'না' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePaymentId(pay.id)}
                            aria-label={lang === 'bn' ? 'প্রাপ্তি মুছুন' : 'Delete payment'}
                            className="min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
      </div>

      {/* Row 2 Desktop: Payslip Checker + Increment Tracker */}
      <div className="ss-split-even">
      {/* 4. Payslip Checker (Collapsible, Collapsed by Default — Manual Entry Only) */}
      <section
        data-testid="salary-payslip-checker-card"
        style={{ animationDelay: '180ms' }}
        className="wow-fade-rise rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] overflow-hidden no-print"
      >
        <button
          type="button"
          data-testid="payslip-checker-toggle"
          aria-expanded={isCheckerOpen}
          onClick={() => setIsCheckerOpen((v) => !v)}
          className="w-full min-h-[60px] p-[18px] flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <FileSearch className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'bn' ? 'পে-স্লিপ যাচাই (হাতে এন্ট্রি)' : 'Payslip Checker (Manual Entry)'}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                {lang === 'bn'
                  ? 'পে-স্লিপের সংখ্যা লিখে অ্যাপের হিসাবের সাথে মিলান'
                  : 'Enter payslip numbers manually to verify line by line'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0 transition-transform duration-200 ${
              isCheckerOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isCheckerOpen && (
          <div
            data-testid="payslip-checker-body"
            className="px-[18px] pb-[18px] pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4"
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'bn'
                ? 'এখানে লেখা সংখ্যা শুধু মিলিয়ে দেখার জন্য — আপনার মূল বেতনের তথ্য পরিবর্তন করবে না।'
                : 'Manual verification only — these numbers do not alter your saved salary records.'}
            </p>

            {/* Manual Entry Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'basicSalary', bn: 'মূল বেতন (৳)', en: 'Basic Salary (৳)' },
                  { key: 'houseRentAllowance', bn: 'বাড়ি ভাড়া ভাতা (৳)', en: 'House Rent (৳)' },
                  { key: 'medicalAllowance', bn: 'চিকিৎসা ভাতা (৳)', en: 'Medical Allowance (৳)' },
                  { key: 'transportAllowance', bn: 'যাতায়াত ভাতা (৳)', en: 'Transport Allowance (৳)' },
                  { key: 'foodAllowance', bn: 'খাদ্য ভাতা (৳)', en: 'Food Allowance (৳)' },
                  { key: 'overtimeEarnings', bn: 'ওভারটাইম টাকা (৳)', en: 'Overtime Pay (৳)' },
                  { key: 'attendanceBonus', bn: 'হাজিরা বোনাস (৳)', en: 'Attendance Bonus (৳)' },
                  { key: 'otherAllowances', bn: 'উৎসব ও অন্যান্য ভাতা (৳)', en: 'Other Allowances (৳)' },
                  { key: 'totalDeductions', bn: 'মোট কর্তন (৳)', en: 'Total Deductions (৳)' },
                  { key: 'netPayable', bn: 'মোট প্রদেয় নিট বেতন (৳)', en: 'Net Payable (৳)' },
                ] as Array<{ key: ManualPayslipFieldKey; bn: string; en: string }>
              ).map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`checker-${field.key}`}
                    className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                  >
                    {lang === 'bn' ? field.bn : field.en}
                  </label>
                  <input
                    id={`checker-${field.key}`}
                    data-testid={`checker-input-${field.key}`}
                    type="number"
                    min={0}
                    value={payslipInputs[field.key] ?? ''}
                    onChange={(e) =>
                      setPayslipInputs((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder={lang === 'bn' ? 'পে-স্লিপের সংখ্যা লিখুন' : 'Enter payslip figure'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              ))}
            </div>

            {/* Mobile Card Rows (<640px) */}
            <div className="sm:hidden space-y-2.5">
              {checkerResult.rows.map((row) => (
                <div
                  key={`mobile-${row.key}`}
                  className="rounded-2xl border border-[#D1FAE5] dark:border-slate-800 bg-[#FFFBF2] dark:bg-slate-800/60 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {lang === 'bn' ? row.labelBn : row.labelEn}
                    </span>
                    <span className="text-xs font-extrabold tabular-nums">
                      {row.status === 'empty' ? (
                        <span className="text-slate-600 dark:text-slate-400">—</span>
                      ) : row.status === 'match' ? (
                        <span className="text-[#059669] dark:text-emerald-400">
                          {lang === 'bn' ? 'মিলেছে' : 'Match'}
                        </span>
                      ) : (
                        <span className="text-[#DC2626] dark:text-red-400">
                          {lang === 'bn'
                            ? `পার্থক্য ${formatShortSignedDiff(row.diff || 0, 'bn', formatBDT)}`
                            : `Diff ${formatShortSignedDiff(row.diff || 0, 'en', formatBDT)}`}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs tabular-nums pt-1 border-t border-[#D1FAE5]/70 dark:border-slate-700/70">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        {lang === 'bn' ? 'পে-স্লিপ' : 'Payslip'}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {row.payslipVal === null ? '—' : formatBDT(row.payslipVal, lang)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 dark:text-slate-400 block">
                        {lang === 'bn' ? 'অ্যাপ' : 'App'}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {formatBDT(row.appVal, lang)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Line-by-Line Comparison Table */}
            <div className="hidden sm:block rounded-2xl border border-[#D1FAE5] dark:border-slate-800 overflow-auto max-h-[420px]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 bg-[#FFFBF2] dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold border-b border-[#D1FAE5] dark:border-slate-700">
                  <tr>
                    <th className="p-3">{lang === 'bn' ? 'খাত' : 'Item'}</th>
                    <th className="p-3 text-right">{lang === 'bn' ? 'পে-স্লিপ' : 'Slip'}</th>
                    <th className="p-3 text-right">{lang === 'bn' ? 'অ্যাপ' : 'App'}</th>
                    <th className="p-3 text-right">{lang === 'bn' ? 'ফলাফল' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {checkerResult.rows.map((row) => (
                    <tr key={row.key} data-testid={`checker-row-${row.key}`}>
                      <td className="p-3 font-bold text-slate-800 dark:text-slate-200">
                        {lang === 'bn' ? row.labelBn : row.labelEn}
                      </td>
                      <td className="p-3 text-right tabular-nums text-slate-800 dark:text-slate-200">
                        {row.payslipVal === null ? '—' : formatBDT(row.payslipVal, lang)}
                      </td>
                      <td className="p-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {formatBDT(row.appVal, lang)}
                      </td>
                      <td className="p-3 text-right tabular-nums font-extrabold">
                        {row.status === 'empty' ? (
                          <span className="text-slate-600 dark:text-slate-400">—</span>
                        ) : row.status === 'match' ? (
                          <span className="text-[#059669] dark:text-emerald-400">
                            {lang === 'bn' ? 'মিলেছে' : 'Match'}
                          </span>
                        ) : (
                          <span className="text-[#DC2626] dark:text-red-400">
                            {lang === 'bn'
                              ? `পার্থক্য ${formatShortSignedDiff(row.diff || 0, 'bn', formatBDT)}`
                              : `Diff ${formatShortSignedDiff(row.diff || 0, 'en', formatBDT)}`}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => setPayslipInputs({})}
                className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'bn' ? 'সব মুছুন' : 'Reset Fields'}
              </button>
              <button
                type="button"
                disabled={checkerResult.enteredCount === 0}
                onClick={handleSaveManualCheckLog}
                className="flex-1 min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'যাচাই লগ সংরক্ষণ করুন' : 'Save Check Log'}</span>
              </button>
            </div>

            {payslipChecks.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'সংরক্ষিত যাচাই তালিকা' : 'Saved Check Logs'}
                </p>
                <ul className="space-y-2">
                  {payslipChecks.slice(0, 5).map((chk) => (
                    <li
                      key={chk.id}
                      className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 p-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {formatMonthLabel(chk.month, lang)} •{' '}
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {formatDateWithWeekday(chk.checkedAtISO, lang)}
                          </span>
                        </p>
                        <p className="text-sm tabular-nums text-slate-700 dark:text-slate-300">
                          {Math.abs(chk.netDifference) <= 1
                            ? lang === 'bn'
                              ? 'মিলেছে'
                              : 'Matched'
                            : lang === 'bn'
                            ? `পার্থক্য ${formatShortSignedDiff(chk.netDifference, 'bn', formatBDT)}`
                            : `Diff ${formatShortSignedDiff(chk.netDifference, 'en', formatBDT)}`}
                        </p>
                      </div>
                      {confirmDeleteCheckId === chk.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              void deletePayslipCheck(chk.id);
                              setConfirmDeleteCheckId(null);
                            }}
                            className="min-h-[44px] px-3 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                          >
                            {lang === 'bn' ? 'মুছুন' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCheckId(null)}
                            className="min-h-[44px] px-3 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-bold cursor-pointer"
                          >
                            {lang === 'bn' ? 'না' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCheckId(chk.id)}
                          aria-label={lang === 'bn' ? 'লগ মুছুন' : 'Delete log'}
                          className="min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 5. Increment Tracker (Collapsible, Collapsed by Default) */}
      <section
        data-testid="salary-increment-tracker-card"
        style={{ animationDelay: '240ms' }}
        className="wow-fade-rise rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] overflow-hidden no-print"
      >
        <button
          type="button"
          data-testid="increment-tracker-toggle"
          aria-expanded={isIncrementOpen}
          onClick={() => setIsIncrementOpen((v) => !v)}
          className="w-full min-h-[60px] p-[18px] flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'bn' ? 'বেতন বৃদ্ধি (ইনক্রিমেন্ট)' : 'Increment Tracker'}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                {increments.length > 0
                  ? lang === 'bn'
                    ? `${formatNumber(increments.length, 'bn')}টি বেতন বৃদ্ধির রেকর্ড`
                    : `${increments.length} increment record(s)`
                  : lang === 'bn'
                  ? 'মূল বেতন পরিবর্তনের ইতিহাস সংরক্ষণ করুন'
                  : 'Track basic salary changes without altering past months'}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0 transition-transform duration-200 ${
              isIncrementOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isIncrementOpen && (
          <div
            data-testid="increment-tracker-body"
            className="px-[18px] pb-[18px] pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn'
                  ? 'ইনক্রিমেন্ট যোগ করলে আগের মাসগুলোর হিসাব অপরিবর্তিত থাকবে।'
                  : 'Adding an increment never rewrites past months’ calculations.'}
              </p>
              {!showIncrementForm && (
                <button
                  type="button"
                  data-testid="open-add-increment-btn"
                  onClick={() => {
                    setIncEffectiveDate(todayISO);
                    setIncNewBasic('');
                    setIncNote('');
                    setShowIncrementForm(true);
                  }}
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>{lang === 'bn' ? 'ইনক্রিমেন্ট যোগ' : 'Add Increment'}</span>
                </button>
              )}
            </div>

            {showIncrementForm && (
              <form
                onSubmit={handleSaveIncrement}
                className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="increment-date-input"
                      className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      {lang === 'bn' ? 'কার্যকর তারিখ' : 'Effective Date'}
                    </label>
                    <DateInputDMY
                      id="increment-date-input"
                      value={incEffectiveDate}
                      lang={lang}
                      onChange={setIncEffectiveDate}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-semibold text-slate-900 dark:text-white"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="increment-new-basic-input"
                      className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      {lang === 'bn'
                        ? `নতুন মূল বেতন (বর্তমান: ${formatBDT(profile.basicSalary || 0, 'bn')})`
                        : `New Basic Salary (Current: ${formatBDT(profile.basicSalary || 0, 'en')})`}
                    </label>
                    <input
                      id="increment-new-basic-input"
                      data-testid="increment-new-basic-input"
                      type="number"
                      min={1}
                      value={incNewBasic}
                      onChange={(e) => setIncNewBasic(e.target.value)}
                      placeholder={lang === 'bn' ? 'যেমন: ৭৫০০' : 'e.g. 7500'}
                      className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="increment-note-input"
                    className="block text-sm font-bold text-slate-800 dark:text-slate-200 mb-1"
                  >
                    {lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'}
                  </label>
                  <input
                    id="increment-note-input"
                    type="text"
                    value={incNote}
                    onChange={(e) => setIncNote(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: বার্ষিক ইনক্রিমেন্ট' : 'e.g. Annual increment'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowIncrementForm(false)}
                    className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    data-testid="save-increment-btn"
                    className="flex-1 min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? 'ইনক্রিমেন্ট সংরক্ষণ করুন' : 'Save Increment'}</span>
                  </button>
                </div>
              </form>
            )}

            {increments.length === 0 ? (
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 py-2">
                {lang === 'bn'
                  ? 'এখনো কোনো বেতন বৃদ্ধির রেকর্ড যোগ করা হয়নি।'
                  : 'No basic salary increments recorded yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {increments.map((inc) => (
                  <li
                    key={inc.id}
                    data-testid="increment-history-row"
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-slate-900 dark:text-white tabular-nums">
                        {formatDateWithWeekday(inc.effectiveDate, lang)}
                      </p>
                      <p className="font-extrabold text-[#064E3B] dark:text-emerald-400 tabular-nums">
                        {formatBDT(inc.oldBasic, lang)} → {formatBDT(inc.newBasic, lang)}{' '}
                        <span className="text-xs font-bold text-[#059669] dark:text-emerald-300">
                          ({formatShortSignedDiff(inc.deltaBasic, lang, formatBDT)})
                        </span>
                      </p>
                      {inc.note && (
                        <p className="text-sm text-slate-700 dark:text-slate-300">{inc.note}</p>
                      )}
                    </div>

                    {confirmDeleteIncId === inc.id ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void deleteVaultDocument(inc.id);
                            setConfirmDeleteIncId(null);
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'মুছুন' : 'Delete'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteIncId(null)}
                          className="min-h-[44px] px-3 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'না' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteIncId(inc.id)}
                        aria-label={lang === 'bn' ? 'ইনক্রিমেন্ট মুছুন' : 'Delete increment'}
                        className="min-w-[48px] min-h-[48px] rounded-2xl flex items-center justify-center text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-[#DC2626] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      </div>

      {/* Row 3 Desktop: Year Summary + Payslip & Reports */}
      <div className="ss-split-main">
      {/* 6. Year Summary (Collapsible, Collapsed by Default — Real Data Only) */}
      <section
        data-testid="salary-year-summary-card"
        style={{ animationDelay: '300ms' }}
        className="wow-fade-rise rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] overflow-hidden no-print"
      >
        <button
          type="button"
          data-testid="year-summary-toggle"
          aria-expanded={isYearSummaryOpen}
          onClick={() => setIsYearSummaryOpen((v) => !v)}
          className="w-full min-h-[60px] p-[18px] flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'bn'
                  ? `বার্ষিক সারাংশ (${toBengaliDigits(historyYear)})`
                  : `Year Summary (${historyYear})`}
              </h2>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300 tabular-nums truncate">
                {lang === 'bn'
                  ? `প্রাপ্ত: ${formatBDT(yearSummary.totalReceivedYear, 'bn')} • ${toBengaliDigits(
                      yearSummary.realMonthsCount
                    )}/১২ মাস`
                  : `Received: ${formatBDT(yearSummary.totalReceivedYear, 'en')} • ${
                      yearSummary.realMonthsCount
                    }/12 months`}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0 transition-transform duration-200 ${
              isYearSummaryOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isYearSummaryOpen && (
          <div
            data-testid="year-summary-body"
            className="px-[18px] pb-[18px] pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4"
          >
            {/* Year Switcher */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {lang === 'bn' ? 'বছর নির্বাচন করুন' : 'Select Year'}
              </span>
              <div className="inline-flex items-center rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 p-1">
                <button
                  type="button"
                  aria-label={lang === 'bn' ? 'আগের বছর' : 'Previous year'}
                  onClick={() => setHistoryYear((y) => Math.max(2020, y - 1))}
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-800 dark:text-slate-200 hover:bg-[#D1FAE5]/40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {lang === 'bn' ? toBengaliDigits(historyYear) : historyYear}
                </span>
                <button
                  type="button"
                  aria-label={lang === 'bn' ? 'পরের বছর' : 'Next year'}
                  onClick={() => setHistoryYear((y) => Math.min(2035, y + 1))}
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-800 dark:text-slate-200 hover:bg-[#D1FAE5]/40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Celebration Card ONLY when all 12 months of real data exist */}
            {yearSummary.hasFull12MonthsData && (
              <div
                data-testid="year-full-12-celebration-card"
                className="rounded-2xl p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3"
              >
                <span className="w-10 h-10 rounded-2xl bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </span>
                <div className="space-y-0.5 text-sm">
                  <p className="font-black text-amber-950 dark:text-amber-200">
                    {lang === 'bn'
                      ? `${toBengaliDigits(historyYear)} সালের ১২ মাসের পূর্ণ হিসাব সম্পন্ন!`
                      : `Full 12-Month Summary Complete for ${historyYear}!`}
                  </p>
                  <p className="font-bold text-amber-900 dark:text-amber-300 tabular-nums">
                    {lang === 'bn'
                      ? `মোট অর্জিত ${formatBDT(yearSummary.totalEarnedYear, 'bn')} • মোট প্রাপ্ত ${formatBDT(
                          yearSummary.totalReceivedYear,
                          'bn'
                        )}`
                      : `Total Earned ${formatBDT(
                          yearSummary.totalEarnedYear,
                          'en'
                        )} • Total Received ${formatBDT(yearSummary.totalReceivedYear, 'en')}`}
                  </p>
                </div>
              </div>
            )}

            {/* Mobile 12-Month Card Rows (<640px) */}
            <div className="sm:hidden space-y-2">
              {yearSummary.rows.map((row) => (
                <div
                  key={`mobile-${row.month}`}
                  className="rounded-2xl border border-[#D1FAE5] dark:border-slate-800 bg-[#FFFBF2] dark:bg-slate-800/60 px-3.5 py-3 flex items-center justify-between gap-2"
                >
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {formatMonthLabel(row.month, lang)}
                  </span>
                  {row.hasRealData ? (
                    <div className="text-right tabular-nums space-y-0.5">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {lang === 'bn' ? 'অর্জিত: ' : 'Earned: '}
                        {formatBDT(row.earned, lang)}
                      </p>
                      <p className="text-sm font-extrabold text-[#059669] dark:text-emerald-400">
                        {lang === 'bn' ? 'পেয়েছি: ' : 'Received: '}
                        {formatBDT(row.received, lang)}
                      </p>
                    </div>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {lang === 'bn' ? 'ডেটা নেই' : 'No data'}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Desktop/Tablet 12-Month Table (Real Data Only, Empty -> "ডেটা নেই") */}
            <div className="hidden sm:block rounded-2xl border border-[#D1FAE5] dark:border-slate-800 overflow-auto max-h-[420px]">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 bg-[#FFFBF2] dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold border-b border-[#D1FAE5] dark:border-slate-700">
                  <tr>
                    <th className="p-3">{lang === 'bn' ? 'মাস' : 'Month'}</th>
                    <th className="p-3 text-right">{lang === 'bn' ? 'অর্জিত' : 'Earned'}</th>
                    <th className="p-3 text-right">{lang === 'bn' ? 'পেয়েছি' : 'Received'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {yearSummary.rows.map((row) => (
                    <tr key={row.month} data-testid={`year-summary-row-${row.month}`}>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">
                        {formatMonthLabel(row.month, lang)}
                      </td>
                      {row.hasRealData ? (
                        <>
                          <td className="p-3 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatBDT(row.earned, lang)}
                          </td>
                          <td className="p-3 text-right font-extrabold text-[#059669] dark:text-emerald-400 tabular-nums">
                            {formatBDT(row.received, lang)}
                          </td>
                        </>
                      ) : (
                        <td
                          colSpan={2}
                          className="p-3 text-right font-medium text-slate-600 dark:text-slate-400"
                        >
                          {lang === 'bn' ? 'ডেটা নেই' : 'No data'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 7. Payslip Print, Family Share & Past Month Entry (full analytics live once in আরও > রিপোর্টসমূহ) */}
      <section
        data-testid="salary-reports-card"
        style={{ animationDelay: '360ms' }}
        className="wow-fade-rise rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-10px_rgba(6,78,59,0.08)] overflow-hidden no-print"
      >
        <div className="p-[18px] space-y-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                {lang === 'bn' ? 'পে-স্লিপ ও শেয়ার' : 'Payslip & Share'}
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">
                {lang === 'bn'
                  ? 'পে-স্লিপ প্রিন্ট, পরিবারে শেয়ার ও পূর্বের মাস যোগ করুন'
                  : 'Print payslip, share summary & add past month entry'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              data-testid="open-payslip-report-btn"
              onClick={() => setShowPayslipReportModal(true)}
              className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'পে-স্লিপ প্রিন্ট / PDF' : 'Print / PDF Payslip'}</span>
            </button>

            <button
              type="button"
              data-testid="salary-family-share-btn"
              onClick={() => setShowFamilyShareModal(true)}
              className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'পরিবারে শেয়ার' : 'Family Share'}</span>
            </button>

            <button
              type="button"
              data-testid="header-add-past-salary-btn"
              onClick={() => handleOpenPastMonthModal()}
              className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'পূর্বের মাস যোগ' : 'Past Month Entry'}</span>
            </button>
          </div>
        </div>
      </section>
      </div>

      {/* Printable Payslip Report Modal */}
      {showPayslipReportModal && (
        <div
          data-testid="payslip-report-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 rounded-[24px] w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800 no-print">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'পে-স্লিপ রিপোর্ট' : 'Payslip Report'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isPrintingPayslip}
                  onClick={() =>
                    printElementSafely({
                      elementId: 'printable-payslip-report',
                      title: `${profile.fullName || 'Payslip'} - ${formatMonthLabel(selectedMonth, lang)}`,
                      onStart: () => setIsPrintingPayslip(true),
                      onComplete: () => setIsPrintingPayslip(false),
                    })
                  }
                  className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>
                    {isPrintingPayslip
                      ? lang === 'bn'
                        ? 'তৈরি হচ্ছে...'
                        : 'Preparing...'
                      : lang === 'bn'
                      ? 'প্রিন্ট / PDF'
                      : 'Print / PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPayslipReportModal(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="min-w-[48px] min-h-[48px] rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div id="printable-payslip-report" className="p-4 sm:p-6 space-y-4 text-sm">
              <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-3 space-y-1">
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {profile.factoryName ||
                    (lang === 'bn' ? 'গার্মেন্টস ফ্যাক্টরি' : 'Garments Factory')}
                </h2>
                <p className="font-bold text-[#064E3B] dark:text-emerald-400">
                  {lang === 'bn'
                    ? `বেতন বিবরণী — ${formatMonthLabel(selectedMonth, 'bn')}`
                    : `Salary Slip — ${formatMonthLabel(selectedMonth, 'en')}`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 p-3.5">
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">
                    {lang === 'bn' ? 'শ্রমিকের নাম' : 'Worker Name'}
                  </span>
                  <strong className="text-slate-900 dark:text-white">{profile.fullName || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">
                    {lang === 'bn' ? 'আইডি নং' : 'Employee ID'}
                  </span>
                  <strong className="text-slate-900 dark:text-white">{profile.employeeId || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">
                    {lang === 'bn' ? 'যোগদানের তারিখ' : 'Joining Date'}
                  </span>
                  <strong className="text-slate-900 dark:text-white">
                    {profile.joiningDate ? formatDateWithWeekday(profile.joiningDate, lang) : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600 dark:text-slate-400 block">
                    {lang === 'bn' ? 'বেতন গ্রেড' : 'Grade'}
                  </span>
                  <strong className="text-slate-900 dark:text-white">{profile.salaryGrade || '—'}</strong>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                <div className="p-3 flex justify-between">
                  <span>{lang === 'bn' ? 'অর্জিত মূল বেতন' : 'Earned Base'}</span>
                  <strong className="tabular-nums">{formatBDT(draftComputed.earnedBaseSalary, lang)}</strong>
                </div>
                <div className="p-3 flex justify-between">
                  <span>{lang === 'bn' ? 'ওভারটাইম আয়' : 'Overtime Pay'}</span>
                  <strong className="tabular-nums">{formatBDT(draftComputed.overtimeEarnings, lang)}</strong>
                </div>
                <div className="p-3 flex justify-between">
                  <span>{lang === 'bn' ? 'হাজিরা বোনাস' : 'Attendance Bonus'}</span>
                  <strong className="tabular-nums">
                    {formatBDT(draftComputed.effectiveAttendanceBonus, lang)}
                  </strong>
                </div>
                <div className="p-3 flex justify-between">
                  <span>{lang === 'bn' ? 'অন্যান্য যোগ' : 'Other Additions'}</span>
                  <strong className="tabular-nums">{formatBDT(draftComputed.otherAdditions, lang)}</strong>
                </div>
                {draftComputed.totalDeductions > 0 && (
                  <div className="p-3 flex justify-between">
                    <span>{lang === 'bn' ? 'মোট কর্তন' : 'Deductions'}</span>
                    <strong className="tabular-nums text-[#DC2626]">
                      - {formatBDT(draftComputed.totalDeductions, lang)}
                    </strong>
                  </div>
                )}
                <div className="p-3 flex justify-between bg-[#FFFBF2] dark:bg-slate-800/60 font-black text-base">
                  <span>{lang === 'bn' ? 'নিট প্রাপ্য বেতন' : 'Net Payable'}</span>
                  <span className="text-[#064E3B] dark:text-emerald-400 tabular-nums">
                    {formatBDT(monthSnapshot.netPayable, lang)}
                  </span>
                </div>
                <div className="p-3 flex justify-between">
                  <span>{lang === 'bn' ? 'হাতে প্রাপ্ত বেতন' : 'Total Received'}</span>
                  <strong className="tabular-nums">{formatBDT(receivedMetrics.totalReceived, lang)}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Past Month Entry Modal */}
      {showPastMonthModal && (
        <div
          data-testid="past-month-salary-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 rounded-[24px] w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'পূর্বের মাসের বেতন রেকর্ড' : 'Add Past Month Record'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPastMonthModal(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[48px] min-h-[48px] rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePastMonthRecord} className="space-y-3 text-sm">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
                </label>
                <select
                  value={pastMonthTarget}
                  onChange={(e) => setPastMonthTarget(e.target.value)}
                  className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold"
                >
                  {getRecentMonthsList(currentMonthISO, 24).map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'মূল বেতন (৳)' : 'Basic Salary (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthBasic}
                    onChange={(e) => setPastMonthBasic(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'মোট মাসিক বেতন (৳)' : 'Monthly Gross (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthGross}
                    onChange={(e) => setPastMonthGross(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'ওভারটাইম আয় (৳)' : 'OT Earnings (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthOtEarnings}
                    onChange={(e) => setPastMonthOtEarnings(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'প্রাপ্ত বেতন (৳)' : 'Received Amount (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthReceived}
                    onChange={(e) => setPastMonthReceived(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'ওভারটাইম ঘণ্টা' : 'OT Hours'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={pastMonthOtHours}
                    onChange={(e) => setPastMonthOtHours(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'হাজিরা বোনাস (৳)' : 'Attendance Bonus (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthBonus}
                    onChange={(e) => setPastMonthBonus(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'কর্তন (৳)' : 'Deductions (৳)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={pastMonthDeductions}
                    onChange={(e) => setPastMonthDeductions(Number(e.target.value) || 0)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'মাধ্যম' : 'Payment Method'}
                  </label>
                  <select
                    value={pastMonthPaymentMethod}
                    onChange={(e) => setPastMonthPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5 font-bold"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {lang === 'bn' ? pm.labelBn : pm.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'প্রাপ্তির তারিখ' : 'Payment Date'}
                  </label>
                  <DateInputDMY
                    value={pastMonthPaymentDate}
                    onChange={setPastMonthPaymentDate}
                    lang={lang}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                    {lang === 'bn' ? 'মন্তব্য' : 'Notes'}
                  </label>
                  <input
                    type="text"
                    value={pastMonthNotes}
                    onChange={(e) => setPastMonthNotes(e.target.value)}
                    placeholder={lang === 'bn' ? 'ঐচ্ছিক নোট' : 'Optional note'}
                    className="w-full min-h-[48px] rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 px-3.5"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Past Month'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Family Share Modal */}
      {showFamilyShareModal && (
        <FamilyShareModal
          isOpen={showFamilyShareModal}
          onClose={() => setShowFamilyShareModal(false)}
          monthISO={selectedMonth}
          lang={lang}
          presentDays={monthSnapshot.presentDays}
          otHours={monthSnapshot.summary.overtimeHours}
          earnedSalary={monthSnapshot.netPayable}
          receivedSalary={receivedMetrics.totalReceived}
          totalExpenses={monthExpensesTotal}
          totalSaved={Math.max(0, roundCurrency(receivedMetrics.totalReceived - monthExpensesTotal))}
        />
      )}
    </div>
  );
};
