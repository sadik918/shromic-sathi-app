import type { DocumentCategory, Language, VaultDocument } from '../types';
import { isInternalTrackerVaultDoc } from './expensesV2';
import { toBengaliDigits } from './subscriptionLogic';

export const VAULT_MAX_FILE_BYTES = 512 * 1024; // 512 KB (matches firestore.rules isValidVaultDocument)
export const VAULT_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const VAULT_MAX_NOTES_LENGTH = 300; // matches firestore.rules

export type VaultCategoryChipId = 'all' | DocumentCategory;

export interface VaultCategoryMeta {
  id: DocumentCategory;
  labelBn: string;
  labelEn: string;
}

export const VAULT_CATEGORY_META: Record<DocumentCategory, VaultCategoryMeta> = {
  id_card: {
    id: 'id_card',
    labelBn: 'জাতীয় পরিচয়পত্র',
    labelEn: 'National ID',
  },
  payslip: {
    id: 'payslip',
    labelBn: 'পে-স্লিপ',
    labelEn: 'Payslip',
  },
  appointment_letter: {
    id: 'appointment_letter',
    labelBn: 'নিয়োগপত্র',
    labelEn: 'Appointment Letter',
  },
  increment_letter: {
    id: 'increment_letter',
    labelBn: 'সার্টিফিকেট',
    labelEn: 'Certificate',
  },
  leave_approval: {
    id: 'leave_approval',
    labelBn: 'ছুটির অনুমোদনপত্র',
    labelEn: 'Leave Approval',
  },
  other: {
    id: 'other',
    labelBn: 'অন্যান্য',
    labelEn: 'Other',
  },
};

export const PRIMARY_VAULT_CATEGORIES: DocumentCategory[] = [
  'id_card',
  'payslip',
  'appointment_letter',
  'increment_letter',
  'other',
];

export interface ParsedVaultDocMeta {
  cleanNotes: string;
  expiryDate: string; // YYYY-MM-DD or ''
  docNumber: string; // raw number or ''
  daysUntilExpiry: number | null;
  expiryStatus: 'none' | 'ok' | 'expiring_soon' | 'expired';
}

export interface VaultFileValidationResult {
  ok: boolean;
  errorMsg?: string;
}

const EXPIRY_TAG_RE = /\[মেয়াদ:(\d{4}-\d{2}-\d{2})\]/;
const NUMBER_TAG_RE = /\[নং:([^\]]{1,40})\]/;

export function getVaultCategoryLabel(category: DocumentCategory | string, lang: Language = 'bn'): string {
  const meta = VAULT_CATEGORY_META[category as DocumentCategory] || VAULT_CATEGORY_META.other;
  return lang === 'bn' ? meta.labelBn : meta.labelEn;
}

export function buildVaultCategoryChips(docs: VaultDocument[]): DocumentCategory[] {
  const list = [...PRIMARY_VAULT_CATEGORIES];
  const hasLeaveApproval = docs.some((d) => !isInternalTrackerVaultDoc(d) && d.category === 'leave_approval');
  if (hasLeaveApproval) {
    list.splice(4, 0, 'leave_approval');
  }
  return list;
}

/**
 * Computes day difference (expiry - today) in whole calendar days using UTC midnight
 * so DST or timezone offsets never skew expiry warnings by a day.
 */
export function diffCalendarDays(todayISO: string, targetISO: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayISO) || !/^\d{4}-\d{2}-\d{2}$/.test(targetISO)) {
    return null;
  }
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const [ey, em, ed] = targetISO.split('-').map(Number);
  const tMs = Date.UTC(ty, tm - 1, td);
  const eMs = Date.UTC(ey, em - 1, ed);
  return Math.round((eMs - tMs) / 86400000);
}

/** Masks sensitive document numbers (NID/passport) showing only the last 4 characters. */
export function maskSensitiveNumber(raw: string | undefined | null): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const compact = clean.replace(/\s+/g, '');
  if (compact.length <= 4) {
    return `••••${compact}`;
  }
  const last4 = compact.slice(-4);
  const maskLen = Math.min(8, Math.max(4, compact.length - 4));
  return `${'•'.repeat(maskLen)}${last4}`;
}

/** Serializes optional expiryDate and docNumber inside `notes` (strictly <= 300 chars for firestore.rules). */
export function serializeVaultNotesMeta(params: {
  cleanNotes?: string;
  expiryDate?: string;
  docNumber?: string;
}): string {
  const tags: string[] = [];
  const expiry = (params.expiryDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    tags.push(`[মেয়াদ:${expiry}]`);
  }
  const num = (params.docNumber || '').replace(/[\[\]]/g, '').trim().slice(0, 32);
  if (num) {
    tags.push(`[নং:${num}]`);
  }
  const prefix = tags.join(' ');
  const body = (params.cleanNotes || '').replace(EXPIRY_TAG_RE, '').replace(NUMBER_TAG_RE, '').trim();
  const combined = prefix ? (body ? `${prefix} ${body}` : prefix) : body;
  return combined.slice(0, VAULT_MAX_NOTES_LENGTH);
}

