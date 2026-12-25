import type {
  GarmentWorkplace,
  Language,
  PublicHolidayInfo,
  WorkerContact,
  WorkerProfile,
} from '../types';
import {
  getPublicHolidaysForMonth,
  getSalaryStructure,
  roundCurrency,
  toBengaliDigits,
  toEnglishDigits,
  VERIFIED_WORKER_HELPLINES,
} from './calculations';
import { isPlaceholderPhoneNumber } from './calculatorsLawV2';
import { normalizeBDPhoneNumber, toEnglishDisplayPhone } from './contactDeduplication';

export type ContactsFactorySubTab = 'contacts' | 'factory';

export type ContactFilterChipId = 'all' | 'emergency' | 'factory' | 'family' | 'other';

export interface ContactCategoryChip {
  id: ContactFilterChipId;
  labelBn: string;
  labelEn: string;
  count: number;
}

export interface CompactEmergencyEntry {
  id: string;
  labelBn: string;
  labelEn: string;
  numberDisplay: string;
  numberDisplayBn: string;
  telHref: string;
  source: 'govt_verified' | 'admin' | 'profile';
}

export interface FactoryHolidayItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  notes?: string;
}

export interface MergedHolidayRow {
  id: string;
  date: string;
  kind: 'friday' | 'govt' | 'factory';
  titleBn: string;
  titleEn: string;
  notes?: string;
  isUserEditable: boolean;
}

const FACTORY_CATEGORIES = new Set([
  'supervisor',
  'line_chief',
  'production_manager',
  'hr_admin',
  'security',
  'coworker',
]);

const FAMILY_KEYWORD_RE =
  /পরিবার|family|মা|বাবা|আব্বু|আম্মু|স্ত্রী|স্বামী|ভাই|বোন|ছেলে|মেয়ে|wife|husband|father|mother|brother|sister|home/i;

export function classifyContactGroup(
  contact: Pick<WorkerContact, 'category' | 'customCategory' | 'isEmergency' | 'notes'>
): Exclude<ContactFilterChipId, 'all'> {
  if (contact.isEmergency || contact.category === 'emergency') {
    return 'emergency';
  }
  const cat = (contact.category || '').toLowerCase();
  if (FACTORY_CATEGORIES.has(cat)) {
    return 'factory';
  }
  if (
    cat === 'family' ||
    FAMILY_KEYWORD_RE.test(contact.customCategory || '') ||
    FAMILY_KEYWORD_RE.test(contact.notes || '')
  ) {
    return 'family';
  }
  return 'other';
}

export function getContactCategoryLabel(
  contact: Pick<WorkerContact, 'category' | 'customCategory' | 'isEmergency'>,
  lang: Language = 'bn'
): string {
  if (contact.customCategory?.trim()) {
    return contact.customCategory.trim();
  }
  switch ((contact.category || '').toLowerCase()) {
    case 'supervisor':
      return lang === 'bn' ? 'সুপারভাইজার' : 'Supervisor';
    case 'line_chief':
      return lang === 'bn' ? 'লাইন চিফ' : 'Line Chief';
    case 'production_manager':
      return lang === 'bn' ? 'পিএম / ম্যানেজার' : 'Manager';
    case 'hr_admin':
      return lang === 'bn' ? 'এইচআর / অ্যাডমিন' : 'HR / Admin';
    case 'security':
      return lang === 'bn' ? 'নিরাপত্তা' : 'Security';
    case 'coworker':
      return lang === 'bn' ? 'সহকর্মী' : 'Co-worker';
    case 'family':
      return lang === 'bn' ? 'পরিবার' : 'Family';
    case 'emergency':
      return lang === 'bn' ? 'জরুরি' : 'Emergency';
    case 'google':
      return lang === 'bn' ? 'গুগল কন্ট্যাক্ট' : 'Google';
    default:
      return contact.isEmergency
        ? lang === 'bn'
          ? 'জরুরি'
          : 'Emergency'
        : lang === 'bn'
        ? 'অন্যান্য'
        : 'Other';
  }
}

/**
 * Builds filter chips with ONLY categories present in saved contacts plus "সব" (All).
 */
