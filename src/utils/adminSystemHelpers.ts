import type {
  AnnouncementCategory,
  PlatformAnnouncement,
  SystemErrorLog,
} from './adminLogic';
import { toBengaliDigits } from './calculations';

export type AnnouncementStatus = PlatformAnnouncement['status'];

export type AdminSettingsSubTab = 'notices' | 'features' | 'policy' | 'integrations' | 'social' | 'security' | 'demo';

export interface NoticeTemplate {
  id: string;
  labelBn: string;
  labelEn: string;
  category: AnnouncementCategory;
  titleBn: string;
  messageBn: string;
}

export const ADMIN_NOTICE_TEMPLATES: NoticeTemplate[] = [
  {
    id: 'holiday_notice',
    labelBn: 'সরকারি ছুটি',
    labelEn: 'Public Holiday',
    category: 'general',
    titleBn: 'আসন্ন সরকারি ছুটির দিনগুলোতে হাজিরা ও ওভারটাইম হিসাব',
    messageBn:
      'আসন্ন সরকারি ছুটির দিনে ডিউটি করলে হাজিরা পাতায় "সরকারি ছুটি" নির্বাচন করে ওভারটাইম ঘণ্টা লিখুন। শ্রম আইন অনুযায়ী সঠিক হিসাব স্বয়ংক্রিয়ভাবে যুক্ত হবে।',
  },
  {
    id: 'salary_bonus',
    labelBn: 'বেতন ও বোনাস',
    labelEn: 'Salary & Bonus',
    category: 'important_update',
    titleBn: 'মাসিক বেতন, হাজিরা বোনাস ও ওভারটাইম মিলিয়ে নিন',
    messageBn:
      'মাস শেষে পে-স্লিপ পাওয়ার আগে আপনার উপস্থিতি, দেরি, এবং মোট ওভারটাইম ঘণ্টার হিসাব রিপোর্ট পাতা থেকে মিলিয়ে নিতে পারেন।',
  },
  {
    id: 'new_feature',
    labelBn: 'নতুন সুবিধা',
    labelEn: 'New Feature',
    category: 'new_feature',
    titleBn: 'বেতন ও সুবিধা ক্যালকুলেটর এবং রিপোর্ট আপডেট',
    messageBn:
      'এখন আরও সহজে মাসিক হাজিরা রিপোর্ট, ওভারটাইম চার্ট এবং গ্র্যাচুইটি ও ছুটির টাকা হিসাব করতে পারবেন।',
  },
  {
    id: 'maintenance',
    labelBn: 'সার্ভার রক্ষণাবেক্ষণ',
    labelEn: 'Maintenance',
    category: 'maintenance',
    titleBn: 'নির্ধারিত সময়ে সংক্ষিপ্ত অ্যাপ উন্নয়ন কাজ',
    messageBn:
      'সিস্টেমের গতি ও নিরাপত্তা বাড়াতে সংক্ষিপ্ত রক্ষণাবেক্ষণ চলবে। এ সময় অফলাইনে সেভ করা আপনার সব হিসাব সম্পূর্ণ নিরাপদ থাকবে।',
  },
];

export function computeAnnouncementCounts(announcements: PlatformAnnouncement[]) {
  let published = 0;
  let draft = 0;
  let archived = 0;
  for (const ann of announcements) {
    if (ann.status === 'published') published += 1;
    else if (ann.status === 'draft') draft += 1;
    else if (ann.status === 'archived') archived += 1;
  }
  return {
    total: announcements.length,
    published,
    draft,
    archived,
  };
}

export function filterAnnouncements(
  announcements: PlatformAnnouncement[],
  statusFilter: AnnouncementStatus | 'all',
  query: string
): PlatformAnnouncement[] {
  const q = query.trim().toLowerCase();
  return announcements.filter((ann) => {
    if (statusFilter !== 'all' && ann.status !== statusFilter) return false;
    if (!q) return true;
    return (
      ann.titleBn.toLowerCase().includes(q) ||
      ann.messageBn.toLowerCase().includes(q) ||
      ann.titleEn.toLowerCase().includes(q) ||
      ann.category.toLowerCase().includes(q)
    );
  });
}

export interface TranslatedErrorInfo {
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
  moduleBn: string;
  moduleEn: string;
  suggestionBn: string;
  suggestionEn: string;
}

