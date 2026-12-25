import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CloudUpload,
  Copy,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { WorkerContact, WorkerContactCategory, WorkShiftPattern } from '../types';

/** Official WhatsApp brand icon (speech bubble + handset) */
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm0 1.67c2.2 0 4.26.86 5.82 2.42a8.22 8.22 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24zm-3.5 4.46c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.87 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57z" />
  </svg>
);
import { loadAdminStore } from '../utils/adminLogic';
import { formatBanglaTime12h } from '../utils/alarmReminderV2';
import {
  deriveBangladeshRMGBreakdownFromGross,
  formatBDT,
  formatNumber,
  formatWhatsAppUrl,
  getSalaryStructure,
  toBengaliDigits,
} from '../utils/calculations';
import {
  mergeTwoContacts,
  normalizeBDPhoneNumber,
  toEnglishDisplayPhone,
} from '../utils/contactDeduplication';
import {
  backupAllContactsToGoogle,
  createContactOnGoogle,
  fetchGoogleContacts,
  getGoogleContactsAccessToken,
} from '../utils/googleContactsService';
import {
  buildAvailableCategoryChips,
  buildFactoryHolidaysForMonth,
  buildSafeTelHref,
  computeVirtualWindow,
  filterAndSortContacts,
  getCanonicalFactorySalarySummary,
  getContactAvatarInitial,
  getContactCategoryLabel,
  resolveCompactEmergencyNumbers,
  resolveSosContact,
  resolveSupervisorQuickCall,
  type ContactFilterChipId,
  type ContactsFactorySubTab,
  type FactoryHolidayItem,
} from '../utils/contactsFactoryV2';
import { formatDateWithWeekday, formatMonthLabel } from '../utils/i18n';
import { DateInputDMY } from './DateInputDMY';
import { JobHistoryAndComparisonSection } from './JobHistoryAndComparisonSection';

const ROW_HEIGHT = 68;
const VIEWPORT_HEIGHT = 480;

function getSosStorageKey(uid?: string): string {
  return `shromik_sathi_sos_contact_id_v1_${uid || 'local'}`;
}

function getFactoryHolidaysStorageKey(uid?: string): string {
  return `shromik_sathi_factory_holidays_v1_${uid || 'local'}`;
}

function loadSosContactId(uid?: string): string | null {
  try {
    return localStorage.getItem(getSosStorageKey(uid)) || null;
  } catch {
    return null;
  }
}

function persistSosContactId(id: string | null, uid?: string): void {
  try {
    if (id) localStorage.setItem(getSosStorageKey(uid), id);
    else localStorage.removeItem(getSosStorageKey(uid));
  } catch {
    // ignore storage errors
  }
}