export function buildAvailableCategoryChips(
  contacts: WorkerContact[],
  lang: Language = 'bn'
): ContactCategoryChip[] {
  const counts: Record<Exclude<ContactFilterChipId, 'all'>, number> = {
    emergency: 0,
    factory: 0,
    family: 0,
    other: 0,
  };

  for (const c of contacts) {
    counts[classifyContactGroup(c)] += 1;
  }

  const chips: ContactCategoryChip[] = [
    {
      id: 'all',
      labelBn: 'সব',
      labelEn: 'All',
      count: contacts.length,
    },
  ];

  const orderedDefs: Array<{
    id: Exclude<ContactFilterChipId, 'all'>;
    labelBn: string;
    labelEn: string;
  }> = [
    { id: 'emergency', labelBn: 'জরুরি', labelEn: 'Emergency' },
    { id: 'factory', labelBn: 'কারখানা', labelEn: 'Factory' },
    { id: 'family', labelBn: 'পরিবার', labelEn: 'Family' },
    { id: 'other', labelBn: 'অন্যান্য', labelEn: 'Other' },
  ];

  for (const def of orderedDefs) {
    if (counts[def.id] > 0) {
      chips.push({
        id: def.id,
        labelBn: def.labelBn,
        labelEn: def.labelEn,
        count: counts[def.id],
      });
    }
  }

  void lang;
  return chips;
}

export function filterAndSortContacts(params: {
  contacts: WorkerContact[];
  searchQuery: string;
  selectedChip: ContactFilterChipId;
  sosContactId?: string | null;
}): WorkerContact[] {
  const { contacts, searchQuery, selectedChip, sosContactId } = params;
  const q = (searchQuery || '').trim().toLowerCase();
  const qDigits = toEnglishDigits(q).replace(/\D/g, '');

  const filtered = contacts.filter((c) => {
    if (selectedChip !== 'all' && classifyContactGroup(c) !== selectedChip) {
      return false;
    }
    if (!q) return true;

    const hay = [
      c.fullName,
      c.phone,
      c.designation,
      c.department,
      c.lineNumber,
      c.customCategory,
      c.notes,
      c.category,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (hay.includes(q)) return true;
    if (qDigits.length >= 2) {
      const phoneDigits = normalizeBDPhoneNumber(c.phone || '');
      if (phoneDigits.includes(qDigits)) return true;
    }
    return false;
  });

  return filtered.sort((a, b) => {
    const aSos = Boolean(sosContactId && a.id === sosContactId);
    const bSos = Boolean(sosContactId && b.id === sosContactId);
    if (aSos !== bSos) return aSos ? -1 : 1;

    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
      return a.isPinned ? -1 : 1;
    }
    if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) {
      return a.isFavorite ? -1 : 1;
    }
    return (a.fullName || '').localeCompare(b.fullName || '', 'bn');
  });
}

export function getContactAvatarInitial(fullName: string): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return '?';
  const chars = Array.from(trimmed);
  return (chars[0] || '?').toUpperCase();
}

export interface VirtualWindowResult {
  startIndex: number;
  endIndex: number;
  offsetTop: number;
  totalHeight: number;
  visibleCount: number;
}

/**
 * Pure windowing math so 164+ contacts scroll smoothly on low-end mobile devices
 * with zero external virtualization library.
 */
export function computeVirtualWindow(params: {
  totalCount: number;
  scrollTop: number;
  viewportHeight: number;
  rowHeight: number;
  overscan?: number;
}): VirtualWindowResult {
  const { totalCount, scrollTop, viewportHeight, rowHeight, overscan = 6 } = params;
  const safeTotal = Math.max(0, Math.floor(totalCount));
  const safeRowHeight = Math.max(48, rowHeight);
  const safeViewport = Math.max(safeRowHeight, viewportHeight);
  const safeScroll = Math.max(0, scrollTop);

  const totalHeight = safeTotal * safeRowHeight;
  if (safeTotal === 0) {
    return { startIndex: 0, endIndex: 0, offsetTop: 0, totalHeight: 0, visibleCount: 0 };
  }

  const rawStart = Math.floor(safeScroll / safeRowHeight);
  const startIndex = Math.max(0, rawStart - overscan);
  const rowsInView = Math.ceil(safeViewport / safeRowHeight);
  const endIndex = Math.min(safeTotal, rawStart + rowsInView + overscan);

  return {
    startIndex,
    endIndex,
    offsetTop: startIndex * safeRowHeight,
    totalHeight,
    visibleCount: endIndex - startIndex,
  };
}

/**
 * Returns clean tel: href from any user-entered BD/international phone string.
 */