const KNOWN_ERROR_TRANSLATIONS: Record<string, TranslatedErrorInfo> = {
  SYNC_RETRY_DELAY: {
    titleBn: 'দুর্বল ইন্টারনেটের কারণে তথ্য জমা হতে সাময়িক দেরি',
    titleEn: 'Temporary sync delay on slow network',
    detailBn:
      'ব্যবহারকারীর ফোনে ইন্টারনেট ধীর থাকায় ২টি হিসাব আপাতত ফোনে নিরাপদে জমা আছে। ভালো নেটওয়ার্ক পেলেই স্বয়ংক্রিয়ভাবে ক্লাউডে চলে যাবে।',
    detailEn:
      '2 records are safely stored locally due to weak 2G connectivity and will auto-sync once the network stabilizes.',
    moduleBn: 'অফলাইন সিঙ্ক ব্যবস্থা',
    moduleEn: 'Offline Sync Queue',
    suggestionBn: 'এটি স্বাভাবিক আচরণ; ব্যবহারকারী ওয়াইফাই বা ৪জি পেলে ঠিক হয়ে যায়।',
    suggestionEn: 'Expected fallback behavior; resolves automatically on stable connection.',
  },
  POPUP_CLOSED_BY_USER: {
    titleBn: 'গুগল লগইন উইন্ডো মাঝপথে বন্ধ করা হয়েছে',
    titleEn: 'Google sign-in popup closed early',
    detailBn:
      'ব্যবহারকারী গুগল দিয়ে সাইন-ইন শেষ করার আগেই পপআপ জানালাটি বন্ধ করেছেন। পুনরায় চেষ্টা করলে স্বাভাবিকভাবে লগইন হবে।',
    detailEn:
      'The user dismissed the Google OAuth popup before finishing sign-in on mobile WebView.',
    moduleBn: 'অ্যাকাউন্ট লগইন',
    moduleEn: 'Account Authentication',
    suggestionBn: 'ব্যবহারকারীকে পুনরায় সাইন-ইন বোতামে চাপতে বা ইমেইল লগইন ব্যবহার করতে বলা যায়।',
    suggestionEn: 'User can retry sign-in or use email/phone credentials.',
  },
};

export function translateSystemError(err: SystemErrorLog): TranslatedErrorInfo {
  const known = KNOWN_ERROR_TRANSLATIONS[err.errorCode];
  if (known) return known;

  const categoryMap: Record<SystemErrorLog['category'], { bn: string; en: string }> = {
    offline_queue: { bn: 'অফলাইন সিঙ্ক ব্যবস্থা', en: 'Offline Sync Queue' },
    auth: { bn: 'অ্যাকাউন্ট লগইন', en: 'Authentication' },
    firestore_sync: { bn: 'ক্লাউড ডেটাবেস', en: 'Cloud Database' },
    pwa_storage: { bn: 'মেমোরি ও স্টোরেজ', en: 'PWA Storage' },
    ui_runtime: { bn: 'স্ক্রিন প্রদর্শন', en: 'UI Runtime' },
  };
  const mod = categoryMap[err.category] || { bn: err.affectedModule, en: err.affectedModule };
  return {
    titleBn: `সিস্টেম সতর্কতা: ${mod.bn}`,
    titleEn: `System Notice: ${mod.en}`,
    detailBn: err.sanitizedMessage,
    detailEn: err.sanitizedMessage,
    moduleBn: mod.bn,
    moduleEn: mod.en,
    suggestionBn: 'পরীক্ষা করে ঠিক থাকলে সমাধানকৃত হিসেবে চিহ্নিত করুন।',
    suggestionEn: 'Verify status and mark resolved once checked.',
  };
}

export interface SystemHealthInput {
  isOnline: boolean;
  hasAuthSession: boolean;
  isDemoMode: boolean;
  pendingWritesCount: number;
  unresolvedErrorsCount: number;
  storageUsedKB: number;
}

export interface SystemHealthSummary {
  overallLevel: 'healthy' | 'attention' | 'offline';
  overallLabelBn: string;
  overallLabelEn: string;
  overallDetailBn: string;
  overallDetailEn: string;
  checks: Array<{
    id: string;
    labelBn: string;
    labelEn: string;
    statusTextBn: string;
    statusTextEn: string;
    ok: boolean;
  }>;
}