/** Parses optional metadata tags out of `doc.notes` safely, keeping legacy notes intact. */
export function parseVaultDocMeta(
  doc: Pick<VaultDocument, 'notes'>,
  todayISO: string
): ParsedVaultDocMeta {
  const raw = doc.notes || '';
  const expMatch = raw.match(EXPIRY_TAG_RE);
  const numMatch = raw.match(NUMBER_TAG_RE);

  const expiryDate = expMatch?.[1] || '';
  const docNumber = (numMatch?.[1] || '').trim();
  const cleanNotes = raw.replace(EXPIRY_TAG_RE, '').replace(NUMBER_TAG_RE, '').replace(/\s{2,}/g, ' ').trim();

  if (!expiryDate) {
    return {
      cleanNotes,
      expiryDate: '',
      docNumber,
      daysUntilExpiry: null,
      expiryStatus: 'none',
    };
  }

  const days = diffCalendarDays(todayISO, expiryDate);
  if (days === null) {
    return {
      cleanNotes,
      expiryDate: '',
      docNumber,
      daysUntilExpiry: null,
      expiryStatus: 'none',
    };
  }

  if (days < 0) {
    return {
      cleanNotes,
      expiryDate,
      docNumber,
      daysUntilExpiry: days,
      expiryStatus: 'expired',
    };
  }

  if (days <= 30) {
    return {
      cleanNotes,
      expiryDate,
      docNumber,
      daysUntilExpiry: days,
      expiryStatus: 'expiring_soon',
    };
  }

  return {
    cleanNotes,
    expiryDate,
    docNumber,
    daysUntilExpiry: days,
    expiryStatus: 'ok',
  };
}

export function validateVaultUploadFile(
  file: { name: string; type: string; size: number },
  lang: Language = 'bn'
): VaultFileValidationResult {
  const mime = (file.type || '').toLowerCase();
  const nameLower = (file.name || '').toLowerCase();
  const allowedByExt = /\.(jpe?g|png|webp|pdf)$/.test(nameLower);
  const allowedByMime = (VAULT_ALLOWED_MIME_TYPES as readonly string[]).includes(mime);

  if (!allowedByMime && !allowedByExt) {
    return {
      ok: false,
      errorMsg:
        lang === 'bn'
          ? 'শুধুমাত্র JPG, PNG, WebP ছবি অথবা PDF ফাইল আপলোড করা যাবে।'
          : 'Only JPG, PNG, WebP images or PDF files are allowed.',
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      errorMsg:
        lang === 'bn'
          ? 'ফাইলটি খালি বা পড়া যাচ্ছে না।'
          : 'The selected file is empty or unreadable.',
    };
  }

  if (file.size > VAULT_MAX_FILE_BYTES) {
    const kb = Math.round(file.size / 1024);
    return {
      ok: false,
      errorMsg:
        lang === 'bn'
          ? `ফাইলের আকার ${toBengaliDigits(kb)} KB — সর্বোচ্চ ৫১২ KB পর্যন্ত অনুমোদিত। ছোট ছবি বা সংকুচিত PDF নির্বাচন করুন।`
          : `File is ${kb} KB — maximum allowed size is 512 KB. Choose a smaller image or PDF.`,
    };
  }

  return { ok: true };
}

export function getUserVisibleVaultDocs(docs: VaultDocument[]): VaultDocument[] {
  return (docs || []).filter((d) => d && !isInternalTrackerVaultDoc(d));
}

export function filterAndSortVaultDocs(
  docs: VaultDocument[],
  chip: VaultCategoryChipId,
  searchQuery: string,
  todayISO: string
): VaultDocument[] {
  const visible = getUserVisibleVaultDocs(docs);
  const q = (searchQuery || '').trim().toLowerCase();

  const filtered = visible.filter((d) => {
    if (chip !== 'all' && d.category !== chip) return false;
    if (q) {
      const hay = `${d.title || ''} ${d.fileName || ''} ${getVaultCategoryLabel(d.category, 'bn')} ${getVaultCategoryLabel(d.category, 'en')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    const ma = parseVaultDocMeta(a, todayISO);
    const mb = parseVaultDocMeta(b, todayISO);
    const rank = (s: ParsedVaultDocMeta['expiryStatus']) =>
      s === 'expired' ? 0 : s === 'expiring_soon' ? 1 : 2;
    const ra = rank(ma.expiryStatus);
    const rb = rank(mb.expiryStatus);
    if (ra !== rb) return ra - rb;
    return (b.issueDate || '').localeCompare(a.issueDate || '');
  });
}

export interface VaultExpiryAlertItem {
  doc: VaultDocument;
  meta: ParsedVaultDocMeta;
}

export function buildVaultExpiryAlerts(
  docs: VaultDocument[],
  todayISO: string
): VaultExpiryAlertItem[] {
  const visible = getUserVisibleVaultDocs(docs);
  return visible
    .map((doc) => ({ doc, meta: parseVaultDocMeta(doc, todayISO) }))
    .filter((item) => item.meta.expiryStatus === 'expired' || item.meta.expiryStatus === 'expiring_soon')
    .sort((a, b) => (a.meta.expiryDate || '').localeCompare(b.meta.expiryDate || ''));
}

export function summarizeVaultCounts(docs: VaultDocument[], todayISO: string): {
  totalDocs: number;
  expiringSoonOrExpiredCount: number;
} {
  const visible = getUserVisibleVaultDocs(docs);
  const alerts = buildVaultExpiryAlerts(visible, todayISO);
  return {
    totalDocs: visible.length,
    expiringSoonOrExpiredCount: alerts.length,
  };
}

export function formatFileSizeLabel(bytes: number, lang: Language = 'bn'): string {
  const kb = Math.max(1, Math.round((Number(bytes) || 0) / 1024));
  return lang === 'bn' ? `${toBengaliDigits(kb)} KB` : `${kb} KB`;
}