export function buildSafeTelHref(rawPhone: string): string {
  const clean = toEnglishDisplayPhone(rawPhone || '').replace(/[^\d+]/g, '');
  return clean ? `tel:${clean}` : '';
}

/**
 * Resolves compact emergency strip items strictly from verified government shortcodes
 * and real non-placeholder admin/profile numbers. Never emits placeholders.
 */
export function resolveCompactEmergencyNumbers(params: {
  adminSupportPhone?: string;
  profileEmergencyContact?: string;
}): CompactEmergencyEntry[] {
  const items: CompactEmergencyEntry[] = [];
  const seenDigits = new Set<string>();

  const shortLabels: Record<string, { bn: string; en: string }> = {
    emergency_999: { bn: 'জাতীয় জরুরি সেবা', en: 'Emergency 999' },
    dife: { bn: 'শ্রম অধিদপ্তর', en: 'Labour Helpline' },
    women_109: { bn: 'নারী সহায়তা', en: 'Women Help' },
    legal_16430: { bn: 'আইনি সহায়তা', en: 'Legal Aid' },
  };

  for (const h of VERIFIED_WORKER_HELPLINES) {
    const digits = toEnglishDigits(h.numberRaw).replace(/\D/g, '');
    if (!digits || seenDigits.has(digits)) continue;
    seenDigits.add(digits);
    const label = shortLabels[h.id] || { bn: h.titleBn, en: h.titleEn };
    items.push({
      id: h.id,
      labelBn: label.bn,
      labelEn: label.en,
      numberDisplay: h.numberEn,
      numberDisplayBn: h.numberBn,
      telHref: `tel:${digits}`,
      source: 'govt_verified',
    });
  }

  const pushRealCustom = (
    id: string,
    raw: string | undefined,
    labelBn: string,
    labelEn: string,
    source: 'admin' | 'profile'
  ) => {
    if (!raw || isPlaceholderPhoneNumber(raw)) return;
    const display = toEnglishDisplayPhone(raw).trim();
    const digits = display.replace(/\D/g, '');
    if (!digits || seenDigits.has(digits) || isPlaceholderPhoneNumber(display)) return;
    seenDigits.add(digits);
    items.push({
      id,
      labelBn,
      labelEn,
      numberDisplay: display,
      numberDisplayBn: toBengaliDigits(display),
      telHref: `tel:${display.replace(/[^\d+]/g, '')}`,
      source,
    });
  };

  pushRealCustom(
    'admin-support',
    params.adminSupportPhone,
    'সহায়তা নম্বর',
    'Support Helpline',
    'admin'
  );
  pushRealCustom(
    'profile-emergency',
    params.profileEmergencyContact,
    'জরুরি যোগাযোগ',
    'Saved Emergency',
    'profile'
  );

  return items;
}

/**
 * Resolves the user's chosen SOS contact strictly from saved contacts.
 * Returns null if unset, deleted, or invalid — never returns a fake number.
 */
export function resolveSosContact(
  contacts: WorkerContact[],
  sosContactId?: string | null
): WorkerContact | null {
  if (!sosContactId) return null;
  const found = contacts.find((c) => c.id === sosContactId);
  if (!found || !found.phone || isPlaceholderPhoneNumber(found.phone)) {
    return null;
  }
  return found;
}

/**
 * Finds a real saved supervisor/line-chief contact for quick-call in Factory & Shift.
 * Returns null if none exists — never invents a phone number.
 */
export function resolveSupervisorQuickCall(
  contacts: WorkerContact[],
  currentWorkplace?: Pick<GarmentWorkplace, 'supervisorName'> | null
): WorkerContact | null {
  const valid = contacts.filter((c) => c.phone && !isPlaceholderPhoneNumber(c.phone));
  if (valid.length === 0) return null;

  const targetName = (currentWorkplace?.supervisorName || '').trim().toLowerCase();
  if (targetName) {
    const byName = valid.find((c) => (c.fullName || '').trim().toLowerCase() === targetName);
    if (byName) return byName;
  }

  const supervisor = valid.find((c) => (c.category || '').toLowerCase() === 'supervisor');
  if (supervisor) return supervisor;

  const lineChief = valid.find((c) => (c.category || '').toLowerCase() === 'line_chief');
  if (lineChief) return lineChief;

  return null;
}

