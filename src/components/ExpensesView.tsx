import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Edit2,
  HandCoins,
  Lock,
  PieChart as PieChartIcon,
  PiggyBank,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { ExpenseCategory, ExpenseRecord, SavingsGoal } from '../types';
import {
  formatNumber,
  getDefaultDateForMonth,
  roundCurrency,
  toBengaliDigits,
  toEnglishDigits,
  validateNotBeforeJoiningDate,
} from '../utils/calculations';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import {
  ADVANCES_SYNC_DOC_FILENAME,
  BAZAR_SYNC_DOC_FILENAME,
  buildBazarExpenseInputFromCheckedItems,
  cleanExpenseDescriptionForDisplay,
  computeExpenseCategoryBreakdown,
  computeExpensesHeroSummary,
  computeMonthEndForecast,
  EXPENSE_CATEGORIES_META,
  formatMoneySafe,
  getAdvancesStorageKey,
  getBazarStorageKey,
  getExpenseCategoryLabelLocal,
  normalizePositiveMoney,
  parseAdvancesJsonSafe,
  parseBazarJsonSafe,
  resolveCanonicalMonthlyBudget,
  summarizeAdvances,
  type BazarChecklistItem,
  type ExpenseUndoSnapshot,
  type SalaryAdvanceEntry,
} from '../utils/expensesV2';
import { DateInputDMY } from './DateInputDMY';
import { PersonalLoanView } from './PersonalLoanView';
import {
  isRecordAddedByXona,
  preserveXonaSourceMarkerOnEdit,
  XONA_SOURCE_BADGE_BN,
  XONA_SOURCE_BADGE_EN,
  type XonaHighlightTarget,
} from '../utils/xonaSourceTag';

export type RentPaymentStatus = 'running' | 'due' | 'advance';

export interface ParsedRentMeta {
  rentTargetMonth: string;
  rentPaymentStatus: RentPaymentStatus;
  extraStatusAmount: number;
  extraStatusMonth: string;
}

export function parseRentDescriptionMeta(
  desc: string | undefined,
  fallbackMonth: string
): ParsedRentMeta {
  if (!desc) {
    return {
      rentTargetMonth: fallbackMonth,
      rentPaymentStatus: 'running',
      extraStatusAmount: 0,
      extraStatusMonth: fallbackMonth,
    };
  }
  const monthMatch = desc.match(/মাস:(\d{4}-\d{2})/);
  const statusMatch = desc.match(/অবস্থা:(running|due|advance)/);
  const dueAmtMatch = desc.match(/বকেয়া:(\d+)/);
  const advAmtMatch = desc.match(/অগ্রিম:(\d+)/);
  const extraMonthMatch = desc.match(/সংশ্লিষ্টমাস:(\d{4}-\d{2})/);

  const rentPaymentStatus: RentPaymentStatus =
    statusMatch && (statusMatch[1] === 'due' || statusMatch[1] === 'advance')
      ? statusMatch[1]
      : 'running';

  const extraStatusAmount =
    rentPaymentStatus === 'due'
      ? Number(dueAmtMatch?.[1] || 0)
      : rentPaymentStatus === 'advance'
      ? Number(advAmtMatch?.[1] || 0)
      : 0;

  return {
    rentTargetMonth: monthMatch?.[1] || fallbackMonth,
    rentPaymentStatus,
    extraStatusAmount,
    extraStatusMonth: extraMonthMatch?.[1] || monthMatch?.[1] || fallbackMonth,
  };
}

export interface ExpensesViewProps {
  initialSubTab?: 'expenses' | 'loans';
  onSubTabChange?: (sub: 'expenses' | 'loans') => void;
  highlightTarget?: XonaHighlightTarget | null;
}

