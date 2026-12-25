import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit2,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FolderLock,
  Lock,
  Maximize2,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { DateInputDMY } from './DateInputDMY';
import { getTodayISO } from '../utils/calculations';
import { formatDateWithWeekday } from '../utils/i18n';
import { toBengaliDigits } from '../utils/subscriptionLogic';
import {
  VAULT_MAX_FILE_BYTES,
  VAULT_MAX_NOTES_LENGTH,
  type VaultCategoryChipId,
  buildVaultCategoryChips,
  buildVaultExpiryAlerts,
  filterAndSortVaultDocs,
  formatFileSizeLabel,
  getUserVisibleVaultDocs,
  getVaultCategoryLabel,
  maskSensitiveNumber,
  parseVaultDocMeta,
  serializeVaultNotesMeta,
  summarizeVaultCounts,
  validateVaultUploadFile,
} from '../utils/vaultV2';
import type { DocumentCategory, VaultDocument } from '../types';

function useCountUp(target: number): number {
  const [value, setValue] = useState<number>(target);
  const prevRef = useRef<number>(target);

  useEffect(() => {
    const start = prevRef.current;
    prevRef.current = target;
    if (start === target) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setValue(target);
      return;
    }
    const duration = 320;
    const startTime = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(start + (target - start) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return value;
}

function getCategoryIcon(category: DocumentCategory | string) {
  switch (category) {
    case 'id_card':
      return CreditCard;
    case 'payslip':
      return Receipt;
    case 'appointment_letter':
      return Briefcase;
    case 'increment_letter':
      return Award;
    case 'leave_approval':
      return FileCheck2;
    default:
      return FileText;
  }
}

function isImageDoc(doc: Pick<VaultDocument, 'fileType' | 'fileName' | 'fileData'>): boolean {
  if ((doc.fileType || '').toLowerCase().startsWith('image/')) return true;
  if ((doc.fileData || '').startsWith('data:image/')) return true;
  return /\.(jpe?g|png|webp)$/i.test(doc.fileName || '');
}

function isPdfDoc(doc: Pick<VaultDocument, 'fileType' | 'fileName' | 'fileData'>): boolean {
  if ((doc.fileType || '').toLowerCase() === 'application/pdf') return true;
  if ((doc.fileData || '').startsWith('data:application/pdf')) return true;
  return /\.pdf$/i.test(doc.fileName || '');
}

interface PendingUploadFile {
  fileName: string;
  fileType: string;
  fileSize: number;
  fileData: string;
}

export const DocumentVaultView: React.FC = () => {
  const {
    lang,
    user,
    isDemoMode,
    isReadOnlyDemo,
    cloudDataLoaded,
    cloudSyncError,
    documents,
    saveVaultDocument,
    deleteVaultDocument,
  } = useData();

  const isBn = lang === 'bn';
  const fmtNum = (n: number | string) => (isBn ? toBengaliDigits(n) : String(n));
  const todayISO = getTodayISO();

  const [activeChip, setActiveChip] = useState<VaultCategoryChipId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail modal state
  const [selectedDoc, setSelectedDoc] = useState<VaultDocument | null>(null);
  const [revealNumber, setRevealNumber] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fullscreen image viewer state
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState(1);

  // Add/Edit sheet state (strictly local draft)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<VaultDocument | null>(null);
  const [draftCategory, setDraftCategory] = useState<DocumentCategory>('id_card');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNumber, setDraftNumber] = useState('');
  const [draftIssueDate, setDraftIssueDate] = useState(todayISO);
  const [draftExpiryDate, setDraftExpiryDate] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftFile, setDraftFile] = useState<PendingUploadFile | null>(null);

  const [readProgress, setReadProgress] = useState<number | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Undo toast & page feedback banner
  const [undoDoc, setUndoDoc] = useState<VaultDocument | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [pageBanner, setPageBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null
  );
  const bannerTimerRef = useRef<number | null>(null);
  const syncErrorRef = useRef<string>(cloudSyncError);

  useEffect(() => {
    syncErrorRef.current = cloudSyncError;
  }, [cloudSyncError]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const showBanner = (kind: 'success' | 'error', text: string) => {
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    setPageBanner({ kind, text });
    bannerTimerRef.current = window.setTimeout(() => setPageBanner(null), 5000);
  };

  const visibleDocs = useMemo(() => getUserVisibleVaultDocs(documents), [documents]);
  const categoryList = useMemo(() => buildVaultCategoryChips(visibleDocs), [visibleDocs]);
  const counts = useMemo(() => summarizeVaultCounts(visibleDocs, todayISO), [visibleDocs, todayISO]);
  const alerts = useMemo(() => buildVaultExpiryAlerts(visibleDocs, todayISO), [visibleDocs, todayISO]);
  const filteredDocs = useMemo(
    () => filterAndSortVaultDocs(visibleDocs, activeChip, searchQuery, todayISO),
    [visibleDocs, activeChip, searchQuery, todayISO]
  );

  // Reset selected category chip if legacy category disappears
  useEffect(() => {
    if (activeChip !== 'all' && !categoryList.includes(activeChip)) {
      setActiveChip('all');
    }
  }, [activeChip, categoryList]);

  // Keep selectedDoc synced if backing array updates (or close if removed externally)
  useEffect(() => {
    if (!selectedDoc) return;
    const latest = visibleDocs.find((d) => d.id === selectedDoc.id);
    if (latest) {
      setSelectedDoc(latest);
    }
  }, [visibleDocs, selectedDoc]);

  const animTotal = useCountUp(counts.totalDocs);
  const animAlerts = useCountUp(counts.expiringSoonOrExpiredCount);

  const isLoading = !cloudDataLoaded && !isDemoMode && Boolean(user);

  const openAddSheet = () => {
    setEditingDoc(null);
    setDraftCategory('id_card');
    setDraftTitle('');
    setDraftNumber('');
    setDraftIssueDate(getTodayISO());
    setDraftExpiryDate('');
    setDraftNotes('');
    setDraftFile(null);
    setReadProgress(null);
    setIsReadingFile(false);
    setFormError('');
    setFormSuccess('');
    setSheetOpen(true);
  };

  const openEditSheet = (doc: VaultDocument) => {
    const meta = parseVaultDocMeta(doc, todayISO);
    setEditingDoc(doc);
    setDraftCategory(doc.category);
    setDraftTitle(doc.title || '');
    setDraftNumber(meta.docNumber);
    setDraftIssueDate(doc.issueDate || getTodayISO());
    setDraftExpiryDate(meta.expiryDate);
    setDraftNotes(meta.cleanNotes);
    setDraftFile(
      doc.fileData
        ? {
            fileName: doc.fileName,
            fileType: doc.fileType,
            fileSize: doc.fileSize,
            fileData: doc.fileData,
          }
        : null
    );
    setReadProgress(null);
    setIsReadingFile(false);
    setFormError('');
    setFormSuccess('');
    setSelectedDoc(null);
    setConfirmDeleteId(null);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    if (isSaving) return;
    setSheetOpen(false);
    setFormError('');
    setFormSuccess('');
  };

  const openDetail = (doc: VaultDocument) => {
    setSelectedDoc(doc);
    setRevealNumber(false);
    setConfirmDeleteId(null);
    setZoomOpen(false);
    setZoomScale(1);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError('');
    setFormSuccess('');

    const validation = validateVaultUploadFile(
      { name: file.name, type: file.type, size: file.size },
      lang
    );
    if (!validation.ok) {
      setReadProgress(null);
      setIsReadingFile(false);
      setFormError(
        validation.errorMsg ||
          (isBn ? 'ফাইলটি আপলোড করা যায়নি।' : 'This file could not be uploaded.')
      );
      return;
    }

    setIsReadingFile(true);
    setReadProgress(0);

    const reader = new FileReader();
    reader.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        setReadProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    reader.onerror = () => {
      setIsReadingFile(false);
      setReadProgress(null);
      setFormError(
        isBn
          ? 'ফাইলটি পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'Failed to read the file. Please try again.'
      );
    };
    reader.onabort = () => {
      setIsReadingFile(false);
      setReadProgress(null);
      setFormError(
        isBn ? 'ফাইল পড়া বাতিল করা হয়েছে।' : 'File reading was cancelled.'
      );
    };
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || result.length > 750000) {
        setIsReadingFile(false);
        setReadProgress(null);
        setFormError(
          isBn
            ? 'ফাইলটি প্রক্রিয়াকরণের পর নির্ধারিত সীমা ছাড়িয়েছে। ছোট আকারের ফাইল বা ছবি দিন।'
            : 'The encoded file exceeded the allowed size limit. Please choose a smaller file.'
        );
        return;
      }

      const inferredType =
        file.type ||
        (file.name.toLowerCase().endsWith('.pdf')
          ? 'application/pdf'
          : file.name.toLowerCase().endsWith('.png')
            ? 'image/png'
            : file.name.toLowerCase().endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg');

      setDraftFile({
        fileName: file.name,
        fileType: inferredType,
        fileSize: file.size,
        fileData: result,
      });
      if (!draftTitle.trim()) {
        setDraftTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
      }
      setReadProgress(100);
      setIsReadingFile(false);
    };

    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (isReadOnlyDemo) {
      setFormError(
        isBn
          ? 'ডেমো ভিউতে ডকুমেন্ট পরিবর্তন বা সংরক্ষণ করা যায় না।'
          : 'Saving or editing documents is disabled in read-only demo view.'
      );
      return;
    }

    const cleanTitle = draftTitle.trim().slice(0, 120);
    if (!cleanTitle) {
      setFormError(
        isBn ? 'অনুগ্রহ করে ডকুমেন্টের নাম লিখুন।' : 'Please enter a document name.'
      );
      return;
    }

    if (!draftFile || !draftFile.fileData) {
      setFormError(
        isBn
          ? 'অনুগ্রহ করে একটি ছবি বা PDF ফাইল নির্বাচন করুন।'
          : 'Please attach an image or PDF file.'
      );
      return;
    }

    if (draftFile.fileSize > VAULT_MAX_FILE_BYTES) {
      setFormError(
        isBn
          ? 'ফাইলের আকার সর্বোচ্চ ৫১২ KB-এর মধ্যে হতে হবে।'
          : 'File size must not exceed 512 KB.'
      );
      return;
    }

    const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(draftIssueDate)
      ? draftIssueDate
      : getTodayISO();
    const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(draftExpiryDate)
      ? draftExpiryDate
      : '';

    const serializedNotes = serializeVaultNotesMeta({
      cleanNotes: draftNotes,
      expiryDate,
      docNumber: draftNumber,
    });

    setIsSaving(true);
    const prevErr = syncErrorRef.current;

    try {
      await saveVaultDocument({
        title: cleanTitle,
        category: draftCategory,
        fileName: draftFile.fileName,
        fileType: draftFile.fileType,
        fileSize: draftFile.fileSize,
        fileData: draftFile.fileData,
        issueDate,
        notes: serializedNotes,
      });

      // Only delete previous record during edit if save did not introduce a sync error
      const hasNewSyncError = Boolean(syncErrorRef.current && syncErrorRef.current !== prevErr);
      if (hasNewSyncError) {
        setFormError(
          isBn
            ? 'ডকুমেন্ট সংরক্ষণ ব্যর্থ হয়েছে। আপনার আগের তথ্য নিরাপদ আছে।'
            : 'Saving failed. Your previous data remains untouched.'
        );
        return;
      }

      if (editingDoc) {
        await deleteVaultDocument(editingDoc.id);
      }

      const msg = editingDoc
        ? isBn
          ? 'ডকুমেন্ট সফলভাবে আপডেট হয়েছে।'
          : 'Document updated successfully.'
        : isBn
          ? 'ডকুমেন্ট সফলভাবে ভল্টে সংরক্ষিত হয়েছে।'
          : 'Document saved securely to Vault.';

      setSheetOpen(false);
      setEditingDoc(null);
      showBanner('success', msg);
    } catch {
      setFormError(
        isBn
          ? 'সংরক্ষণ করার সময় সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
          : 'An error occurred while saving. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (doc: VaultDocument) => {
    if (isReadOnlyDemo) {
      showBanner(
        'error',
        isBn
          ? 'ডেমো ভিউতে ডকুমেন্ট মুছে ফেলা যায় না।'
          : 'Deleting documents is disabled in read-only demo view.'
      );
      return;
    }

    setIsDeleting(true);
    try {
      await deleteVaultDocument(doc.id);
      setSelectedDoc(null);
      setConfirmDeleteId(null);

      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
      setUndoDoc(doc);
      undoTimerRef.current = window.setTimeout(() => setUndoDoc(null), 8000);
    } catch {
      showBanner(
        'error',
        isBn ? 'ডকুমেন্ট মুছতে সমস্যা হয়েছে।' : 'Could not delete the document.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUndoDelete = async () => {
    if (!undoDoc) return;
    const toRestore = undoDoc;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoDoc(null);
    try {
      await saveVaultDocument({
        title: toRestore.title,
        category: toRestore.category,
        fileName: toRestore.fileName,
        fileType: toRestore.fileType,
        fileSize: toRestore.fileSize,
        fileData: toRestore.fileData,
        issueDate: toRestore.issueDate,
        notes: toRestore.notes,
      });
      showBanner(
        'success',
        isBn ? 'ডকুমেন্ট পুনরুদ্ধার করা হয়েছে।' : 'Document restored.'
      );
    } catch {
      showBanner(
        'error',
        isBn ? 'পুনরুদ্ধার করতে সমস্যা হয়েছে।' : 'Failed to restore document.'
      );
    }
  };

  const notesRemaining = useMemo(() => {
    const usedLen = serializeVaultNotesMeta({
      cleanNotes: draftNotes,
      expiryDate: draftExpiryDate,
      docNumber: draftNumber,
    }).length;
    return Math.max(0, VAULT_MAX_NOTES_LENGTH - usedLen);
  }, [draftNotes, draftExpiryDate, draftNumber]);

  const formatExpiryBadgeText = (status: 'expired' | 'expiring_soon', days: number | null) => {
    if (status === 'expired') {
      const absDays = Math.abs(days ?? 0);
      if (absDays === 0) return isBn ? 'আজ মেয়াদ শেষ' : 'Expired today';
      return isBn
        ? `${fmtNum(absDays)} দিন আগে মেয়াদ শেষ`
        : `Expired ${absDays}d ago`;
    }
    if ((days ?? 0) === 0) return isBn ? 'আজ শেষ দিন' : 'Expires today';
    return isBn ? `${fmtNum(days ?? 0)} দিন বাকি` : `${days}d left`;
  };

  const selectedMeta = selectedDoc ? parseVaultDocMeta(selectedDoc, todayISO) : null;

  return (
    <div className="w-full space-y-[14px] pb-6 text-[#1F2937] dark:text-slate-100">
      {/* Emerald Hero Summary Strip */}
      <section
        className="rounded-[24px] p-[18px] text-white shadow-sm"
        style={{
          background: 'linear-gradient(135deg, #064E3B 0%, #047857 58%, #059669 100%)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-100 text-[14px] font-medium">
              <FolderLock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isBn ? 'ব্যক্তিগত ডকুমেন্ট ভল্ট' : 'Private Document Vault'}</span>
            </div>

            {isLoading ? (
              <div className="space-y-2 py-1">
                <div className="h-7 w-44 rounded-lg bg-white/20 wow-shimmer" />
                <div className="h-5 w-52 rounded-lg bg-white/15 wow-shimmer" />
              </div>
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
                <p className="text-[20px] sm:text-[22px] font-bold tracking-tight">
                  {isBn
                    ? `মোট ডকুমেন্ট ${fmtNum(animTotal)}টি`
                    : `${animTotal} ${animTotal === 1 ? 'document' : 'documents'}`}
                </p>
                <span className="text-[14px] sm:text-[15px] text-emerald-50 font-medium">
                  {isBn
                    ? `মেয়াদ শেষের কাছাকাছি ${fmtNum(animAlerts)}টি`
                    : `${animAlerts} expiring soon / expired`}
                </span>
              </div>
            )}

            <p className="text-[14px] text-emerald-100/95 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-200" aria-hidden="true" />
              <span>
                {isBn
                  ? 'শুধু আপনার অ্যাকাউন্ট থেকেই দেখা যায়।'
                  : 'Private to your account only.'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={openAddSheet}
            disabled={isReadOnlyDemo}
            className="min-h-[48px] px-5 rounded-[16px] bg-white text-[#064E3B] hover:bg-[#FFFBF2] disabled:opacity-60 font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{isBn ? 'ডকুমেন্ট যোগ করুন' : 'Add Document'}</span>
          </button>
        </div>
      </section>

      {/* Honest status banner */}
      {pageBanner && (
        <div
          role="status"
          className={`rounded-[20px] px-4 py-3 border text-[14px] font-medium flex items-center justify-between gap-3 wow-fade-rise ${
            pageBanner.kind === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 border-red-200 text-[#DC2626] dark:bg-red-950/40 dark:border-red-800 dark:text-red-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {pageBanner.kind === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{pageBanner.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setPageBanner(null)}
            aria-label={isBn ? 'বার্তা বন্ধ করুন' : 'Dismiss message'}
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Expiry Alerts Card — ONLY shown when real expiry dates exist within 30 days or past */}
      {!isLoading && alerts.length > 0 && (
        <section
          aria-label={isBn ? 'মেয়াদ সতর্কতা' : 'Expiry alerts'}
          className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#FCD34D] dark:border-amber-800/70 space-y-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <h2 className="text-[16px] font-bold text-[#1F2937] dark:text-white">
              {isBn
                ? `মেয়াদ সতর্কতা (${fmtNum(alerts.length)}টি)`
                : `Expiry Alerts (${alerts.length})`}
            </h2>
          </div>
          <ul className="divide-y divide-amber-100 dark:divide-slate-800">
            {alerts.map(({ doc, meta }) => {
              const expired = meta.expiryStatus === 'expired';
              return (
                <li key={doc.id}>
                  <button
                    type="button"
                    onClick={() => openDetail(doc)}
                    className="w-full min-h-[48px] py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FFFBF2] dark:hover:bg-slate-800/60 rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#1F2937] dark:text-slate-100 truncate">
                        {doc.title}
                      </p>
                      <p className="text-[14px] text-[#374151] dark:text-slate-400">
                        {formatDateWithWeekday(meta.expiryDate, lang)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[14px] font-bold px-2.5 py-1 rounded-xl ${
                        expired
                          ? 'bg-red-50 text-[#DC2626] border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800'
                          : 'bg-amber-50 text-amber-800 border border-[#F59E0B]/50 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700'
                      }`}
                    >
                      {formatExpiryBadgeText(
                        expired ? 'expired' : 'expiring_soon',
                        meta.daysUntilExpiry
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Search + Category Filter Chips */}
      <section className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3">
        <div className="relative">
          <Search
            className="w-5 h-5 text-[#6B7280] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isBn ? 'ডকুমেন্টের নাম দিয়ে খুঁজুন' : 'Search by document name'}
            aria-label={isBn ? 'ডকুমেন্ট খুঁজুন' : 'Search documents'}
            className="w-full min-h-[48px] pl-11 pr-10 rounded-[16px] border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#059669]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={isBn ? 'অনুসন্ধান মুছুন' : 'Clear search'}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
          role="tablist"
          aria-label={isBn ? 'ডকুমেন্টের ধরন' : 'Document categories'}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeChip === 'all'}
            onClick={() => setActiveChip('all')}
            className={`min-h-[44px] px-4 rounded-xl text-[14px] font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
              activeChip === 'all'
                ? 'bg-[#064E3B] border-[#064E3B] text-white dark:bg-emerald-600 dark:border-emerald-600'
                : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] hover:bg-[#ECFDF5] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
            }`}
          >
            {isBn ? 'সব' : 'All'}
          </button>

          {categoryList.map((cat) => {
            const active = activeChip === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveChip(cat)}
                className={`min-h-[44px] px-4 rounded-xl text-[14px] font-semibold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#064E3B] border-[#064E3B] text-white dark:bg-emerald-600 dark:border-emerald-600'
                    : 'bg-[#FFFBF2] border-[#D1FAE5] text-[#374151] hover:bg-[#ECFDF5] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                }`}
              >
                {getVaultCategoryLabel(cat, lang)}
              </button>
            );
          })}
        </div>
      </section>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-[14px]" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3"
            >
              <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-slate-800 wow-shimmer" />
              <div className="h-5 w-4/5 rounded-lg bg-slate-100 dark:bg-slate-800 wow-shimmer" />
              <div className="h-4 w-3/5 rounded-lg bg-slate-100 dark:bg-slate-800 wow-shimmer" />
              <div className="h-4 w-full rounded-lg bg-slate-100 dark:bg-slate-800 wow-shimmer" />
            </div>
          ))}
        </div>
      ) : visibleDocs.length === 0 ? (
        /* Clean Empty State — Zero Demo Docs */
        <section className="rounded-[24px] p-8 sm:p-10 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-[20px] bg-[#ECFDF5] dark:bg-emerald-950/60 flex items-center justify-center text-[#059669] dark:text-emerald-400">
            <FolderLock className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-[18px] font-bold text-[#1F2937] dark:text-white">
              {isBn ? 'এখনো কোনো ডকুমেন্ট নেই' : 'No documents saved yet'}
            </h2>
            <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
              {isBn
                ? 'জাতীয় পরিচয়পত্র, পে-স্লিপ, নিয়োগপত্র বা সার্টিফিকেট এখানে নিরাপদে রাখুন। এসব শুধু আপনার অ্যাকাউন্ট থেকেই দেখা যাবে।'
                : 'Store your National ID, payslips, appointment letters, or certificates safely here. Only your account can access them.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openAddSheet}
            disabled={isReadOnlyDemo}
            className="min-h-[48px] px-6 rounded-[16px] bg-[#064E3B] hover:bg-[#047857] disabled:opacity-60 text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            <span>{isBn ? 'প্রথম ডকুমেন্ট যোগ করুন' : 'Add First Document'}</span>
          </button>
        </section>
      ) : filteredDocs.length === 0 ? (
        /* Search / filter returned 0 */
        <section className="rounded-[24px] p-8 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-center space-y-3">
          <p className="text-[15px] font-semibold text-[#1F2937] dark:text-white">
            {isBn ? 'মিল থাকা কোনো ডকুমেন্ট পাওয়া যায়নি।' : 'No matching documents found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveChip('all');
              setSearchQuery('');
            }}
            className="min-h-[48px] px-5 rounded-[16px] border border-[#059669] text-[#064E3B] dark:text-emerald-300 font-semibold text-[14px] hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/50 cursor-pointer"
          >
            {isBn ? 'সব ডকুমেন্ট দেখান' : 'Show All Documents'}
          </button>
        </section>
      ) : (
        /* 2-column compact grid on mobile 375px, 3 columns on desktop */
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-[14px]">
          {filteredDocs.map((doc) => {
            const Icon = getCategoryIcon(doc.category);
            const meta = parseVaultDocMeta(doc, todayISO);
            const masked = maskSensitiveNumber(meta.docNumber);
            const showExpiryBadge =
              meta.expiryStatus === 'expired' || meta.expiryStatus === 'expiring_soon';

            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => openDetail(doc)}
                data-testid={`vault-card-${doc.id}`}
                className="group text-left rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 hover:border-[#059669] dark:hover:border-emerald-600 shadow-xs hover:shadow-sm transition-all flex flex-col gap-2.5 min-h-[164px] cursor-pointer overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="w-10 h-10 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  {showExpiryBadge && (
                    <span
                      className={`text-[12px] sm:text-[13px] font-bold px-2 py-0.5 rounded-lg border shrink-0 max-w-[96px] truncate ${
                        meta.expiryStatus === 'expired'
                          ? 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
                          : 'bg-amber-50 text-amber-800 border-[#F59E0B]/60 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700'
                      }`}
                    >
                      {meta.expiryStatus === 'expired'
                        ? isBn
                          ? 'মেয়াদ শেষ'
                          : 'Expired'
                        : isBn
                          ? `${fmtNum(Math.max(0, meta.daysUntilExpiry ?? 0))} দিন`
                          : `${Math.max(0, meta.daysUntilExpiry ?? 0)}d`}
                    </span>
                  )}
                </div>

                <div className="min-w-0 w-full space-y-1">
                  <h3 className="text-[15px] font-bold text-[#1F2937] dark:text-white leading-snug line-clamp-2 break-words">
                    {doc.title}
                  </h3>
                  <p className="text-[14px] text-[#059669] dark:text-emerald-400 font-medium truncate">
                    {getVaultCategoryLabel(doc.category, lang)}
                  </p>
                </div>

                <div className="mt-auto pt-1 space-y-1 w-full">
                  <p className="text-[13px] sm:text-[14px] text-[#374151] dark:text-slate-300 leading-tight line-clamp-2 break-words">
                    {formatDateWithWeekday(doc.issueDate, lang)}
                  </p>
                  {masked && (
                    <p
                      className="text-[13px] sm:text-[14px] font-mono text-[#374151] dark:text-slate-300 truncate"
                      data-testid={`vault-masked-${doc.id}`}
                    >
                      {masked}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detail Sheet Modal */}
      {selectedDoc && selectedMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => {
            setSelectedDoc(null);
            setConfirmDeleteId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedDoc.title}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[540px] max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  {React.createElement(getCategoryIcon(selectedDoc.category), {
                    className: 'w-5 h-5',
                  })}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[18px] font-bold text-[#1F2937] dark:text-white leading-snug break-words">
                    {selectedDoc.title}
                  </h2>
                  <p className="text-[14px] text-[#059669] dark:text-emerald-400 font-medium">
                    {getVaultCategoryLabel(selectedDoc.category, lang)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDoc(null);
                  setConfirmDeleteId(null);
                }}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 inline-flex items-center justify-center text-[#374151] dark:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* File Preview */}
            {selectedDoc.fileData && (
              <div className="rounded-[20px] overflow-hidden border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-950">
                {isImageDoc(selectedDoc) ? (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setZoomScale(1);
                        setZoomOpen(true);
                      }}
                      className="block w-full cursor-pointer group"
                      aria-label={isBn ? 'বড় করে ছবি দেখুন' : 'View full screen image'}
                    >
                      <img
                        src={selectedDoc.fileData}
                        alt={selectedDoc.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full max-h-[260px] object-contain bg-slate-50 dark:bg-slate-950"
                      />
                      <span className="absolute bottom-3 right-3 min-h-[40px] px-3 rounded-xl bg-black/70 text-white text-[14px] font-medium inline-flex items-center gap-1.5">
                        <Maximize2 className="w-4 h-4" aria-hidden="true" />
                        <span>{isBn ? 'বড় করে দেখুন' : 'Zoom'}</span>
                      </span>
                    </button>
                  </div>
                ) : isPdfDoc(selectedDoc) ? (
                  <div className="space-y-2 p-2">
                    <iframe
                      title={selectedDoc.title}
                      src={selectedDoc.fileData}
                      className="w-full h-[260px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                    />
                    <p className="text-[14px] text-[#374151] dark:text-slate-300 px-2 pb-1">
                      {isBn
                        ? 'মোবাইলে PDF পুরো দেখতে নিচের ডাউনলোড বাটন ব্যবহার করুন।'
                        : 'Use Download below if your mobile browser cannot preview PDF inline.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-6 text-center text-[14px] text-[#374151] dark:text-slate-300">
                    {selectedDoc.fileName}
                  </div>
                )}
              </div>
            )}

            {/* Metadata Card */}
            <div className="rounded-[20px] p-4 bg-white dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-3 text-[14px]">
              <div className="flex items-start justify-between gap-3">
                <span className="text-[#374151] dark:text-slate-400">
                  {isBn ? 'তারিখ' : 'Date'}
                </span>
                <span className="font-semibold text-[#1F2937] dark:text-white text-right">
                  {formatDateWithWeekday(selectedDoc.issueDate, lang)}
                </span>
              </div>

              {selectedMeta.expiryDate && (
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#374151] dark:text-slate-400">
                    {isBn ? 'মেয়াদ উত্তীর্ণের তারিখ' : 'Expiry Date'}
                  </span>
                  <div className="text-right space-y-1">
                    <p className="font-semibold text-[#1F2937] dark:text-white">
                      {formatDateWithWeekday(selectedMeta.expiryDate, lang)}
                    </p>
                    {(selectedMeta.expiryStatus === 'expired' ||
                      selectedMeta.expiryStatus === 'expiring_soon') && (
                      <span
                        className={`inline-block text-[13px] font-bold px-2 py-0.5 rounded-lg border ${
                          selectedMeta.expiryStatus === 'expired'
                            ? 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800'
                            : 'bg-amber-50 text-amber-800 border-[#F59E0B]/60 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700'
                        }`}
                      >
                        {formatExpiryBadgeText(
                          selectedMeta.expiryStatus,
                          selectedMeta.daysUntilExpiry
                        )}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {selectedMeta.docNumber && (
                <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-700">
                  <div className="min-w-0">
                    <p className="text-[#374151] dark:text-slate-400">
                      {isBn ? 'ডকুমেন্ট নম্বর' : 'Document Number'}
                    </p>
                    <p
                      className="font-mono font-bold text-[15px] text-[#1F2937] dark:text-white break-all"
                      data-testid="vault-detail-number"
                    >
                      {revealNumber
                        ? selectedMeta.docNumber
                        : maskSensitiveNumber(selectedMeta.docNumber)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevealNumber((r) => !r)}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#D1FAE5] dark:border-slate-600 bg-[#ECFDF5] dark:bg-slate-700 text-[#064E3B] dark:text-emerald-200 font-semibold text-[14px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {revealNumber ? (
                      <>
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                        <span>{isBn ? 'লুকান' : 'Hide'}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" aria-hidden="true" />
                        <span>{isBn ? 'দেখুন' : 'Reveal'}</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <span className="text-[#374151] dark:text-slate-400">
                  {isBn ? 'ফাইল' : 'File'}
                </span>
                <span className="text-[#1F2937] dark:text-slate-200 text-right break-all">
                  {selectedDoc.fileName} ({formatFileSizeLabel(selectedDoc.fileSize, lang)})
                </span>
              </div>

              {selectedMeta.cleanNotes && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1">
                  <p className="text-[#374151] dark:text-slate-400">
                    {isBn ? 'নোট' : 'Note'}
                  </p>
                  <p className="text-[#1F2937] dark:text-slate-100 whitespace-pre-wrap">
                    {selectedMeta.cleanNotes}
                  </p>
                </div>
              )}
            </div>

            {/* Family Share — Honestly Disabled for Security */}
            <div className="rounded-[20px] p-4 bg-white dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
              <button
                type="button"
                disabled
                aria-disabled="true"
                data-testid="vault-family-share-disabled"
                className="w-full min-h-[48px] px-4 rounded-[14px] border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[#374151] dark:text-slate-300 text-[14px] font-semibold inline-flex items-center justify-center gap-2 opacity-75 cursor-not-allowed"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isBn
                    ? 'পরিবারের সাথে শেয়ার (এখন বন্ধ আছে)'
                    : 'Family Share (Currently Disabled)'}
                </span>
              </button>
              <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                {isBn
                  ? 'নিরাপত্তার কারণে ভল্টের প্রতিটি ডকুমেন্ট শুধু আপনার অ্যাকাউন্টেই সীমাবদ্ধ। বর্তমান ডাটাবেস নিরাপত্তা নিয়মে আলাদা শেয়ার লিংক তৈরি করার ব্যবস্থা না থাকায় এই সুবিধা বন্ধ রাখা হয়েছে।'
                  : 'For your privacy, documents are strictly restricted to your own account under current database security rules. Family share links are intentionally disabled so no document becomes public.'}
              </p>
            </div>

            {/* Primary Actions */}
            <div className="grid grid-cols-2 gap-3">
              {selectedDoc.fileData ? (
                <a
                  href={selectedDoc.fileData}
                  download={selectedDoc.fileName}
                  className="min-h-[48px] px-4 rounded-[16px] bg-[#064E3B] hover:bg-[#047857] text-white font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>{isBn ? 'ডাউনলোড' : 'Download'}</span>
                </a>
              ) : (
                <div />
              )}

              <button
                type="button"
                disabled={isReadOnlyDemo}
                onClick={() => openEditSheet(selectedDoc)}
                className="min-h-[48px] px-4 rounded-[16px] border border-[#059669] bg-white dark:bg-slate-800 text-[#064E3B] dark:text-emerald-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-700 disabled:opacity-60 font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Edit2 className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
              </button>
            </div>

            {/* Delete with Inline Confirmation */}
            {confirmDeleteId === selectedDoc.id ? (
              <div className="rounded-[18px] p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 space-y-3">
                <p className="text-[14px] font-semibold text-[#DC2626] dark:text-red-300">
                  {isBn
                    ? `“${selectedDoc.title}” ডকুমেন্টটি মুছে ফেলবেন? পরে আনডু করা যাবে।`
                    : `Delete “${selectedDoc.title}”? You can undo right after.`}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setConfirmDeleteId(null)}
                    className="min-h-[48px] rounded-[14px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[#1F2937] dark:text-slate-100 font-semibold text-[14px] cursor-pointer"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => handleConfirmDelete(selectedDoc)}
                    className="min-h-[48px] rounded-[14px] bg-[#DC2626] hover:bg-red-700 text-white font-semibold text-[14px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isDeleting
                        ? isBn
                          ? 'মুছছে...'
                          : 'Deleting...'
                        : isBn
                          ? 'হ্যাঁ, মুছুন'
                          : 'Yes, Delete'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isReadOnlyDemo}
                onClick={() => setConfirmDeleteId(selectedDoc.id)}
                className="w-full min-h-[48px] px-4 rounded-[16px] border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 text-[#DC2626] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60 font-semibold text-[14px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'ডকুমেন্ট মুছুন' : 'Delete Document'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Pinch-Zoom Image Viewer */}
      {zoomOpen && selectedDoc && isImageDoc(selectedDoc) && selectedDoc.fileData && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? 'ডকুমেন্ট ছবি ভিউয়ার' : 'Document image viewer'}
        >
          <div className="flex items-center justify-between gap-2 p-3 sm:p-4 bg-black/70 border-b border-white/10">
            <p className="text-white text-[15px] font-semibold truncate">{selectedDoc.title}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(0.75, Number((s - 0.5).toFixed(2))))}
                aria-label={isBn ? 'ছোট করুন' : 'Zoom out'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(4, Number((s + 0.5).toFixed(2))))}
                aria-label={isBn ? 'বড় করুন' : 'Zoom in'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close viewer'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white/20 hover:bg-white/30 text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-auto flex items-center justify-center p-4"
            style={{ touchAction: 'pinch-zoom pan-x pan-y' }}
          >
            <img
              src={selectedDoc.fileData}
              alt={selectedDoc.title}
              loading="lazy"
              decoding="async"
              className="max-w-none transition-transform duration-150 origin-center rounded-lg"
              style={{
                width: `${Math.round(zoomScale * 100)}%`,
                maxWidth: zoomScale <= 1 ? '100%' : 'none',
              }}
            />
          </div>
        </div>
      )}

      {/* Add / Edit Step-by-Step Sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={closeSheet}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={
              editingDoc
                ? isBn
                  ? 'ডকুমেন্ট সম্পাদনা'
                  : 'Edit Document'
                : isBn
                  ? 'নতুন ডকুমেন্ট যোগ করুন'
                  : 'Add New Document'
            }
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSave}
            className="w-full sm:max-w-[540px] max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
              <h2 className="text-[18px] font-bold text-[#1F2937] dark:text-white flex items-center gap-2">
                <FolderLock className="w-5 h-5 text-[#059669]" aria-hidden="true" />
                <span>
                  {editingDoc
                    ? isBn
                      ? 'ডকুমেন্ট সম্পাদনা'
                      : 'Edit Document'
                    : isBn
                      ? 'নতুন ডকুমেন্ট যোগ করুন'
                      : 'Add New Document'}
                </span>
              </h2>
              <button
                type="button"
                onClick={closeSheet}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 inline-flex items-center justify-center text-[#374151] dark:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Upfront Upload Limits */}
            <div className="rounded-[16px] p-3.5 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800 text-[14px] text-[#065F46] dark:text-emerald-200 flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {isBn
                  ? 'অনুমোদিত ফাইল: JPG, PNG, WebP বা PDF · সর্বোচ্চ ৫১২ KB। ডকুমেন্ট শুধু আপনার অ্যাকাউন্টেই সুরক্ষিত থাকবে।'
                  : 'Allowed files: JPG, PNG, WebP or PDF · max 512 KB. Files remain private to your account.'}
              </span>
            </div>

            {/* Step 1: Category */}
            <div className="space-y-1.5">
              <label
                htmlFor="vault-category"
                className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100"
              >
                {isBn ? '১. ডকুমেন্টের ধরন' : '1. Category'}
              </label>
              <select
                id="vault-category"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as DocumentCategory)}
                className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white"
              >
                {categoryList.map((cat) => (
                  <option key={cat} value={cat}>
                    {getVaultCategoryLabel(cat, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Document Name */}
            <div className="space-y-1.5">
              <label
                htmlFor="vault-title"
                className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100"
              >
                {isBn ? '২. ডকুমেন্টের নাম' : '2. Document Name'}
              </label>
              <input
                id="vault-title"
                type="text"
                maxLength={120}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder={
                  isBn ? 'যেমন: আমার জাতীয় পরিচয়পত্র' : 'e.g. National ID Card'
                }
                className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white placeholder:text-[#6B7280]"
              />
            </div>

            {/* Step 3: Optional Number */}
            <div className="space-y-1.5">
              <label
                htmlFor="vault-number"
                className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100"
              >
                {isBn
                  ? '৩. ডকুমেন্ট নম্বর (ঐচ্ছিক)'
                  : '3. Document Number (Optional)'}
              </label>
              <input
                id="vault-number"
                type="text"
                maxLength={32}
                value={draftNumber}
                onChange={(e) => setDraftNumber(e.target.value)}
                placeholder={isBn ? 'তালিকায় শেষ ৪ ডিজিট দেখাবে' : 'Last 4 digits shown in list'}
                className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white placeholder:text-[#6B7280]"
              />
            </div>

            {/* Step 4: File or Camera Capture */}
            <div className="space-y-2">
              <p className="text-[14px] font-semibold text-[#1F2937] dark:text-slate-100">
                {isBn ? '৪. ছবি বা PDF ফাইল' : '4. Photo or PDF File'}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="min-h-[48px] px-3 rounded-[14px] border border-[#059669] bg-white dark:bg-slate-800 text-[#064E3B] dark:text-emerald-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-700 text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer text-center">
                  <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isBn ? 'ফাইল বাছুন' : 'Choose File'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </label>

                <label className="min-h-[48px] px-3 rounded-[14px] border border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-200 hover:bg-[#D1FAE5] dark:hover:bg-emerald-900/60 text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer text-center">
                  <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{isBn ? 'ক্যামেরায় তুলুন' : 'Take Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Real FileReader Progress */}
              {isReadingFile && readProgress !== null && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[14px] text-[#374151] dark:text-slate-300">
                    <span>{isBn ? 'ফাইল পড়া হচ্ছে...' : 'Reading file...'}</span>
                    <span className="font-semibold">{fmtNum(readProgress)}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-emerald-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#059669] transition-all duration-150"
                      style={{ width: `${readProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {draftFile && !isReadingFile && (
                <div className="rounded-[14px] px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-[#A7F3D0] dark:border-emerald-800 flex items-center justify-between gap-2 text-[14px]">
                  <span className="truncate font-medium text-[#065F46] dark:text-emerald-200">
                    {draftFile.fileName} ({formatFileSizeLabel(draftFile.fileSize, lang)})
                  </span>
                  <CheckCircle2
                    className="w-5 h-5 text-[#059669] shrink-0"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>

            {/* Step 5: Document Date (defaults to TODAY with weekday) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100">
                  {isBn ? '৫. ডকুমেন্টের তারিখ' : '5. Document Date'}
                </label>
                <DateInputDMY
                  value={draftIssueDate}
                  lang={lang}
                  onChange={setDraftIssueDate}
                  className="w-full min-h-[48px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px]"
                />
                <p
                  className="text-[14px] text-[#374151] dark:text-slate-300"
                  data-testid="vault-issue-date-weekday"
                >
                  {formatDateWithWeekday(draftIssueDate, lang)}
                </p>
              </div>

              {/* Step 6: Optional Expiry Date */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100">
                    {isBn ? '৬. মেয়াদ শেষ (ঐচ্ছিক)' : '6. Expiry (Optional)'}
                  </label>
                  {draftExpiryDate && (
                    <button
                      type="button"
                      onClick={() => setDraftExpiryDate('')}
                      className="text-[14px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                    >
                      {isBn ? 'মুছুন' : 'Clear'}
                    </button>
                  )}
                </div>
                <DateInputDMY
                  value={draftExpiryDate}
                  lang={lang}
                  onChange={setDraftExpiryDate}
                  className="w-full min-h-[48px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px]"
                />
                {draftExpiryDate && (
                  <p className="text-[14px] text-[#374151] dark:text-slate-300 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                    <span>{formatDateWithWeekday(draftExpiryDate, lang)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Step 7: Optional Note */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="vault-notes"
                  className="block text-[14px] font-semibold text-[#1F2937] dark:text-slate-100"
                >
                  {isBn ? '৭. নোট (ঐচ্ছিক)' : '7. Note (Optional)'}
                </label>
                <span className="text-[13px] text-[#374151] dark:text-slate-400">
                  {isBn
                    ? `বাকি ${fmtNum(notesRemaining)} অক্ষর`
                    : `${notesRemaining} chars left`}
                </span>
              </div>
              <textarea
                id="vault-notes"
                rows={2}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder={isBn ? 'দরকারি কোনো তথ্য লিখুন' : 'Add optional notes'}
                className="w-full px-3.5 py-2.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] text-[#1F2937] dark:text-white placeholder:text-[#6B7280]"
              />
            </div>

            {/* Honest Error / Success Feedback */}
            {formError && (
              <div
                role="alert"
                data-testid="vault-form-error"
                className="rounded-[14px] p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-[14px] font-medium text-[#DC2626] dark:text-red-300 flex items-start gap-2"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {formSuccess && (
              <div
                role="status"
                className="rounded-[14px] p-3.5 bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800 text-[14px] font-medium text-[#065F46] dark:text-emerald-200 flex items-start gap-2"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{formSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving || isReadingFile || isReadOnlyDemo}
              className="w-full min-h-[48px] rounded-[16px] bg-[#064E3B] hover:bg-[#047857] disabled:opacity-60 text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>
                {isSaving
                  ? isBn
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving...'
                  : editingDoc
                    ? isBn
                      ? 'পরিবর্তন সংরক্ষণ করুন'
                      : 'Save Changes'
                    : isBn
                      ? 'ভল্টে সংরক্ষণ করুন'
                      : 'Save to Vault'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* Undo Delete Toast */}
      {undoDoc && (
        <div
          role="status"
          className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-32px)] max-w-[440px] rounded-[18px] bg-[#1F2937] text-white px-4 py-3 shadow-lg flex items-center justify-between gap-3 wow-fade-rise"
        >
          <p className="text-[14px] truncate">
            {isBn
              ? `“${undoDoc.title}” মুছে ফেলা হয়েছে।`
              : `Deleted “${undoDoc.title}”.`}
          </p>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold text-[14px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{isBn ? 'ফিরিয়ে আনুন' : 'Undo'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
