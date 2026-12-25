/**
 * Shared pure analytics types, categorization, privacy masking, and aggregation helpers
 * for Xona (জোনা) usage analytics.
 *
 * Strict privacy rules:
 * - Zero private salary/expense/loan amounts stored or returned.
 * - Zero full conversation transcripts or raw user questions stored.
 * - User identifiers are deterministically masked (never raw email or full UID).
 * - Zero fabricated / seeded historical numbers — empty state is strictly 0 / [].
 * Safe for both browser client, Express server, and Node tests.
 */
import { computeBstComponentsFromUtcMs } from './networkTime.ts';

export type XonaInputType = 'voice' | 'chat';

export type XonaActionCategory =
  | 'overtime'
  | 'attendance'
  | 'expense'
  | 'bazar_list'
  | 'report'
  | 'guide'
  | 'navigation'
  | 'income'
  | 'loan'
  | 'reminder'
  | 'alarm'
  | 'note'
  | 'unknown';

export type XonaOutcome = 'success' | 'failed' | 'unknown';

export type XonaAnalyticsFilter = 'today' | '7d' | '30d' | 'month';

export interface XonaUsageEventRecord {
  id: string;
  userId: string; // Authenticated UID on Firestore; 'guest' when unauthenticated server-side
  userMasked: string; // Strictly masked label e.g. u•9f3a or sa•••@gmail.com
  inputType: XonaInputType;
  actionCategory: XonaActionCategory;
  activeTab: string;
  result: XonaOutcome;
  dateISO: string; // YYYY-MM-DD in Asia/Dhaka
  monthISO: string; // YYYY-MM in Asia/Dhaka
  createdAtMs: number;
}

export interface XonaActionCategoryMeta {
  id: XonaActionCategory;
  labelBn: string;
  labelEn: string;
  color: string;
}

export const XONA_ACTION_CATEGORY_LIST: XonaActionCategoryMeta[] = [
  { id: 'overtime', labelBn: 'ওভারটাইম', labelEn: 'Overtime', color: '#059669' },
  { id: 'attendance', labelBn: 'হাজিরা', labelEn: 'Attendance', color: '#0D9488' },
  { id: 'expense', labelBn: 'খরচ', labelEn: 'Expense', color: '#0284C7' },
  { id: 'bazar_list', labelBn: 'বাজার লিস্ট', labelEn: 'Bazar List', color: '#D97706' },
  { id: 'report', labelBn: 'রিপোর্ট', labelEn: 'Report', color: '#064E3B' },
  { id: 'guide', labelBn: 'গাইড', labelEn: 'Guide', color: '#10B981' },
  { id: 'navigation', labelBn: 'নেভিগেশন', labelEn: 'Navigation', color: '#14B8A6' },
  { id: 'income', labelBn: 'আয়/বেতন', labelEn: 'Income/Salary', color: '#16A34A' },
  { id: 'loan', labelBn: 'লোন/অগ্রিম', labelEn: 'Loan/Advance', color: '#CA8A04' },
  { id: 'reminder', labelBn: 'রিমাইন্ডার', labelEn: 'Reminder', color: '#475569' },
  { id: 'alarm', labelBn: 'অ্যালার্ম', labelEn: 'Alarm', color: '#64748B' },
  { id: 'note', labelBn: 'নোট', labelEn: 'Note', color: '#0F766E' },
  { id: 'unknown', labelBn: 'অজানা', labelEn: 'Unknown', color: '#E11D48' },
];

const CATEGORY_META_MAP = new Map<XonaActionCategory, XonaActionCategoryMeta>(
  XONA_ACTION_CATEGORY_LIST.map((item) => [item.id, item])
);

const VALID_CATEGORIES = new Set<string>(XONA_ACTION_CATEGORY_LIST.map((c) => c.id));
const VALID_INPUT_TYPES = new Set<string>(['voice', 'chat']);
const VALID_RESULTS = new Set<string>(['success', 'failed', 'unknown']);

export function isValidXonaActionCategory(val: unknown): val is XonaActionCategory {
  return typeof val === 'string' && VALID_CATEGORIES.has(val);
}

export function isValidXonaInputType(val: unknown): val is XonaInputType {
  return typeof val === 'string' && VALID_INPUT_TYPES.has(val);
}