function useReducedMotionPreference(): boolean {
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

function useCountUpAmount(target: number, reducedMotion: boolean): number {
  const [displayValue, setDisplayValue] = useState<number>(target);
  const prevRef = useRef<number>(target);

  useEffect(() => {
    const cleanTarget = Number.isFinite(target) ? Math.max(0, target) : 0;
    if (reducedMotion || typeof window === 'undefined') {
      prevRef.current = cleanTarget;
      setDisplayValue(cleanTarget);
      return;
    }

    const startVal = prevRef.current;
    if (Math.abs(startVal - cleanTarget) < 0.01) {
      setDisplayValue(cleanTarget);
      return;
    }

    const duration = 600;
    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startVal + (cleanTarget - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = cleanTarget;
        setDisplayValue(cleanTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, reducedMotion]);

  return displayValue;
}

const CONFETTI_COLORS = ['#059669', '#F59E0B', '#10B981', '#FBBF24', '#34D399'];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  initialSubTab = 'expenses',
  onSubTabChange,
  highlightTarget,
}) => {
  const {
    user,
    cloudDataLoaded,
    isDemoMode,
    isReadOnlyDemo,
    profile,
    todayISO,
    selectedMonth,
    lang,
    expenses,
    savings,
    documents,
    updateProfile,
    saveExpense,
    deleteExpense,
    saveSavingsGoal,
    deleteSavingsGoal,
    saveVaultDocument,
    deleteVaultDocument,
  } = useData();

  const reducedMotion = useReducedMotionPreference();
  const uidKey = user?.uid || (isDemoMode ? 'demo' : 'guest');

  // Top sub-tab switch: [খরচ][ধার-দেনা]
  const [subTab, setSubTab] = useState<'expenses' | 'loans'>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleSwitchSubTab = (next: 'expenses' | 'loans') => {
    setSubTab(next);
    onSubTabChange?.(next);
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  };

  // Canonical month data
  const monthExpenses = useMemo(
    () =>
      expenses
        .filter((e) => (e.month || e.date?.slice(0, 7)) === selectedMonth)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [expenses, selectedMonth]
  );

  // SINGLE SOURCE OF TRUTH for budget
  const canonicalBudget = useMemo(
    () => resolveCanonicalMonthlyBudget(profile, savings),
    [profile, savings]
  );

  const heroSummary = useMemo(
    () =>
      computeExpensesHeroSummary({
        expensesForMonth: monthExpenses,
        budget: canonicalBudget,
      }),
    [monthExpenses, canonicalBudget]
  );

  const animatedSpent = useCountUpAmount(heroSummary.totalSpent, reducedMotion);

  // Budget Editor state (collapsed by default)
  const [isBudgetEditorOpen, setIsBudgetEditorOpen] = useState(false);
  const [budgetInputText, setBudgetInputText] = useState('');
  const [budgetError, setBudgetError] = useState('');

  const openBudgetEditor = () => {
    setBudgetInputText(
      canonicalBudget > 0
        ? lang === 'bn'
          ? toBengaliDigits(String(canonicalBudget))
          : String(canonicalBudget)
        : ''
    );
    setBudgetError('');
    setIsBudgetEditorOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setBudgetError('');
    const trimmed = budgetInputText.trim();
    if (!trimmed) {
      await updateProfile({ monthlyBudgetTarget: 0 });
      setIsBudgetEditorOpen(false);
      return;
    }
    const parsed = normalizePositiveMoney(trimmed);
    if (parsed <= 0 || parsed > 5000000) {
      setBudgetError(
        lang === 'bn'
          ? 'সঠিক বাজেটের পরিমাণ লিখুন (১ থেকে ৫০,০০,০০০ টাকা)।'
          : 'Enter a valid budget between 1 and 5,000,000.'
      );
      return;
    }
    await updateProfile({ monthlyBudgetTarget: parsed });
    setIsBudgetEditorOpen(false);
  };

  // Category Breakdown & Filter
  const categoryBreakdown = useMemo(
    () => computeExpenseCategoryBreakdown(monthExpenses),
    [monthExpenses]
  );
  const [isBreakdownExpanded, setIsBreakdownExpanded] = useState(true);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<ExpenseCategory | null>(null);
  const [highlightedExpenseId, setHighlightedExpenseId] = useState<string | null>(null);

  useEffect(() => {
    const targetId = highlightTarget?.id;
    if (!targetId) return;
    if (!expenses.some((e) => e.id === targetId)) return;
    setSubTab('expenses');
    setSelectedCategoryFilter(null);
    setHighlightedExpenseId(targetId);
    if (typeof window === 'undefined') return;
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(`[data-testid="expense-row-${targetId}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setHighlightedExpenseId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTarget?.token, highlightTarget?.id, expenses]);

  useEffect(() => {
    if (
      selectedCategoryFilter &&
      !monthExpenses.some((e) => e.category === selectedCategoryFilter)
    ) {
      setSelectedCategoryFilter(null);
    }
  }, [monthExpenses, selectedCategoryFilter]);

  const filteredExpenses = useMemo(() => {
    if (!selectedCategoryFilter) return monthExpenses;
    return monthExpenses.filter((e) => e.category === selectedCategoryFilter);
  }, [monthExpenses, selectedCategoryFilter]);

  // Month-end forecast (>= 5 distinct days in active month)
  const monthEndForecast = useMemo(
    () =>
      computeMonthEndForecast({
        expensesForMonth: monthExpenses,
        selectedMonth,
        todayISO,
      }),
    [monthExpenses, selectedMonth, todayISO]
  );

  // Add/Edit Expense Modal State (local only until Save)
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [expAmountText, setExpAmountText] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('food');
  const [expDate, setExpDate] = useState(() => getDefaultDateForMonth(selectedMonth, todayISO));
  const [expNote, setExpNote] = useState('');
  const [expFormError, setExpFormError] = useState('');
  const [isSavingExpense, setIsSavingExpense] = useState(false);

  // Inline Delete Confirmation + Undo Toast
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<ExpenseUndoSnapshot | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const pushUndoToast = (snap: ExpenseUndoSnapshot) => {
    setUndoToast(snap);
    if (undoTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(undoTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      undoTimerRef.current = window.setTimeout(() => {
        setUndoToast(null);
        undoTimerRef.current = null;
      }, 6500);
    }
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const handleOpenAddExpenseModal = () => {
    setEditingExpense(null);
    setExpAmountText('');
    setExpCategory(selectedCategoryFilter || 'food');
    setExpDate(getDefaultDateForMonth(selectedMonth, todayISO));
    setExpNote('');
    setExpFormError('');
    setIsExpenseModalOpen(true);
  };

  const handleOpenEditExpenseModal = (rec: ExpenseRecord) => {
    setEditingExpense(rec);
    setExpAmountText(
      lang === 'bn' ? toBengaliDigits(String(rec.amount)) : String(rec.amount)
    );
    setExpCategory(rec.category);
    setExpDate(rec.date || getDefaultDateForMonth(selectedMonth, todayISO));
    setExpNote(cleanExpenseDescriptionForDisplay(rec.description, rec.category, lang));
    setExpFormError('');
    setIsExpenseModalOpen(true);
  };

  const handleSaveExpenseForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpFormError('');
    const parsedAmount = normalizePositiveMoney(expAmountText);
    if (parsedAmount <= 0 || parsedAmount > 5000000) {
      setExpFormError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ১ টাকা বা তার বেশি সঠিক পরিমাণ লিখুন।'
          : 'Please enter a valid expense amount greater than 0.'
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expDate)) {
      setExpFormError(
        lang === 'bn' ? 'সঠিক তারিখ নির্বাচন করুন।' : 'Please select a valid date.'
      );
      return;
    }
    const joiningCheck = validateNotBeforeJoiningDate(expDate, profile.joiningDate, lang);
    if (!joiningCheck.valid) {
      setExpFormError(
        joiningCheck.error ||
          (lang === 'bn'
            ? 'যোগদানের তারিখের আগের তারিখ নির্বাচন করা যাবে না।'
            : 'Cannot select a date before joining date.')
      );
      return;
    }

    const payload: Omit<ExpenseRecord, 'id' | 'userId'> = {
      date: expDate,
      month: expDate.slice(0, 7),
      category: expCategory,
      amount: parsedAmount,
      description: preserveXonaSourceMarkerOnEdit(
        expNote,
        isRecordAddedByXona(editingExpense?.id, editingExpense?.description),
        250
      ),
    };

    const wasEditing = Boolean(editingExpense);
    const prevRec = editingExpense || undefined;
    const targetId =
      editingExpense?.id ||
      `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    setIsSavingExpense(true);
    try {
      await saveExpense(payload, targetId);
      setIsExpenseModalOpen(false);
      if (!isReadOnlyDemo) {
        pushUndoToast({
          id: `undo_${Date.now()}`,
          action: wasEditing ? 'update' : 'create',
          targetId,
          previousRecord: prevRec,
          labelBn: wasEditing ? 'খরচ আপডেট করা হয়েছে' : 'নতুন খরচ যোগ হয়েছে',
          labelEn: wasEditing ? 'Expense updated' : 'Expense added',
        });
      }
    } finally {
      setIsSavingExpense(false);
    }
  };

  const handleConfirmDeleteExpense = async (rec: ExpenseRecord) => {
    setConfirmDeleteExpenseId(null);
    await deleteExpense(rec.id);
    if (!isReadOnlyDemo) {
      pushUndoToast({
        id: `undo_${Date.now()}`,
        action: 'delete',
        targetId: rec.id,
        previousRecord: rec,
        labelBn: 'খরচটি মুছে ফেলা হয়েছে',
        labelEn: 'Expense deleted',
      });
    }
  };

  const handleUndoExpenseAction = async () => {
    if (!undoToast) return;
    const snap = undoToast;
    setUndoToast(null);
    if (undoTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (snap.action === 'create') {
      await deleteExpense(snap.targetId);
    } else if (snap.previousRecord) {
      const { id, userId: _u, ...rest } = snap.previousRecord;
      await saveExpense(rest, id);
    }
  };

  // Savings Goal Jar State
  const [selectedGoalIndex, setSelectedGoalIndex] = useState(0);
  const activeGoal: SavingsGoal | null =
    savings.length > 0 ? savings[Math.min(selectedGoalIndex, savings.length - 1)] : null;

  const [isSavingsModalOpen, setIsSavingsModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [savTitle, setSavTitle] = useState('');
  const [savTargetText, setSavTargetText] = useState('');
  const [savSavedText, setSavSavedText] = useState('');
  const [savDeadline, setSavDeadline] = useState('');
  const [savNotes, setSavNotes] = useState('');
  const [savError, setSavError] = useState('');

  const [isDepositOpen, setIsDepositOpen] = useState(false);
  const [depositAmountText, setDepositAmountText] = useState('');
  const [depositError, setDepositError] = useState('');
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);
  const [showGoalConfetti, setShowGoalConfetti] = useState(false);

  useEffect(() => {
    if (!showGoalConfetti || typeof window === 'undefined') return;
    const t = window.setTimeout(() => setShowGoalConfetti(false), 1800);
    return () => window.clearTimeout(t);
  }, [showGoalConfetti]);

  const openAddGoalModal = () => {
    setEditingGoal(null);
    setSavTitle('');
    setSavTargetText('');
    setSavSavedText('');
    setSavDeadline('');
    setSavNotes('');
    setSavError('');
    setIsSavingsModalOpen(true);
  };

  const openEditGoalModal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setSavTitle(goal.title || '');
    setSavTargetText(
      goal.targetAmount > 0
        ? lang === 'bn'
          ? toBengaliDigits(String(goal.targetAmount))
          : String(goal.targetAmount)
        : ''
    );
    setSavSavedText(
      goal.savedAmount > 0
        ? lang === 'bn'
          ? toBengaliDigits(String(goal.savedAmount))
          : String(goal.savedAmount)
        : ''
    );
    setSavDeadline(goal.deadline || '');
    setSavNotes(goal.notes || '');
    setSavError('');
    setIsSavingsModalOpen(true);
  };

  const handleSaveSavingsModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavError('');
    if (!savTitle.trim()) {
      setSavError(
        lang === 'bn' ? 'সঞ্চয়ের লক্ষ্যের নাম লিখুন।' : 'Please enter a savings goal name.'
      );
      return;
    }
    const targetAmt = normalizePositiveMoney(savTargetText);
    if (targetAmt <= 0 || targetAmt > 50000000) {
      setSavError(
        lang === 'bn' ? 'লক্ষ্যের সঠিক পরিমাণ লিখুন।' : 'Enter a valid target amount.'
      );
      return;
    }
    const savedAmt = savSavedText.trim() ? normalizePositiveMoney(savSavedText) : 0;
    const prevSaved = editingGoal ? editingGoal.savedAmount : 0;

    await saveSavingsGoal(
      {
        title: savTitle.trim().slice(0, 120),
        targetAmount: targetAmt,
        savedAmount: savedAmt,
        monthlyBudget: editingGoal?.monthlyBudget ?? 0,
        deadline: savDeadline.trim().slice(0, 20),
        notes: savNotes.trim().slice(0, 250),
        storageLocation: editingGoal?.storageLocation,
        commissionType: editingGoal?.commissionType,
        commissionAmount: editingGoal?.commissionAmount,
        frequency: editingGoal?.frequency,
        lastDepositDate: editingGoal?.lastDepositDate,
        nextDueDate: editingGoal?.nextDueDate,
      },
      editingGoal?.id
    );

    if (!isReadOnlyDemo && targetAmt > 0 && prevSaved < targetAmt && savedAmt >= targetAmt) {
      setShowGoalConfetti(true);
    }
    setIsSavingsModalOpen(false);
  };

  const handleDepositToActiveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGoal) return;
    setDepositError('');
    const depAmt = normalizePositiveMoney(depositAmountText);
    if (depAmt <= 0 || depAmt > 5000000) {
      setDepositError(
        lang === 'bn' ? 'সঠিক জমার পরিমাণ লিখুন।' : 'Enter a valid deposit amount.'
      );
      return;
    }
    const newSaved = roundCurrency((Number(activeGoal.savedAmount) || 0) + depAmt);
    await saveSavingsGoal(
      {
        title: activeGoal.title,
        targetAmount: activeGoal.targetAmount,
        savedAmount: newSaved,
        monthlyBudget: activeGoal.monthlyBudget ?? 0,
        deadline: activeGoal.deadline || '',
        notes: activeGoal.notes || '',
        storageLocation: activeGoal.storageLocation,
        commissionType: activeGoal.commissionType,
        commissionAmount: activeGoal.commissionAmount,
        frequency: activeGoal.frequency,
        lastDepositDate: todayISO,
        nextDueDate: activeGoal.nextDueDate,
      },
      activeGoal.id
    );
    if (
      !isReadOnlyDemo &&
      activeGoal.targetAmount > 0 &&
      activeGoal.savedAmount < activeGoal.targetAmount &&
      newSaved >= activeGoal.targetAmount
    ) {
      setShowGoalConfetti(true);
    }
    setDepositAmountText('');
    setIsDepositOpen(false);
  };

  // Collapsible Bazar Checklist (checking NEVER creates expenses automatically)
  const bazarStorageKey = getBazarStorageKey(uidKey);
  const bazarCloudDoc = useMemo(
    () =>
      documents.find(
        (d) => d.fileType === 'application/json' && d.fileName === BAZAR_SYNC_DOC_FILENAME
      ),
    [documents]
  );

  const [bazarItems, setBazarItems] = useState<BazarChecklistItem[]>(() => {
    if (typeof window === 'undefined') return [];
    return parseBazarJsonSafe(localStorage.getItem(bazarStorageKey));
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const localItems = parseBazarJsonSafe(localStorage.getItem(bazarStorageKey));
    if (bazarCloudDoc?.fileData) {
      const cloudItems = parseBazarJsonSafe(bazarCloudDoc.fileData);
      if (cloudItems.length > 0 || localItems.length === 0) {
        setBazarItems(cloudItems);
        try {
          localStorage.setItem(bazarStorageKey, JSON.stringify(cloudItems));
        } catch {
          // ignore
        }
        return;
      }
    }
    setBazarItems(localItems);
  }, [bazarStorageKey, bazarCloudDoc?.id, bazarCloudDoc?.fileData]);

  const persistBazarItems = async (nextItems: BazarChecklistItem[]) => {
    setBazarItems(nextItems);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(bazarStorageKey, JSON.stringify(nextItems));
      } catch {
        // ignore
      }
    }
    if (user && !isDemoMode && !isReadOnlyDemo) {
      const jsonStr = JSON.stringify(nextItems);
      if (jsonStr.length <= 500000) {
        const oldDocs = documents.filter(
          (d) => d.fileType === 'application/json' && d.fileName === BAZAR_SYNC_DOC_FILENAME
        );
        await saveVaultDocument({
          title: 'Bazar Checklist Sync',
          category: 'other',
          fileName: BAZAR_SYNC_DOC_FILENAME,
          fileType: 'application/json',
          fileSize: jsonStr.length,
          fileData: jsonStr,
          issueDate: todayISO,
          notes: 'Internal Bazar Checklist Sync',
        });
        for (const oldDoc of oldDocs) {
          await deleteVaultDocument(oldDoc.id);
        }
      }
    }
  };

  const [isBazarExpanded, setIsBazarExpanded] = useState(false);
  const [bazarItemName, setBazarItemName] = useState('');
  const [bazarEstAmountText, setBazarEstAmountText] = useState('');
  const [isConvertBazarOpen, setIsConvertBazarOpen] = useState(false);
  const [convertAmountText, setConvertAmountText] = useState('');
  const [convertDate, setConvertDate] = useState(() => getDefaultDateForMonth(selectedMonth, todayISO));
  const [convertNote, setConvertNote] = useState('');
  const [convertError, setConvertError] = useState('');

  const checkedBazarItems = useMemo(
    () => bazarItems.filter((item) => item.checked),
    [bazarItems]
  );

  const handleAddBazarItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = bazarItemName.trim();
    if (!cleanName) return;
    const est = bazarEstAmountText.trim() ? normalizePositiveMoney(bazarEstAmountText) : 0;
    const newItem: BazarChecklistItem = {
      id: `baz_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 100),
      estimatedAmount: est,
      checked: false,
      updatedAt: todayISO,
    };
    setBazarItemName('');
    setBazarEstAmountText('');
    await persistBazarItems([newItem, ...bazarItems]);
  };

  const handleToggleBazarCheck = async (id: string) => {
    const next = bazarItems.map((item) =>
      item.id === id ? { ...item, checked: !item.checked, updatedAt: todayISO } : item
    );
    await persistBazarItems(next);
  };

  const handleDeleteBazarItem = async (id: string) => {
    await persistBazarItems(bazarItems.filter((item) => item.id !== id));
  };

  const openConvertBazarModal = () => {
    const estSum = roundCurrency(
      checkedBazarItems.reduce((sum, i) => sum + Math.max(0, Number(i.estimatedAmount) || 0), 0)
    );
    setConvertAmountText(
      estSum > 0 ? (lang === 'bn' ? toBengaliDigits(String(estSum)) : String(estSum)) : ''
    );
    setConvertDate(getDefaultDateForMonth(selectedMonth, todayISO));
    setConvertNote(
      checkedBazarItems
        .map((i) => i.name)
        .slice(0, 4)
        .join(', ')
    );
    setConvertError('');
    setIsConvertBazarOpen(true);
  };

  const handleConfirmConvertBazarToExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setConvertError('');
    const finalAmt = normalizePositiveMoney(convertAmountText);
    if (finalAmt <= 0 || finalAmt > 5000000) {
      setConvertError(
        lang === 'bn'
          ? 'খরচে যোগ করতে সঠিক মোট টাকা লিখুন।'
          : 'Enter a valid total amount to add as an expense.'
      );
      return;
    }
    const joiningCheck = validateNotBeforeJoiningDate(convertDate, profile.joiningDate, lang);
    if (!joiningCheck.valid) {
      setConvertError(
        joiningCheck.error ||
          (lang === 'bn'
            ? 'যোগদানের তারিখের আগের তারিখ নির্বাচন করা যাবে না।'
            : 'Cannot select a date before joining date.')
      );
      return;
    }
    const input = buildBazarExpenseInputFromCheckedItems({
      items: bazarItems,
      date: convertDate,
      overrideAmount: finalAmt,
      note: convertNote,
    });
    if (!input) return;

    const createdId = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    await saveExpense(
      {
        date: input.date,
        month: input.month,
        category: 'food',
        amount: input.amount,
        description: input.description,
      },
      createdId
    );
    const remainingBazar = bazarItems.filter((item) => !item.checked);
    await persistBazarItems(remainingBazar);
    setIsConvertBazarOpen(false);

    if (!isReadOnlyDemo) {
      pushUndoToast({
        id: `undo_${Date.now()}`,
        action: 'create',
        targetId: createdId,
        labelBn: 'বাজারের খরচ যোগ হয়েছে',
        labelEn: 'Bazar items added to expenses',
      });
    }
  };

  // Isolated Advance Tracker (NEVER modifies Salary tab figures automatically)
  const advancesStorageKey = getAdvancesStorageKey(uidKey);
  const advancesCloudDoc = useMemo(
    () =>
      documents.find(
        (d) => d.fileType === 'application/json' && d.fileName === ADVANCES_SYNC_DOC_FILENAME
      ),
    [documents]
  );

  const [advances, setAdvances] = useState<SalaryAdvanceEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    return parseAdvancesJsonSafe(localStorage.getItem(advancesStorageKey));
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const localAdv = parseAdvancesJsonSafe(localStorage.getItem(advancesStorageKey));
    if (advancesCloudDoc?.fileData) {
      const cloudAdv = parseAdvancesJsonSafe(advancesCloudDoc.fileData);
      if (cloudAdv.length > 0 || localAdv.length === 0) {
        setAdvances(cloudAdv);
        try {
          localStorage.setItem(advancesStorageKey, JSON.stringify(cloudAdv));
        } catch {
          // ignore
        }
        return;
      }
    }
    setAdvances(localAdv);
  }, [advancesStorageKey, advancesCloudDoc?.id, advancesCloudDoc?.fileData]);

  const persistAdvances = async (nextList: SalaryAdvanceEntry[]) => {
    setAdvances(nextList);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(advancesStorageKey, JSON.stringify(nextList));
      } catch {
        // ignore
      }
    }
    if (user && !isDemoMode && !isReadOnlyDemo) {
      const jsonStr = JSON.stringify(nextList);
      if (jsonStr.length <= 500000) {
        const oldDocs = documents.filter(
          (d) => d.fileType === 'application/json' && d.fileName === ADVANCES_SYNC_DOC_FILENAME
        );
        await saveVaultDocument({
          title: 'Advance Tracker Sync',
          category: 'other',
          fileName: ADVANCES_SYNC_DOC_FILENAME,
          fileType: 'application/json',
          fileSize: jsonStr.length,
          fileData: jsonStr,
          issueDate: todayISO,
          notes: 'Internal Advance Tracker Sync',
        });
        for (const oldDoc of oldDocs) {
          await deleteVaultDocument(oldDoc.id);
        }
      }
    }
  };

  const advanceSummary = useMemo(() => summarizeAdvances(advances), [advances]);
  const [isAdvanceFormOpen, setIsAdvanceFormOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [advDate, setAdvDate] = useState(() => getDefaultDateForMonth(selectedMonth, todayISO));
  const [advAmountText, setAdvAmountText] = useState('');
  const [advNote, setAdvNote] = useState('');
  const [advError, setAdvError] = useState('');
  const [confirmDeleteAdvId, setConfirmDeleteAdvId] = useState<string | null>(null);

  const openAddAdvanceForm = () => {
    setEditingAdvanceId(null);
    setAdvDate(getDefaultDateForMonth(selectedMonth, todayISO));
    setAdvAmountText('');
    setAdvNote('');
    setAdvError('');
    setIsAdvanceFormOpen(true);
  };

  const openEditAdvanceForm = (entry: SalaryAdvanceEntry) => {
    setEditingAdvanceId(entry.id);
    setAdvDate(entry.date);
    setAdvAmountText(lang === 'bn' ? toBengaliDigits(String(entry.amount)) : String(entry.amount));
    setAdvNote(entry.note || '');
    setAdvError('');
    setIsAdvanceFormOpen(true);
  };

  const handleSaveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvError('');
    const amt = normalizePositiveMoney(advAmountText);
    if (amt <= 0 || amt > 5000000) {
      setAdvError(
        lang === 'bn' ? 'অগ্রিম টাকার সঠিক পরিমাণ লিখুন।' : 'Enter a valid advance amount.'
      );
      return;
    }
    const existing = editingAdvanceId ? advances.find((a) => a.id === editingAdvanceId) : null;
    const updatedItem: SalaryAdvanceEntry = {
      id: existing?.id || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: advDate,
      amount: amt,
      note: advNote.trim().slice(0, 200),
      adjusted: existing?.adjusted || false,
      adjustedDate: existing?.adjustedDate,
      updatedAt: todayISO,
    };
    const nextList = existing
      ? advances.map((a) => (a.id === existing.id ? updatedItem : a))
      : [updatedItem, ...advances];
    await persistAdvances(nextList);
    setIsAdvanceFormOpen(false);
  };

  const handleToggleAdvanceAdjusted = async (id: string) => {
    const nextList = advances.map((a) =>
      a.id === id
        ? {
            ...a,
            adjusted: !a.adjusted,
            adjustedDate: !a.adjusted ? todayISO : undefined,
            updatedAt: todayISO,
          }
        : a
    );
    await persistAdvances(nextList);
  };

  const handleDeleteAdvance = async (id: string) => {
    setConfirmDeleteAdvId(null);
    await persistAdvances(advances.filter((a) => a.id !== id));
  };

  // Loading Skeleton (while Firestore initial fetch completes)
  if (!cloudDataLoaded && !isDemoMode && user) {
    return (
      <div data-testid="expenses-loading-skeleton" className="space-y-4">
        <div className="h-12 rounded-[20px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
        <div className="h-44 rounded-[24px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
        <div className="h-14 rounded-[24px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
        <div className="h-52 rounded-[24px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
      </div>
    );
  }

  // Donut Geometry
  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;

  // Savings Jar Geometry
  const activeGoalTarget = activeGoal ? Math.max(0, Number(activeGoal.targetAmount) || 0) : 0;
  const activeGoalSaved = activeGoal ? Math.max(0, Number(activeGoal.savedAmount) || 0) : 0;
  const activeGoalPct =
    activeGoalTarget > 0 ? Math.min(100, Math.round((activeGoalSaved / activeGoalTarget) * 100)) : 0;
  const activeGoalRemaining = Math.max(0, roundCurrency(activeGoalTarget - activeGoalSaved));

  return (
    <div data-testid="expenses-view-root" className="space-y-[14px]">
      {/* Sub-tab Switch: [খরচ][ধার-দেনা] */}
      <div
        role="tablist"
        aria-label={lang === 'bn' ? 'হিসাব বিভাগ' : 'Accounts Sections'}
        className="p-1.5 rounded-[20px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] grid grid-cols-2 gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'expenses'}
          data-testid="expenses-subtab-expenses"
          onClick={() => handleSwitchSubTab('expenses')}
          className={`min-h-[44px] rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
            subTab === 'expenses'
              ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-[#D1FAE5]/40 dark:hover:bg-slate-800'
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'খরচ' : 'Expenses'}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'loans'}
          data-testid="expenses-subtab-loans"
          onClick={() => handleSwitchSubTab('loans')}
          className={`min-h-[44px] rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
            subTab === 'loans'
              ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-[#D1FAE5]/40 dark:hover:bg-slate-800'
          }`}
        >
          <HandCoins className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'ধার-দেনা' : 'Loans'}</span>
        </button>
      </div>

      {subTab === 'loans' ? (
        <div data-testid="expenses-loans-subtab-panel" className="wow-fade-rise">
          <PersonalLoanView highlightTarget={highlightTarget} />
        </div>
      ) : (
        <div className="ss-split-main">
          {/* LEFT MAIN COLUMN */}
          <div className="space-y-[14px] min-w-0">
            {/* 1. HERO SUMMARY CARD */}
            <section
              data-testid="expenses-hero-card"
              className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#064E3B] to-[#059669] p-[18px] sm:p-6 text-white shadow-[0_14px_34px_-12px_rgba(6,78,59,0.45)] border border-emerald-700/40 wow-fade-rise"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -right-10 w-44 h-44 rounded-full bg-emerald-300/20 blur-2xl"
              />

              <div className="relative space-y-4">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-100 whitespace-nowrap truncate min-w-0">
                    <Calendar className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{formatMonthLabel(selectedMonth, lang)}</span>
                  </span>

                  {heroSummary.hasBudget ? (
                    <span
                      data-testid="hero-budget-status-chip"
                      className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                        heroSummary.isOverBudget
                          ? 'bg-[#DC2626] text-white'
                          : heroSummary.usagePercent >= 80
                          ? 'bg-[#F59E0B] text-slate-950'
                          : 'bg-white/15 text-white'
                      }`}
                    >
                      {heroSummary.isOverBudget
                        ? lang === 'bn'
                          ? 'বাজেট ছাড়িয়েছে'
                          : 'Over Budget'
                        : heroSummary.usagePercent >= 80
                        ? lang === 'bn'
                          ? `${formatNumber(heroSummary.usagePercent, lang)}% ব্যবহৃত`
                          : `${heroSummary.usagePercent}% Used`
                        : lang === 'bn'
                        ? 'বাজেটের ভেতরে'
                        : 'On Budget'}
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white/15 text-emerald-50 whitespace-nowrap shrink-0">
                      {lang === 'bn' ? 'বাজেট সেট নেই' : 'No Budget Set'}
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs font-bold text-emerald-100/90">
                    {lang === 'bn' ? 'এই মাসে খরচ' : 'Spent This Month'}
                  </p>
                  <p
                    data-testid="hero-total-spent"
                    className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums mt-0.5"
                  >
                    {formatMoneySafe(animatedSpent, lang)}
                  </p>
                </div>

                {/* Single Canonical Budget Row */}
                <div className="pt-3 border-t border-white/15 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap text-xs sm:text-sm font-bold tabular-nums min-w-0">
                      <span data-testid="hero-budget-amount" className="whitespace-nowrap">
                        {heroSummary.hasBudget
                          ? lang === 'bn'
                            ? `বাজেট ${formatMoneySafe(heroSummary.budget, lang)}`
                            : `Budget ${formatMoneySafe(heroSummary.budget, lang)}`
                          : lang === 'bn'
                          ? 'বাজেট সেট করা হয়নি'
                          : 'Budget not set'}
                      </span>

                      {heroSummary.hasBudget && (
                        <>
                          <span className="text-emerald-200/70">·</span>
                          {heroSummary.isOverBudget ? (
                            <span
                              data-testid="hero-over-budget-amount"
                              className="inline-flex items-center gap-1 text-amber-200 font-extrabold whitespace-nowrap"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {lang === 'bn'
                                  ? `বেশি খরচ ${formatMoneySafe(heroSummary.overBudgetBy, lang)}`
                                  : `Over by ${formatMoneySafe(heroSummary.overBudgetBy, lang)}`}
                              </span>
                            </span>
                          ) : (
                            <span data-testid="hero-remaining-amount" className="text-emerald-100 whitespace-nowrap">
                              {lang === 'bn'
                                ? `বাকি ${formatMoneySafe(heroSummary.remaining, lang)}`
                                : `Remaining ${formatMoneySafe(heroSummary.remaining, lang)}`}
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="edit-budget-trigger-btn"
                      onClick={openBudgetEditor}
                      className="min-h-[40px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>
                        {heroSummary.hasBudget
                          ? lang === 'bn'
                            ? 'বদলান'
                            : 'Edit Budget'
                          : lang === 'bn'
                          ? 'বাজেট ঠিক করুন'
                          : 'Set Budget'}
                      </span>
                    </button>
                  </div>

                  {heroSummary.hasBudget && (
                    <div className="w-full h-2.5 rounded-full bg-black/20 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          heroSummary.isOverBudget
                            ? 'bg-[#DC2626]'
                            : heroSummary.usagePercent >= 80
                            ? 'bg-[#F59E0B]'
                            : 'bg-emerald-300'
                        }`}
                        style={{ width: `${Math.min(100, heroSummary.usagePercent)}%` }}
                      />
                    </div>
                  )}

                  {/* Collapsed Inline Budget Editor */}
                  {isBudgetEditorOpen && (
                    <form
                      onSubmit={handleSaveBudget}
                      data-testid="budget-editor-form"
                      className="mt-2 p-3.5 rounded-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-[#D1FAE5] dark:border-slate-700 space-y-3 shadow-lg"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="canonical-budget-input"
                          className="text-xs font-extrabold text-slate-800 dark:text-slate-100"
                        >
                          {lang === 'bn'
                            ? 'মাসিক খরচের বাজেট লিখুন (৳)'
                            : 'Monthly Expense Budget (৳)'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsBudgetEditorOpen(false)}
                          aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                          className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4 text-slate-500" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[8000, 9000, 10000, 12000, 15000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setBudgetInputText(
                                lang === 'bn' ? toBengaliDigits(String(preset)) : String(preset)
                              )
                            }
                            className="min-h-[44px] px-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-bold text-[#064E3B] dark:text-emerald-300 hover:bg-[#D1FAE5]/50 cursor-pointer tabular-nums"
                          >
                            {formatMoneySafe(preset, lang)}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          id="canonical-budget-input"
                          data-testid="canonical-budget-input"
                          type="text"
                          inputMode="decimal"
                          value={budgetInputText}
                          onChange={(e) => setBudgetInputText(e.target.value)}
                          placeholder={lang === 'bn' ? 'যেমন: ১০,০০০' : 'e.g. 10000'}
                          className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold tabular-nums"
                        />
                        <button
                          type="submit"
                          data-testid="save-canonical-budget-btn"
                          className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs font-extrabold active:scale-[0.98] cursor-pointer"
                        >
                          {lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
                        </button>
                      </div>

                      {budgetError && (
                        <p className="text-xs font-bold text-[#DC2626]">{budgetError}</p>
                      )}
                    </form>
                  )}
                </div>
              </div>
            </section>

            {/* 2. PRIMARY CTA: "+ খরচ যোগ করুন" */}
            <button
              type="button"
              data-testid="open-add-expense-btn"
              onClick={handleOpenAddExpenseModal}
              className="w-full min-h-[52px] rounded-[24px] bg-gradient-to-r from-[#064E3B] to-[#059669] hover:opacity-95 text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_24px_-8px_rgba(5,150,105,0.5)] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5 shrink-0" />
              <span>{lang === 'bn' ? 'খরচ যোগ করুন' : 'Add Expense'}</span>
            </button>

            {/* 3. COLLAPSIBLE CATEGORY BREAKDOWN + ANIMATED DONUT */}
            <section
              data-testid="category-breakdown-card"
              className="rounded-[24px] bg-white dark:bg-slate-900 p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 wow-fade-rise"
            >
              <button
                type="button"
                data-testid="toggle-category-breakdown-btn"
                aria-expanded={isBreakdownExpanded}
                onClick={() => setIsBreakdownExpanded((v) => !v)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <PieChartIcon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {lang === 'bn' ? 'খাতওয়ারি খরচ' : 'Spending by Category'}
                    </h2>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {categoryBreakdown.length > 0
                        ? `${lang === 'bn' ? 'মোট' : 'Total'} ${formatMoneySafe(heroSummary.totalSpent, lang)}`
                        : lang === 'bn'
                        ? 'এই মাসে এখনো খরচ নেই'
                        : 'No expenses this month'}
                    </p>
                  </div>
                </div>

                <span className="w-8 h-8 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                  {isBreakdownExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {isBreakdownExpanded && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  {categoryBreakdown.length === 0 ? (
                    <div
                      data-testid="empty-breakdown-state"
                      className="py-6 text-center space-y-2"
                    >
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                        {lang === 'bn'
                          ? 'এই মাসে এখনো কোনো খরচ লেখা হয়নি'
                          : 'No expenses recorded for this month yet'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'bn'
                          ? 'উপরের “খরচ যোগ করুন” বাটনে চাপ দিয়ে প্রথম হিসাব লিখুন।'
                          : 'Tap "Add Expense" above to log your first entry.'}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
                      {/* Animated SVG Donut */}
                      <div className="relative w-36 h-36 mx-auto sm:mx-0 shrink-0 flex items-center justify-center">
                        <svg
                          viewBox="0 0 140 140"
                          className="w-full h-full -rotate-90"
                          aria-label={
                            lang === 'bn' ? 'খাতওয়ারি খরচের ডোনাট চার্ট' : 'Expense Donut Chart'
                          }
                        >
                          <circle
                            cx="70"
                            cy="70"
                            r={donutRadius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="18"
                            className="text-slate-100 dark:text-slate-800"
                          />
                          {categoryBreakdown.map((slice) => {
                            const segmentLen =
                              (slice.percent / 100) * donutCircumference;
                            const strokeDashoffset = -runningOffset;
                            runningOffset += segmentLen;
                            const isSelected =
                              selectedCategoryFilter === slice.category;
                            const isDimmed =
                              selectedCategoryFilter !== null && !isSelected;

                            return (
                              <circle
                                key={slice.category}
                                cx="70"
                                cy="70"
                                r={donutRadius}
                                fill="none"
                                stroke={slice.color}
                                strokeWidth={isSelected ? 22 : 18}
                                strokeDasharray={`${segmentLen} ${donutCircumference}`}
                                strokeDashoffset={strokeDashoffset}
                                opacity={isDimmed ? 0.3 : 1}
                                onClick={() =>
                                  setSelectedCategoryFilter((prev) =>
                                    prev === slice.category ? null : slice.category
                                  )
                                }
                                style={
                                  {
                                    '--wow-circ': String(donutCircumference),
                                    '--wow-offset': String(strokeDashoffset),
                                  } as React.CSSProperties
                                }
                                className="wow-donut-segment cursor-pointer transition-opacity"
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {lang === 'bn' ? 'মোট' : 'Total'}
                          </span>
                          <span className="text-xs font-black text-slate-900 dark:text-white tabular-nums truncate max-w-full">
                            {formatMoneySafe(heroSummary.totalSpent, lang)}
                          </span>
                        </div>
                      </div>

                      {/* Interactive Tap-to-Filter Legend */}
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          {lang === 'bn'
                            ? 'যেকোনো খাতে ট্যাপ করলে নিচের তালিকা ফিল্টার হবে'
                            : 'Tap any category to filter entries below'}
                        </p>
                        {categoryBreakdown.map((slice) => {
                          const isSelected = selectedCategoryFilter === slice.category;
                          return (
                            <button
                              key={slice.category}
                              type="button"
                              data-testid={`breakdown-filter-${slice.category}`}
                              onClick={() =>
                                setSelectedCategoryFilter((prev) =>
                                  prev === slice.category ? null : slice.category
                                )
                              }
                              className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer active:scale-[0.98] ${
                                isSelected
                                  ? 'bg-[#D1FAE5]/70 dark:bg-emerald-950/70 ring-1 ring-[#059669]'
                                  : 'bg-[#FFFBF2] dark:bg-slate-800/60 hover:bg-[#D1FAE5]/35 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: slice.color }}
                                />
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {lang === 'bn' ? slice.nameBn : slice.nameEn}
                                </span>
                              </span>
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                                {formatMoneySafe(slice.amount, lang)} ·{' '}
                                {formatNumber(slice.percent, lang)}%
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 4. MONTH-END FORECAST (ONLY when >= 5 distinct days in active month) */}
            {monthEndForecast.hasEnoughData && monthEndForecast.projectedTotal !== null && (
              <div
                data-testid="month-end-forecast-line"
                className="rounded-[20px] bg-white dark:bg-slate-900 px-[18px] py-3 border border-[#D1FAE5] dark:border-slate-800 shadow-2xs flex items-center justify-between gap-2 text-xs wow-fade-rise"
              >
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'bn'
                    ? `মাস শেষে আনুমানিক খরচ (${formatNumber(monthEndForecast.distinctDays, lang)} দিনের হিসাবে)`
                    : `Estimated month-end spend (${monthEndForecast.distinctDays} days pace)`}
                </span>
                <span className="font-black text-[#064E3B] dark:text-emerald-300 tabular-nums shrink-0">
                  {lang === 'bn' ? 'আনুমানিক ' : 'Est. '}
                  {formatMoneySafe(monthEndForecast.projectedTotal, lang)}
                </span>
              </div>
            )}

            {/* 5. EXPENSE ENTRY LIST */}
            <section
              data-testid="expense-entry-list-card"
              className="rounded-[24px] bg-white dark:bg-slate-900 p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 wow-fade-rise"
            >
              <div className="flex items-center justify-between gap-2 min-w-0 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white truncate whitespace-nowrap">
                    {lang === 'bn' ? 'খরচের তালিকা' : 'Expense Entries'}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[11px] font-bold text-[#064E3B] dark:text-emerald-300 tabular-nums shrink-0">
                    {formatNumber(filteredExpenses.length, lang)}
                  </span>
                </div>

                {selectedCategoryFilter && (
                  <button
                    type="button"
                    data-testid="clear-category-filter-btn"
                    onClick={() => setSelectedCategoryFilter(null)}
                    className="min-h-[38px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span className="truncate max-w-[120px]">
                      {getExpenseCategoryLabelLocal(selectedCategoryFilter, lang)}
                    </span>
                    <X className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>

              {filteredExpenses.length === 0 ? (
                <p className="py-6 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {selectedCategoryFilter
                    ? lang === 'bn'
                      ? 'এই খাতে কোনো খরচ পাওয়া যায়নি।'
                      : 'No expenses found in this category.'
                    : lang === 'bn'
                    ? 'এই মাসে এখনো কোনো খরচ যুক্ত করা হয়নি।'
                    : 'No expense entries for this month.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredExpenses.map((exp) => {
                    const meta = EXPENSE_CATEGORIES_META.find((m) => m.id === exp.category);
                    const isConfirmingDelete = confirmDeleteExpenseId === exp.id;
                    const displayDesc = cleanExpenseDescriptionForDisplay(
                      exp.description,
                      exp.category,
                      lang
                    );

                    const isAddedByXona = isRecordAddedByXona(exp.id, exp.description);
                    const isHighlighted = highlightedExpenseId === exp.id;

                    return (
                      <div
                        key={exp.id}
                        data-testid={`expense-row-${exp.id}`}
                        className={`py-3 first:pt-1 last:pb-1 space-y-2 transition-all ${
                          isHighlighted
                            ? 'rounded-2xl px-2.5 bg-emerald-50/90 dark:bg-emerald-950/45 ring-2 ring-[#059669]'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span
                              className="w-3 h-3 rounded-full mt-1.5 shrink-0"
                              style={{ backgroundColor: meta?.color || '#475569' }}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-[#064E3B] dark:text-emerald-300">
                                  {getExpenseCategoryLabelLocal(exp.category, lang)}
                                </span>
                                {isAddedByXona && (
                                  <span
                                    data-testid="xona-entry-badge"
                                    className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                                  >
                                    {lang === 'bn' ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                                  </span>
                                )}
                                <Lock
                                  className="w-3 h-3 text-slate-400 shrink-0"
                                  aria-label={lang === 'bn' ? 'সংরক্ষিত' : 'Saved'}
                                />
                              </div>
                              <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                                {displayDesc}
                              </p>
                              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                                {formatDateWithWeekday(exp.date, lang)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums">
                              {formatMoneySafe(exp.amount, lang)}
                            </span>

                            {!isConfirmingDelete && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  data-testid={`edit-expense-btn-${exp.id}`}
                                  onClick={() => handleOpenEditExpenseModal(exp)}
                                  aria-label={lang === 'bn' ? 'সম্পাদনা করুন' : 'Edit'}
                                  className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`delete-expense-btn-${exp.id}`}
                                  onClick={() => setConfirmDeleteExpenseId(exp.id)}
                                  aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                                  className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/60 text-slate-500 hover:text-[#DC2626] flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {isConfirmingDelete && (
                          <div
                            data-testid={`delete-expense-confirm-${exp.id}`}
                            className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2 flex-wrap"
                          >
                            <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                              {lang === 'bn'
                                ? 'এই খরচটি মুছে ফেলবেন?'
                                : 'Delete this expense?'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteExpenseId(null)}
                                className="min-h-[44px] px-3.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                {lang === 'bn' ? 'না' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                data-testid={`confirm-delete-expense-btn-${exp.id}`}
                                onClick={() => handleConfirmDeleteExpense(exp)}
                                className="min-h-[44px] px-3.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                              >
                                {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Delete'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* RIGHT RAIL COLUMN */}
          <div className="space-y-[14px] min-w-0">
            {/* 6. SAVINGS GOAL JAR */}
            <section
              data-testid="savings-jar-card"
              className="relative overflow-hidden rounded-[24px] bg-white dark:bg-slate-900 p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 wow-fade-rise"
            >
              {/* Celebration Confetti ONLY on Goal Completion */}
              {showGoalConfetti && !reducedMotion && (
                <div
                  aria-hidden="true"
                  data-testid="savings-goal-confetti"
                  className="pointer-events-none absolute inset-x-0 top-0 flex justify-around overflow-hidden h-28 z-10"
                >
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <span
                      key={idx}
                      className="wow-confetti-piece w-2 h-2 rounded-xs"
                      style={
                        {
                          backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                          '--confetti-dx': `${(idx % 2 === 0 ? 1 : -1) * (12 + idx * 4)}px`,
                          animationDelay: `${idx * 45}ms`,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <PiggyBank className="w-4 h-4" />
                  </span>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'সঞ্চয়ের জার' : 'Savings Jar'}
                  </h2>
                </div>

                {activeGoal && (
                  <button
                    type="button"
                    data-testid="add-another-savings-btn"
                    onClick={openAddGoalModal}
                    className="min-h-[44px] px-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-xs font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'নতুন' : 'New'}</span>
                  </button>
                )}
              </div>

              {!activeGoal ? (
                <div data-testid="savings-jar-empty" className="py-4 text-center space-y-3">
                  <div className="w-20 h-24 mx-auto flex items-center justify-center">
                    <svg viewBox="0 0 80 96" className="w-full h-full" aria-hidden="true">
                      <rect x="24" y="6" width="32" height="8" rx="3" fill="#059669" opacity="0.3" />
                      <rect
                        x="14"
                        y="16"
                        width="52"
                        height="72"
                        rx="16"
                        fill="none"
                        stroke="#059669"
                        strokeWidth="3"
                        strokeOpacity="0.35"
                      />
                    </svg>
                  </div>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {lang === 'bn'
                      ? 'এখনো কোনো সঞ্চয়ের লক্ষ্য সেট করা হয়নি।'
                      : 'No savings goal set yet.'}
                  </p>
                  <button
                    type="button"
                    data-testid="set-savings-goal-cta"
                    onClick={openAddGoalModal}
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs font-extrabold inline-flex items-center gap-1.5 active:scale-[0.98] cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'লক্ষ্য ঠিক করুন' : 'Set Savings Goal'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {savings.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                      {savings.map((g, idx) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGoalIndex(idx);
                            setIsDepositOpen(false);
                            setConfirmDeleteGoalId(null);
                          }}
                          className={`min-h-[44px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                            idx === selectedGoalIndex
                              ? 'bg-[#064E3B] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {g.title}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-3.5">
                    {/* Visual SVG Liquid Jar */}
                    <div className="w-20 h-24 shrink-0 relative">
                      <svg
                        viewBox="0 0 80 96"
                        className="w-full h-full"
                        aria-label={`${activeGoal.title} ${activeGoalPct}%`}
                      >
                        <defs>
                          <clipPath id={`jar-clip-${activeGoal.id}`}>
                            <rect x="16" y="18" width="48" height="68" rx="14" />
                          </clipPath>
                          <linearGradient id={`jar-fill-${activeGoal.id}`} x1="0" y1="1" x2="0" y2="0">
                            <stop offset="0%" stopColor="#064E3B" />
                            <stop offset="100%" stopColor="#10B981" />
                          </linearGradient>
                        </defs>
                        <rect x="24" y="6" width="32" height="9" rx="3" fill="#064E3B" />
                        <rect
                          x="16"
                          y="18"
                          width="48"
                          height="68"
                          rx="14"
                          fill="#FFFBF2"
                          className="dark:fill-slate-800"
                        />
                        <g clipPath={`url(#jar-clip-${activeGoal.id})`}>
                          <rect
                            x="16"
                            y={18 + (68 * (100 - activeGoalPct)) / 100}
                            width="48"
                            height={(68 * activeGoalPct) / 100}
                            fill={`url(#jar-fill-${activeGoal.id})`}
                            className="transition-all duration-700"
                          />
                        </g>
                        <rect
                          x="16"
                          y="18"
                          width="48"
                          height="68"
                          rx="14"
                          fill="none"
                          stroke="#059669"
                          strokeWidth="2.5"
                        />
                      </svg>
                      <span
                        data-testid="savings-jar-percent"
                        className="absolute inset-x-0 bottom-4 text-center text-xs font-black text-slate-900 dark:text-white drop-shadow-xs tabular-nums"
                      >
                        {formatNumber(activeGoalPct, lang)}%
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                          {activeGoal.title}
                        </h3>
                        <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <p className="text-xs font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                        {lang === 'bn'
                          ? `জমা ${formatMoneySafe(activeGoalSaved, lang)} / লক্ষ্য ${formatMoneySafe(activeGoalTarget, lang)}`
                          : `Saved ${formatMoneySafe(activeGoalSaved, lang)} / ${formatMoneySafe(activeGoalTarget, lang)}`}
                      </p>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {activeGoalRemaining > 0
                          ? lang === 'bn'
                            ? `আরো দরকার ${formatMoneySafe(activeGoalRemaining, lang)}`
                            : `${formatMoneySafe(activeGoalRemaining, lang)} left`
                          : lang === 'bn'
                          ? 'লক্ষ্য পূরণ হয়েছে!'
                          : 'Goal Completed!'}
                      </p>
                      {activeGoal.deadline && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {lang === 'bn' ? 'তারিখ: ' : 'Target: '}
                          {formatDateWithWeekday(activeGoal.deadline, lang)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Deposit Form or Action Buttons */}
                  {isDepositOpen ? (
                    <form
                      onSubmit={handleDepositToActiveGoal}
                      className="p-3 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          data-testid="savings-deposit-input"
                          value={depositAmountText}
                          onChange={(e) => setDepositAmountText(e.target.value)}
                          placeholder={lang === 'bn' ? 'জমার পরিমাণ (৳)' : 'Deposit amount (৳)'}
                          className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                        />
                        <button
                          type="submit"
                          data-testid="confirm-savings-deposit-btn"
                          className="min-h-[42px] px-3.5 rounded-xl bg-[#059669] text-white text-xs font-extrabold cursor-pointer"
                        >
                          {lang === 'bn' ? 'জমা' : 'Save'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsDepositOpen(false);
                            setDepositError('');
                          }}
                          className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                        </button>
                      </div>
                      {depositError && (
                        <p className="text-xs font-bold text-[#DC2626]">{depositError}</p>
                      )}
                    </form>
                  ) : confirmDeleteGoalId === activeGoal.id ? (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                        {lang === 'bn' ? 'লক্ষ্যটি মুছে ফেলবেন?' : 'Delete goal?'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGoalId(null)}
                          className="min-h-[44px] px-3 rounded-lg bg-white dark:bg-slate-800 text-xs font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'না' : 'No'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmDeleteGoalId(null);
                            await deleteSavingsGoal(activeGoal.id);
                            setSelectedGoalIndex(0);
                          }}
                          className="min-h-[44px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        data-testid="open-savings-deposit-btn"
                        onClick={() => {
                          setDepositAmountText('');
                          setDepositError('');
                          setIsDepositOpen(true);
                        }}
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'টাকা জমা দিন' : 'Add Deposit'}</span>
                      </button>
                      <button
                        type="button"
                        data-testid="edit-savings-goal-btn"
                        onClick={() => openEditGoalModal(activeGoal)}
                        aria-label={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        data-testid="delete-savings-goal-btn"
                        onClick={() => setConfirmDeleteGoalId(activeGoal.id)}
                        aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 7. COLLAPSIBLE BAZAR CHECKLIST */}
            <section
              data-testid="bazar-checklist-card"
              className="rounded-[24px] bg-white dark:bg-slate-900 p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 wow-fade-rise"
            >
              <button
                type="button"
                data-testid="toggle-bazar-list-btn"
                aria-expanded={isBazarExpanded}
                onClick={() => setIsBazarExpanded((v) => !v)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <ShoppingBasket className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {lang === 'bn' ? 'বাজারের তালিকা' : 'Bazar Checklist'}
                    </h2>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {bazarItems.length === 0
                        ? lang === 'bn'
                          ? 'কেনার তালিকা লিখুন'
                          : 'Plan items to buy'
                        : lang === 'bn'
                        ? `${formatNumber(bazarItems.length, lang)}টি আইটেম · টিক করা ${formatNumber(checkedBazarItems.length, lang)}টি`
                        : `${bazarItems.length} items · ${checkedBazarItems.length} ticked`}
                    </p>
                  </div>
                </div>

                <span className="w-8 h-8 rounded-xl bg-slate-50 dark:bg-slate-800 text-slate-500 flex items-center justify-center shrink-0">
                  {isBazarExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {isBazarExpanded && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <form onSubmit={handleAddBazarItem} className="flex items-center gap-2">
                    <input
                      type="text"
                      data-testid="bazar-item-name-input"
                      value={bazarItemName}
                      onChange={(e) => setBazarItemName(e.target.value)}
                      placeholder={lang === 'bn' ? 'যেমন: চাল ৫ কেজি' : 'Item name'}
                      className="flex-1 min-h-[42px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid="bazar-item-est-input"
                      value={bazarEstAmountText}
                      onChange={(e) => setBazarEstAmountText(e.target.value)}
                      placeholder={lang === 'bn' ? 'আনুমানিক ৳' : 'Est. ৳'}
                      className="w-24 min-h-[42px] px-2.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-xs font-semibold tabular-nums"
                    />
                    <button
                      type="submit"
                      data-testid="add-bazar-item-btn"
                      aria-label={lang === 'bn' ? 'যোগ করুন' : 'Add'}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-[#064E3B] text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </form>

                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {lang === 'bn'
                      ? 'টিক দিলে শুধু বাজারের লিস্ট চিহ্নিত হবে — নিচের “খরচে যোগ করুন” চাপলে তবেই খরচে যুক্ত হবে।'
                      : 'Ticking marks items only — tap "Add to Expenses" below to record spend.'}
                  </p>

                  {bazarItems.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {bazarItems.map((item) => (
                        <div
                          key={item.id}
                          data-testid={`bazar-row-${item.id}`}
                          className="py-2 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            data-testid={`bazar-toggle-${item.id}`}
                            onClick={() => handleToggleBazarCheck(item.id)}
                            className="flex items-center gap-2.5 min-h-[44px] flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                item.checked
                                  ? 'bg-[#059669] border-[#059669] text-white'
                                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                              }`}
                            >
                              {item.checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <span
                              className={`text-xs font-bold truncate ${
                                item.checked
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              {item.name}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {item.estimatedAmount > 0 && (
                              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                                {formatMoneySafe(item.estimatedAmount, lang)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteBazarItem(item.id)}
                              aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                              className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {checkedBazarItems.length > 0 && (
                    <button
                      type="button"
                      data-testid="bazar-convert-to-expense-btn"
                      onClick={openConvertBazarModal}
                      className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? `টিক করা (${formatNumber(checkedBazarItems.length, lang)}টি) খরচে যোগ করুন`
                          : `Add ${checkedBazarItems.length} Checked to Expenses`}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* 8. ADVANCE TRACKER (ISOLATED FROM SALARY TAB) */}
            <section
              data-testid="advance-tracker-card"
              className="rounded-[24px] bg-white dark:bg-slate-900 p-[18px] border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 wow-fade-rise"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {lang === 'bn' ? 'অগ্রিম নেওয়া' : 'Advance Taken'}
                    </h2>
                    <p
                      data-testid="advance-remaining-total"
                      className="text-xs font-bold text-[#059669] dark:text-emerald-400 tabular-nums"
                    >
                      {lang === 'bn'
                        ? `সমন্বয় বাকি: ${formatMoneySafe(advanceSummary.remainingToAdjust, lang)}`
                        : `To adjust: ${formatMoneySafe(advanceSummary.remainingToAdjust, lang)}`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="open-add-advance-btn"
                  onClick={openAddAdvanceForm}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অগ্রিম লিখুন' : 'Add'}</span>
                </button>
              </div>

              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'শুধু আপনার মনে রাখার জন্য — বেতন ট্যাবের হিসাব নিজে থেকে বদলায় না।'
                  : 'Personal log only — never alters your Salary tab totals automatically.'}
              </p>

              {isAdvanceFormOpen && (
                <form
                  onSubmit={handleSaveAdvance}
                  data-testid="advance-entry-form"
                  className="p-3 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2.5"
                >
                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      {lang === 'bn' ? 'তারিখ' : 'Date'}
                    </label>
                    <DateInputDMY
                      value={advDate}
                      lang={lang}
                      onChange={setAdvDate}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                    />
                    <p className="text-[11px] font-semibold text-[#064E3B] dark:text-emerald-300">
                      {formatDateWithWeekday(advDate, lang)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid="advance-amount-input"
                      value={advAmountText}
                      onChange={(e) => setAdvAmountText(e.target.value)}
                      placeholder={lang === 'bn' ? 'টাকা (৳)' : 'Amount (৳)'}
                      className="min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold tabular-nums"
                    />
                    <input
                      type="text"
                      data-testid="advance-note-input"
                      value={advNote}
                      onChange={(e) => setAdvNote(e.target.value)}
                      placeholder={lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
                      className="min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                    />
                  </div>

                  {advError && (
                    <p className="text-xs font-bold text-[#DC2626]">{advError}</p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsAdvanceFormOpen(false)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      data-testid="save-advance-btn"
                      className="min-h-[44px] px-4 rounded-xl bg-[#059669] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
                    </button>
                  </div>
                </form>
              )}

              {advances.length === 0 ? (
                <p className="py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'কোনো অগ্রিম নেওয়ার হিসাব লেখা নেই।'
                    : 'No advance entries recorded.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {advances.map((adv) => (
                    <div
                      key={adv.id}
                      data-testid={`advance-row-${adv.id}`}
                      className="py-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {formatMoneySafe(adv.amount, lang)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                adv.adjusted
                                  ? 'bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              {adv.adjusted
                                ? lang === 'bn'
                                  ? 'সমন্বয় হয়েছে'
                                  : 'Adjusted'
                                : lang === 'bn'
                                ? 'সমন্বয় বাকি'
                                : 'Pending'}
                            </span>
                          </div>
                          {adv.note && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                              {adv.note}
                            </p>
                          )}
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {formatDateWithWeekday(adv.date, lang)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleAdvanceAdjusted(adv.id)}
                            className="min-h-[44px] px-3 rounded-xl bg-slate-50 hover:bg-[#D1FAE5]/60 dark:bg-slate-800 text-[11px] font-bold text-[#064E3B] dark:text-emerald-300 cursor-pointer"
                          >
                            {adv.adjusted
                              ? lang === 'bn'
                                ? 'বাকি রাখুন'
                                : 'Undo'
                              : lang === 'bn'
                              ? 'সমন্বয় দিন'
                              : 'Mark Adjusted'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditAdvanceForm(adv)}
                            aria-label={lang === 'bn' ? 'সম্পাদনা' : 'Edit'}
                            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-emerald-600 flex items-center justify-center cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAdvId(adv.id)}
                            aria-label={lang === 'bn' ? 'মুছুন' : 'Delete'}
                            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-400 hover:text-[#DC2626] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {confirmDeleteAdvId === adv.id && (
                        <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-rose-800 dark:text-rose-200">
                            {lang === 'bn' ? 'মুছে ফেলবেন?' : 'Delete entry?'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAdvId(null)}
                              className="min-h-[44px] px-3 rounded-lg bg-white dark:bg-slate-800 text-xs font-bold cursor-pointer"
                            >
                              {lang === 'bn' ? 'না' : 'No'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAdvance(adv.id)}
                              className="min-h-[44px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                            >
                              {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ADD / EDIT EXPENSE BOTTOM SHEET / MODAL */}
      {isExpenseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="expense-modal-dialog"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setIsExpenseModalOpen(false)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveExpenseForm}
            className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingExpense
                  ? lang === 'bn'
                    ? 'খরচ সম্পাদনা করুন'
                    : 'Edit Expense'
                  : lang === 'bn'
                  ? 'নতুন খরচ যোগ করুন'
                  : 'Add New Expense'}
              </h3>
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div>
              <label
                htmlFor="expense-amount-input"
                className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1"
              >
                {lang === 'bn' ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              <input
                id="expense-amount-input"
                data-testid="expense-amount-input"
                type="text"
                inputMode="decimal"
                autoFocus
                value={expAmountText}
                onChange={(e) => setExpAmountText(e.target.value)}
                placeholder={lang === 'bn' ? 'যেমন: ৫০০' : 'e.g. 500'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-lg font-black text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div>
              <span className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                {lang === 'bn' ? 'খরচের খাত' : 'Category'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {EXPENSE_CATEGORIES_META.map((cat) => {
                  const active = expCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-testid={`expense-cat-chip-${cat.id}`}
                      onClick={() => setExpCategory(cat.id)}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white shadow-xs'
                          : 'bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: active ? '#A7F3D0' : cat.color }}
                      />
                      <span>{lang === 'bn' ? cat.nameBn : cat.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'তারিখ' : 'Date'}
              </label>
              <DateInputDMY
                value={expDate}
                lang={lang}
                onChange={setExpDate}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold"
              />
              <p
                data-testid="expense-date-weekday-preview"
                className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300"
              >
                {formatDateWithWeekday(expDate, lang)}
              </p>
            </div>

            <div>
              <label
                htmlFor="expense-note-input"
                className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1"
              >
                {lang === 'bn' ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
              </label>
              <input
                id="expense-note-input"
                data-testid="expense-note-input"
                type="text"
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder={
                  lang === 'bn' ? 'যেমন: চাল, ডাল ও সবজি' : 'e.g. Rice and vegetables'
                }
                maxLength={250}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-semibold"
              />
            </div>

            {expFormError && (
              <p data-testid="expense-form-error" className="text-xs font-bold text-[#DC2626]">
                {expFormError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(false)}
                className="flex-1 min-h-[48px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSavingExpense}
                data-testid="save-expense-submit-btn"
                className="flex-1 min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold active:scale-[0.98] cursor-pointer disabled:opacity-60"
              >
                {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Expense'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT SAVINGS GOAL MODAL */}
      {isSavingsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="savings-goal-modal"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setIsSavingsModalOpen(false)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveSavingsModal}
            className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-3.5 max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingGoal
                  ? lang === 'bn'
                    ? 'সঞ্চয়ের লক্ষ্য বদলান'
                    : 'Edit Savings Goal'
                  : lang === 'bn'
                  ? 'নতুন সঞ্চয়ের লক্ষ্য ঠিক করুন'
                  : 'Set Savings Goal'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSavingsModalOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                {lang === 'bn' ? 'লক্ষ্যের নাম' : 'Goal Name'}
              </label>
              <input
                type="text"
                data-testid="savings-title-input"
                value={savTitle}
                onChange={(e) => setSavTitle(e.target.value)}
                placeholder={lang === 'bn' ? 'যেমন: জরুরি চিকিৎসা তহবিল' : 'e.g. Emergency Fund'}
                maxLength={120}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'লক্ষ্য টাকা (৳)' : 'Target (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  data-testid="savings-target-input"
                  value={savTargetText}
                  onChange={(e) => setSavTargetText(e.target.value)}
                  placeholder={lang === 'bn' ? '৩০,০০০' : '30000'}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                  {lang === 'bn' ? 'এখন পর্যন্ত জমা (৳)' : 'Saved So Far (৳)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  data-testid="savings-saved-input"
                  value={savSavedText}
                  onChange={(e) => setSavSavedText(e.target.value)}
                  placeholder={lang === 'bn' ? '০' : '0'}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'শেষ তারিখ (ঐচ্ছিক)' : 'Deadline (optional)'}
              </label>
              <DateInputDMY
                value={savDeadline}
                lang={lang}
                onChange={setSavDeadline}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold"
              />
              {savDeadline && (
                <p className="text-[11px] font-semibold text-[#064E3B] dark:text-emerald-300">
                  {formatDateWithWeekday(savDeadline, lang)}
                </p>
              )}
            </div>

            {savError && <p className="text-xs font-bold text-[#DC2626]">{savError}</p>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsSavingsModalOpen(false)}
                className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="save-savings-goal-btn"
                className="flex-1 min-h-[46px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold cursor-pointer"
              >
                {lang === 'bn' ? 'সংরক্ষণ করুন' : 'Save Goal'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BAZAR -> EXPENSE CONFIRMATION MODAL */}
      {isConvertBazarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="convert-bazar-modal"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setIsConvertBazarOpen(false)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <form
            onSubmit={handleConfirmConvertBazarToExpense}
            className="relative z-10 w-full sm:max-w-md rounded-t-[28px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-3.5"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn'
                  ? 'বাজারের খরচ নিশ্চিত করুন'
                  : 'Confirm Bazar Expense'}
              </h3>
              <button
                type="button"
                onClick={() => setIsConvertBazarOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              {checkedBazarItems.map((i) => i.name).join(' · ')}
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                {lang === 'bn' ? 'মোট বাজার খরচ (৳)' : 'Total Bazar Spend (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                data-testid="convert-bazar-amount-input"
                value={convertAmountText}
                onChange={(e) => setConvertAmountText(e.target.value)}
                placeholder={lang === 'bn' ? 'মোট টাকা লিখুন' : 'Enter total amount'}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-base font-black tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'তারিখ' : 'Date'}
              </label>
              <DateInputDMY
                value={convertDate}
                lang={lang}
                onChange={setConvertDate}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold"
              />
              <p className="text-[11px] font-semibold text-[#064E3B] dark:text-emerald-300">
                {formatDateWithWeekday(convertDate, lang)}
              </p>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                {lang === 'bn' ? 'বিবরণ' : 'Note'}
              </label>
              <input
                type="text"
                value={convertNote}
                onChange={(e) => setConvertNote(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-xs font-semibold"
              />
            </div>

            {convertError && <p className="text-xs font-bold text-[#DC2626]">{convertError}</p>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsConvertBazarOpen(false)}
                className="flex-1 min-h-[46px] rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="confirm-convert-bazar-btn"
                className="flex-1 min-h-[46px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold cursor-pointer"
              >
                {lang === 'bn' ? 'নিশ্চিত যোগ করুন' : 'Add Expense'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UNDO TOAST (6.5s) */}
      {undoToast && (
        <div
          role="status"
          data-testid="expenses-undo-toast"
          className="fixed bottom-[84px] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-40 rounded-2xl bg-[#064E3B] text-white px-4 py-3 shadow-xl border border-emerald-500/40 flex items-center justify-between gap-3"
        >
          <span className="text-xs font-bold">
            {lang === 'bn' ? undoToast.labelBn : undoToast.labelEn}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="expenses-undo-btn"
              onClick={handleUndoExpenseAction}
              className="min-h-[44px] px-3.5 rounded-xl bg-white text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ফিরিয়ে নিন' : 'Undo'}</span>
            </button>
            <button
              type="button"
              onClick={() => setUndoToast(null)}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
              className="w-7 h-7 rounded-lg hover:bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