function loadFactoryHolidays(uid?: string): FactoryHolidayItem[] {
  try {
    const raw = localStorage.getItem(getFactoryHolidaysStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((h) => h && typeof h.id === 'string' && typeof h.date === 'string')
      : [];
  } catch {
    return [];
  }
}

function persistFactoryHolidays(items: FactoryHolidayItem[], uid?: string): void {
  try {
    localStorage.setItem(getFactoryHolidaysStorageKey(uid), JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function shiftMonthYYYYMM(month: string, delta: number): string {
  if (!/^\d{4}-\d{2}$/.test(month)) return month;
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

const CONTACT_CATEGORY_CHOICES: ReadonlyArray<{
  id: 'factory' | 'emergency' | 'family' | 'other';
  categoryValue: WorkerContactCategory;
  customCategory?: string;
  labelBn: string;
  labelEn: string;
}> = [
  { id: 'factory', categoryValue: 'supervisor', labelBn: 'কারখানা / সুপারভাইজার', labelEn: 'Factory / Supervisor' },
  { id: 'emergency', categoryValue: 'emergency', labelBn: 'জরুরি', labelEn: 'Emergency' },
  { id: 'family', categoryValue: 'other', customCategory: 'পরিবার', labelBn: 'পরিবার', labelEn: 'Family' },
  { id: 'other', categoryValue: 'other', labelBn: 'অন্যান্য', labelEn: 'Other' },
];

export interface ContactsFactoryViewProps {
  initialSubTab?: ContactsFactorySubTab;
  onSubTabChange?: (sub: ContactsFactorySubTab) => void;
  onShowNotice?: (msg: string) => void;
}

export const ContactsFactoryView: React.FC<ContactsFactoryViewProps> = ({
  initialSubTab = 'contacts',
  onSubTabChange,
  onShowNotice,
}) => {
  const {
    user,
    profile,
    lang,
    todayISO,
    selectedMonth,
    contacts,
    workplaces,
    isDemoMode,
    isReadOnlyDemo,
    cloudDataLoaded,
    triggerReadOnlyBlock,
    saveContact,
    deleteContact,
    updateProfile,
    saveWorkplace,
    deleteWorkplace,
  } = useData();

  const isBn = lang === 'bn';
  const uidKey = user?.uid || (isDemoMode ? 'demo' : 'local');

  const [activeSubTab, setActiveSubTab] = useState<ContactsFactorySubTab>(initialSubTab);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const handleSelectSubTab = (sub: ContactsFactorySubTab) => {
    setActiveSubTab(sub);
    onSubTabChange?.(sub);
  };

  // Inline notice
  const [notice, setNotice] = useState('');
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success');
  const noticeTimerRef = useRef<number | null>(null);
  const showLocalNotice = (msg: string, tone: 'success' | 'error' = 'success') => {
    setNotice(msg);
    setNoticeTone(tone);
    onShowNotice?.(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(''), 4000);
  };

  // Google Contacts Sync & Backup state
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);
  const [isBackingUpGoogle, setIsBackingUpGoogle] = useState(false);
  const [backupConfirmOpen, setBackupConfirmOpen] = useState(false);
  const [backupProgress, setBackupProgress] = useState<{
    current: number;
    total: number;
    currentName: string;
  } | null>(null);
  const [uploadingSingleContactId, setUploadingSingleContactId] = useState<string | null>(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  const googleSyncedCount = useMemo(
    () => contacts.filter((c) => c.isSyncedToGoogle || c.source === 'google').length,
    [contacts]
  );

  const handleCopyPhone = async (contact: WorkerContact) => {
    const cleanPhone = toEnglishDisplayPhone(contact.phone);
    try {
      await navigator.clipboard.writeText(cleanPhone);
      setCopiedPhoneId(contact.id);
      showLocalNotice(isBn ? 'নম্বর কপি হয়েছে' : 'Number copied');
      window.setTimeout(() => {
        setCopiedPhoneId((prev) => (prev === contact.id ? null : prev));
      }, 2000);
    } catch {
      showLocalNotice(isBn ? 'নম্বর কপি করা যায়নি' : 'Could not copy number', 'error');
    }
  };

  const handleSyncGoogleContacts = async () => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    try {
      setIsSyncingGoogle(true);
      const accessToken = await getGoogleContactsAccessToken();
      if (!accessToken) {
        showLocalNotice(
          isBn
            ? 'গুগল কন্ট্যাক্টস এক্সেস অনুমতি পাওয়া যায়নি'
            : 'Google Contacts access permission was not granted',
          'error'
        );
        return;
      }

      const connections = await fetchGoogleContacts(accessToken);
      let importedCount = 0;
      let mergedCount = 0;

      for (const person of connections) {
        const name = person.fullName;
        const phone = person.phone;
        if (!name || !phone) continue;

        const normPhone = normalizeBDPhoneNumber(phone);
        const englishPhone = toEnglishDisplayPhone(phone);
        const existing = contacts.find(
          (c) =>
            normalizeBDPhoneNumber(c.phone) === normPhone ||
            c.fullName.toLowerCase() === name.toLowerCase()
        );

        const resolvedDesignation =
          person.designation && person.designation.trim().length > 0
            ? person.designation.trim()
            : isBn
            ? 'ফ্রম গুগল'
            : 'From Google';

        if (!existing) {
          await saveContact({
            fullName: name,
            phone: englishPhone,
            designation: resolvedDesignation,
            category: 'google',
            department: person.department || '',
            lineNumber: '',
            notes:
              person.notes ||
              (isBn ? 'গুগল কন্ট্যাক্টস থেকে সিঙ্ক করা হয়েছে' : 'Synced from Google Contacts'),
            isFavorite: false,
            isEmergency: false,
            source: 'google',
            googleResourceName: person.resourceName,
            isSyncedToGoogle: true,
          });
          importedCount++;
        } else {
          const merged = mergeTwoContacts(existing, {
            id: existing.id,
            userId: existing.userId,
            fullName: name,
            phone: englishPhone,
            designation: resolvedDesignation,
            category: existing.category === 'google' ? 'google' : existing.category,
            department: person.department || existing.department || '',
            lineNumber: existing.lineNumber || '',
            notes: existing.notes || person.notes,
            isFavorite: existing.isFavorite,
            isEmergency: existing.isEmergency,
            source: 'google',
            googleResourceName: person.resourceName || existing.googleResourceName,
            isSyncedToGoogle: true,
          });

          await saveContact(
            {
              fullName: merged.fullName,
              phone: toEnglishDisplayPhone(merged.phone),
              designation: merged.designation,
              category: merged.category,
              customCategory: merged.customCategory,
              department: merged.department,
              lineNumber: merged.lineNumber,
              notes: merged.notes,
              photoUrl: merged.photoUrl,
              isFavorite: merged.isFavorite,
              isEmergency: merged.isEmergency,
              isPinned: existing.isPinned ?? false,
              source: 'google',
              googleResourceName: merged.googleResourceName,
              isSyncedToGoogle: true,
            },
            existing.id
          );
          mergedCount++;
        }
      }

      showLocalNotice(
        isBn
          ? `গুগল কন্ট্যাক্টস থেকে ${toBengaliDigits(importedCount)}টি নতুন যোগ ও ${toBengaliDigits(mergedCount)}টি মার্জ হয়েছে!`
          : `Synced ${importedCount} new and merged ${mergedCount} existing Google contacts!`
      );
    } catch (err) {
      console.error('Google Contacts Sync Error:', err);
      showLocalNotice(
        isBn
          ? 'গুগল কন্ট্যাক্ট সিঙ্ক করা সম্ভব হয়নি। আবার চেষ্টা করুন।'
          : 'Failed to sync Google Contacts. Please try again.',
        'error'
      );
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  const handleBackupAllToGoogle = async () => {
    setBackupConfirmOpen(false);
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    if (contacts.length === 0) {
      showLocalNotice(isBn ? 'ব্যাকআপ করার মতো কোনো কন্ট্যাক্ট নেই।' : 'No contacts to backup.', 'error');
      return;
    }

    try {
      setIsBackingUpGoogle(true);
      setBackupProgress({ current: 0, total: contacts.length, currentName: '' });

      const accessToken = await getGoogleContactsAccessToken();
      if (!accessToken) {
        showLocalNotice(
          isBn ? 'গুগল এক্সেস অনুমতি পাওয়া যায়নি' : 'Google Access permission not granted',
          'error'
        );
        return;
      }

      const result = await backupAllContactsToGoogle(
        accessToken,
        contacts,
        (current, total, currentName) => {
          setBackupProgress({ current, total, currentName });
        }
      );

      for (const id of result.syncedIds) {
        const c = contacts.find((item) => item.id === id);
        if (c && !c.isSyncedToGoogle) {
          await saveContact(
            {
              fullName: c.fullName,
              phone: c.phone,
              designation: c.designation,
              category: c.category,
              customCategory: c.customCategory,
              department: c.department,
              lineNumber: c.lineNumber,
              notes: c.notes,
              photoUrl: c.photoUrl,
              isFavorite: c.isFavorite,
              isEmergency: c.isEmergency,
              isPinned: c.isPinned ?? false,
              source: c.source || 'google',
              googleResourceName: c.googleResourceName,
              isSyncedToGoogle: true,
            },
            c.id
          );
        }
      }

      showLocalNotice(
        isBn
          ? `গুগল অ্যাকাউন্টে ${toBengaliDigits(result.uploaded)}টি কন্ট্যাক্ট ব্যাকআপ হয়েছে${
              result.skipped > 0
                ? ` (${toBengaliDigits(result.skipped)}টি আগেই ছিল)`
                : ''
            }!`
          : `Backed up ${result.uploaded} contacts to Google${
              result.skipped > 0 ? ` (${result.skipped} already synced)` : ''
            }!`
      );
    } catch (err) {
      console.error('Google Backup Error:', err);
      showLocalNotice(
        isBn
          ? 'গুগলে ব্যাকআপ সম্পন্ন করা সম্ভব হয়নি। আবার চেষ্টা করুন।'
          : 'Failed to backup contacts to Google. Please try again.',
        'error'
      );
    } finally {
      setIsBackingUpGoogle(false);
      setBackupProgress(null);
    }
  };

  const handleUploadSingleContactToGoogle = async (contact: WorkerContact) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    try {
      setUploadingSingleContactId(contact.id);
      const accessToken = await getGoogleContactsAccessToken();
      if (!accessToken) {
        showLocalNotice(
          isBn
            ? 'গুগল কন্ট্যাক্টস এক্সেস অনুমতি পাওয়া যায়নি'
            : 'Google Access permission not granted',
          'error'
        );
        return;
      }

      const res = await createContactOnGoogle(accessToken, {
        fullName: contact.fullName,
        phone: contact.phone,
        designation:
          contact.designation === 'ফ্রম গুগল' || contact.designation === 'From Google'
            ? undefined
            : contact.designation,
        department: contact.department,
        notes: contact.notes,
      });

      if (res.success) {
        await saveContact(
          {
            fullName: contact.fullName,
            phone: contact.phone,
            designation: contact.designation,
            category: contact.category,
            customCategory: contact.customCategory,
            department: contact.department,
            lineNumber: contact.lineNumber,
            notes: contact.notes,
            photoUrl: contact.photoUrl,
            isFavorite: contact.isFavorite,
            isEmergency: contact.isEmergency,
            isPinned: contact.isPinned ?? false,
            source: contact.source || 'google',
            googleResourceName: res.resourceName,
            isSyncedToGoogle: true,
          },
          contact.id
        );
        showLocalNotice(
          isBn
            ? `“${contact.fullName}” গুগল কন্ট্যাক্টসে সেভ হয়েছে!`
            : `Saved "${contact.fullName}" to Google Contacts!`
        );
      } else {
        showLocalNotice(
          isBn
            ? `গুগলে সেভ ব্যর্থ: ${res.error || 'আবার চেষ্টা করুন'}`
            : `Failed to save to Google: ${res.error || 'Please try again'}`,
          'error'
        );
      }
    } catch (err) {
      console.error('Error saving single contact to Google:', err);
      showLocalNotice(isBn ? 'গুগলে সেভ করা যায়নি' : 'Failed to save to Google', 'error');
    } finally {
      setUploadingSingleContactId(null);
    }
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // SOS contact ID persisted per user
  const [sosContactId, setSosContactId] = useState<string | null>(() => loadSosContactId(uidKey));
  useEffect(() => {
    setSosContactId(loadSosContactId(uidKey));
  }, [uidKey]);

  const handleSetSosContact = (id: string | null) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setSosContactId(id);
    persistSosContactId(id, uidKey);
    showLocalNotice(
      id
        ? isBn
          ? 'SOS জরুরি যোগাযোগ সেট করা হয়েছে'
          : 'SOS contact saved'
        : isBn
        ? 'SOS চিহ্ন সরানো হয়েছে'
        : 'SOS mark removed'
    );
  };

  const sosContact = useMemo(
    () => resolveSosContact(contacts, sosContactId),
    [contacts, sosContactId]
  );

  // Admin real phone (strictly filtered for placeholders!)
  const adminSupportPhone = useMemo(() => {
    try {
      return loadAdminStore()?.config?.supportPhone || '';
    } catch {
      return '';
    }
  }, []);

  const emergencyStrip = useMemo(
    () =>
      resolveCompactEmergencyNumbers({
        adminSupportPhone,
        profileEmergencyContact: profile.emergencyContact,
      }),
    [adminSupportPhone, profile.emergencyContact]
  );

  // Contact Search, Chips & Virtual Window
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChip, setSelectedChip] = useState<ContactFilterChipId>('all');
  const [scrollTop, setScrollTop] = useState(0);
  const scrollRafRef = useRef<number | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const availableChips = useMemo(
    () => buildAvailableCategoryChips(contacts, lang),
    [contacts, lang]
  );

  // Reset chip to 'all' if category disappears after deletions
  useEffect(() => {
    if (!availableChips.some((c) => c.id === selectedChip)) {
      setSelectedChip('all');
    }
  }, [availableChips, selectedChip]);

  const filteredContacts = useMemo(
    () =>
      filterAndSortContacts({
        contacts,
        searchQuery,
        selectedChip,
        sosContactId: sosContact?.id || null,
      }),
    [contacts, searchQuery, selectedChip, sosContact?.id]
  );

  useEffect(() => {
    setScrollTop(0);
    if (listContainerRef.current) {
      listContainerRef.current.scrollTop = 0;
    }
  }, [searchQuery, selectedChip]);

  const virtualWindow = useMemo(
    () =>
      computeVirtualWindow({
        totalCount: filteredContacts.length,
        scrollTop,
        viewportHeight: VIEWPORT_HEIGHT,
        rowHeight: ROW_HEIGHT,
        overscan: 6,
      }),
    [filteredContacts.length, scrollTop]
  );

  const visibleSlice = useMemo(
    () => filteredContacts.slice(virtualWindow.startIndex, virtualWindow.endIndex),
    [filteredContacts, virtualWindow.startIndex, virtualWindow.endIndex]
  );

  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const nextTop = e.currentTarget.scrollTop;
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      setScrollTop(nextTop);
      scrollRafRef.current = null;
    });
  };

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, []);

  // Detail Sheet + SOS Picker Sheet
  const [detailContactId, setDetailContactId] = useState<string | null>(null);
  const [confirmDeleteContactId, setConfirmDeleteContactId] = useState<string | null>(null);
  const [sosPickerOpen, setSosPickerOpen] = useState(false);

  const detailContact = detailContactId
    ? contacts.find((c) => c.id === detailContactId) || null
    : null;

  // Add/Edit Contact Sheet (local draft ONLY — zero cloud sync until explicit Save)
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [draftCtName, setDraftCtName] = useState('');
  const [draftCtPhone, setDraftCtPhone] = useState('');
  const [draftCtGroup, setDraftCtGroup] = useState<'factory' | 'emergency' | 'family' | 'other'>('factory');
  const [draftCtNotes, setDraftCtNotes] = useState('');
  const [draftCtMarkSos, setDraftCtMarkSos] = useState(false);
  const [draftCtSaveToGoogle, setDraftCtSaveToGoogle] = useState(false);
  const [ctFormError, setCtFormError] = useState('');
  const [isSavingContact, setIsSavingContact] = useState(false);

  const openNewContactSheet = (markSosDefault = false) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingContactId(null);
    setDraftCtName('');
    setDraftCtPhone('');
    setDraftCtGroup(markSosDefault ? 'emergency' : 'factory');
    setDraftCtNotes('');
    setDraftCtMarkSos(markSosDefault);
    setDraftCtSaveToGoogle(false);
    setCtFormError('');
    setContactSheetOpen(true);
  };

  const openEditContactSheet = (c: WorkerContact) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const cat = (c.category || '').toLowerCase();
    const group: 'factory' | 'emergency' | 'family' | 'other' =
      c.isEmergency || cat === 'emergency'
        ? 'emergency'
        : c.customCategory === 'পরিবার' || cat === 'family'
        ? 'family'
        : ['supervisor', 'line_chief', 'production_manager', 'hr_admin', 'security', 'coworker'].includes(cat)
        ? 'factory'
        : 'other';

    setDetailContactId(null);
    setEditingContactId(c.id);
    setDraftCtName(c.fullName || '');
    setDraftCtPhone(toEnglishDisplayPhone(c.phone || ''));
    setDraftCtGroup(group);
    setDraftCtNotes(c.notes || '');
    setDraftCtMarkSos(Boolean(sosContact?.id === c.id));
    setDraftCtSaveToGoogle(false);
    setCtFormError('');
    setContactSheetOpen(true);
  };

  const closeContactSheet = () => {
    setContactSheetOpen(false);
    setEditingContactId(null);
    setCtFormError('');
  };

  const handleSaveContactDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const name = draftCtName.trim();
    const phone = toEnglishDisplayPhone(draftCtPhone).trim();
    const digits = phone.replace(/\D/g, '');
    if (!name) {
      setCtFormError(isBn ? 'নাম লিখুন।' : 'Please enter a name.');
      return;
    }
    if (digits.length < 3) {
      setCtFormError(isBn ? 'সঠিক ফোন নম্বর লিখুন।' : 'Please enter a valid phone number.');
      return;
    }

    const choice =
      CONTACT_CATEGORY_CHOICES.find((c) => c.id === draftCtGroup) || CONTACT_CATEGORY_CHOICES[0];
    const existing = editingContactId ? contacts.find((c) => c.id === editingContactId) : undefined;

    setIsSavingContact(true);
    try {
      let isSyncedToGoogle = Boolean(existing?.isSyncedToGoogle);
      let googleResourceName = existing?.googleResourceName;
      let syncedSource = existing?.source || 'manual';

      if (draftCtSaveToGoogle && !isSyncedToGoogle) {
        try {
          const accessToken = await getGoogleContactsAccessToken();
          if (accessToken) {
            const gRes = await createContactOnGoogle(accessToken, {
              fullName: name,
              phone,
              designation: existing?.designation || undefined,
              department: existing?.department || undefined,
              notes: draftCtNotes.trim() || undefined,
            });
            if (gRes.success) {
              isSyncedToGoogle = true;
              googleResourceName = gRes.resourceName;
              syncedSource = 'google';
            }
          }
        } catch (gErr) {
          console.warn('Could not save contact directly to Google:', gErr);
        }
      }

      const payload: Omit<WorkerContact, 'id' | 'userId'> = {
        fullName: name,
        phone,
        category: existing && draftCtGroup === 'factory' ? existing.category : choice.categoryValue,
        customCategory: choice.customCategory || (draftCtGroup === 'family' ? 'পরিবার' : undefined),
        designation: existing?.designation || '',
        department: existing?.department || '',
        lineNumber: existing?.lineNumber || '',
        notes: draftCtNotes.trim(),
        photoUrl: existing?.photoUrl,
        isFavorite: existing?.isFavorite ?? false,
        isEmergency: draftCtGroup === 'emergency' || draftCtMarkSos,
        isPinned: existing?.isPinned ?? false,
        source: syncedSource,
        googleResourceName,
        isSyncedToGoogle,
      };

      await saveContact(payload, editingContactId || undefined);

      // If user toggled SOS in draft, update SOS pointer cleanly
      if (editingContactId) {
        if (draftCtMarkSos) {
          setSosContactId(editingContactId);
          persistSosContactId(editingContactId, uidKey);
        } else if (sosContactId === editingContactId) {
          setSosContactId(null);
          persistSosContactId(null, uidKey);
        }
      } else if (draftCtMarkSos) {
        // Mark newly created contact by storing a pending marker resolved when contacts updates
        pendingSosPhoneRef.current = phone;
      }

      closeContactSheet();
      showLocalNotice(
        editingContactId
          ? isBn
            ? 'যোগাযোগ আপডেট হয়েছে'
            : 'Contact updated'
          : isBn
          ? 'নতুন যোগাযোগ সেভ হয়েছে'
          : 'New contact saved'
      );
    } finally {
      setIsSavingContact(false);
    }
  };

  const pendingSosPhoneRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingSosPhoneRef.current) return;
    const targetDigits = pendingSosPhoneRef.current.replace(/\D/g, '');
    const found = contacts.find((c) => (c.phone || '').replace(/\D/g, '') === targetDigits);
    if (found) {
      pendingSosPhoneRef.current = null;
      setSosContactId(found.id);
      persistSosContactId(found.id, uidKey);
    }
  }, [contacts, uidKey]);

  const handleConfirmDeleteContact = async (c: WorkerContact) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setConfirmDeleteContactId(null);
    setDetailContactId(null);
    await deleteContact(c.id);
    if (sosContactId === c.id) {
      setSosContactId(null);
      persistSosContactId(null, uidKey);
    }
    showLocalNotice(isBn ? `"${c.fullName}" মুছে ফেলা হয়েছে` : `"${c.fullName}" deleted`);
  };

  // ---------------------------------------------------
  // FACTORY & SHIFT DATA (Single Source of Truth)
  // ---------------------------------------------------
  const currentWorkplace = useMemo(
    () => workplaces.find((w) => w.isCurrent) || null,
    [workplaces]
  );

  const factorySalary = useMemo(
    () => getCanonicalFactorySalarySummary(profile),
    [profile]
  );

  const supervisorContact = useMemo(
    () => resolveSupervisorQuickCall(contacts, currentWorkplace),
    [contacts, currentWorkplace]
  );

  const isLoadingCloud = Boolean(user?.uid) && !isDemoMode && !cloudDataLoaded;

  // Factory & Shift Edit Sheet (local draft — zero cloud sync until explicit Save)
  const [factorySheetOpen, setFactorySheetOpen] = useState(false);
  const [draftFactoryName, setDraftFactoryName] = useState('');
  const [draftFactoryBranch, setDraftFactoryBranch] = useState('');
  const [draftDepartment, setDraftDepartment] = useState('');
  const [draftDesignation, setDraftDesignation] = useState('');
  const [draftEmployeeId, setDraftEmployeeId] = useState('');
  const [draftJoiningDate, setDraftJoiningDate] = useState('');
  const [draftShiftPattern, setDraftShiftPattern] = useState<WorkShiftPattern>('day');
  const [draftDayStart, setDraftDayStart] = useState('08:00');
  const [draftNightStart, setDraftNightStart] = useState('20:00');
  const [isSavingFactory, setIsSavingFactory] = useState(false);

  const openFactoryEditSheet = () => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setDraftFactoryName(profile.factoryName || '');
    setDraftFactoryBranch(profile.factoryBranch || '');
    setDraftDepartment(profile.department || '');
    setDraftDesignation(profile.designation || '');
    setDraftEmployeeId(profile.employeeId || '');
    setDraftJoiningDate(profile.joiningDate || todayISO);
    setDraftShiftPattern(profile.shiftPattern || 'day');
    setDraftDayStart(profile.dayShiftStartTime || '08:00');
    setDraftNightStart(profile.nightShiftStartTime || '20:00');
    setFactorySheetOpen(true);
  };

  const handleSaveFactoryDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setIsSavingFactory(true);
    try {
      await updateProfile({
        factoryName: draftFactoryName.trim(),
        factoryBranch: draftFactoryBranch.trim(),
        department: draftDepartment.trim(),
        designation: draftDesignation.trim(),
        employeeId: draftEmployeeId.trim(),
        joiningDate: draftJoiningDate,
        shiftPattern: draftShiftPattern,
        dayShiftStartTime: draftDayStart,
        nightShiftStartTime: draftNightStart,
        weeklyHolidayDay: 'friday', // Friday default, never blocked
      });
      if (currentWorkplace) {
        await saveWorkplace(
          {
            ...currentWorkplace,
            factoryName: draftFactoryName.trim(),
            factoryArea: draftFactoryBranch.trim(),
            department: draftDepartment.trim(),
            designation: draftDesignation.trim(),
            employeeId: draftEmployeeId.trim(),
            joiningDate: draftJoiningDate,
            shiftPattern: draftShiftPattern,
            isCurrent: true,
          },
          currentWorkplace.id
        );
      }
      setFactorySheetOpen(false);
      showLocalNotice(
        isBn
          ? 'কারখানা ও শিফটের তথ্য সংরক্ষিত হয়েছে'
          : 'Factory & shift settings saved'
      );
    } finally {
      setIsSavingFactory(false);
    }
  };

  // Salary & Bonus Edit Sheet (Single Source — writes BOTH attendanceBonus & attendanceBonusAmount!)
  const [salarySheetOpen, setSalarySheetOpen] = useState(false);
  const [draftGross, setDraftGross] = useState<string>('0');
  const [draftBasic, setDraftBasic] = useState<string>('0');
  const [draftBonus, setDraftBonus] = useState<string>('0');
  const [isSavingSalary, setIsSavingSalary] = useState(false);

  const openSalaryEditSheet = () => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setDraftGross(String(factorySalary.grossSalary || ''));
    setDraftBasic(String(factorySalary.basicSalary || ''));
    setDraftBonus(String(factorySalary.attendanceBonus || ''));
    setSalarySheetOpen(true);
  };

  const handleDraftGrossChange = (raw: string) => {
    setDraftGross(raw);
    const num = Math.max(0, Number(raw) || 0);
    if (num >= 2450) {
      const split = deriveBangladeshRMGBreakdownFromGross(num);
      setDraftBasic(String(split.basicSalary));
    }
  };

  const handleSaveSalaryDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const grossVal = Math.max(0, Math.round(Number(draftGross) || 0));
    const basicInput = Math.max(0, Math.round(Number(draftBasic) || 0));
    const bonusVal = Math.max(0, Math.round(Number(draftBonus) || 0));

    setIsSavingSalary(true);
    try {
      if (grossVal > 0) {
        const canonical = getSalaryStructure({
          ...profile,
          grossSalary: grossVal,
          basicSalary: basicInput > 0 ? basicInput : deriveBangladeshRMGBreakdownFromGross(grossVal).basicSalary,
        });
        await updateProfile({
          grossSalary: canonical.grossSalary,
          basicSalary: canonical.basicSalary,
          houseRentAllowance: canonical.houseRentAllowance,
          medicalAllowance: canonical.medicalAllowance,
          transportAllowance: canonical.transportAllowance,
          foodAllowance: canonical.foodAllowance,
          attendanceBonus: bonusVal,
          attendanceBonusAmount: bonusVal,
          hasAttendanceBonus: bonusVal > 0,
        });
      } else {
        await updateProfile({
          grossSalary: 0,
          basicSalary: 0,
          houseRentAllowance: 0,
          medicalAllowance: 0,
          transportAllowance: 0,
          foodAllowance: 0,
          attendanceBonus: bonusVal,
          attendanceBonusAmount: bonusVal,
          hasAttendanceBonus: bonusVal > 0,
        });
      }
      setSalarySheetOpen(false);
      showLocalNotice(
        isBn
          ? 'বেতন ও হাজিরা বোনাস সব জায়গায় আপডেট হয়েছে'
          : 'Salary & attendance bonus updated everywhere'
      );
    } finally {
      setIsSavingSalary(false);
    }
  };

  // Collapsible Factory Holiday Calendar
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [holidayMonth, setHolidayMonth] = useState<string>(selectedMonth || todayISO.slice(0, 7));
  const [userHolidays, setUserHolidays] = useState<FactoryHolidayItem[]>(() =>
    loadFactoryHolidays(uidKey)
  );
  const [newHolDate, setNewHolDate] = useState(todayISO);
  const [newHolTitle, setNewHolTitle] = useState('');
  const [confirmDeleteHolId, setConfirmDeleteHolId] = useState<string | null>(null);

  useEffect(() => {
    setUserHolidays(loadFactoryHolidays(uidKey));
  }, [uidKey]);

  const mergedHolidays = useMemo(
    () => buildFactoryHolidaysForMonth({ month: holidayMonth, userHolidays }),
    [holidayMonth, userHolidays]
  );

  const handleAddFactoryHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const cleanTitle = newHolTitle.trim();
    if (!cleanTitle || !/^\d{4}-\d{2}-\d{2}$/.test(newHolDate)) return;
    const nextItem: FactoryHolidayItem = {
      id: `fhol_${Date.now()}`,
      date: newHolDate,
      title: cleanTitle,
    };
    const nextList = [...userHolidays, nextItem];
    setUserHolidays(nextList);
    persistFactoryHolidays(nextList, uidKey);
    setHolidayMonth(newHolDate.slice(0, 7));
    setNewHolTitle('');
    showLocalNotice(isBn ? 'কারখানার ছুটি যোগ হয়েছে' : 'Factory holiday added');
  };

  const handleDeleteFactoryHoliday = (id: string) => {
    const nextList = userHolidays.filter((h) => h.id !== id);
    setUserHolidays(nextList);
    persistFactoryHolidays(nextList, uidKey);
    setConfirmDeleteHolId(null);
    showLocalNotice(isBn ? 'কারখানার ছুটি মুছে ফেলা হয়েছে' : 'Factory holiday removed');
  };

  // Shift label helper
  const shiftPatternLabel =
    profile.shiftPattern === 'night'
      ? isBn
        ? 'নাইট শিফট'
        : 'Night Shift'
      : profile.shiftPattern === 'weekly_rotation'
      ? isBn
        ? 'সাপ্তাহিক রোটেশন'
        : 'Weekly Rotation'
      : profile.shiftPattern === 'general'
      ? isBn
        ? 'জেনারেল শিফট'
        : 'General Shift'
      : isBn
      ? 'ডে শিফট'
      : 'Day Shift';

  return (
    <div className="space-y-[14px] pb-8" data-testid="contacts-factory-v2-root">
      {/* 1. Emerald Hero Header + Sub-tab Switch */}
      <section className="relative overflow-hidden rounded-[24px] p-[18px] bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] text-white shadow-[0_14px_32px_-12px_rgba(6,78,59,0.45)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-emerald-300/20 blur-2xl"
        />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight leading-snug">
              {isBn ? 'যোগাযোগ ও কারখানা' : 'Contacts & Factory'}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-emerald-100 leading-snug">
              {activeSubTab === 'contacts'
                ? contacts.length > 0
                  ? isBn
                    ? `${toBengaliDigits(contacts.length)}টি সংরক্ষিত যোগাযোগ`
                    : `${contacts.length} saved contact${contacts.length > 1 ? 's' : ''}`
                  : isBn
                  ? 'কোনো যোগাযোগ সংরক্ষিত নেই'
                  : 'No saved contacts yet'
                : profile.factoryName?.trim()
                ? profile.factoryName
                : isBn
                ? 'কারখানার নাম সেট করা নেই'
                : 'Factory name not set'}
            </p>
          </div>
          {activeSubTab === 'contacts' && (
            <button
              type="button"
              data-testid="hero-add-contact-btn"
              onClick={() => openNewContactSheet(false)}
              className="min-h-[44px] px-3.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
            </button>
          )}
        </div>

        {/* Sub-tab switch: [যোগাযোগ] [কারখানা ও শিফট] */}
        <div
          role="tablist"
          aria-label={isBn ? 'যোগাযোগ ও কারখানা ট্যাব' : 'Contacts and factory tabs'}
          className="relative mt-4 grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-black/20 border border-white/15"
        >
          <button
            type="button"
            role="tab"
            data-testid="subtab-contacts"
            aria-selected={activeSubTab === 'contacts'}
            onClick={() => handleSelectSubTab('contacts')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
              activeSubTab === 'contacts'
                ? 'bg-white text-[#064E3B] shadow-sm'
                : 'text-white/90 hover:bg-white/10'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'যোগাযোগ' : 'Contacts'}</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="subtab-factory"
            aria-selected={activeSubTab === 'factory'}
            onClick={() => handleSelectSubTab('factory')}
            className={`min-h-[48px] px-3 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer ${
              activeSubTab === 'factory'
                ? 'bg-white text-[#064E3B] shadow-sm'
                : 'text-white/90 hover:bg-white/10'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'কারখানা ও শিফট' : 'Factory & Shift'}</span>
          </button>
        </div>
      </section>

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-white text-sm font-semibold shadow-sm flex items-center justify-between gap-2 ${
            noticeTone === 'error' ? 'bg-[#DC2626]' : 'bg-[#064E3B]'
          }`}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. CONTACTS SUB-TAB */}
      {activeSubTab === 'contacts' && (
        <div className="space-y-[14px]" data-testid="contacts-subtab-panel">
          {/* Compact Emergency Numbers Strip (Real verified / non-placeholder only) */}
          {emergencyStrip.length > 0 && (
            <section
              data-testid="emergency-strip"
              className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm space-y-2.5"
            >
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
                {isBn ? 'জরুরি হেল্পলাইন (এক ট্যাপে কল)' : 'Emergency Helplines'}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {emergencyStrip.map((entry) => (
                  <a
                    key={entry.id}
                    href={entry.telHref}
                    className="min-h-[56px] px-3 py-2 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] flex items-center justify-between gap-2 active:scale-[0.98] transition"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
                        {entry.numberDisplay}
                      </p>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-tight break-words">
                        {isBn ? entry.labelBn : entry.labelEn}
                      </p>
                    </div>
                    <PhoneCall className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" />
                  </a>
                ))}
              </div>
            </section>
          )}

          {/* Emergency SOS Card (strictly from user's saved SOS contact — never fake!) */}
          <section
            data-testid="sos-card"
            className={`rounded-[24px] p-[18px] border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              sosContact
                ? 'bg-rose-50 dark:bg-rose-950/35 border-[#DC2626]/40'
                : 'bg-white dark:bg-slate-900 border-[#D1FAE5] dark:border-emerald-900/50'
            }`}
          >
            {sosContact ? (
              <>
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#DC2626] dark:text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {isBn ? 'জরুরি SOS যোগাযোগ' : 'Emergency SOS Contact'}
                  </span>
                  <h3 className="mt-0.5 text-base font-extrabold text-slate-900 dark:text-white break-words">
                    {sosContact.fullName}
                  </h3>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {toEnglishDisplayPhone(sosContact.phone)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={buildSafeTelHref(sosContact.phone)}
                    data-testid="sos-call-btn"
                    className="min-h-[48px] px-5 rounded-2xl bg-[#DC2626] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-sm active:scale-[0.98] transition"
                  >
                    <Phone className="w-4 h-4" />
                    {isBn ? 'SOS কল' : 'SOS Call'}
                  </a>
                  <button
                    type="button"
                    onClick={() => setSosPickerOpen(true)}
                    className="min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {isBn ? 'বদলান' : 'Change'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {isBn ? 'SOS জরুরি নম্বর সেট করা নেই' : 'No SOS contact set'}
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                    {isBn
                      ? 'আপনার সংরক্ষিত যেকোনো একটি নম্বরকে জরুরি SOS হিসেবে চিহ্নিত করুন।'
                      : 'Choose one of your saved contacts for quick SOS calling.'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="setup-sos-btn"
                  onClick={() =>
                    contacts.length > 0 ? setSosPickerOpen(true) : openNewContactSheet(true)
                  }
                  className="min-h-[48px] px-4 rounded-2xl bg-[#DC2626] text-white text-sm font-bold whitespace-nowrap active:scale-[0.98] transition cursor-pointer shrink-0"
                >
                  {isBn ? 'SOS সেট করুন' : 'Set SOS'}
                </button>
              </>
            )}
          </section>

          {/* Google Contacts Sync & Backup Card (restored matching current emerald/warm-ivory UI) */}
          <section
            data-testid="google-contacts-sync-card"
            className="rounded-[24px] p-4 sm:p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 5.04c1.66 0 3.16.57 4.34 1.69l3.25-3.25C17.62 1.64 15.04.6 12 .6 7.55.6 3.71 3.16 1.85 6.89l3.78 2.93C6.52 7.12 9.03 5.04 12 5.04z"
                    />
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.16-2 3.71-4.94 3.71-8.7z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.63 14.18A7.01 7.01 0 0 1 5.26 12c0-.76.13-1.49.37-2.18L1.85 6.89A11.39 11.39 0 0 0 .6 12c0 1.84.44 3.58 1.25 5.11l3.78-2.93z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23.4c3.04 0 5.59-1.01 7.45-2.73l-3.71-2.88c-1.02.68-2.32 1.09-3.74 1.09-2.97 0-5.48-2.08-6.37-4.7l-3.78 2.93C3.71 20.84 7.55 23.4 12 23.4z"
                    />
                  </svg>
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                    {isBn ? 'গুগল কন্ট্যাক্টস সিঙ্ক' : 'Google Contacts Sync'}
                  </h3>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {googleSyncedCount > 0
                      ? isBn
                        ? `${toBengaliDigits(googleSyncedCount)}টি কন্ট্যাক্ট গুগলের সাথে যুক্ত`
                        : `${googleSyncedCount} contact${googleSyncedCount > 1 ? 's' : ''} synced with Google`
                      : isBn
                      ? 'গুগল থেকে নম্বর আনুন বা নিরাপদে ব্যাকআপ রাখুন'
                      : 'Import from Google or keep contacts backed up'}
                  </p>
                </div>
              </div>
            </div>

            {isBackingUpGoogle && backupProgress && (
              <div className="rounded-xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 px-3 py-2 text-xs font-bold text-[#064E3B] dark:text-emerald-300 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {isBn ? 'ব্যাকআপ হচ্ছে:' : 'Backing up:'} {backupProgress.currentName || '...'}
                  </span>
                  <span className="tabular-nums shrink-0">
                    {isBn
                      ? `${toBengaliDigits(backupProgress.current)}/${toBengaliDigits(backupProgress.total)}`
                      : `${backupProgress.current}/${backupProgress.total}`}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#D1FAE5] dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-[#059669] transition-all duration-300"
                    style={{
                      width: `${
                        backupProgress.total > 0
                          ? Math.round((backupProgress.current / backupProgress.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="sync-google-contacts-btn"
                disabled={isSyncingGoogle || isBackingUpGoogle}
                onClick={handleSyncGoogleContacts}
                className="min-h-[46px] px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] hover:opacity-95 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 shrink-0 ${isSyncingGoogle ? 'animate-spin' : ''}`} />
                <span>
                  {isSyncingGoogle
                    ? isBn
                      ? 'সিঙ্ক হচ্ছে...'
                      : 'Syncing...'
                    : isBn
                    ? 'গুগল থেকে আনুন'
                    : 'Sync from Google'}
                </span>
              </button>

              <button
                type="button"
                data-testid="backup-google-contacts-btn"
                disabled={isSyncingGoogle || isBackingUpGoogle || contacts.length === 0}
                onClick={() => setBackupConfirmOpen(true)}
                className="min-h-[46px] px-4 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] text-[#064E3B] dark:text-emerald-300 text-sm font-extrabold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CloudUpload className="w-4 h-4 shrink-0" />
                <span>{isBn ? 'গুগলে ব্যাকআপ করুন' : 'Backup to Google'}</span>
              </button>
            </div>
          </section>

          {/* Sticky Search + Dynamic Category Chips */}
          <div className="sticky top-[56px] z-10 bg-[#FFFBF2]/95 dark:bg-slate-950/95 backdrop-blur-sm py-2 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                data-testid="contacts-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isBn ? 'নাম বা নম্বর দিয়ে খুঁজুন...' : 'Search by name or number...'}
                className="w-full min-h-[48px] pl-10 pr-10 rounded-2xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/60 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669] shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={isBn ? 'মুছুন' : 'Clear search'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {contacts.length > 0 && (
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={isBn ? 'যোগাযোগ ক্যাটাগরি' : 'Contact categories'}
              >
                {availableChips.map((chip) => {
                  const active = selectedChip === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      data-testid={`contact-chip-${chip.id}`}
                      aria-pressed={active}
                      onClick={() => setSelectedChip(chip.id)}
                      className={`min-h-[40px] px-3.5 rounded-full text-sm font-bold transition cursor-pointer ${
                        active
                          ? 'bg-[#064E3B] text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isBn ? chip.labelBn : chip.labelEn} (
                      {isBn ? toBengaliDigits(chip.count) : chip.count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Empty State OR Compact Virtualised Contacts List */}
          {contacts.length === 0 ? (
            <section
              data-testid="contacts-empty-state"
              className="rounded-[24px] p-8 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm text-center flex flex-col items-center gap-4"
            >
              <svg width="88" height="88" viewBox="0 0 88 88" fill="none" aria-hidden="true">
                <circle cx="44" cy="44" r="36" fill="#D1FAE5" fillOpacity="0.6" />
                <circle cx="44" cy="34" r="12" fill="#FFFFFF" stroke="#059669" strokeWidth="3.5" />
                <path d="M24 66C24 56 33 50 44 50C55 50 64 56 64 66" stroke="#064E3B" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
              <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'এখনো কোনো যোগাযোগ সংরক্ষিত নেই' : 'No contacts saved yet'}
              </p>
              <button
                type="button"
                data-testid="contacts-empty-add-btn"
                onClick={() => openNewContactSheet(false)}
                className="min-h-[48px] px-6 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                {isBn ? 'নতুন যোগাযোগ যোগ করুন' : 'Add First Contact'}
              </button>
            </section>
          ) : filteredContacts.length === 0 ? (
            <div className="rounded-[24px] p-6 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
              {isBn ? 'কোনো মিল পাওয়া যায়নি।' : 'No matching contacts found.'}
            </div>
          ) : (
            <section
              ref={listContainerRef}
              onScroll={handleListScroll}
              data-testid="contacts-virtual-list"
              style={{ maxHeight: VIEWPORT_HEIGHT }}
              className="overflow-y-auto overscroll-contain rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm"
            >
              <div
                style={{ height: virtualWindow.totalHeight, position: 'relative' }}
                data-testid="contacts-virtual-track"
              >
                <div
                  style={{ transform: `translateY(${virtualWindow.offsetTop}px)` }}
                  className="divide-y divide-slate-100 dark:divide-slate-800"
                >
                  {visibleSlice.map((c) => {
                    const isSos = sosContact?.id === c.id;
                    const isGoogleSynced = Boolean(c.isSyncedToGoogle || c.source === 'google');
                    const telHref = buildSafeTelHref(c.phone);
                    const waHref = formatWhatsAppUrl(c.phone);
                    const displayPhone = toEnglishDisplayPhone(c.phone);
                    const catLabel = getContactCategoryLabel(c, lang);

                    return (
                      <div
                        key={c.id}
                        data-testid={`contact-row-${c.id}`}
                        style={{ height: ROW_HEIGHT }}
                        className="px-3 flex items-center gap-2 hover:bg-[#FFFBF2] dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => setDetailContactId(c.id)}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-left min-h-[56px] cursor-pointer"
                        >
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-extrabold shrink-0 ${
                              isSos
                                ? 'bg-[#DC2626] text-white'
                                : 'bg-[#D1FAE5] dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300'
                            }`}
                          >
                            {getContactAvatarInitial(c.fullName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {c.fullName}
                              </span>
                              {isSos && (
                                <span className="px-1.5 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-extrabold shrink-0">
                                  SOS
                                </span>
                              )}
                              {isGoogleSynced && (
                                <span
                                  title={isBn ? 'গুগল কন্ট্যাক্টসে যুক্ত' : 'Synced with Google'}
                                  className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300 text-[10px] font-extrabold shrink-0"
                                >
                                  G
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate tabular-nums">
                              {catLabel} · {displayPhone}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-testid={`contact-whatsapp-${c.id}`}
                              aria-label={`WhatsApp ${c.fullName}`}
                              title="WhatsApp"
                              onClick={(e) => e.stopPropagation()}
                              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#25D366]/15 hover:bg-[#25D366]/25 dark:bg-[#25D366]/20 dark:hover:bg-[#25D366]/30 text-[#128C7E] dark:text-[#4ADE80] border border-[#25D366]/40 flex items-center justify-center active:scale-[0.96] transition shrink-0"
                            >
                              <WhatsAppIcon className="w-5 h-5" />
                            </a>
                          )}
                          {telHref && (
                            <a
                              href={telHref}
                              aria-label={`${isBn ? 'কল করুন' : 'Call'} ${c.fullName}`}
                              title={isBn ? 'কল করুন' : 'Call'}
                              onClick={(e) => e.stopPropagation()}
                              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#D1FAE5]/80 hover:bg-[#A7F3D0] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center active:scale-[0.96] transition shrink-0"
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* 3. FACTORY & SHIFT SUB-TAB */}
      {activeSubTab === 'factory' && (
        <div className="space-y-[14px]" data-testid="factory-subtab-panel">
          {isLoadingCloud ? (
            <div className="space-y-[14px]" data-testid="factory-loading-skeleton">
              <div className="h-44 rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 animate-pulse" />
              <div className="h-52 rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 animate-pulse" />
            </div>
          ) : (
            <>
              {/* Factory & Shift Info Card (locked until Edit) */}
              <section
                data-testid="factory-info-card"
                className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#059669] dark:text-emerald-400">
                      {isBn ? 'বর্তমান কারখানা ও শিফট' : 'Current Factory & Shift'}
                    </span>
                    <h3 className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                      {profile.factoryName?.trim()
                        ? profile.factoryName
                        : isBn
                        ? 'কারখানার নাম সেট করা নেই'
                        : 'Factory name not set'}
                    </h3>
                    {(profile.designation || profile.department) && (
                      <p className="text-sm font-medium text-slate-600 dark:text-slate-300 break-words">
                        {[profile.designation, profile.department].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="edit-factory-btn"
                    onClick={openFactoryEditSheet}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                    {isBn ? 'এডিট' : 'Edit'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                  <div className="rounded-2xl p-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5]/70 dark:border-slate-700">
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {isBn ? 'শিফটের সময়' : 'Shift Schedule'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {shiftPatternLabel} ·{' '}
                      {formatBanglaTime12h(
                        profile.shiftPattern === 'night'
                          ? profile.nightShiftStartTime || '20:00'
                          : profile.dayShiftStartTime || '08:00',
                        lang
                      )}
                    </span>
                  </div>

                  <div className="rounded-2xl p-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5]/70 dark:border-slate-700">
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {isBn ? 'যোগদানের তারিখ' : 'Joining Date'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {profile.joiningDate
                        ? formatDateWithWeekday(profile.joiningDate, lang)
                        : isBn
                        ? 'সেট করা নেই'
                        : 'Not set'}
                    </span>
                  </div>

                  <div className="rounded-2xl p-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5]/70 dark:border-slate-700 sm:col-span-2">
                    <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {isBn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {isBn
                        ? 'শুক্রবার (ডিফল্ট সাপ্তাহিক ছুটি — প্রয়োজনে কাজ ও ওভারটাইম যোগ করা যাবে)'
                        : 'Friday (default weekly holiday — work & overtime always selectable)'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Single-Source Salary & Bonus Card (Zero false-zero contradiction!) */}
              <section
                data-testid="factory-salary-card"
                className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1">
                      <Wallet className="w-3.5 h-3.5" />
                      {isBn ? 'বেতন ও হাজিরা বোনাস (একক হিসাব)' : 'Salary & Attendance Bonus'}
                    </span>
                    <h3
                      data-testid="factory-gross-value"
                      className="mt-0.5 text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums"
                    >
                      {factorySalary.hasSalarySet
                        ? formatBDT(factorySalary.grossSalary, lang)
                        : isBn
                        ? 'মোট বেতন সেট করা নেই'
                        : 'Gross salary not set'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    data-testid="edit-salary-bonus-btn"
                    onClick={openSalaryEditSheet}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#D1FAE5]/70 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 active:scale-[0.98] transition cursor-pointer shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                    {isBn ? 'এডিট' : 'Edit'}
                  </button>
                </div>

                {factorySalary.hasSalarySet && (
                  <>
                    {/* Exact proportional bar summing strictly to grossSalary */}
                    <div
                      className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800"
                      aria-hidden="true"
                    >
                      <div
                        className="bg-[#064E3B]"
                        style={{
                          width: `${(factorySalary.basicSalary / factorySalary.grossSalary) * 100}%`,
                        }}
                      />
                      <div
                        className="bg-[#059669]"
                        style={{
                          width: `${(factorySalary.houseRentAllowance / factorySalary.grossSalary) * 100}%`,
                        }}
                      />
                      <div
                        className="bg-emerald-300"
                        style={{
                          width: `${
                            ((factorySalary.medicalAllowance +
                              factorySalary.transportAllowance +
                              factorySalary.foodAllowance) /
                              factorySalary.grossSalary) *
                            100
                          }%`,
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
                      <div className="rounded-xl p-2.5 bg-[#FFFBF2] dark:bg-slate-800/60">
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {isBn ? 'মূল বেতন' : 'Basic'}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatBDT(factorySalary.basicSalary, lang)}
                        </span>
                      </div>
                      <div className="rounded-xl p-2.5 bg-[#FFFBF2] dark:bg-slate-800/60">
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {isBn ? 'বাড়ি ভাড়া' : 'House Rent'}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatBDT(factorySalary.houseRentAllowance, lang)}
                        </span>
                      </div>
                      <div className="rounded-xl p-2.5 bg-[#FFFBF2] dark:bg-slate-800/60">
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {isBn ? 'চিকিৎসা, যাতায়াত ও খাদ্য' : 'Allowances'}
                        </span>
                        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatBDT(
                            factorySalary.medicalAllowance +
                              factorySalary.transportAllowance +
                              factorySalary.foodAllowance,
                            lang
                          )}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <div className="rounded-2xl p-3.5 bg-[#D1FAE5]/35 dark:bg-emerald-950/40 border border-[#D1FAE5] dark:border-emerald-900/50 flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-200">
                    {isBn ? 'হাজিরা বোনাস (হোম, বেতন ও প্রোফাইল অভিন্ন)' : 'Attendance Bonus (shared)'}
                  </span>
                  <span
                    data-testid="factory-bonus-value"
                    className="text-lg font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums"
                  >
                    {formatBDT(factorySalary.attendanceBonus, lang)}
                  </span>
                </div>
              </section>

              {/* Supervisor Quick-Call Card (ONLY when real saved supervisor contact exists) */}
              <section
                data-testid="supervisor-quick-call-card"
                className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                {supervisorContact ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-11 h-11 rounded-full bg-[#D1FAE5] dark:bg-emerald-950 text-[#064E3B] dark:text-emerald-300 font-extrabold flex items-center justify-center shrink-0">
                        {getContactAvatarInitial(supervisorContact.fullName)}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#059669] dark:text-emerald-400">
                          {isBn ? 'সুপারভাইজার দ্রুত কল' : 'Supervisor Quick Call'}
                        </span>
                        <h4 className="text-base font-extrabold text-slate-900 dark:text-white break-words">
                          {supervisorContact.fullName}
                        </h4>
                        <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                          {toEnglishDisplayPhone(supervisorContact.phone)}
                        </p>
                      </div>
                    </div>
                    <a
                      href={buildSafeTelHref(supervisorContact.phone)}
                      className="min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition shrink-0"
                    >
                      <PhoneCall className="w-4 h-4" />
                      {isBn ? 'কল করুন' : 'Call'}
                    </a>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {isBn ? 'সুপারভাইজারের নম্বর সংরক্ষিত নেই' : 'No supervisor contact saved'}
                      </h4>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {isBn
                          ? 'যোগাযোগ ট্যাবে সুপারভাইজারের নম্বর যোগ করলে এখানে দ্রুত কল বাটন দেখাবে।'
                          : 'Add a supervisor in Contacts to enable quick calling here.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectSubTab('contacts')}
                      className="min-h-[48px] px-4 rounded-2xl bg-[#D1FAE5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 text-sm font-bold whitespace-nowrap cursor-pointer shrink-0"
                    >
                      {isBn ? 'যোগাযোগে যান' : 'Go to Contacts'}
                    </button>
                  </>
                )}
              </section>

              {/* Collapsible Factory Holiday Calendar */}
              <section
                data-testid="factory-holiday-calendar"
                className="rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  data-testid="holiday-calendar-toggle"
                  onClick={() => setHolidayOpen((prev) => !prev)}
                  className="w-full min-h-[56px] px-[18px] py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                    <Calendar className="w-5 h-5 text-[#059669]" />
                    {isBn ? 'কারখানার ছুটির ক্যালেন্ডার' : 'Factory Holiday Calendar'}
                  </span>
                  {holidayOpen ? (
                    <ChevronUp className="w-5 h-5 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-500" />
                  )}
                </button>

                {holidayOpen && (
                  <div className="px-[18px] pb-[18px] space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setHolidayMonth((m) => shiftMonthYYYYMM(m, -1))}
                        aria-label={isBn ? 'আগের মাস' : 'Previous month'}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {formatMonthLabel(holidayMonth, lang)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHolidayMonth((m) => shiftMonthYYYYMM(m, 1))}
                        aria-label={isBn ? 'পরের মাস' : 'Next month'}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {mergedHolidays.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-2xl p-3 bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5]/70 dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                              {isBn ? h.titleBn : h.titleEn}
                            </p>
                            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              {formatDateWithWeekday(h.date, lang)}
                            </p>
                          </div>
                          {h.isUserEditable && (
                            confirmDeleteHolId === h.id ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteHolId(null)}
                                  className="min-h-[36px] px-2.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  {isBn ? 'না' : 'No'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFactoryHoliday(h.id)}
                                  className="min-h-[36px] px-2.5 rounded-lg bg-[#DC2626] text-white text-xs font-bold cursor-pointer"
                                >
                                  {isBn ? 'মুছুন' : 'Delete'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteHolId(h.id)}
                                aria-label={isBn ? 'ছুটি মুছুন' : 'Delete holiday'}
                                className="min-w-[40px] min-h-[40px] rounded-xl text-[#DC2626] flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Add User Factory Holiday */}
                    <form onSubmit={handleAddFactoryHoliday} className="pt-2 space-y-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        {isBn ? 'কারখানার বাড়তি ছুটি যোগ করুন' : 'Add Factory Holiday'}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <DateInputDMY
                          value={newHolDate}
                          onChange={setNewHolDate}
                          lang={lang}
                          className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={newHolTitle}
                          onChange={(e) => setNewHolTitle(e.target.value)}
                          placeholder={isBn ? 'ছুটির কারণ (যেমন: রক্ষণাবেক্ষণ)' : 'Reason'}
                          className="w-full min-h-[44px] px-3 rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white text-sm font-bold cursor-pointer active:scale-[0.98] transition"
                      >
                        {isBn ? 'ছুটি যোগ করুন' : 'Add Holiday'}
                      </button>
                    </form>
                  </div>
                )}
              </section>

              {/* Job History & Promotion Timeline Card (real workplaces only) */}
              <JobHistoryAndComparisonSection
                isBn={isBn}
                lang={lang}
                todayISO={todayISO}
                profile={profile}
                workplaces={workplaces}
                isReadOnlyDemo={isReadOnlyDemo}
                triggerReadOnlyBlock={triggerReadOnlyBlock}
                saveWorkplace={saveWorkplace}
                deleteWorkplace={deleteWorkplace}
                onNotify={showLocalNotice}
              />
            </>
          )}
        </div>
      )}

      {/* CONTACT DETAIL SHEET */}
      {detailContact && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="contact-detail-sheet"
        >
          <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-extrabold shrink-0 ${
                    sosContact?.id === detailContact.id
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#D1FAE5] text-[#064E3B]'
                  }`}
                >
                  {getContactAvatarInitial(detailContact.fullName)}
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white break-words">
                    {detailContact.fullName}
                  </h3>
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {getContactCategoryLabel(detailContact, lang)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteContactId(null);
                  setDetailContactId(null);
                }}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl p-4 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {toEnglishDisplayPhone(detailContact.phone)}
                </p>
                <button
                  type="button"
                  data-testid="detail-copy-phone-btn"
                  onClick={() => handleCopyPhone(detailContact)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedPhoneId === detailContact.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#059669]" />
                      <span>{isBn ? 'কপি হয়েছে' : 'Copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isBn ? 'কপি' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>
              {(detailContact.isSyncedToGoogle || detailContact.source === 'google') && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-800 text-[11px] font-bold text-[#064E3B] dark:text-emerald-300">
                  <Check className="w-3 h-3" />
                  <span>{isBn ? 'গুগল কন্ট্যাক্টসে যুক্ত' : 'Synced with Google'}</span>
                </span>
              )}
              {detailContact.notes && (
                <p className="text-sm text-slate-600 dark:text-slate-300 break-words">
                  {detailContact.notes}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={buildSafeTelHref(detailContact.phone)}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                {isBn ? 'কল করুন' : 'Call'}
              </a>
              {formatWhatsAppUrl(detailContact.phone) ? (
                <a
                  href={formatWhatsAppUrl(detailContact.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="detail-whatsapp-btn"
                  className="min-h-[48px] rounded-2xl bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-2xs transition-colors"
                >
                  <WhatsAppIcon className="w-5 h-5" />
                  <span>WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  data-testid="detail-toggle-sos-btn"
                  onClick={() =>
                    handleSetSosContact(
                      sosContact?.id === detailContact.id ? null : detailContact.id
                    )
                  }
                  className={`min-h-[48px] rounded-2xl text-sm font-bold cursor-pointer ${
                    sosContact?.id === detailContact.id
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {sosContact?.id === detailContact.id
                    ? isBn
                      ? 'SOS সরান'
                      : 'Remove SOS'
                    : isBn
                    ? 'SOS সেট করুন'
                    : 'Set as SOS'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {formatWhatsAppUrl(detailContact.phone) && (
                <button
                  type="button"
                  data-testid="detail-toggle-sos-btn"
                  onClick={() =>
                    handleSetSosContact(
                      sosContact?.id === detailContact.id ? null : detailContact.id
                    )
                  }
                  className={`min-h-[44px] rounded-2xl text-xs sm:text-sm font-bold cursor-pointer ${
                    sosContact?.id === detailContact.id
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100'
                      : 'bg-[#DC2626] text-white'
                  }`}
                >
                  {sosContact?.id === detailContact.id
                    ? isBn
                      ? 'SOS সরান'
                      : 'Remove SOS'
                    : isBn
                    ? 'SOS সেট করুন'
                    : 'Set as SOS'}
                </button>
              )}
              {!(detailContact.isSyncedToGoogle || detailContact.source === 'google') && (
                <button
                  type="button"
                  data-testid="detail-save-to-google-btn"
                  disabled={uploadingSingleContactId === detailContact.id}
                  onClick={() => handleUploadSingleContactToGoogle(detailContact)}
                  className="min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 hover:border-[#059669] text-xs sm:text-sm font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4 shrink-0" />
                  <span>
                    {uploadingSingleContactId === detailContact.id
                      ? isBn
                        ? 'সেভ হচ্ছে...'
                        : 'Saving...'
                      : isBn
                      ? 'গুগলে সেভ'
                      : 'Save to Google'}
                  </span>
                </button>
              )}
            </div>

            {confirmDeleteContactId === detailContact.id ? (
              <div className="rounded-2xl p-3 bg-rose-50 dark:bg-rose-950/50 border border-[#DC2626]/30 flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#DC2626]">
                  {isBn ? 'নিশ্চিত মুছবেন?' : 'Delete contact?'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteContactId(null)}
                    className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-800 text-sm font-bold cursor-pointer"
                  >
                    {isBn ? 'না' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    data-testid="detail-delete-confirm-btn"
                    onClick={() => handleConfirmDeleteContact(detailContact)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] text-white text-sm font-bold cursor-pointer"
                  >
                    {isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openEditContactSheet(detailContact)}
                  className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  {isBn ? 'এডিট' : 'Edit'}
                </button>
                <button
                  type="button"
                  data-testid="detail-delete-btn"
                  onClick={() => setConfirmDeleteContactId(detailContact.id)}
                  className="min-h-[48px] rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-[#DC2626] dark:text-rose-400 text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  {isBn ? 'মুছুন' : 'Delete'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SOS PICKER SHEET */}
      {sosPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md max-h-[80vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'SOS যোগাযোগ নির্বাচন করুন' : 'Select SOS Contact'}
              </h3>
              <button
                type="button"
                onClick={() => setSosPickerOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2 flex-1">
              {contacts.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    handleSetSosContact(c.id);
                    setSosPickerOpen(false);
                  }}
                  className="w-full min-h-[56px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {c.fullName}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {toEnglishDisplayPhone(c.phone)}
                    </p>
                  </div>
                  {sosContact?.id === c.id && (
                    <span className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-xs font-bold">
                      SOS
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* GOOGLE BACKUP CONFIRMATION MODAL */}
      {backupConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="google-backup-confirm-modal"
        >
          <div className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CloudUpload className="w-5 h-5" />
                </span>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {isBn ? 'গুগল কন্ট্যাক্টসে ব্যাকআপ করবেন?' : 'Backup to Google Contacts?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBackupConfirmOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {isBn
                ? `আপনার সংরক্ষিত ${toBengaliDigits(contacts.length)}টি কন্ট্যাক্ট আপনার গুগল অ্যাকাউন্টে আপলোড ও মিলিয়ে দেখা হবে। যেগুলো আগেই গুগলে আছে সেগুলো ডুপ্লিকেট হবে না।`
                : `Your ${contacts.length} saved contact(s) will be checked and uploaded to your Google Account. Contacts already in Google will be skipped to avoid duplicates.`}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setBackupConfirmOpen(false)}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="confirm-google-backup-btn"
                onClick={handleBackupAllToGoogle}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-extrabold cursor-pointer"
              >
                {isBn ? 'হ্যাঁ, ব্যাকআপ করুন' : 'Confirm Backup'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT CONTACT SHEET (Local draft only — syncs ONLY on explicit Save) */}
      {contactSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="contact-editor-sheet"
        >
          <form
            onSubmit={handleSaveContactDraft}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {editingContactId
                  ? isBn
                    ? 'যোগাযোগ এডিট করুন'
                    : 'Edit Contact'
                  : isBn
                  ? 'নতুন যোগাযোগ যোগ করুন'
                  : 'Add Contact'}
              </h3>
              <button
                type="button"
                onClick={closeContactSheet}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {ctFormError && (
              <div role="alert" className="rounded-2xl p-3 bg-rose-50 text-[#DC2626] text-sm font-semibold">
                {ctFormError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'নাম' : 'Name'}
              </label>
              <input
                type="text"
                data-testid="ct-draft-name"
                value={draftCtName}
                onChange={(e) => setDraftCtName(e.target.value)}
                placeholder={isBn ? 'যেমন: রহিম ভাই' : 'e.g. Rahim'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'মোবাইল নম্বর' : 'Phone Number'}
              </label>
              <input
                type="tel"
                data-testid="ct-draft-phone"
                value={draftCtPhone}
                onChange={(e) => setDraftCtPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'ক্যাটাগরি' : 'Category'}
              </span>
              <div className="flex flex-wrap gap-2">
                {CONTACT_CATEGORY_CHOICES.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setDraftCtGroup(ch.id)}
                    className={`min-h-[42px] px-3.5 rounded-full text-sm font-bold cursor-pointer ${
                      draftCtGroup === ch.id
                        ? 'bg-[#059669] text-white'
                        : 'bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isBn ? ch.labelBn : ch.labelEn}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'নোট (ঐচ্ছিক)' : 'Note (Optional)'}
              </label>
              <textarea
                rows={2}
                value={draftCtNotes}
                onChange={(e) => setDraftCtNotes(e.target.value)}
                className="w-full p-3 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <label className="min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'জরুরি SOS নম্বর হিসেবে সেট করুন' : 'Mark as emergency SOS contact'}
              </span>
              <input
                type="checkbox"
                checked={draftCtMarkSos}
                onChange={(e) => setDraftCtMarkSos(e.target.checked)}
                className="w-5 h-5 accent-[#DC2626]"
              />
            </label>

            {(!editingContactId ||
              !(contacts.find((c) => c.id === editingContactId)?.isSyncedToGoogle)) && (
              <label className="min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {isBn
                    ? 'সংরক্ষণের সাথে গুগল কন্ট্যাক্টসেও সেভ করুন'
                    : 'Also save to Google Contacts'}
                </span>
                <input
                  type="checkbox"
                  data-testid="contact-save-to-google-checkbox"
                  checked={draftCtSaveToGoogle}
                  onChange={(e) => setDraftCtSaveToGoogle(e.target.checked)}
                  className="w-5 h-5 accent-[#059669]"
                />
              </label>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="ct-draft-cancel"
                onClick={closeContactSheet}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="ct-draft-save"
                disabled={isSavingContact}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {isSavingContact ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FACTORY & SHIFT EDIT SHEET */}
      {factorySheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="factory-editor-sheet"
        >
          <form
            onSubmit={handleSaveFactoryDraft}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-3.5 shadow-2xl border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'কারখানা ও শিফট এডিট' : 'Edit Factory & Shift'}
              </h3>
              <button
                type="button"
                onClick={() => setFactorySheetOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                value={draftFactoryName}
                onChange={(e) => setDraftFactoryName(e.target.value)}
                placeholder={isBn ? 'কারখানার নাম' : 'Factory Name'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={draftDesignation}
                onChange={(e) => setDraftDesignation(e.target.value)}
                placeholder={isBn ? 'পদবি (যেমন: অপারেটর)' : 'Designation'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={draftDepartment}
                onChange={(e) => setDraftDepartment(e.target.value)}
                placeholder={isBn ? 'বিভাগ (যেমন: সুইং)' : 'Department'}
                className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isBn ? 'শিফটের ধরন' : 'Shift Type'}
                  </label>
                  <select
                    value={draftShiftPattern}
                    onChange={(e) => setDraftShiftPattern(e.target.value as WorkShiftPattern)}
                    className="w-full min-h-[48px] px-3 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="day">{isBn ? 'ডে শিফট' : 'Day Shift'}</option>
                    <option value="night">{isBn ? 'নাইট শিফট' : 'Night Shift'}</option>
                    <option value="weekly_rotation">{isBn ? 'সাপ্তাহিক রোটেশন' : 'Weekly Rotation'}</option>
                    <option value="general">{isBn ? 'জেনারেল' : 'General'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    {isBn ? 'ডে শুরুর সময়' : 'Day Start'}
                  </label>
                  <input
                    type="time"
                    value={draftDayStart}
                    onChange={(e) => setDraftDayStart(e.target.value)}
                    className="w-full min-h-[48px] px-3 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  {isBn ? 'যোগদানের তারিখ' : 'Joining Date'}
                </label>
                <DateInputDMY
                  value={draftJoiningDate}
                  onChange={setDraftJoiningDate}
                  lang={lang}
                  className="w-full min-h-[48px] px-3 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setFactorySheetOpen(false)}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={isSavingFactory}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {isSavingFactory ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SALARY & SINGLE-SOURCE BONUS EDIT SHEET */}
      {salarySheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          data-testid="salary-bonus-editor-sheet"
        >
          <form
            onSubmit={handleSaveSalaryDraft}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 p-5 space-y-4 shadow-2xl border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'বেতন ও হাজিরা বোনাস এডিট' : 'Edit Salary & Bonus'}
              </h3>
              <button
                type="button"
                onClick={() => setSalarySheetOpen(false)}
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-white dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">
                  {isBn ? 'মোট বেতন (Gross)' : 'Gross Salary'}
                </label>
                <input
                  type="number"
                  min={0}
                  data-testid="salary-draft-gross"
                  value={draftGross}
                  onChange={(e) => handleDraftGrossChange(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-base font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">
                  {isBn ? 'মূল বেতন (Basic)' : 'Basic Salary'}
                </label>
                <input
                  type="number"
                  min={0}
                  data-testid="salary-draft-basic"
                  value={draftBasic}
                  onChange={(e) => setDraftBasic(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-base font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">
                  {isBn ? 'হাজিরা বোনাস (একক সেটিং)' : 'Attendance Bonus (single source)'}
                </label>
                <input
                  type="number"
                  min={0}
                  data-testid="salary-draft-bonus"
                  value={draftBonus}
                  onChange={(e) => setDraftBonus(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-base font-extrabold text-slate-900 dark:text-white tabular-nums"
                />
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {isBn
                    ? 'এখানে বদলালে হোম, বেতন ও প্রোফাইলেও একই বোনাস দেখাবে।'
                    : 'Updating here reflects identically on Home, Salary, and Profile.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="salary-draft-cancel"
                onClick={() => setSalarySheetOpen(false)}
                className="min-h-[48px] rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                data-testid="salary-draft-save"
                disabled={isSavingSalary}
                className="min-h-[48px] rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {isSavingSalary ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ করুন' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