/**
 * Canonical single-source attendance bonus matching DashboardView / SalaryView / Profile.
 */
export function getCanonicalAttendanceBonus(profile?: Partial<WorkerProfile> | null): number {
  if (!profile) return 0;
  if (profile.hasAttendanceBonus === false) return 0;
  const amt = Number(profile.attendanceBonusAmount);
  if (Number.isFinite(amt) && amt > 0) return roundCurrency(amt);
  const base = Number(profile.attendanceBonus);
  if (Number.isFinite(base) && base > 0) return roundCurrency(base);
  return 0;
}

export interface CanonicalFactorySalarySummary {
  hasSalarySet: boolean;
  grossSalary: number;
  basicSalary: number;
  houseRentAllowance: number;
  medicalAllowance: number;
  transportAllowance: number;
  foodAllowance: number;
  attendanceBonus: number;
  totalWithBonus: number;
}

/**
 * Computes consistent Factory & Shift salary breakdown strictly from saved profile figures.
 * Never substitutes a fake ৳12,500 when grossSalary is 0 (fixes the false-zero contradiction).
 */
export function getCanonicalFactorySalarySummary(
  profile?: Partial<WorkerProfile> | null
): CanonicalFactorySalarySummary {
  const bonus = getCanonicalAttendanceBonus(profile);
  const rawGross = Math.max(0, roundCurrency(Number(profile?.grossSalary) || 0));

  if (rawGross <= 0) {
    return {
      hasSalarySet: false,
      grossSalary: 0,
      basicSalary: 0,
      houseRentAllowance: 0,
      medicalAllowance: 0,
      transportAllowance: 0,
      foodAllowance: 0,
      attendanceBonus: bonus,
      totalWithBonus: bonus,
    };
  }

  const structure = getSalaryStructure(profile);
  return {
    hasSalarySet: structure.grossSalary > 0,
    grossSalary: structure.grossSalary,
    basicSalary: structure.basicSalary,
    houseRentAllowance: structure.houseRentAllowance,
    medicalAllowance: structure.medicalAllowance,
    transportAllowance: structure.transportAllowance,
    foodAllowance: structure.foodAllowance,
    attendanceBonus: bonus,
    totalWithBonus: roundCurrency(structure.grossSalary + bonus),
  };
}

/**
 * Builds combined holiday calendar rows for a given YYYY-MM month:
 * - All Fridays in the month (default weekly holiday, never blocked)
 * - Real verified government public holidays from BANGLADESH_PUBLIC_HOLIDAYS (exact year match)
 * - User-added factory holidays for that month
 */
export function buildFactoryHolidaysForMonth(params: {
  month: string; // YYYY-MM
  userHolidays: FactoryHolidayItem[];
}): MergedHolidayRow[] {
  const { month, userHolidays } = params;
  if (!/^\d{4}-\d{2}$/.test(month)) return [];

  const [yStr, mStr] = month.split('-');
  const year = Number(yStr);
  const monthNum = Number(mStr); // 1..12
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();

  const rows: MergedHolidayRow[] = [];

  // 1. All Fridays in the month
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(Date.UTC(year, monthNum - 1, d));
    if (dt.getUTCDay() === 5) {
      const dateISO = `${year}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      rows.push({
        id: `fri_${dateISO}`,
        date: dateISO,
        kind: 'friday',
        titleBn: 'সাপ্তাহিক ছুটি (শুক্রবার)',
        titleEn: 'Weekly Holiday (Friday)',
        isUserEditable: false,
      });
    }
  }

  // 2. Real government holidays strictly matching exact YYYY-MM from app dataset (never invent dates)
  const govtHolidays: PublicHolidayInfo[] = getPublicHolidaysForMonth(month).filter(
    (h) => h.month === month && h.date.startsWith(`${month}-`)
  );
  for (const h of govtHolidays) {
    rows.push({
      id: `govt_${h.date}`,
      date: h.date,
      kind: 'govt',
      titleBn: h.titleBn,
      titleEn: h.titleEn,
      isUserEditable: false,
    });
  }

  // 3. User-added factory holidays for this month
  for (const uh of userHolidays) {
    if ((uh.date || '').startsWith(`${month}-`)) {
      rows.push({
        id: uh.id,
        date: uh.date,
        kind: 'factory',
        titleBn: uh.title,
        titleEn: uh.title,
        notes: uh.notes,
        isUserEditable: true,
      });
    }
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