export function isValidXonaOutcome(val: unknown): val is XonaOutcome {
  return typeof val === 'string' && VALID_RESULTS.has(val);
}

export function isValidXonaFilter(val: unknown): val is XonaAnalyticsFilter {
  return val === 'today' || val === '7d' || val === '30d' || val === 'month';
}

export function getXonaActionCategoryMeta(category: XonaActionCategory): XonaActionCategoryMeta {
  return CATEGORY_META_MAP.get(category) || CATEGORY_META_MAP.get('guide')!;
}

const TAB_LABEL_MAP: Record<string, { bn: string; en: string }> = {
  dashboard: { bn: 'হোম', en: 'Home' },
  home: { bn: 'হোম', en: 'Home' },
  attendance: { bn: 'হাজিরা', en: 'Attendance' },
  salary: { bn: 'বেতন', en: 'Salary' },
  overtime: { bn: 'ওভারটাইম', en: 'Overtime' },
  expenses: { bn: 'হিসাব', en: 'Accounts' },
  expense: { bn: 'হিসাব', en: 'Accounts' },
  reports: { bn: 'রিপোর্ট', en: 'Reports' },
  report: { bn: 'রিপোর্ট', en: 'Reports' },
  more: { bn: 'আরও', en: 'More' },
  menu: { bn: 'আরও', en: 'More' },
  profile: { bn: 'প্রোফাইল', en: 'Profile' },
  alarms: { bn: 'অ্যালার্ম', en: 'Alarms' },
  reminders: { bn: 'রিমাইন্ডার', en: 'Reminders' },
  loans: { bn: 'লোন', en: 'Loans' },
  contacts: { bn: 'কন্টাক্ট', en: 'Contacts' },
  support: { bn: 'সাপোর্ট', en: 'Support' },
};

export function getXonaTabLabel(tabId: string): { bn: string; en: string } {
  const clean = String(tabId || 'dashboard').trim().toLowerCase();
  return TAB_LABEL_MAP[clean] || { bn: 'অন্যান্য', en: 'Other' };
}

