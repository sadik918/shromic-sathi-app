import type { FeedbackCategory, Language, SupportFeedback } from '../types';
import type { PlatformAnnouncement, PlatformConfig } from './adminLogic';
import { filterVisibleUserAnnouncements } from './homeDashboardV2';

export const NOTICES_READ_EVENT = 'shromik-sathi-notices-read-updated';

const READ_PREFIX = 'shromik_sathi_read_notices_v2_';
const DISMISSED_POPUP_PREFIX = 'shromik_sathi_dismissed_popups_v2_';

function safeUserScope(uid?: string | null): string {
  const clean = (uid || '').trim();
  return clean ? clean.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) : 'guest';
}

function readIdSet(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIdSet(key: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(new Set(ids)).slice(-300);
    localStorage.setItem(key, JSON.stringify(unique));
    window.dispatchEvent(new Event(NOTICES_READ_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getReadNoticeIds(uid?: string | null): string[] {
  return readIdSet(`${READ_PREFIX}${safeUserScope(uid)}`);
}

export function markNoticeAsRead(uid: string | null | undefined, noticeId: string): string[] {
  const id = (noticeId || '').trim();
  if (!id) return getReadNoticeIds(uid);
  const current = getReadNoticeIds(uid);
  if (current.includes(id)) return current;
  const next = [...current, id];
  writeIdSet(`${READ_PREFIX}${safeUserScope(uid)}`, next);
  return next;
}

export function markAllNoticesAsRead(uid: string | null | undefined, noticeIds: string[]): string[] {
  const current = getReadNoticeIds(uid);
  const next = Array.from(new Set([...current, ...noticeIds.filter(Boolean)]));
  writeIdSet(`${READ_PREFIX}${safeUserScope(uid)}`, next);
  return next;
}

export function getDismissedPopupNoticeIds(uid?: string | null): string[] {
  return readIdSet(`${DISMISSED_POPUP_PREFIX}${safeUserScope(uid)}`);
}

export function dismissNoticePopup(uid: string | null | undefined, noticeId: string): string[] {
  const id = (noticeId || '').trim();
  if (!id) return getDismissedPopupNoticeIds(uid);
  const current = getDismissedPopupNoticeIds(uid);
  if (current.includes(id)) return current;
  const next = [...current, id];
  writeIdSet(`${DISMISSED_POPUP_PREFIX}${safeUserScope(uid)}`, next);
  return next;
}

export function getUnreadPublishedNotices(
  announcements: PlatformAnnouncement[],
  readIds: string[],
  isAdminUser = false
): PlatformAnnouncement[] {
  const visible = filterVisibleUserAnnouncements(announcements, isAdminUser);
  const readSet = new Set(readIds);
  return visible.filter((ann) => ann && !readSet.has(ann.id));
}

export function getNextPopupNotice(
  announcements: PlatformAnnouncement[],
  readIds: string[],
  dismissedIds: string[],
  isAdminUser = false
): PlatformAnnouncement | null {
  const unread = getUnreadPublishedNotices(announcements, readIds, isAdminUser);
  const dismissedSet = new Set(dismissedIds);
  const sorted = [...unread].sort((a, b) => {
    const bk = b.publishedAt || b.createdAt || '';
    const ak = a.publishedAt || a.createdAt || '';
    return bk.localeCompare(ak);
  });
  return sorted.find((ann) => !dismissedSet.has(ann.id)) || null;
}

/** Filters placeholder/unset admin support contact values so no fake helpline ever shows. */
export function resolveRealAdminSupportContacts(
  settings?: Partial<PlatformConfig> | null
): {
  phone: string;
  email: string;
  hoursBn: string;
  hasAnyContact: boolean;
} {
  const rawPhone = String(settings?.supportPhone || '').trim();
  const rawEmail = String(settings?.supportEmail || '').trim();
  const rawHours = String(settings?.supportHoursBn || '').trim();

  const isPlaceholderPhone =
    !rawPhone ||
    /1700[-\s]*000000/.test(rawPhone) ||
    /0000[-\s]*0000/.test(rawPhone) ||
    /^[\s+()-0]+$/.test(rawPhone);

  const isPlaceholderEmail =
    !rawEmail ||
    /example\.com$/i.test(rawEmail) ||
    /test@test/i.test(rawEmail) ||
    !rawEmail.includes('@');

  const phone = isPlaceholderPhone ? '' : rawPhone;
  const email = isPlaceholderEmail ? '' : rawEmail;
  const hoursBn = phone || email ? rawHours : '';

  return {
    phone,
    email,
    hoursBn,
    hasAnyContact: Boolean(phone || email),
  };
}

/** Checks if an identical message was just submitted (idempotency guard against double-taps/retries). */
export function isDuplicatePendingSubmission(params: {
  lastSubmission: { key: string; atMs: number } | null;
  category: FeedbackCategory | string;
  message: string;
  nowMs?: number;
  windowMs?: number;
}): boolean {
  const { lastSubmission, category, message, nowMs = Date.now(), windowMs = 6000 } = params;
  if (!lastSubmission) return false;
  const normalizedKey = `${category}::${message.trim().replace(/\s+/g, ' ')}`;
  return lastSubmission.key === normalizedKey && nowMs - lastSubmission.atMs < windowMs;
}

export function buildSubmissionKey(category: FeedbackCategory | string, message: string): string {
  return `${category}::${message.trim().replace(/\s+/g, ' ')}`;
}

export interface ChatBubbleEntry {
  id: string;
  ticketId: string;
  dateISO: string;
  sender: 'user' | 'support';
  senderName: string;
  message: string;
  timestampLabel: string;
  status?: 'pending' | 'replied' | 'resolved' | 'waiting';
  category?: FeedbackCategory;
  isTicketRoot: boolean;
}

function extractDateISO(raw: unknown, fallbackISO: string): string {
  if (typeof raw === 'string') {
    const m = raw.match(/(\d{4}-\d{2}-\d{2})/);
    if (m) return m[1];
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return new Date(raw).toISOString().slice(0, 10);
  }
  if (raw && typeof raw === 'object' && 'seconds' in raw) {
    const sec = Number((raw as { seconds: number }).seconds);
    if (Number.isFinite(sec)) return new Date(sec * 1000).toISOString().slice(0, 10);
  }
  return fallbackISO;
}

/** Flattens saved support tickets & replies chronologically (oldest top, newest bottom) grouped by date. */
export function buildSupportConversationEntries(
  feedbackList: SupportFeedback[],
  fallbackISO: string,
  lang: Language,
  extraRepliesMap?: Map<
    string,
    Array<{ id: string; authorName: string; authorRole?: string; message: string; createdAt: string }>
  >
): Array<{ dateISO: string; items: ChatBubbleEntry[] }> {
  const entries: ChatBubbleEntry[] = [];
  const seenBubbleKeys = new Set<string>();

  for (const ticket of feedbackList || []) {
    if (!ticket || !ticket.message?.trim()) continue;
    const tDate = extractDateISO(ticket.createdAt, fallbackISO);
    const rootKey = `root:${ticket.id}`;
    if (!seenBubbleKeys.has(rootKey)) {
      seenBubbleKeys.add(rootKey);
      entries.push({
        id: ticket.id,
        ticketId: ticket.id,
        dateISO: tDate,
        sender: 'user',
        senderName: lang === 'bn' ? 'আপনি' : 'You',
        message: ticket.message,
        timestampLabel: typeof ticket.createdAt === 'string' && ticket.createdAt.length >= 16 ? ticket.createdAt.slice(11, 16) : '',
        category: ticket.category,
        isTicketRoot: true,
      });
    }

    const mergedRepliesMap = new Map<
      string,
      { id: string; authorName: string; authorRole?: string; message: string; createdAt: string }
    >();
    for (const r of ticket.replies || []) {
      if (r && r.id && r.message?.trim()) mergedRepliesMap.set(r.id, r);
    }
    for (const r of extraRepliesMap?.get(ticket.id) || []) {
      if (r && r.id && r.message?.trim() && !mergedRepliesMap.has(r.id)) {
        mergedRepliesMap.set(r.id, r);
      }
    }

    for (const rep of mergedRepliesMap.values()) {
      const rKey = `rep:${ticket.id}:${rep.id}`;
      if (seenBubbleKeys.has(rKey)) continue;
      seenBubbleKeys.add(rKey);
      const isUser = rep.authorRole === 'user';
      entries.push({
        id: rep.id,
        ticketId: ticket.id,
        dateISO: extractDateISO(rep.createdAt, tDate),
        sender: isUser ? 'user' : 'support',
        senderName: isUser
          ? lang === 'bn'
            ? 'আপনি'
            : 'You'
          : rep.authorName || (lang === 'bn' ? 'সাপোর্ট টিম' : 'Support Team'),
        message: rep.message,
        timestampLabel:
          typeof rep.createdAt === 'string' && rep.createdAt.length >= 16
            ? rep.createdAt.slice(11, 16)
            : '',
        isTicketRoot: false,
      });
    }
  }

  // Group chronologically by dateISO
  const sorted = [...entries].sort((a, b) => {
    const cmp = a.dateISO.localeCompare(b.dateISO);
    if (cmp !== 0) return cmp;
    return a.timestampLabel.localeCompare(b.timestampLabel);
  });

  const groups: Array<{ dateISO: string; items: ChatBubbleEntry[] }> = [];
  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.dateISO === item.dateISO) {
      last.items.push(item);
    } else {
      groups.push({ dateISO: item.dateISO, items: [item] });
    }
  }
  return groups;
}

/** Real Web Speech API availability check (never fake voice claims). */
export function isBrowserSpeechAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function'
  );
}