export function computeSystemHealthSummary(input: SystemHealthInput): SystemHealthSummary {
  const overallLevel: SystemHealthSummary['overallLevel'] = !input.isOnline
    ? 'offline'
    : input.unresolvedErrorsCount > 0 || input.pendingWritesCount > 5
    ? 'attention'
    : 'healthy';

  const overallLabelBn =
    overallLevel === 'healthy'
      ? 'সব সিস্টেম স্বাভাবিক ও সচল'
      : overallLevel === 'offline'
      ? 'অফলাইন সংরক্ষণ মোড চালু'
      : 'মনোযোগ প্রয়োজন';

  const overallLabelEn =
    overallLevel === 'healthy'
      ? 'All Systems Healthy'
      : overallLevel === 'offline'
      ? 'Running in Offline Mode'
      : 'Needs Attention';

  const overallDetailBn =
    overallLevel === 'healthy'
      ? 'লগইন, ক্লাউড ডেটাবেস, অফলাইন সিঙ্ক এবং ব্রাউজার স্টোরেজ কোনো বাধা ছাড়াই সচল আছে।'
      : overallLevel === 'offline'
      ? 'ইন্টারনেট সংযোগ বিচ্ছিন্ন থাকায় সব নতুন হিসাব ফোনে নিরাপদে জমা হচ্ছে; নেট পেলে আপনাআপনি আপলোড হবে।'
      : 'সিস্টেম সচল আছে, তবে নিচের অপেক্ষমাণ সিঙ্ক বা অমীমাংসিত সতর্কতাটি দেখে নিন।';

  const overallDetailEn =
    overallLevel === 'healthy'
      ? 'Authentication, cloud database, offline queue, and local storage are operating normally.'
      : overallLevel === 'offline'
      ? 'Internet is disconnected; records are safely cached locally until reconnection.'
      : 'Core services are running, with pending sync items or unresolved warnings to review.';

  return {
    overallLevel,
    overallLabelBn,
    overallLabelEn,
    overallDetailBn,
    overallDetailEn,
    checks: [
      {
        id: 'network',
        labelBn: 'ইন্টারনেট ও সার্ভার সংযোগ',
        labelEn: 'Internet & Server Link',
        statusTextBn: input.isOnline ? 'সংযুক্ত আছে' : 'সংযোগ বিচ্ছিন্ন',
        statusTextEn: input.isOnline ? 'Connected' : 'Disconnected',
        ok: input.isOnline,
      },
      {
        id: 'auth',
        labelBn: 'অ্যাকাউন্ট নিরাপত্তা ও লগইন',
        labelEn: 'Account Auth & Security',
        statusTextBn: input.hasAuthSession
          ? 'যাচাইকৃত সেশন'
          : input.isDemoMode
          ? 'নিরাপদ স্থানীয় সেশন'
          : 'লগইন প্রস্তুত',
        statusTextEn: input.hasAuthSession
          ? 'Verified Session'
          : input.isDemoMode
          ? 'Active Local Session'
          : 'Ready',
        ok: true,
      },
      {
        id: 'queue',
        labelBn: 'অফলাইন ডেটা সিঙ্ক অবস্থা',
        labelEn: 'Offline Sync Queue',
        statusTextBn:
          input.pendingWritesCount === 0
            ? 'সব তথ্য আপ-টু-ডেট'
            : `${toBengaliDigits(input.pendingWritesCount)}টি পাঠানোর বাকি`,
        statusTextEn:
          input.pendingWritesCount === 0
            ? 'All Synced'
            : `${input.pendingWritesCount} Pending`,
        ok: input.pendingWritesCount === 0,
      },
      {
        id: 'storage',
        labelBn: 'ফোন মেমোরি ও লোকাল ব্যাকআপ',
        labelEn: 'Device Storage & Local Cache',
        statusTextBn: `স্বাভাবিক (${toBengaliDigits(input.storageUsedKB)} KB ব্যবহৃত)`,
        statusTextEn: `Healthy (${input.storageUsedKB} KB used)`,
        ok: input.storageUsedKB < 4096,
      },
      {
        id: 'alerts',
        labelBn: 'অমীমাংসিত ত্রুটি রিপোর্ট',
        labelEn: 'Unresolved Error Alerts',
        statusTextBn:
          input.unresolvedErrorsCount === 0
            ? 'কোনো সমস্যা নেই'
            : `${toBengaliDigits(input.unresolvedErrorsCount)}টি পর্যালোচনা বাকি`,
        statusTextEn:
          input.unresolvedErrorsCount === 0
            ? 'Zero Open Alerts'
            : `${input.unresolvedErrorsCount} To Review`,
        ok: input.unresolvedErrorsCount === 0,
      },
    ],
  };
}

export function filterSystemErrors(
  errors: SystemErrorLog[],
  statusFilter: 'all' | 'unresolved' | 'resolved'
): SystemErrorLog[] {
  if (statusFilter === 'all') return errors;
  return errors.filter((err) => err.resolutionStatus === statusFilter);
}

export interface AdminPieSlice {
  key: string;
  nameBn: string;
  nameEn: string;
  subLabelBn?: string;
  subLabelEn?: string;
  value: number;
  percent: number;
  color: string;
}

export interface AdminBarPoint {
  key: string;
  labelBn: string;
  labelEn: string;
  primaryValue: number;
  secondaryValue?: number;
  color: string;
  unitBn?: string;
  unitEn?: string;
}

export interface AdminTrendPoint {
  monthKey: string;
  labelBn: string;
  labelEn: string;
  activeWorkers: number;
  newRegistrations: number;
  revenueThousandBdt: number;
}

export interface AdminDashboardChartsData {
  overview: {
    wageBreakdownPie: AdminPieSlice[];
    industrialZonePie: AdminPieSlice[];
    shiftDistributionPie: AdminPieSlice[];
    subscriptionTierPie: AdminPieSlice[];
    monthlyGrowthTrend: AdminTrendPoint[];
    cohortRegistrationBar: AdminBarPoint[];
  };
  users: {
    userAuthAndStatusPie: AdminPieSlice[];
    userSyncStatePie: AdminPieSlice[];
    userActivityBar: AdminBarPoint[];
  };
  roles: {
    adminRolePie: AdminPieSlice[];
    rolePermissionsBar: AdminBarPoint[];
  };
  subscriptions: {
    planSharePie: AdminPieSlice[];
    planRevenueBar: AdminBarPoint[];
  };
  support: {
    ticketStatusPie: AdminPieSlice[];
    ticketCategoryBar: AdminBarPoint[];
  };
  settings: {
    noticeStatusPie: AdminPieSlice[];
    featureAndCategoryBar: AdminBarPoint[];
  };
  monitoring: {
    errorStatusPie: AdminPieSlice[];
    moduleHealthBar: AdminBarPoint[];
  };
  audit: {
    auditActionPie: AdminPieSlice[];
    backupAndAuditBar: AdminBarPoint[];
  };
}

