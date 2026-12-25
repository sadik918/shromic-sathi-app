import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronRight,
  Edit2,
  HandCoins,
  Link2,
  Link2Off,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type {
  LoanRepaymentMethod,
  PersonalLoan,
  PersonalLoanDirection,
} from '../types';
import { getTodayISO } from '../utils/calculations';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import { toBengaliDigits } from '../utils/subscriptionLogic';
import {
  ADVANCES_SYNC_DOC_FILENAME,
  getAdvancesStorageKey,
  parseAdvancesJsonSafe,
  type SalaryAdvanceEntry,
} from '../utils/expensesV2';
import {
  buildLinkedSalaryRecordPayload,
  filterAndSortLoansV2,
  formatBDTExact,
  getAdvanceLinkStatusLabel,
  getLoanFinancials,
  getRepaymentMethodLabel,
  parseMoneyInput,
  roundPaisa,
  shouldCelebratePayableSettlement,
  summarizeLoansV2,
  validateNewLoanDraft,
  validateRepaymentAmount,
  type LoansFilterChipId,
} from '../utils/loansV2';
import { DateInputDMY } from './DateInputDMY';
import {
  isRecordAddedByXona,
  preserveXonaSourceMarkerOnEdit,
  stripXonaSourceMarker,
  XONA_SOURCE_BADGE_BN,
  XONA_SOURCE_BADGE_EN,
  type XonaHighlightTarget,
} from '../utils/xonaSourceTag';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

function useCountUpAmount(target: number, reducedMotion: boolean): number {
  const [value, setValue] = useState(target);
  const prevRef = useRef(target);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      setValue(target);
      prevRef.current = target;
      return;
    }
    const start = prevRef.current;
    const diff = target - start;
    if (Math.abs(diff) < 0.01) {
      setValue(target);
      prevRef.current = target;
      return;
    }
    const duration = 420;
    const startTime = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(roundPaisa(start + diff * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
        prevRef.current = target;
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, reducedMotion]);

  return value;
}

interface LoanUndoState {
  message: string;
  restoreFn: () => Promise<void>;
}

const CONFETTI_COLORS = ['#059669', '#F59E0B', '#10B981', '#064E3B', '#34D399', '#FBBF24'];

export interface PersonalLoanViewProps {
  highlightTarget?: XonaHighlightTarget | null;
}