export function normalizeXonaTabId(rawTab?: string | null): string {
  const clean = String(rawTab || 'dashboard')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
  return clean || 'dashboard';
}

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
export function toBnDigitsCompact(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

const BN_WEEKDAYS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BN_SHORT_MONTHS = ['জানু', 'ফেব', 'মার্চ', 'এপ্রি', 'মে', 'জুন', 'জুলা', 'আগ', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const EN_SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getDhakaDateAndMonth(nowMs: number = Date.now()): { dateISO: string; monthISO: string } {
  const bst = computeBstComponentsFromUtcMs(nowMs);
  return {
    dateISO: bst.dateISO,
    monthISO: bst.dateISO.slice(0, 7),
  };
}

function shiftIsoDays(baseDateISO: string, deltaDays: number): string {
  const [y, m, d] = baseDateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatShortDateLabel(dateISO: string): { labelBn: string; labelEn: string } {
  const [, m, d] = dateISO.split('-').map(Number);
  const monthIdx = Math.max(0, Math.min(11, (m || 1) - 1));
  const dayNum = d || 1;
  return {
    labelBn: `${toBnDigitsCompact(dayNum)} ${BN_SHORT_MONTHS[monthIdx]}`,
    labelEn: `${dayNum} ${EN_SHORT_MONTHS[monthIdx]}`,
  };
}

export function getWeekdayLabelsFromISO(dateISO: string): { weekdayBn: string; weekdayEn: string } {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const idx = dt.getUTCDay();
  return {
    weekdayBn: BN_WEEKDAYS[idx] || '',
    weekdayEn: EN_WEEKDAYS[idx] || '',
  };
}

/**
 * Formats a Dhaka HH:mm time string from a UTC millisecond timestamp.
 */
export function formatDhakaTimeLabel(ms: number): { timeBn: string; timeEn: string } {
  const bst = computeBstComponentsFromUtcMs(ms);
  const en = bst.time24;
  return { timeBn: toBnDigitsCompact(en), timeEn: en };
}

/**
 * Deterministically masks a user UID or email so admin analytics never leak PII.
 */
export function maskUserIdentifier(uidOrEmail?: string | null): string {
  const raw = String(uidOrEmail || '').trim();
  if (!raw || raw === 'guest' || raw === 'anonymous' || raw === 'worker_guide' || raw === 'worker_external' || raw === 'worker_fallback') {
    return 'guest';
  }
  const emailIdx = raw.indexOf('@');
  if (emailIdx > 0) {
    const local = raw.slice(0, emailIdx);
    const domain = raw.slice(emailIdx + 1);
    const prefix = local.slice(0, Math.min(2, local.length));
    const domPrefix = domain.slice(0, Math.min(2, domain.length));
    return `${prefix}•••@${domPrefix}••`;
  }
  if (raw.length <= 4) {
    return `${raw[0]}•••`;
  }
  return `${raw.slice(0, 2)}•••${raw.slice(-3)}`;
}

const BAZAR_KEYWORDS_RE = /(বাজার|bazar|bazaar|grocery|চাল|ডাল|সবজি|মাছ|মাংস|ডিম|তেল|আলু|পেঁয়াজ|মরিচ|রসুন)/i;
const REPORT_KEYWORDS_RE = /(রিপোর্ট|report|pdf|সারাংশ|summary|মোট কত|কত পেলাম|কত খরচ|ব্যালেন্স)/i;
const OT_KEYWORDS_RE = /(ওভারটাইম|ওটি|\bot\b|overtime)/i;
const ATT_KEYWORDS_RE = /(হাজিরা|উপস্থিত|অনুপস্থিত|ছুটি|দেরি|attendance|present|absent|leave|late|shift|শিফট)/i;
const EXP_KEYWORDS_RE = /(খরচ|expense|টাকা গেল|বিল|ভাড়া|ওষুধ|রিকশা)/i;

/**
 * Maps Xona parser/guide output to one of the aggregate analytics categories
 * WITHOUT storing any raw transcript or private financial values.
 */
export function classifyXonaActionCategory(params: {
  kind?: string | null;
  expenseCategory?: string | null;
  parsedType?: string | null;
  activeTab?: string | null;
  isUnknown?: boolean;
  hintText?: string | null;
}): XonaActionCategory {
  if (params.isUnknown) return 'unknown';

  const hint = String(params.hintText || '');
  const kind = String(params.kind || '').toLowerCase();

  if (kind === 'overtime') return 'overtime';
  if (kind === 'attendance') return 'attendance';
  if (kind === 'income') return 'income';
  if (kind === 'loan') return 'loan';
  if (kind === 'reminder') return 'reminder';
  if (kind === 'alarm') return 'alarm';
  if (kind === 'note') return 'note';
  if (kind === 'expense') {
    if (params.expenseCategory === 'food' || BAZAR_KEYWORDS_RE.test(hint)) {
      return 'bazar_list';
    }
    return 'expense';
  }

  if (params.parsedType === 'navigate') return 'navigation';
  if (params.parsedType === 'query') {
    if (BAZAR_KEYWORDS_RE.test(hint)) return 'bazar_list';
    if (REPORT_KEYWORDS_RE.test(hint)) return 'report';
    if (OT_KEYWORDS_RE.test(hint)) return 'overtime';
    if (ATT_KEYWORDS_RE.test(hint)) return 'attendance';
    if (EXP_KEYWORDS_RE.test(hint)) return 'expense';
    return 'report';
  }
  if (params.parsedType === 'protected_guide') return 'guide';

  // Guide / chat fallback inference from keyword/tab (never saves text!)
  if (BAZAR_KEYWORDS_RE.test(hint)) return 'bazar_list';
  if (REPORT_KEYWORDS_RE.test(hint)) return 'report';
  if (OT_KEYWORDS_RE.test(hint)) return 'overtime';
  if (ATT_KEYWORDS_RE.test(hint)) return 'attendance';
  if (EXP_KEYWORDS_RE.test(hint)) return 'expense';

  const tab = String(params.activeTab || '').toLowerCase();
  if (tab === 'reports' || tab === 'report') return 'report';
  return 'guide';
}

export function filterXonaEventsByRange(
  events: XonaUsageEventRecord[],
  filter: XonaAnalyticsFilter,
  nowMs: number = Date.now()
): XonaUsageEventRecord[] {
  const { dateISO: todayISO, monthISO } = getDhakaDateAndMonth(nowMs);
  const start7d = shiftIsoDays(todayISO, -6);
  const start30d = shiftIsoDays(todayISO, -29);

  return events.filter((ev) => {
    if (!ev.dateISO) return false;
    if (filter === 'today') return ev.dateISO === todayISO;
    if (filter === '7d') return ev.dateISO >= start7d && ev.dateISO <= todayISO;
    if (filter === '30d') return ev.dateISO >= start30d && ev.dateISO <= todayISO;
    return ev.monthISO === monthISO;
  });
}

export interface XonaDailyPoint {
  dateISO: string;
  labelBn: string;
  labelEn: string;
  voice: number;
  chat: number;
  total: number;
}

export interface XonaActionBreakdownItem {
  category: XonaActionCategory;
  labelBn: string;
  labelEn: string;
  count: number;
  pct: number;
  color: string;
}

export interface XonaTopTabQuestionItem {
  key: string;
  tabId: string;
  tabLabelBn: string;
  tabLabelEn: string;
  category: XonaActionCategory;
  topicLabelBn: string;
  topicLabelEn: string;
  count: number;
  pct: number;
}

export interface XonaRecentSessionRow {
  id: string;
  dateISO: string;
  weekdayBn: string;
  weekdayEn: string;
  timeBn: string;
  timeEn: string;
  userMasked: string;
  inputType: XonaInputType;
  actionCategory: XonaActionCategory;
  actionLabelBn: string;
  actionLabelEn: string;
  activeTab: string;
  tabLabelBn: string;
  tabLabelEn: string;
  result: XonaOutcome;
  createdAtMs: number;
}

export interface XonaAnalyticsSummary {
  filter: XonaAnalyticsFilter;
  todayISO: string;
  monthISO: string;
  totalSessions: number;
  todaySessions: number;
  activeUsers7d: number;
  activeUsers30d: number;
  voiceCount: number;
  chatCount: number;
  voicePct: number;
  chatPct: number;
  successCount: number;
  failedCount: number;
  unknownCount: number;
  dailySeries: XonaDailyPoint[];
  actionBreakdown: XonaActionBreakdownItem[];
  topTabQuestions: XonaTopTabQuestionItem[];
  recentSessions: XonaRecentSessionRow[];
}

export function computeXonaAnalyticsSummary(
  allEvents: XonaUsageEventRecord[],
  filter: XonaAnalyticsFilter,
  nowMs: number = Date.now()
): XonaAnalyticsSummary {
  const { dateISO: todayISO, monthISO } = getDhakaDateAndMonth(nowMs);
  const start7d = shiftIsoDays(todayISO, -6);
  const start30d = shiftIsoDays(todayISO, -29);

  // Deduplicate by event ID just in case Firestore & Express overlap
  const seen = new Set<string>();
  const deduped: XonaUsageEventRecord[] = [];
  for (const ev of allEvents) {
    if (!ev || !ev.id || seen.has(ev.id)) continue;
    seen.add(ev.id);
    deduped.push(ev);
  }

  let todaySessions = 0;
  const users7d = new Set<string>();
  const users30d = new Set<string>();
  const dailyMap = new Map<string, { voice: number; chat: number }>();

  for (let i = -29; i <= 0; i++) {
    const d = shiftIsoDays(todayISO, i);
    dailyMap.set(d, { voice: 0, chat: 0 });
  }

  for (const ev of deduped) {
    const userKey = ev.userId && ev.userId !== 'guest' ? ev.userId : ev.userMasked || 'guest';
    if (ev.dateISO === todayISO) todaySessions += 1;
    if (ev.dateISO >= start7d && ev.dateISO <= todayISO) users7d.add(userKey);
    if (ev.dateISO >= start30d && ev.dateISO <= todayISO) {
      users30d.add(userKey);
      const bucket = dailyMap.get(ev.dateISO);
      if (bucket) {
        if (ev.inputType === 'voice') bucket.voice += 1;
        else bucket.chat += 1;
      }
    }
  }

  const dailySeries: XonaDailyPoint[] = [];
  for (let i = -29; i <= 0; i++) {
    const d = shiftIsoDays(todayISO, i);
    const b = dailyMap.get(d) || { voice: 0, chat: 0 };
    const lbl = formatShortDateLabel(d);
    dailySeries.push({
      dateISO: d,
      labelBn: lbl.labelBn,
      labelEn: lbl.labelEn,
      voice: b.voice,
      chat: b.chat,
      total: b.voice + b.chat,
    });
  }

  const filtered = filterXonaEventsByRange(deduped, filter, nowMs).sort(
    (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
  );

  let voiceCount = 0;
  let chatCount = 0;
  let successCount = 0;
  let failedCount = 0;
  let unknownCount = 0;

  const actionCounts = new Map<XonaActionCategory, number>();
  const tabTopicCounts = new Map<string, { tabId: string; category: XonaActionCategory; count: number }>();

  for (const ev of filtered) {
    if (ev.inputType === 'voice') voiceCount += 1;
    else chatCount += 1;

    if (ev.result === 'success') successCount += 1;
    else if (ev.result === 'failed') failedCount += 1;
    else unknownCount += 1;

    actionCounts.set(ev.actionCategory, (actionCounts.get(ev.actionCategory) || 0) + 1);

    const safeTab = normalizeXonaTabId(ev.activeTab);
    const topicKey = `${safeTab}::${ev.actionCategory}`;
    const existing = tabTopicCounts.get(topicKey);
    if (existing) {
      existing.count += 1;
    } else {
      tabTopicCounts.set(topicKey, { tabId: safeTab, category: ev.actionCategory, count: 1 });
    }
  }

  const totalSessions = filtered.length;
  const voicePct = totalSessions > 0 ? Math.round((voiceCount / totalSessions) * 100) : 0;
  const chatPct = totalSessions > 0 ? 100 - voicePct : 0;

  const actionBreakdown: XonaActionBreakdownItem[] = Array.from(actionCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => {
      const meta = getXonaActionCategoryMeta(category);
      return {
        category,
        labelBn: meta.labelBn,
        labelEn: meta.labelEn,
        count,
        pct: totalSessions > 0 ? Math.round((count / totalSessions) * 100) : 0,
        color: meta.color,
      };
    });

  const topTabQuestions: XonaTopTabQuestionItem[] = Array.from(tabTopicCounts.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 8)
    .map(([key, item]) => {
      const tabLbl = getXonaTabLabel(item.tabId);
      const catMeta = getXonaActionCategoryMeta(item.category);
      return {
        key,
        tabId: item.tabId,
        tabLabelBn: tabLbl.bn,
        tabLabelEn: tabLbl.en,
        category: item.category,
        topicLabelBn: catMeta.labelBn,
        topicLabelEn: catMeta.labelEn,
        count: item.count,
        pct: totalSessions > 0 ? Math.round((item.count / totalSessions) * 100) : 0,
      };
    });

  const recentSessions: XonaRecentSessionRow[] = filtered.slice(0, 30).map((ev) => {
    const wd = getWeekdayLabelsFromISO(ev.dateISO);
    const tm = formatDhakaTimeLabel(ev.createdAtMs || nowMs);
    const catMeta = getXonaActionCategoryMeta(ev.actionCategory);
    const tabLbl = getXonaTabLabel(ev.activeTab);
    return {
      id: ev.id,
      dateISO: ev.dateISO,
      weekdayBn: wd.weekdayBn,
      weekdayEn: wd.weekdayEn,
      timeBn: tm.timeBn,
      timeEn: tm.timeEn,
      userMasked: ev.userMasked || 'guest',
      inputType: ev.inputType,
      actionCategory: ev.actionCategory,
      actionLabelBn: catMeta.labelBn,
      actionLabelEn: catMeta.labelEn,
      activeTab: ev.activeTab,
      tabLabelBn: tabLbl.bn,
      tabLabelEn: tabLbl.en,
      result: ev.result,
      createdAtMs: ev.createdAtMs,
    };
  });

  return {
    filter,
    todayISO,
    monthISO,
    totalSessions,
    todaySessions,
    activeUsers7d: users7d.size,
    activeUsers30d: users30d.size,
    voiceCount,
    chatCount,
    voicePct,
    chatPct,
    successCount,
    failedCount,
    unknownCount,
    dailySeries,
    actionBreakdown,
    topTabQuestions,
    recentSessions,
  };
}