function attachAdminPiePercents(
  raw: Array<Omit<AdminPieSlice, 'percent'>>
): AdminPieSlice[] {
  const positive = raw.filter((item) => item.value > 0);
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];
  const exact = positive.map((item, idx) => {
    const rawPct = (item.value / total) * 100;
    const floorPct = Math.floor(rawPct);
    return { idx, item, floorPct, rem: rawPct - floorPct };
  });
  let remaining = 100 - exact.reduce((sum, e) => sum + e.floorPct, 0);
  const sortedByRem = [...exact].sort((a, b) => b.rem - a.rem || a.idx - b.idx);
  for (let i = 0; i < remaining && i < sortedByRem.length; i++) {
    sortedByRem[i].floorPct += 1;
  }
  return exact.map((e) => ({
    ...e.item,
    percent: e.floorPct,
  }));
}

export function buildAdminDashboardChartsData(params: {
  store: import('./adminLogic').AdminStoreState;
  roleFeatureCounts?: Record<string, number>;
  todayISO?: string;
}): AdminDashboardChartsData {
  const { store, roleFeatureCounts, todayISO } = params;

  // 1. Overview Charts (strictly computed from real user directory, tickets & notices — never fabricated)
  const bnUsersCount = store.users.filter((u) => u.language !== 'en').length;
  const enUsersCount = store.users.filter((u) => u.language === 'en').length;
  const verifiedOverviewCount = store.users.filter((u) => u.emailVerified).length;
  const unverifiedOverviewCount = store.users.length - verifiedOverviewCount;

  const wageBreakdownPie = attachAdminPiePercents([
    {
      key: 'active_google',
      nameBn: 'সক্রিয় (গুগল লগইন)',
      nameEn: 'Active (Google)',
      value: store.users.filter(
        (u) => u.accountStatus === 'active' && u.authProvider === 'google.com'
      ).length,
      color: '#047857',
    },
    {
      key: 'active_password',
      nameBn: 'সক্রিয় (ইমেইল ও পাসওয়ার্ড)',
      nameEn: 'Active (Password)',
      value: store.users.filter(
        (u) => u.accountStatus === 'active' && u.authProvider !== 'google.com'
      ).length,
      color: '#0D9488',
    },
    {
      key: 'suspended',
      nameBn: 'স্থগিত অ্যাকাউন্ট',
      nameEn: 'Suspended',
      value: store.users.filter((u) => u.accountStatus === 'suspended').length,
      color: '#DC2626',
    },
  ]);

  const industrialZonePie = attachAdminPiePercents([
    {
      key: 'verified_email',
      nameBn: 'ভেরিফাইড অ্যাকাউন্ট',
      nameEn: 'Verified Accounts',
      value: verifiedOverviewCount,
      color: '#059669',
    },
    {
      key: 'unverified_email',
      nameBn: 'আনভেরিফাইড অ্যাকাউন্ট',
      nameEn: 'Unverified Accounts',
      value: unverifiedOverviewCount,
      color: '#D97706',
    },
  ]);

  const openTicketsCount = store.tickets.filter(
    (t) => t.status === 'new' || t.status === 'in_progress' || t.status === 'waiting_for_user'
  ).length;
  const resolvedTicketsCount = store.tickets.filter(
    (t) => t.status === 'resolved' || t.status === 'closed'
  ).length;
  const otherTicketsCount = Math.max(
    0,
    store.tickets.length - openTicketsCount - resolvedTicketsCount
  );
  const publishedNoticesCount = store.announcements.filter(
    (a) => a.status === 'published'
  ).length;
  const draftArchivedNoticesCount = Math.max(
    0,
    store.announcements.length - publishedNoticesCount
  );

  const shiftDistributionPie = attachAdminPiePercents([
    {
      key: 'open_tickets',
      nameBn: 'খোলা / চলমান সাপোর্ট টিকিট',
      nameEn: 'Open / Active Tickets',
      value: openTicketsCount,
      color: '#D97706',
    },
    {
      key: 'resolved_tickets',
      nameBn: 'সমাধানকৃত টিকিট',
      nameEn: 'Resolved Tickets',
      value: resolvedTicketsCount,
      color: '#059669',
    },
    {
      key: 'other_tickets',
      nameBn: 'অন্যান্য টিকিট',
      nameEn: 'Other Tickets',
      value: otherTicketsCount,
      color: '#0D9488',
    },
    {
      key: 'published_notices',
      nameBn: 'প্রকাশিত নোটিশ',
      nameEn: 'Published Notices',
      value: publishedNoticesCount,
      color: '#10B981',
    },
    {
      key: 'draft_archived_notices',
      nameBn: 'খসড়া ও আর্কাইভ নোটিশ',
      nameEn: 'Draft & Archived Notices',
      value: draftArchivedNoticesCount,
      color: '#64748B',
    },
  ]);

  const subscriptionTierPie = attachAdminPiePercents([
    {
      key: 'free',
      nameBn: 'ফ্রি প্ল্যান (Starter)',
      nameEn: 'Starter Free',
      subLabelBn: 'বিনামূল্যে মৌলিক সুবিধা',
      subLabelEn: 'Core worker tools',
      value: store.users.length,
      color: '#64748B',
    },
    {
      key: 'pro',
      nameBn: 'প্রো প্ল্যান (Pro)',
      nameEn: 'Pro Plan',
      subLabelBn: 'তথ্য নেই',
      subLabelEn: 'No live data',
      value: 0,
      color: '#059669',
    },
    {
      key: 'vip',
      nameBn: 'প্রো ভিআইপি (VIP)',
      nameEn: 'Pro VIP Tier',
      subLabelBn: 'তথ্য নেই',
      subLabelEn: 'No live data',
      value: 0,
      color: '#D97706',
    },
  ]);

  const SHORT_BN_MONTHS = [
    'জানু',
    'ফেব্রু',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেঃ',
    'অক্টোঃ',
    'নভেঃ',
    'ডিসেঃ',
  ];
  const FULL_BN_MONTHS = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ];
  const SHORT_EN_MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  const anchorMonthISO = (() => {
    if (todayISO && /^\d{4}-\d{2}/.test(todayISO)) {
      return todayISO.slice(0, 7);
    }
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: '2-digit',
      })
        .format(new Date())
        .slice(0, 7);
    } catch {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }
  })();

  const [anchorY, anchorM] = anchorMonthISO.split('-').map(Number);
  const shiftMonth = (offset: number) => {
    const d = new Date(Date.UTC(anchorY, anchorM - 1 + offset, 1));
    const y = d.getUTCFullYear();
    const mIdx = d.getUTCMonth();
    return {
      monthKey: `${y}-${String(mIdx + 1).padStart(2, '0')}`,
      year: y,
      mIdx,
      labelBn: SHORT_BN_MONTHS[mIdx],
      labelEn: SHORT_EN_MONTHS[mIdx],
      fullLabelBn: `${FULL_BN_MONTHS[mIdx]} ${toBengaliDigits(y)}`,
      fullLabelEn: `${SHORT_EN_MONTHS[mIdx]} ${y}`,
    };
  };

  const trendMonthSpecs = [-5, -4, -3, -2, -1, 0].map(shiftMonth);

  const monthlyGrowthTrend: AdminTrendPoint[] = trendMonthSpecs.map((spec) => {
    const newRegistrations = store.users.filter((u) =>
      (u.registeredAt || '').startsWith(spec.monthKey)
    ).length;
    const activeWorkers = store.users.filter(
      (u) =>
        u.accountStatus === 'active' &&
        (u.registeredAt || '') !== '' &&
        (u.registeredAt || '').slice(0, 7) <= spec.monthKey
    ).length;
    return {
      monthKey: spec.monthKey,
      labelBn: spec.labelBn,
      labelEn: spec.labelEn,
      activeWorkers,
      newRegistrations,
      revenueThousandBdt: 0,
    };
  });

  const latestCohort = shiftMonth(0);
  const prevCohort = shiftMonth(-1);
  const olderCohort = shiftMonth(-2);

  const latestCount = store.users.filter((u) =>
    (u.registeredAt || '').startsWith(latestCohort.monthKey)
  ).length;
  const prevCount = store.users.filter((u) =>
    (u.registeredAt || '').startsWith(prevCohort.monthKey)
  ).length;
  const earlierCount = store.users.filter(
    (u) =>
      !(u.registeredAt || '').startsWith(latestCohort.monthKey) &&
      !(u.registeredAt || '').startsWith(prevCohort.monthKey)
  ).length;

  const cohortRegistrationBar: AdminBarPoint[] = [
    {
      key: `cohort_${latestCohort.monthKey}`,
      labelBn: latestCohort.fullLabelBn,
      labelEn: latestCohort.fullLabelEn,
      primaryValue: latestCount,
      color: '#059669',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: `cohort_${prevCohort.monthKey}`,
      labelBn: prevCohort.fullLabelBn,
      labelEn: prevCohort.fullLabelEn,
      primaryValue: prevCount,
      color: '#0EA5E9',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: `cohort_earlier_${olderCohort.monthKey}`,
      labelBn: `${FULL_BN_MONTHS[olderCohort.mIdx]} ও পূর্ববর্তী`,
      labelEn: `${SHORT_EN_MONTHS[olderCohort.mIdx]} & Earlier`,
      primaryValue: earlierCount,
      color: '#6366F1',
      unitBn: 'জন',
      unitEn: 'users',
    },
  ];

  // 2. Users Section Charts
  const activeGoogle = store.users.filter(
    (u) => u.accountStatus === 'active' && u.authProvider === 'google.com'
  ).length;
  const activePassword = store.users.filter(
    (u) => u.accountStatus === 'active' && u.authProvider !== 'google.com'
  ).length;
  const suspendedUsers = store.users.filter((u) => u.accountStatus === 'suspended').length;

  const userAuthAndStatusPie = attachAdminPiePercents([
    {
      key: 'active_google',
      nameBn: 'সক্রিয় (গুগল লগইন)',
      nameEn: 'Active (Google)',
      value: activeGoogle,
      color: '#059669',
    },
    {
      key: 'active_password',
      nameBn: 'সক্রিয় (ইমেইল/পাসওয়ার্ড)',
      nameEn: 'Active (Password)',
      value: activePassword,
      color: '#0D9488',
    },
    {
      key: 'suspended',
      nameBn: 'স্থগিত অ্যাকাউন্ট',
      nameEn: 'Suspended',
      value: suspendedUsers,
      color: '#DC2626',
    },
  ]);

  const syncedUsers = store.users.filter((u) => u.offlineSyncState === 'synced').length;
  const pendingUsers = store.users.filter((u) => u.offlineSyncState === 'pending').length;
  const errorSyncUsers = store.users.filter((u) => u.offlineSyncState === 'error').length;

  const userSyncStatePie = attachAdminPiePercents([
    {
      key: 'synced',
      nameBn: 'ক্লাউড সিঙ্ক সম্পন্ন',
      nameEn: 'Cloud Synced',
      value: syncedUsers,
      color: '#059669',
    },
    {
      key: 'pending',
      nameBn: 'অফলাইন অপেক্ষমাণ',
      nameEn: 'Pending Sync',
      value: pendingUsers,
      color: '#D97706',
    },
    {
      key: 'error',
      nameBn: 'সিঙ্ক ত্রুটি',
      nameEn: 'Sync Error',
      value: errorSyncUsers,
      color: '#DC2626',
    },
  ]);

  const verifiedEmailCount = store.users.filter((u) => u.emailVerified).length;
  const userActivityBar: AdminBarPoint[] = [
    {
      key: 'google_users',
      labelBn: 'গুগল লগইন',
      labelEn: 'Google Auth',
      primaryValue: activeGoogle,
      color: '#059669',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: 'password_users',
      labelBn: 'ইমেইল লগইন',
      labelEn: 'Email Auth',
      primaryValue: activePassword,
      color: '#0D9488',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: 'verified_users',
      labelBn: 'ভেরিফাইড ইউজার',
      labelEn: 'Verified',
      primaryValue: verifiedEmailCount,
      color: '#10B981',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: 'synced_users',
      labelBn: 'ক্লাউড সিঙ্কড',
      labelEn: 'Cloud Synced',
      primaryValue: syncedUsers,
      color: '#0D9488',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: 'pending_users',
      labelBn: 'অফলাইন পেন্ডিং',
      labelEn: 'Pending Sync',
      primaryValue: pendingUsers,
      color: '#D97706',
      unitBn: 'জন',
      unitEn: 'users',
    },
  ];

  // 3. Roles & Permissions Section Charts
  const superAdminCount = store.roles.filter((r) => r.role === 'super_admin').length;
  const adminCount = store.roles.filter((r) => r.role === 'admin').length;
  const modCount = store.roles.filter((r) => r.role === 'support_moderator').length;

  const adminRolePie = attachAdminPiePercents([
    {
      key: 'super_admin',
      nameBn: 'সুপার অ্যাডমিন',
      nameEn: 'Super Admin',
      value: superAdminCount,
      color: '#047857',
    },
    {
      key: 'admin',
      nameBn: 'অ্যাডমিন',
      nameEn: 'Admin',
      value: adminCount,
      color: '#059669',
    },
    {
      key: 'support_moderator',
      nameBn: 'সাপোর্ট মডারেটর',
      nameEn: 'Support Moderator',
      value: modCount,
      color: '#0D9488',
    },
  ]);

  const rolePermissionsBar: AdminBarPoint[] = [
    {
      key: 'super_admin',
      labelBn: 'সুপার অ্যাডমিন',
      labelEn: 'Super Admin',
      primaryValue: roleFeatureCounts?.super_admin ?? 37,
      color: '#047857',
      unitBn: 'টি ফিচার',
      unitEn: 'features',
    },
    {
      key: 'admin',
      labelBn: 'অ্যাডমিন',
      labelEn: 'Admin',
      primaryValue: roleFeatureCounts?.admin ?? 36,
      color: '#059669',
      unitBn: 'টি ফিচার',
      unitEn: 'features',
    },
    {
      key: 'support_moderator',
      labelBn: 'মডারেটর',
      labelEn: 'Moderator',
      primaryValue: roleFeatureCounts?.support_moderator ?? 32,
      color: '#0D9488',
      unitBn: 'টি ফিচার',
      unitEn: 'features',
    },
    {
      key: 'user',
      labelBn: 'সাধারণ ইউজার',
      labelEn: 'Worker User',
      primaryValue: roleFeatureCounts?.user ?? 30,
      color: '#34D399',
      unitBn: 'টি ফিচার',
      unitEn: 'features',
    },
  ];

  // 4. Subscriptions Section Charts (honest user distribution by plan tier)
  const planSharePie = subscriptionTierPie;
  const planRevenueBar: AdminBarPoint[] = [
    {
      key: 'free_plan',
      labelBn: 'ফ্রি স্টার্টার',
      labelEn: 'Starter Free',
      primaryValue: store.users.length,
      color: '#059669',
      unitBn: 'জন ইউজার',
      unitEn: 'users',
    },
    {
      key: 'pro_plan',
      labelBn: 'প্রো প্ল্যান',
      labelEn: 'Pro Plan',
      primaryValue: 0,
      color: '#0D9488',
      unitBn: 'জন ইউজার',
      unitEn: 'users',
    },
    {
      key: 'pro_vip',
      labelBn: 'প্রো ভিআইপি',
      labelEn: 'Pro VIP Plan',
      primaryValue: 0,
      color: '#D97706',
      unitBn: 'জন ইউজার',
      unitEn: 'users',
    },
  ];

  // 5. Support & Feedback Section Charts
  const statusBuckets = {
    new: store.tickets.filter((t) => t.status === 'new').length,
    in_progress: store.tickets.filter((t) => t.status === 'in_progress').length,
    waiting_for_user: store.tickets.filter((t) => t.status === 'waiting_for_user').length,
    resolved: store.tickets.filter((t) => t.status === 'resolved').length,
    closed: store.tickets.filter((t) => t.status === 'closed').length,
  };

  const ticketStatusPie = attachAdminPiePercents([
    {
      key: 'new',
      nameBn: 'নতুন টিকিট',
      nameEn: 'New Tickets',
      value: statusBuckets.new,
      color: '#D97706',
    },
    {
      key: 'in_progress',
      nameBn: 'চলমান (প্রক্রিয়াধীন)',
      nameEn: 'In Progress',
      value: statusBuckets.in_progress,
      color: '#0D9488',
    },
    {
      key: 'waiting_for_user',
      nameBn: 'ব্যবহারকারীর উত্তরের অপেক্ষায়',
      nameEn: 'Waiting for User',
      value: statusBuckets.waiting_for_user,
      color: '#34D399',
    },
    {
      key: 'resolved',
      nameBn: 'সমাধানকৃত',
      nameEn: 'Resolved',
      value: statusBuckets.resolved,
      color: '#059669',
    },
    {
      key: 'closed',
      nameBn: 'বন্ধ (Closed)',
      nameEn: 'Closed',
      value: statusBuckets.closed,
      color: '#64748B',
    },
  ]);

  const categoryMeta: Array<{
    key: import('./adminLogic').SupportTicketCategory;
    labelBn: string;
    labelEn: string;
    color: string;
  }> = [
    {
      key: 'salary_calculation',
      labelBn: 'বেতন হিসাব',
      labelEn: 'Salary Calc',
      color: '#059669',
    },
    {
      key: 'overtime_attendance',
      labelBn: 'ওটি ও হাজিরা',
      labelEn: 'OT & Attendance',
      color: '#0D9488',
    },
    {
      key: 'bug_report',
      labelBn: 'বাগ রিপোর্ট',
      labelEn: 'Bug Report',
      color: '#DC2626',
    },
    {
      key: 'login_registration',
      labelBn: 'লগইন সহায়তা',
      labelEn: 'Login & Auth',
      color: '#047857',
    },
    {
      key: 'feature_request',
      labelBn: 'নতুন ফিচার',
      labelEn: 'Feature Request',
      color: '#D97706',
    },
    {
      key: 'offline_sync',
      labelBn: 'অফলাইন সিঙ্ক',
      labelEn: 'Offline Sync',
      color: '#10B981',
    },
    {
      key: 'other',
      labelBn: 'অন্যান্য',
      labelEn: 'Other',
      color: '#64748B',
    },
  ];

  const ticketCategoryBar: AdminBarPoint[] = categoryMeta
    .map((meta) => ({
      key: meta.key,
      labelBn: meta.labelBn,
      labelEn: meta.labelEn,
      primaryValue: store.tickets.filter((t) => t.category === meta.key).length,
      color: meta.color,
      unitBn: 'টি',
      unitEn: 'tickets',
    }))
    .filter((item) => item.primaryValue > 0);

  // 6. Settings & Announcements Section Charts
  const annCounts = computeAnnouncementCounts(store.announcements);
  const noticeStatusPie = attachAdminPiePercents([
    {
      key: 'published',
      nameBn: 'প্রকাশিত নোটিশ',
      nameEn: 'Published',
      value: annCounts.published,
      color: '#059669',
    },
    {
      key: 'draft',
      nameBn: 'খসড়া নোটিশ',
      nameEn: 'Drafts',
      value: annCounts.draft,
      color: '#D97706',
    },
    {
      key: 'archived',
      nameBn: 'আর্কাইভকৃত',
      nameEn: 'Archived',
      value: annCounts.archived,
      color: '#64748B',
    },
  ]);

  const enabledFlagsCount = Object.values(store.config.featureFlags).filter(Boolean).length;
  const totalFlagsCount = Object.keys(store.config.featureFlags).length;

  const featureAndCategoryBar: AdminBarPoint[] = [
    {
      key: 'active_flags',
      labelBn: 'চালু অ্যাপ ফিচার',
      labelEn: 'Active Features',
      primaryValue: enabledFlagsCount,
      secondaryValue: totalFlagsCount,
      color: '#059669',
      unitBn: 'টি সচল',
      unitEn: 'enabled',
    },
    {
      key: 'published_notices',
      labelBn: 'প্রকাশিত নোটিশ',
      labelEn: 'Live Notices',
      primaryValue: annCounts.published,
      color: '#0D9488',
      unitBn: 'টি',
      unitEn: 'notices',
    },
    {
      key: 'draft_notices',
      labelBn: 'খসড়া ও টেমপ্লেট',
      labelEn: 'Drafts & Templates',
      primaryValue: annCounts.draft + ADMIN_NOTICE_TEMPLATES.length,
      color: '#34D399',
      unitBn: 'টি',
      unitEn: 'items',
    },
  ];

  // 7. System Monitoring Section Charts
  const unresolvedErrCount = store.errors.filter(
    (e) => e.resolutionStatus === 'unresolved'
  ).length;
  const resolvedErrCount = store.errors.filter(
    (e) => e.resolutionStatus === 'resolved'
  ).length;

  const errorStatusPie = attachAdminPiePercents([
    {
      key: 'resolved',
      nameBn: 'সমাধানকৃত সতর্কতা',
      nameEn: 'Resolved Alerts',
      value: resolvedErrCount,
      color: '#059669',
    },
    {
      key: 'unresolved',
      nameBn: 'পর্যালোচনা বাকি',
      nameEn: 'Open Alerts',
      value: unresolvedErrCount,
      color: '#D97706',
    },
  ]);

  const moduleHealthBar: AdminBarPoint[] = [
    {
      key: 'resolved_errors',
      labelBn: 'সমাধানকৃত সতর্কতা',
      labelEn: 'Resolved Alerts',
      primaryValue: resolvedErrCount,
      color: '#059669',
      unitBn: 'টি',
      unitEn: 'alerts',
    },
    {
      key: 'open_errors',
      labelBn: 'অমীমাংসিত সতর্কতা',
      labelEn: 'Open Alerts',
      primaryValue: unresolvedErrCount,
      color: '#D97706',
      unitBn: 'টি',
      unitEn: 'alerts',
    },
    {
      key: 'pending_sync',
      labelBn: 'অপেক্ষমাণ সিঙ্ক',
      labelEn: 'Pending Sync',
      primaryValue: pendingUsers,
      color: '#0D9488',
      unitBn: 'জন',
      unitEn: 'users',
    },
    {
      key: 'verified_backups',
      labelBn: 'ব্যাকআপ স্ন্যাপশট',
      labelEn: 'Backup Snapshots',
      primaryValue: store.backups.length,
      color: '#34D399',
      unitBn: 'টি',
      unitEn: 'backups',
    },
  ];

  // 8. Audit Logs & Backup Section Charts
  const roleAudits = store.auditLogs.filter(
    (l) => l.actionType === 'role_updated' || l.actionType === 'admin_login'
  ).length;
  const userAudits = store.auditLogs.filter(
    (l) => l.actionType === 'user_suspended' || l.actionType === 'user_reactivated'
  ).length;
  const supportAudits = store.auditLogs.filter(
    (l) => l.actionType === 'ticket_assigned' || l.actionType === 'ticket_status_updated'
  ).length;
  const configAudits = Math.max(0, store.auditLogs.length - roleAudits - userAudits - supportAudits);

  const auditActionPie = attachAdminPiePercents([
    {
      key: 'role_actions',
      nameBn: 'রোল ও পারমিশন অডিট',
      nameEn: 'Role & Access Audits',
      value: roleAudits,
      color: '#047857',
    },
    {
      key: 'support_actions',
      nameBn: 'সাপোর্ট টিকিট সমাধান',
      nameEn: 'Support Ticket Audits',
      value: supportAudits,
      color: '#059669',
    },
    {
      key: 'config_actions',
      nameBn: 'নোটিশ, পলিসি ও ব্যাকআপ',
      nameEn: 'Policy, Notice & Backup',
      value: configAudits,
      color: '#0D9488',
    },
    ...(userAudits > 0
      ? [
          {
            key: 'user_actions',
            nameBn: 'ইউজার অ্যাকাউন্ট স্ট্যাটাস',
            nameEn: 'User Status Audits',
            value: userAudits,
            color: '#D97706',
          },
        ]
      : []),
  ]);

  const backupAndAuditBar: AdminBarPoint[] = [
    {
      key: 'audit_events',
      labelBn: 'মোট অডিট ইভেন্ট',
      labelEn: 'Total Audit Events',
      primaryValue: store.auditLogs.length,
      color: '#059669',
      unitBn: 'টি',
      unitEn: 'events',
    },
    {
      key: 'verified_backups',
      labelBn: 'যাচাইকৃত ব্যাকআপ স্ন্যাপশট',
      labelEn: 'Verified Backups',
      primaryValue: store.backups.length,
      color: '#0D9488',
      unitBn: 'টি',
      unitEn: 'snapshots',
    },
    {
      key: 'covered_collections',
      labelBn: 'সুরক্ষিত ডেটা কালেকশন',
      labelEn: 'Protected Collections',
      primaryValue: store.backups[0]?.collectionsCovered ?? 0,
      color: '#34D399',
      unitBn: 'টি',
      unitEn: 'collections',
    },
  ];

  return {
    overview: {
      wageBreakdownPie,
      industrialZonePie,
      shiftDistributionPie,
      subscriptionTierPie,
      monthlyGrowthTrend,
      cohortRegistrationBar,
    },
    users: {
      userAuthAndStatusPie,
      userSyncStatePie,
      userActivityBar,
    },
    roles: {
      adminRolePie,
      rolePermissionsBar,
    },
    subscriptions: {
      planSharePie,
      planRevenueBar,
    },
    support: {
      ticketStatusPie,
      ticketCategoryBar,
    },
    settings: {
      noticeStatusPie,
      featureAndCategoryBar,
    },
    monitoring: {
      errorStatusPie,
      moduleHealthBar,
    },
    audit: {
      auditActionPie,
      backupAndAuditBar,
    },
  };
}