export const PersonalLoanView: React.FC<PersonalLoanViewProps> = ({ highlightTarget }) => {
  const {
    user,
    isDemoMode,
    isReadOnlyDemo,
    cloudDataLoaded,
    lang,
    selectedMonth,
    profile,
    loans,
    contacts,
    salaryRecords,
    documents,
    saveLoan,
    addLoanRepayment,
    deleteLoanRepayment,
    settleLoan,
    deleteLoan,
    saveSalaryRecord,
    saveVaultDocument,
    deleteVaultDocument,
  } = useData();

  const isBn = lang === 'bn';
  const todayISO = getTodayISO();
  const reducedMotion = usePrefersReducedMotion();
  const uidKey = user?.uid || profile.userId || 'guest';

  // ---- Filter chip state ----
  const [activeChip, setActiveChip] = useState<LoansFilterChipId>('all');

  // ---- Undo toast state ----
  const [undoToast, setUndoToast] = useState<LoanUndoState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = (message: string, restoreFn?: () => Promise<void>) => {
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    setUndoToast({
      message,
      restoreFn: restoreFn || (async () => {}),
    });
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        setUndoToast(null);
        toastTimerRef.current = null;
      }, restoreFn ? 6500 : 3200);
    }
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // ---- Subtle settlement confetti (fires ONCE on full settlement of a payable loan) ----
  const [showConfetti, setShowConfetti] = useState(false);
  const confettiTimerRef = useRef<number | null>(null);
  const celebratedIdsRef = useRef<Set<string>>(new Set());

  const triggerPayableSettlementConfetti = (loanId: string) => {
    if (reducedMotion || celebratedIdsRef.current.has(loanId)) return;
    celebratedIdsRef.current.add(loanId);
    setShowConfetti(true);
    if (confettiTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(confettiTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      confettiTimerRef.current = window.setTimeout(() => {
        setShowConfetti(false);
        confettiTimerRef.current = null;
      }, 1700);
    }
  };

  // ---- Summary metrics (strictly separated payable vs receivable) ----
  const summary = useMemo(() => summarizeLoansV2(loans, todayISO), [loans, todayISO]);
  const animatedPayable = useCountUpAmount(summary.totalPayable, reducedMotion);
  const animatedReceivable = useCountUpAmount(summary.totalReceivable, reducedMotion);

  const filteredLoans = useMemo(
    () => filterAndSortLoansV2(loans, activeChip, todayISO),
    [loans, activeChip, todayISO]
  );

  const [highlightedLoanId, setHighlightedLoanId] = useState<string | null>(null);
  useEffect(() => {
    const targetId = highlightTarget?.id;
    if (!targetId) return;
    if (!loans.some((l) => l.id === targetId)) return;
    if (!filteredLoans.some((l) => l.id === targetId)) {
      setActiveChip('all');
    }
    setHighlightedLoanId(targetId);
    if (typeof window === 'undefined') return;
    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(`[data-testid="loan-card-${targetId}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    const clearTimer = window.setTimeout(() => {
      setHighlightedLoanId((prev) => (prev === targetId ? null : prev));
    }, 4500);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [highlightTarget?.token, highlightTarget?.id, loans, filteredLoans]);

  // ---- Advance Tracker (same canonical localStorage + vault doc as ExpensesView) ----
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

  // ---- Draft Loan Add/Edit Sheet state (unsaved edits stay 100% local) ----
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<PersonalLoan | null>(null);
  const [draftDirection, setDraftDirection] = useState<PersonalLoanDirection>('borrowed');
  const [draftPersonName, setDraftPersonName] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftAmountText, setDraftAmountText] = useState('');
  const [draftDate, setDraftDate] = useState(todayISO);
  const [draftDueDate, setDraftDueDate] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftError, setDraftError] = useState('');
  const [showContactPicker, setShowContactPicker] = useState(false);

  const openAddLoanSheet = (defaultDir: PersonalLoanDirection = 'borrowed') => {
    setEditingLoan(null);
    setDraftDirection(defaultDir);
    setDraftPersonName('');
    setDraftPhone('');
    setDraftAmountText('');
    setDraftDate(todayISO);
    setDraftDueDate('');
    setDraftNote('');
    setDraftError('');
    setShowContactPicker(false);
    setEditorOpen(true);
  };

  const openEditLoanSheet = (loan: PersonalLoan) => {
    const fin = getLoanFinancials(loan, todayISO);
    setEditingLoan(loan);
    setDraftDirection(fin.direction);
    setDraftPersonName(fin.personName);
    setDraftPhone(loan.contactNumber || '');
    setDraftAmountText(isBn ? toBengaliDigits(String(fin.total)) : String(fin.total));
    setDraftDate(loan.transactionDate || todayISO);
    setDraftDueDate(fin.dueDate);
    setDraftNote(stripXonaSourceMarker(loan.notes || loan.reason || ''));
    setDraftError('');
    setShowContactPicker(false);
    setEditorOpen(true);
  };

  const handleSaveLoanDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setDraftError('');
    const check = validateNewLoanDraft(
      {
        personName: draftPersonName,
        rawAmount: draftAmountText,
        transactionDate: draftDate,
        dueDate: draftDueDate,
      },
      lang
    );
    if (!check.ok) {
      setDraftError(check.errorMsg || (isBn ? 'তথ্য সঠিক নয়।' : 'Invalid input.'));
      return;
    }

    const previousSnapshot = editingLoan ? { ...editingLoan } : null;
    await saveLoan(
      {
        personName: draftPersonName.trim(),
        title: draftPersonName.trim(),
        contactNumber: draftPhone.trim(),
        direction: draftDirection,
        originalAmount: check.amount,
        totalLoanAmount: check.amount,
        transactionDate: draftDate,
        expectedRepaymentDate: draftDueDate.trim() || undefined,
        nextDueDate: draftDueDate.trim() || undefined,
        reason: stripXonaSourceMarker(draftNote),
        notes: preserveXonaSourceMarkerOnEdit(
          draftNote,
          isRecordAddedByXona(editingLoan?.id, editingLoan?.notes, editingLoan?.reason),
          240
        ),
        repaymentArrangement: editingLoan?.repaymentArrangement || 'lump_sum',
        repayments: editingLoan?.repayments || [],
        paidAmount: editingLoan?.paidAmount || 0,
        status: editingLoan?.status || 'pending',
        isArchived: editingLoan?.isArchived || false,
      },
      editingLoan?.id
    );

    setEditorOpen(false);
    setEditingLoan(null);

    if (previousSnapshot) {
      pushToast(
        isBn ? 'ধার-দেনার তথ্য হালনাগাদ হয়েছে' : 'Loan entry updated',
        async () => {
          const { id, userId: _uid, ...rest } = previousSnapshot;
          await saveLoan(rest, id);
        }
      );
    } else {
      pushToast(
        isBn
          ? draftDirection === 'borrowed'
            ? 'ধার নেওয়ার হিসাব সংরক্ষিত হয়েছে'
            : 'ধার দেওয়ার হিসাব সংরক্ষিত হয়েছে'
          : 'Loan entry saved'
      );
    }
  };

  // ---- Detail Sheet & Partial Repayment state ----
  const [detailLoanId, setDetailLoanId] = useState<string | null>(null);
  const detailLoan = useMemo(
    () => (detailLoanId ? loans.find((l) => l.id === detailLoanId) || null : null),
    [detailLoanId, loans]
  );

  const [payFormOpen, setPayFormOpen] = useState(false);
  const [payAmountText, setPayAmountText] = useState('');
  const [payDate, setPayDate] = useState(todayISO);
  const [payMethod, setPayMethod] = useState<LoanRepaymentMethod>('cash');
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState('');

  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);
  const [confirmDeleteRepId, setConfirmDeleteRepId] = useState<string | null>(null);

  const openDetailSheet = (loan: PersonalLoan) => {
    setDetailLoanId(loan.id);
    setPayFormOpen(false);
    setPayError('');
    setConfirmDeleteLoanId(null);
    setConfirmDeleteRepId(null);
  };

  const openAddPaymentForm = (loan: PersonalLoan) => {
    const fin = getLoanFinancials(loan, todayISO);
    setPayAmountText('');
    setPayDate(todayISO);
    setPayMethod('cash');
    setPayNote('');
    setPayError('');
    setPayFormOpen(true);
    if (fin.remaining <= 0) {
      setPayFormOpen(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailLoan) return;
    setPayError('');

    const fin = getLoanFinancials(detailLoan, todayISO);
    const validation = validateRepaymentAmount(payAmountText, fin.remaining, lang);
    if (!validation.ok) {
      setPayError(validation.errorMsg || '');
      return;
    }

    const repDir = fin.direction === 'lent' ? 'received' : 'paid';
    await addLoanRepayment(detailLoan.id, {
      amount: validation.amount,
      repaymentDate: payDate,
      paymentDate: payDate,
      repaymentMethod: payMethod,
      paymentMethod: payMethod,
      direction: repDir,
      notes: payNote.trim(),
    });

    const newRemaining = Math.max(0, roundPaisa(fin.remaining - validation.amount));
    if (
      shouldCelebratePayableSettlement({
        direction: fin.direction,
        previousRemaining: fin.remaining,
        newRemaining,
      })
    ) {
      triggerPayableSettlementConfetti(detailLoan.id);
    }

    setPayFormOpen(false);
    setPayAmountText('');
    setPayNote('');
    pushToast(
      isBn
        ? newRemaining <= 0
          ? 'সম্পূর্ণ পরিশোধ হয়েছে!'
          : `${formatBDTExact(validation.amount, 'bn')} পরিশোধ রেকর্ড হয়েছে`
        : newRemaining <= 0
        ? 'Loan fully settled!'
        : `Payment of ${formatBDTExact(validation.amount, 'en')} recorded`
    );
  };

  const handleSettleFull = async (loan: PersonalLoan) => {
    const fin = getLoanFinancials(loan, todayISO);
    if (fin.remaining <= 0) return;

    await settleLoan(loan.id);
    if (
      shouldCelebratePayableSettlement({
        direction: fin.direction,
        previousRemaining: fin.remaining,
        newRemaining: 0,
      })
    ) {
      triggerPayableSettlementConfetti(loan.id);
    }
    pushToast(
      isBn
        ? `“${fin.personName}”-এর হিসাব পরিশোধিত চিহ্নিত হয়েছে`
        : `"${fin.personName}" marked as settled`
    );
  };

  const handleConfirmDeleteLoan = async (loan: PersonalLoan) => {
    const snapshot = { ...loan };
    await deleteLoan(loan.id);
    setConfirmDeleteLoanId(null);
    setDetailLoanId(null);

    pushToast(
      isBn ? 'হিসাবটি মুছে ফেলা হয়েছে' : 'Loan entry deleted',
      async () => {
        const { id, userId: _uid, ...rest } = snapshot;
        await saveLoan(rest, id);
      }
    );
  };

  const handleConfirmDeleteRepayment = async (loanId: string, repId: string) => {
    await deleteLoanRepayment(loanId, repId);
    setConfirmDeleteRepId(null);
    pushToast(isBn ? 'কিস্তিটি মুছে ফেলা হয়েছে' : 'Payment removed');
  };

  // ---- Advance Form & Explicit Salary Link Confirmation Sheet ----
  const [advEditorOpen, setAdvEditorOpen] = useState(false);
  const [editingAdv, setEditingAdv] = useState<SalaryAdvanceEntry | null>(null);
  const [advDraftDate, setAdvDraftDate] = useState(todayISO);
  const [advDraftAmount, setAdvDraftAmount] = useState('');
  const [advDraftNote, setAdvDraftNote] = useState('');
  const [advDraftError, setAdvDraftError] = useState('');
  const [confirmDeleteAdvId, setConfirmDeleteAdvId] = useState<string | null>(null);

  const [linkDialogAdv, setLinkDialogAdv] = useState<SalaryAdvanceEntry | null>(null);
  const [linkTargetMonth, setLinkTargetMonth] = useState(selectedMonth || todayISO.slice(0, 7));

  const [unlinkDialogAdv, setUnlinkDialogAdv] = useState<SalaryAdvanceEntry | null>(null);

  const openAddAdvanceSheet = () => {
    setEditingAdv(null);
    setAdvDraftDate(todayISO);
    setAdvDraftAmount('');
    setAdvDraftNote('');
    setAdvDraftError('');
    setAdvEditorOpen(true);
  };

  const openEditAdvanceSheet = (entry: SalaryAdvanceEntry) => {
    setEditingAdv(entry);
    setAdvDraftDate(entry.date);
    setAdvDraftAmount(isBn ? toBengaliDigits(String(entry.amount)) : String(entry.amount));
    setAdvDraftNote(entry.note || '');
    setAdvDraftError('');
    setAdvEditorOpen(true);
  };

  const handleSaveAdvanceDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdvDraftError('');
    const amt = parseMoneyInput(advDraftAmount);
    if (amt <= 0 || amt > 5000000) {
      setAdvDraftError(
        isBn ? 'অগ্রিম টাকার সঠিক পরিমাণ লিখুন।' : 'Enter a valid advance amount.'
      );
      return;
    }

    const updatedItem: SalaryAdvanceEntry = {
      id: editingAdv?.id || `adv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: advDraftDate,
      amount: amt,
      note: advDraftNote.trim().slice(0, 200),
      adjusted: editingAdv?.adjusted || false,
      adjustedDate: editingAdv?.adjustedDate,
      linkedSalaryMonth: editingAdv?.linkedSalaryMonth,
      linkedAtISO: editingAdv?.linkedAtISO,
      updatedAt: todayISO,
    };

    const nextList = editingAdv
      ? advances.map((a) => (a.id === editingAdv.id ? updatedItem : a))
      : [updatedItem, ...advances];

    // If user edited the amount of an already-linked advance, adjust Salary deduction ONLY for the delta
    if (editingAdv && editingAdv.linkedSalaryMonth && amt !== editingAdv.amount) {
      const month = editingAdv.linkedSalaryMonth;
      const existingRec = salaryRecords.find((s) => s.month === month);
      const payload = buildLinkedSalaryRecordPayload({
        existingRecord: existingRec,
        month,
        advanceDelta: roundPaisa(amt - editingAdv.amount),
        fallbackGross: profile.grossSalary,
        fallbackBasic: profile.basicSalary,
      });
      await saveSalaryRecord(payload, existingRec?.id);
    }

    await persistAdvances(nextList);
    setAdvEditorOpen(false);
    setEditingAdv(null);
    pushToast(
      isBn ? 'অগ্রিমের তথ্য সংরক্ষিত হয়েছে' : 'Advance saved'
    );
  };

  const handleConfirmLinkAdvanceToSalary = async () => {
    if (!linkDialogAdv) return;
    const month = linkTargetMonth;
    const existingRec = salaryRecords.find((s) => s.month === month);
    const payload = buildLinkedSalaryRecordPayload({
      existingRecord: existingRec,
      month,
      advanceDelta: linkDialogAdv.amount,
      fallbackGross: profile.grossSalary,
      fallbackBasic: profile.basicSalary,
    });
    await saveSalaryRecord(payload, existingRec?.id);

    const nextList = advances.map((a) =>
      a.id === linkDialogAdv.id
        ? { ...a, linkedSalaryMonth: month, linkedAtISO: todayISO, adjusted: true, adjustedDate: todayISO, updatedAt: todayISO }
        : a
    );
    await persistAdvances(nextList);
    setLinkDialogAdv(null);
    pushToast(
      isBn
        ? `${formatMonthLabel(month, 'bn')} মাসের বেতনে অগ্রিম সংযুক্ত হয়েছে`
        : `Advance linked to ${formatMonthLabel(month, 'en')} salary`
    );
  };

  const handleConfirmUnlinkAdvance = async () => {
    if (!unlinkDialogAdv || !unlinkDialogAdv.linkedSalaryMonth) return;
    const month = unlinkDialogAdv.linkedSalaryMonth;
    const existingRec = salaryRecords.find((s) => s.month === month);
    if (existingRec) {
      const payload = buildLinkedSalaryRecordPayload({
        existingRecord: existingRec,
        month,
        advanceDelta: -unlinkDialogAdv.amount,
      });
      await saveSalaryRecord(payload, existingRec.id);
    }

    const nextList = advances.map((a) =>
      a.id === unlinkDialogAdv.id
        ? { ...a, linkedSalaryMonth: undefined, linkedAtISO: undefined, adjusted: false, adjustedDate: undefined, updatedAt: todayISO }
        : a
    );
    await persistAdvances(nextList);
    setUnlinkDialogAdv(null);
    pushToast(isBn ? 'বেতন থেকে সংযোগ বিচ্ছিন্ন হয়েছে' : 'Unlinked from salary');
  };

  const handleConfirmDeleteAdvance = async (adv: SalaryAdvanceEntry) => {
    if (adv.linkedSalaryMonth) {
      const month = adv.linkedSalaryMonth;
      const existingRec = salaryRecords.find((s) => s.month === month);
      if (existingRec) {
        const payload = buildLinkedSalaryRecordPayload({
          existingRecord: existingRec,
          month,
          advanceDelta: -adv.amount,
        });
        await saveSalaryRecord(payload, existingRec.id);
      }
    }
    const previousList = [...advances];
    const nextList = advances.filter((a) => a.id !== adv.id);
    await persistAdvances(nextList);
    setConfirmDeleteAdvId(null);

    pushToast(
      isBn ? 'অগ্রিমের এন্ট্রি মুছে ফেলা হয়েছে' : 'Advance deleted',
      async () => {
        await persistAdvances(previousList);
      }
    );
  };

  // Month selector options for explicit salary linking
  const linkMonthOptions = useMemo(() => {
    const set = new Set<string>([selectedMonth, todayISO.slice(0, 7)]);
    for (const s of salaryRecords) {
      if (/^\d{4}-\d{2}$/.test(s.month)) set.add(s.month);
    }
    for (const a of advances) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.date)) set.add(a.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [selectedMonth, todayISO, salaryRecords, advances]);

  // Contact matches for person picker
  const matchingContacts = useMemo(() => {
    const q = draftPersonName.trim().toLowerCase();
    if (!contacts.length) return [];
    const filtered = q
      ? contacts.filter(
          (c) =>
            (c.fullName || '').toLowerCase().includes(q) ||
            (c.phone || '').includes(q)
        )
      : contacts;
    return filtered.slice(0, 8);
  }, [contacts, draftPersonName]);

  // Loading skeleton (never shows false-zero before cloud data loads)
  if (!cloudDataLoaded && !isDemoMode && user) {
    return (
      <div data-testid="loans-loading-skeleton" className="space-y-[14px]">
        <div className="h-28 rounded-[24px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
        <div className="h-12 rounded-[20px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
        <div className="h-36 rounded-[24px] wow-shimmer bg-emerald-100/60 dark:bg-slate-800" />
      </div>
    );
  }

  const chips: Array<{ id: LoansFilterChipId; labelBn: string; labelEn: string }> = [
    { id: 'all', labelBn: 'সব', labelEn: 'All' },
    { id: 'borrowed', labelBn: 'নিয়েছি', labelEn: 'Borrowed' },
    { id: 'lent', labelBn: 'দিয়েছি', labelEn: 'Lent' },
    { id: 'advance', labelBn: 'অগ্রিম', labelEn: 'Advance' },
    { id: 'settled', labelBn: 'পরিশোধিত', labelEn: 'Settled' },
  ];

  const showLoansSection = activeChip !== 'advance';
  const showAdvancesSection = activeChip === 'all' || activeChip === 'advance';

  return (
    <div data-testid="loans-v2-root" className="space-y-[14px] pb-6 relative">
      {/* Subtle One-Shot Confetti Burst on Full Settlement of a Payable */}
      {showConfetti && !reducedMotion && (
        <div
          data-testid="loan-settled-confetti"
          aria-hidden="true"
          className="fixed inset-x-0 top-16 z-50 pointer-events-none flex justify-center overflow-hidden h-40"
        >
          {Array.from({ length: 18 }).map((_, idx) => (
            <span
              key={idx}
              className="wow-confetti-piece absolute top-2 w-2.5 h-2.5 rounded-xs"
              style={
                {
                  backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                  left: `${12 + ((idx * 77) % 76)}%`,
                  '--confetti-dx': `${(idx % 2 === 0 ? 1 : -1) * (18 + (idx % 5) * 14)}px`,
                  '--confetti-rot': `${(idx % 2 === 0 ? 1 : -1) * (180 + idx * 15)}deg`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Undo Toast */}
      {undoToast && (
        <div
          role="status"
          data-testid="loans-undo-toast"
          className="fixed top-20 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-50 rounded-2xl bg-[#064E3B] text-white px-4 py-3 shadow-xl flex items-center justify-between gap-3"
        >
          <span className="text-sm font-bold leading-snug">{undoToast.message}</span>
          {undoToast.message && (undoToast.message.includes('মুছে') || undoToast.message.includes('হালনাগাদ') || undoToast.message.toLowerCase().includes('deleted') || undoToast.message.toLowerCase().includes('updated')) && (
            <button
              type="button"
              data-testid="loans-undo-btn"
              onClick={async () => {
                const fn = undoToast.restoreFn;
                setUndoToast(null);
                await fn();
              }}
              className="min-h-[36px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isBn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
            </button>
          )}
        </div>
      )}

      {/* 1. SUMMARY STRIP (Emerald Hero) */}
      <section
        data-testid="loans-summary-strip"
        className="rounded-[24px] p-[18px] bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-[0_10px_28px_-10px_rgba(6,78,59,0.45)] space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              {isBn ? 'ধার-দেনা' : 'Loans & Debts'}
            </h1>
            <p
              data-testid="loans-summary-totals-line"
              className="text-sm sm:text-base font-extrabold text-white tabular-nums leading-snug"
            >
              <span>
                {isBn ? 'মোট দেনা' : 'Total Payable'}{' '}
                <strong data-testid="loans-total-payable">
                  {formatBDTExact(animatedPayable, lang)}
                </strong>
              </span>
              <span aria-hidden="true" className="mx-2 text-emerald-200/80">
                •
              </span>
              <span>
                {isBn ? 'মোট পাওনা' : 'Total Receivable'}{' '}
                <strong data-testid="loans-total-receivable">
                  {formatBDTExact(animatedReceivable, lang)}
                </strong>
              </span>
            </p>
            {summary.showNetLine && (
              <p
                data-testid="loans-net-position-line"
                className="text-sm font-semibold text-emerald-100 tabular-nums"
              >
                {isBn ? 'নিট অবস্থান: ' : 'Net position: '}
                {summary.netPosition > 0
                  ? `${isBn ? 'পাওনা বেশি ' : 'Net receivable '}${formatBDTExact(summary.netPosition, lang)}`
                  : summary.netPosition < 0
                  ? `${isBn ? 'দেনা বেশি ' : 'Net payable '}${formatBDTExact(Math.abs(summary.netPosition), lang)}`
                  : isBn
                  ? 'সমান'
                  : 'Balanced'}
              </p>
            )}
          </div>

          <button
            type="button"
            data-testid="add-loan-btn"
            onClick={() => openAddLoanSheet(activeChip === 'lent' ? 'lent' : 'borrowed')}
            className="min-h-[48px] px-4 rounded-2xl bg-white text-[#064E3B] hover:bg-emerald-50 text-sm font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">{isBn ? 'যোগ করুন' : 'Add'}</span>
          </button>
        </div>
      </section>

      {/* 2. FILTER CHIPS: সব / নিয়েছি / দিয়েছি / অগ্রিম / পরিশোধিত */}
      <div
        role="tablist"
        aria-label={isBn ? 'ধার-দেনা ফিল্টার' : 'Filter loans'}
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
      >
        {chips.map((chip) => {
          const isActive = activeChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`loans-chip-${chip.id}`}
              onClick={() => setActiveChip(chip.id)}
              className={`min-h-[44px] px-4 rounded-2xl text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#064E3B] text-white'
                  : 'bg-white dark:bg-slate-900 text-[#374151] dark:text-slate-200 border border-[#D1FAE5] dark:border-slate-800 hover:bg-[#D1FAE5]/40 dark:hover:bg-slate-800'
              }`}
            >
              {isBn ? chip.labelBn : chip.labelEn}
            </button>
          );
        })}
      </div>

      {/* 3. COMPACT LOAN CARDS */}
      {showLoansSection && (
        <section className="space-y-[14px]" data-testid="loans-list-section">
          {filteredLoans.length === 0 ? (
            <div
              data-testid="loans-empty-state"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-center py-10 space-y-3"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5]/60 dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center mx-auto">
                <HandCoins className="w-6 h-6" />
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {activeChip === 'settled'
                  ? isBn
                    ? 'কোনো পরিশোধিত হিসাব নেই'
                    : 'No settled loans yet'
                  : activeChip === 'borrowed'
                  ? isBn
                    ? 'কোনো ধার নেওয়ার হিসাব নেই'
                    : 'No borrowed loans yet'
                  : activeChip === 'lent'
                  ? isBn
                    ? 'কোনো ধার দেওয়ার হিসাব নেই'
                    : 'No lent loans yet'
                  : isBn
                  ? 'এখনো কোনো ধার-দেনা যোগ করা হয়নি'
                  : 'No loans added yet'}
              </p>
              <p className="text-sm text-[#374151] dark:text-slate-300 max-w-sm mx-auto">
                {isBn
                  ? 'নতুন ধার নেওয়া বা দেওয়ার হিসাব রাখতে নিচের বাটনে চাপুন।'
                  : 'Tap the button below to record money borrowed or lent.'}
              </p>
              <button
                type="button"
                data-testid="loans-empty-add-btn"
                onClick={() => openAddLoanSheet(activeChip === 'lent' ? 'lent' : 'borrowed')}
                className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন ধার-দেনা লিখুন' : 'Add loan entry'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-[14px]">
              {filteredLoans.map((loan) => {
                const fin = getLoanFinancials(loan, todayISO);
                const isBorrowed = fin.direction === 'borrowed';
                const isAddedByXona = isRecordAddedByXona(loan.id, loan.notes, loan.reason);
                const isHighlighted = highlightedLoanId === loan.id;

                return (
                  <button
                    key={loan.id}
                    type="button"
                    data-testid={`loan-card-${loan.id}`}
                    onClick={() => openDetailSheet(loan)}
                    className={`w-full text-left rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border transition-colors cursor-pointer space-y-3 active:scale-[0.99] ${
                      isHighlighted
                        ? 'border-[#059669] ring-2 ring-[#059669] bg-emerald-50/50 dark:bg-emerald-950/30'
                        : fin.isOverdue
                        ? 'border-[#DC2626]/50 dark:border-red-800/80'
                        : 'border-[#D1FAE5] dark:border-slate-800 hover:border-[#059669]'
                    }`}
                  >
                    {/* Top: Person + Direction metadata + Big remaining */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#374151] dark:text-slate-300">
                          {isBorrowed ? (
                            <ArrowDownLeft className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                          )}
                          <span>
                            {isBorrowed
                              ? isBn
                                ? 'আমি ধার নিয়েছি'
                                : 'Borrowed'
                              : isBn
                              ? 'আমি ধার দিয়েছি'
                              : 'Lent'}
                          </span>
                          {fin.isSettled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#059669] dark:text-emerald-400">
                                {isBn ? 'পরিশোধিত' : 'Settled'}
                              </span>
                            </>
                          )}
                          {!fin.isSettled && fin.isOverdue && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                data-testid={`loan-overdue-badge-${loan.id}`}
                                className="text-[#DC2626] dark:text-red-400 font-extrabold"
                              >
                                {isBn ? 'মেয়াদোত্তীর্ণ' : 'Overdue'}
                              </span>
                            </>
                          )}
                          {!fin.isSettled && fin.isDueToday && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#B45309] dark:text-amber-400 font-extrabold">
                                {isBn ? 'আজ শেষ দিন' : 'Due today'}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                            {fin.personName}
                          </h3>
                          {isAddedByXona && (
                            <span
                              data-testid="xona-entry-badge"
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#D1FAE5] text-[#064E3B] dark:bg-emerald-950 dark:text-emerald-300"
                            >
                              {isBn ? XONA_SOURCE_BADGE_BN : XONA_SOURCE_BADGE_EN}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="block text-xs font-semibold text-[#374151] dark:text-slate-400">
                          {fin.isSettled
                            ? isBn
                              ? 'অবস্থা'
                              : 'Status'
                            : isBn
                            ? 'বাকি'
                            : 'Remaining'}
                        </span>
                        <span
                          data-testid={`loan-remaining-${loan.id}`}
                          className={`text-xl font-extrabold tabular-nums leading-tight ${
                            fin.isSettled
                              ? 'text-[#059669] dark:text-emerald-400'
                              : isBorrowed
                              ? 'text-slate-900 dark:text-white'
                              : 'text-[#064E3B] dark:text-emerald-300'
                          }`}
                        >
                          {fin.isSettled
                            ? isBn
                              ? 'শোধ'
                              : 'Paid'
                            : formatBDTExact(fin.remaining, lang)}
                        </span>
                      </div>
                    </div>

                    {/* Progress bar + total / paid */}
                    <div className="space-y-1.5">
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            fin.isSettled
                              ? 'bg-[#059669]'
                              : fin.isOverdue
                              ? 'bg-[#DC2626]'
                              : 'bg-gradient-to-r from-[#064E3B] to-[#059669]'
                          }`}
                          style={{ width: `${fin.progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm text-[#374151] dark:text-slate-300 tabular-nums">
                        <span>
                          {isBn ? 'মোট: ' : 'Total: '}
                          {formatBDTExact(fin.total, lang)}
                        </span>
                        <span>
                          {isBn ? 'পরিশোধ: ' : 'Paid: '}
                          {formatBDTExact(fin.paid, lang)}
                        </span>
                      </div>
                    </div>

                    {/* Real due date row (ONLY if user set one) */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-sm text-[#374151] dark:text-slate-300">
                      <span className="truncate">
                        {fin.dueDate
                          ? `${isBn ? 'ফেরত তারিখ: ' : 'Due: '}${formatDateWithWeekday(fin.dueDate, lang)}`
                          : loan.transactionDate
                          ? `${isBn ? 'তারিখ: ' : 'Date: '}${formatDateWithWeekday(loan.transactionDate, lang)}`
                          : ''}
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 5. FACTORY ADVANCE TRACKER (Explicit Salary Link ONLY) */}
      {showAdvancesSection && (
        <section
          data-testid="loans-advance-section"
          className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Banknote className="w-5 h-5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
                <span>{isBn ? 'কারখানার অগ্রিম' : 'Factory Advances'}</span>
              </h2>
              <p className="text-sm text-[#374151] dark:text-slate-300">
                {isBn
                  ? 'বেতনে সংযুক্ত না করলে বেতনের হিসাব নিজে থেকে বদলায় না।'
                  : 'Salary deductions change only after you explicitly confirm a link.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="loans-add-advance-btn"
              onClick={openAddAdvanceSheet}
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#064E3B] hover:bg-[#059669] text-white text-sm font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'অগ্রিম' : 'Add'}</span>
            </button>
          </div>

          {advances.length === 0 ? (
            <div
              data-testid="advances-empty-state"
              className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 p-5 text-center space-y-2.5"
            >
              <p className="text-sm font-semibold text-[#374151] dark:text-slate-300">
                {isBn
                  ? 'কোনো কারখানার অগ্রিম লেখা নেই।'
                  : 'No factory advances recorded yet.'}
              </p>
              <button
                type="button"
                onClick={openAddAdvanceSheet}
                className="min-h-[44px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold text-[#064E3B] dark:text-emerald-300 cursor-pointer"
              >
                {isBn ? 'অগ্রিম যোগ করুন' : 'Add advance'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {advances.map((adv) => {
                const linkState = getAdvanceLinkStatusLabel(adv, lang);
                return (
                  <div
                    key={adv.id}
                    data-testid={`loans-advance-row-${adv.id}`}
                    className="py-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatBDTExact(adv.amount, lang)}
                        </p>
                        <p className="text-sm text-[#374151] dark:text-slate-300">
                          {formatDateWithWeekday(adv.date, lang)}
                          {adv.note ? ` · ${adv.note}` : ''}
                        </p>
                        <p
                          data-testid={`advance-link-status-${adv.id}`}
                          className={`text-sm font-bold ${
                            linkState.isLinked
                              ? 'text-[#059669] dark:text-emerald-400'
                              : 'text-[#B45309] dark:text-amber-400'
                          }`}
                        >
                          {isBn ? 'বেতন কর্তন: ' : 'Salary deduction: '}
                          {linkState.label}
                          {linkState.isLinked && adv.linkedSalaryMonth
                            ? ` (${formatMonthLabel(adv.linkedSalaryMonth, lang)})`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditAdvanceSheet(adv)}
                          aria-label={isBn ? 'সম্পাদনা' : 'Edit'}
                          className="w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-[#374151] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          data-testid={`advance-delete-trigger-${adv.id}`}
                          onClick={() => setConfirmDeleteAdvId(adv.id)}
                          aria-label={isBn ? 'মুছে ফেলুন' : 'Delete'}
                          className="w-11 h-11 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[#DC2626] dark:text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Explicit inline delete confirmation */}
                    {confirmDeleteAdvId === adv.id && (
                      <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#DC2626] dark:text-red-300">
                          {adv.linkedSalaryMonth
                            ? isBn
                              ? 'মুছে ফেললে বেতন থেকে কর্তনও সরে যাবে।'
                              : 'Deleting will also remove its salary deduction.'
                            : isBn
                            ? 'এই অগ্রিম এন্ট্রিটি মুছে ফেলবেন?'
                            : 'Delete this advance entry?'}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAdvId(null)}
                            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
                          >
                            {isBn ? 'না' : 'Cancel'}
                          </button>
                          <button
                            type="button"
                            data-testid={`advance-delete-confirm-${adv.id}`}
                            onClick={() => handleConfirmDeleteAdvance(adv)}
                            className="min-h-[40px] px-3 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                          >
                            {isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Explicit Link / Unlink CTA */}
                    <div className="flex items-center gap-2">
                      {linkState.isLinked ? (
                        <button
                          type="button"
                          data-testid={`advance-unlink-btn-${adv.id}`}
                          onClick={() => setUnlinkDialogAdv(adv)}
                          className="min-h-[44px] px-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-sm font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Link2Off className="w-4 h-4" />
                          <span>{isBn ? 'সংযোগ বিচ্ছিন্ন করুন' : 'Unlink from salary'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`advance-link-btn-${adv.id}`}
                          onClick={() => {
                            setLinkDialogAdv(adv);
                            setLinkTargetMonth(
                              /^\d{4}-\d{2}-\d{2}$/.test(adv.date)
                                ? adv.date.slice(0, 7)
                                : selectedMonth
                            );
                          }}
                          className="min-h-[44px] px-4 rounded-xl border border-[#D1FAE5] dark:border-emerald-800 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 hover:bg-[#D1FAE5]/40 cursor-pointer"
                        >
                          <Link2 className="w-4 h-4" />
                          <span>{isBn ? 'বেতনে সংযুক্ত করুন' : 'Link to salary'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* DETAIL BOTTOM SHEET */}
      {detailLoan && (() => {
        const fin = getLoanFinancials(detailLoan, todayISO);
        const isBorrowed = fin.direction === 'borrowed';
        const reps = Array.isArray(detailLoan.repayments) ? detailLoan.repayments : [];
        return (
          <div
            role="dialog"
            aria-modal="true"
            data-testid="loan-detail-sheet"
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={() => setDetailLoanId(null)}
              className="fixed inset-0"
              aria-hidden="true"
            />
            <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 space-y-4 shadow-2xl">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-[#059669] dark:text-emerald-400">
                    {isBorrowed
                      ? isBn
                        ? 'আমি ধার নিয়েছি'
                        : 'Borrowed'
                      : isBn
                      ? 'আমি ধার দিয়েছি'
                      : 'Lent'}
                    {fin.isOverdue
                      ? ` · ${isBn ? 'মেয়াদোত্তীর্ণ' : 'Overdue'}`
                      : fin.isSettled
                      ? ` · ${isBn ? 'পরিশোধিত' : 'Settled'}`
                      : ''}
                  </p>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white truncate">
                    {fin.personName}
                  </h2>
                  {detailLoan.contactNumber && (
                    <a
                      href={`tel:${detailLoan.contactNumber}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#064E3B] dark:text-emerald-300 pt-0.5 tabular-nums"
                    >
                      <Phone className="w-4 h-4" />
                      <span>{detailLoan.contactNumber}</span>
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetailLoanId(null)}
                  aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                  className="w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                </button>
              </div>

              {/* Financial breakdown */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 p-3.5 text-center tabular-nums">
                <div>
                  <span className="block text-xs font-semibold text-[#374151] dark:text-slate-400">
                    {isBn ? 'মোট' : 'Total'}
                  </span>
                  <span className="text-base font-extrabold text-slate-900 dark:text-white">
                    {formatBDTExact(fin.total, lang)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-[#374151] dark:text-slate-400">
                    {isBn ? 'পরিশোধ' : 'Paid'}
                  </span>
                  <span className="text-base font-extrabold text-[#059669] dark:text-emerald-400">
                    {formatBDTExact(fin.paid, lang)}
                  </span>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-[#374151] dark:text-slate-400">
                    {isBn ? 'বাকি' : 'Remaining'}
                  </span>
                  <span
                    data-testid="detail-remaining-amount"
                    className={`text-base font-extrabold ${
                      fin.isOverdue ? 'text-[#DC2626] dark:text-red-400' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formatBDTExact(fin.remaining, lang)}
                  </span>
                </div>
              </div>

              <div className="text-sm text-[#374151] dark:text-slate-300 space-y-1">
                {detailLoan.transactionDate && (
                  <p>
                    {isBn ? 'তারিখ: ' : 'Date: '}
                    {formatDateWithWeekday(detailLoan.transactionDate, lang)}
                  </p>
                )}
                {fin.dueDate && (
                  <p className={fin.isOverdue ? 'font-bold text-[#DC2626] dark:text-red-400' : ''}>
                    {isBn ? 'ফেরত তারিখ: ' : 'Due date: '}
                    {formatDateWithWeekday(fin.dueDate, lang)}
                  </p>
                )}
                {stripXonaSourceMarker(detailLoan.notes || detailLoan.reason) && (
                  <p>
                    {isBn ? 'নোট: ' : 'Note: '}
                    {stripXonaSourceMarker(detailLoan.notes || detailLoan.reason)}
                  </p>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap gap-2">
                {!fin.isSettled && (
                  <>
                    <button
                      type="button"
                      data-testid="detail-add-payment-btn"
                      onClick={() => openAddPaymentForm(detailLoan)}
                      className="flex-1 min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {isBorrowed
                          ? isBn
                            ? 'পরিশোধ যোগ করুন'
                            : 'Add payment'
                          : isBn
                          ? 'প্রাপ্তি যোগ করুন'
                          : 'Record received'}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="detail-mark-settled-btn"
                      onClick={() => handleSettleFull(detailLoan)}
                      className="min-h-[48px] px-4 rounded-2xl border border-[#D1FAE5] dark:border-emerald-800 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isBn ? 'পরিশোধিত' : 'Settle'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  data-testid="detail-edit-loan-btn"
                  onClick={() => {
                    setDetailLoanId(null);
                    openEditLoanSheet(detailLoan);
                  }}
                  className="min-h-[48px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-4 h-4" />
                  <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  data-testid="detail-delete-loan-btn"
                  onClick={() => setConfirmDeleteLoanId(detailLoan.id)}
                  className="min-h-[48px] px-4 rounded-2xl border border-rose-200 dark:border-rose-900 text-sm font-bold text-[#DC2626] dark:text-red-400 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                </button>
              </div>

              {/* Inline delete confirmation */}
              {confirmDeleteLoanId === detailLoan.id && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#DC2626] dark:text-red-300">
                    {isBn ? 'এই ধার-দেনার হিসাবটি মুছে ফেলবেন?' : 'Delete this loan record?'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLoanId(null)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      data-testid="detail-delete-loan-confirm"
                      onClick={() => handleConfirmDeleteLoan(detailLoan)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                    >
                      {isBn ? 'হ্যাঁ, মুছুন' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              )}

              {/* Partial payment form */}
              {payFormOpen && !fin.isSettled && (
                <form
                  onSubmit={handleSavePayment}
                  data-testid="loan-payment-form"
                  className="p-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
                >
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {isBn
                      ? `নতুন পরিশোধ (সর্বোচ্চ ${formatBDTExact(fin.remaining, 'bn')})`
                      : `New payment (max ${formatBDTExact(fin.remaining, 'en')})`}
                  </h3>
                  <div className="space-y-1">
                    <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                      {isBn ? 'পরিমাণ (৳)' : 'Amount (৳)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid="payment-amount-input"
                      value={payAmountText}
                      onChange={(e) => {
                        setPayAmountText(e.target.value);
                        setPayError('');
                      }}
                      placeholder={isBn ? 'যেমন: ৫০০ বা ২৫০.৫০' : 'e.g. 500 or 250.50'}
                      className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-base font-bold tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                        {isBn ? 'তারিখ' : 'Date'}
                      </label>
                      <DateInputDMY
                        value={payDate}
                        lang={lang}
                        onChange={setPayDate}
                        className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold"
                      />
                      <p className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
                        {formatDateWithWeekday(payDate, lang)}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                        {isBn ? 'মাধ্যম' : 'Method'}
                      </label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as LoanRepaymentMethod)}
                        className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-bold text-slate-900 dark:text-white"
                      >
                        {(['cash', 'bkash', 'nagad', 'rocket', 'bank', 'other'] as LoanRepaymentMethod[]).map(
                          (m) => (
                            <option key={m} value={m}>
                              {getRepaymentMethodLabel(m, lang)}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder={isBn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                  {payError && (
                    <p
                      role="alert"
                      data-testid="payment-error-msg"
                      className="text-sm font-bold text-[#DC2626] dark:text-red-400 flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{payError}</span>
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPayFormOpen(false)}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      data-testid="payment-save-btn"
                      className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white text-sm font-extrabold cursor-pointer"
                    >
                      {isBn ? 'সংরক্ষণ করুন' : 'Save'}
                    </button>
                  </div>
                </form>
              )}

              {/* Payment History */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isBn ? 'পরিশোধের ইতিহাস' : 'Payment history'}
                </h3>
                {reps.length === 0 ? (
                  <p className="text-sm text-[#374151] dark:text-slate-400 py-2">
                    {isBn ? 'এখনো কোনো কিস্তি লেখা হয়নি।' : 'No repayments recorded yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {reps.map((r) => {
                      const pDate = r.repaymentDate || r.paymentDate || '';
                      return (
                        <div
                          key={r.id}
                          data-testid={`repayment-row-${r.id}`}
                          className="py-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                              {formatBDTExact(r.amount, lang)} ·{' '}
                              {getRepaymentMethodLabel(r.repaymentMethod || r.paymentMethod, lang)}
                            </p>
                            <p className="text-sm text-[#374151] dark:text-slate-300">
                              {pDate ? formatDateWithWeekday(pDate, lang) : ''}
                              {r.notes ? ` · ${r.notes}` : ''}
                            </p>
                          </div>
                          {confirmDeleteRepId === r.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRepId(null)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                              >
                                {isBn ? 'না' : 'No'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmDeleteRepayment(detailLoan.id, r.id)}
                                className="min-h-[36px] px-2.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                              >
                                {isBn ? 'মুছুন' : 'Delete'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRepId(r.id)}
                              aria-label={isBn ? 'কিস্তি মুছুন' : 'Remove payment'}
                              className="w-10 h-10 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[#DC2626] dark:text-red-400 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ADD / EDIT LOAN DRAFT SHEET */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="loan-editor-sheet"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setEditorOpen(false)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <form
            onSubmit={handleSaveLoanDraft}
            className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingLoan
                  ? isBn
                    ? 'ধার-দেনা সম্পাদনা'
                    : 'Edit loan'
                  : isBn
                  ? 'নতুন ধার-দেনা যোগ করুন'
                  : 'Add new loan'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              </button>
            </div>

            {/* Direction switch */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="draft-dir-borrowed"
                onClick={() => setDraftDirection('borrowed')}
                className={`min-h-[48px] px-3 rounded-2xl text-sm font-extrabold border transition-colors cursor-pointer ${
                  draftDirection === 'borrowed'
                    ? 'bg-[#064E3B] text-white border-[#064E3B]'
                    : 'bg-[#FFFBF2] dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1FAE5] dark:border-slate-700'
                }`}
              >
                {isBn ? 'আমি ধার নিয়েছি' : 'I borrowed'}
              </button>
              <button
                type="button"
                data-testid="draft-dir-lent"
                onClick={() => setDraftDirection('lent')}
                className={`min-h-[48px] px-3 rounded-2xl text-sm font-extrabold border transition-colors cursor-pointer ${
                  draftDirection === 'lent'
                    ? 'bg-[#064E3B] text-white border-[#064E3B]'
                    : 'bg-[#FFFBF2] dark:bg-slate-800 text-[#374151] dark:text-slate-200 border-[#D1FAE5] dark:border-slate-700'
                }`}
              >
                {isBn ? 'আমি ধার দিয়েছি' : 'I lent'}
              </button>
            </div>

            {/* Person name (with saved contact picker) */}
            <div className="space-y-1.5 relative">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-[#374151] dark:text-slate-200">
                  {isBn ? 'ব্যক্তির নাম' : 'Person name'}
                </label>
                {contacts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowContactPicker((v) => !v)}
                    className="text-sm font-bold text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{isBn ? 'কন্টাক্ট থেকে নিন' : 'From contacts'}</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                data-testid="loan-draft-person"
                value={draftPersonName}
                onChange={(e) => {
                  setDraftPersonName(e.target.value);
                  setDraftError('');
                }}
                placeholder={isBn ? 'নাম লিখুন' : 'Enter name'}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white"
              />
              {showContactPicker && matchingContacts.length > 0 && (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 divide-y divide-slate-200/70 dark:divide-slate-700">
                  {matchingContacts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setDraftPersonName(c.fullName || '');
                        setDraftPhone(c.phone || '');
                        setShowContactPicker(false);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#D1FAE5]/40 dark:hover:bg-slate-700 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {c.fullName}
                      </span>
                      <span className="text-xs text-[#374151] dark:text-slate-300 tabular-nums shrink-0">
                        {c.phone}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Amount */}
            <div className="space-y-1">
              <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                data-testid="loan-draft-amount"
                value={draftAmountText}
                onChange={(e) => {
                  setDraftAmountText(e.target.value);
                  setDraftError('');
                }}
                placeholder={isBn ? 'যেমন: ১,৫০০' : 'e.g. 1500'}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-base font-bold tabular-nums text-slate-900 dark:text-white"
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                  {isBn ? 'তারিখ' : 'Date'}
                </label>
                <DateInputDMY
                  value={draftDate}
                  lang={lang}
                  onChange={setDraftDate}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
                />
                <p className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
                  {formatDateWithWeekday(draftDate, lang)}
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-[#374151] dark:text-slate-200">
                    {isBn ? 'ফেরত তারিখ (ঐচ্ছিক)' : 'Due date (optional)'}
                  </label>
                  {draftDueDate && (
                    <button
                      type="button"
                      onClick={() => setDraftDueDate('')}
                      className="text-xs font-bold text-[#DC2626] cursor-pointer"
                    >
                      {isBn ? 'বাদ দিন' : 'Clear'}
                    </button>
                  )}
                </div>
                <DateInputDMY
                  value={draftDueDate}
                  lang={lang}
                  onChange={setDraftDueDate}
                  className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
                />
                {draftDueDate && (
                  <p className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
                    {formatDateWithWeekday(draftDueDate, lang)}
                  </p>
                )}
              </div>
            </div>

            {/* Note */}
            <div className="space-y-1">
              <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
              </label>
              <input
                type="text"
                data-testid="loan-draft-note"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder={isBn ? 'কারণ বা মন্তব্য লিখুন' : 'Add a note'}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white"
              />
            </div>

            {draftError && (
              <p role="alert" data-testid="loan-draft-error" className="text-sm font-bold text-[#DC2626] dark:text-red-400">
                {draftError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="loan-draft-cancel"
                onClick={() => setEditorOpen(false)}
                className="min-h-[48px] px-5 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="loan-draft-save"
                className="min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold cursor-pointer"
              >
                {isBn ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT ADVANCE DRAFT SHEET */}
      {advEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="advance-editor-sheet"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div onClick={() => setAdvEditorOpen(false)} className="fixed inset-0" aria-hidden="true" />
          <form
            onSubmit={handleSaveAdvanceDraft}
            className="relative z-10 w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingAdv
                  ? isBn
                    ? 'অগ্রিম সম্পাদনা'
                    : 'Edit advance'
                  : isBn
                  ? 'কারখানার অগ্রিম লিখুন'
                  : 'Add factory advance'}
              </h2>
              <button
                type="button"
                onClick={() => setAdvEditorOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-[#374151] dark:text-slate-300">
              {isBn
                ? 'সংরক্ষণের পর আপনি চাইলে আলাদাভাবে বেতনের সাথে সংযুক্ত করতে পারবেন।'
                : 'After saving, you can explicitly choose whether to link it to Salary.'}
            </p>

            <div className="space-y-1">
              <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                data-testid="adv-draft-amount"
                value={advDraftAmount}
                onChange={(e) => {
                  setAdvDraftAmount(e.target.value);
                  setAdvDraftError('');
                }}
                placeholder={isBn ? 'যেমন: ২,০০০' : 'e.g. 2000'}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-base font-bold tabular-nums text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'তারিখ' : 'Date'}
              </label>
              <DateInputDMY
                value={advDraftDate}
                lang={lang}
                onChange={setAdvDraftDate}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
              />
              <p className="text-xs font-semibold text-[#064E3B] dark:text-emerald-300">
                {formatDateWithWeekday(advDraftDate, lang)}
              </p>
            </div>

            <input
              type="text"
              data-testid="adv-draft-note"
              value={advDraftNote}
              onChange={(e) => setAdvDraftNote(e.target.value)}
              placeholder={isBn ? 'নোট (ঐচ্ছিক)' : 'Note (optional)'}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-base text-slate-900 dark:text-white"
            />

            {advDraftError && (
              <p role="alert" className="text-sm font-bold text-[#DC2626] dark:text-red-400">
                {advDraftError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="adv-draft-cancel"
                onClick={() => setAdvEditorOpen(false)}
                className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="adv-draft-save"
                className="min-h-[48px] px-5 rounded-2xl bg-[#059669] text-white text-sm font-extrabold cursor-pointer"
              >
                {isBn ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXPLICIT SALARY LINK CONFIRMATION SHEET */}
      {linkDialogAdv && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="advance-link-confirm-sheet"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div onClick={() => setLinkDialogAdv(null)} className="fixed inset-0" aria-hidden="true" />
          <div className="relative z-10 w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {isBn ? 'বেতনের সাথে অগ্রিম সংযুক্ত করবেন?' : 'Link advance to salary?'}
            </h2>
            <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
              {isBn
                ? `নিশ্চিত করলে নির্বাচিত মাসের বেতনে ${formatBDTExact(linkDialogAdv.amount, 'bn')} অগ্রিম কর্তন হিসেবে যোগ হবে এবং নিট প্রাপ্য বেতন একই পরিমাণ কমবে।`
                : `Confirming adds ${formatBDTExact(linkDialogAdv.amount, 'en')} as an advance deduction to the selected month and reduces net payable by the same amount.`}
            </p>
            <div className="space-y-1">
              <label className="block text-sm font-bold text-[#374151] dark:text-slate-200">
                {isBn ? 'কোন মাসের বেতনে কাটবে' : 'Target salary month'}
              </label>
              <select
                value={linkTargetMonth}
                onChange={(e) => setLinkTargetMonth(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
              >
                {linkMonthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="advance-link-cancel"
                onClick={() => setLinkDialogAdv(null)}
                className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="advance-link-confirm"
                onClick={handleConfirmLinkAdvanceToSalary}
                className="min-h-[48px] px-5 rounded-2xl bg-[#064E3B] text-white text-sm font-extrabold cursor-pointer"
              >
                {isBn ? 'নিশ্চিত ও সংযুক্ত করুন' : 'Confirm link'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPLICIT SALARY UNLINK CONFIRMATION SHEET */}
      {unlinkDialogAdv && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="advance-unlink-confirm-sheet"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div onClick={() => setUnlinkDialogAdv(null)} className="fixed inset-0" aria-hidden="true" />
          <div className="relative z-10 w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              {isBn ? 'বেতন থেকে সংযোগ বিচ্ছিন্ন করবেন?' : 'Unlink from salary?'}
            </h2>
            <p className="text-sm text-[#374151] dark:text-slate-300 leading-relaxed">
              {isBn
                ? `${unlinkDialogAdv.linkedSalaryMonth ? formatMonthLabel(unlinkDialogAdv.linkedSalaryMonth, 'bn') : ''} মাসের বেতন থেকে ${formatBDTExact(unlinkDialogAdv.amount, 'bn')} অগ্রিম কর্তন সরিয়ে দেওয়া হবে।`
                : `Removes ${formatBDTExact(unlinkDialogAdv.amount, 'en')} deduction from ${unlinkDialogAdv.linkedSalaryMonth ? formatMonthLabel(unlinkDialogAdv.linkedSalaryMonth, 'en') : ''} salary.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlinkDialogAdv(null)}
                className="min-h-[48px] px-4 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-bold text-[#374151] dark:text-slate-200 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="advance-unlink-confirm"
                onClick={handleConfirmUnlinkAdvance}
                className="min-h-[48px] px-5 rounded-2xl bg-[#DC2626] text-white text-sm font-extrabold cursor-pointer"
              >
                {isBn ? 'বিচ্ছিন্ন করুন' : 'Unlink'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
