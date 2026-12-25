import type { MoreSubView, NavTab } from '../types';

export type DesktopNavGroupId = 'main' | 'more';

export type DesktopNavItemId =
  | 'dashboard'
  | 'attendance'
  | 'salary'
  | 'expenses'
  | 'reports'
  | 'documents'
  | 'calculator'
  | 'alarm'
  | 'contacts'
  | 'subscriptions'
  | 'support'
  | 'profile'
  | 'settings'
  | 'admin';

export interface DesktopNavItem {
  id: DesktopNavItemId;
  group: DesktopNavGroupId;
  tab: NavTab;
  subView?: MoreSubView;
  labelBn: string;
  labelEn: string;
  keywords: readonly string[];
  requiresAdmin?: boolean;
}

export interface DesktopNavGroup {
  id: DesktopNavGroupId;
  titleBn: string;
  titleEn: string;
  items: DesktopNavItem[];
}

export interface DesktopSearchDestination {
  id: string;
  tab: NavTab;
  subView?: MoreSubView;
  labelBn: string;
  labelEn: string;
  sectionBn: string;
  sectionEn: string;
  keywords: readonly string[];
  requiresAdmin?: boolean;
}

export const DESKTOP_NAV_ITEMS: ReadonlyArray<DesktopNavItem> = [
  // Main (প্রধান) — matches mobile primary tabs, no separate overtime entry
  {
    id: 'dashboard',
    group: 'main',
    tab: 'dashboard',
    labelBn: 'হোম',
    labelEn: 'Home',
    keywords: ['হোম', 'ড্যাশবোর্ড', 'home', 'dashboard', 'summary', 'সারাংশ'],
  },
  {
    id: 'attendance',
    group: 'main',
    tab: 'attendance',
    labelBn: 'হাজিরা',
    labelEn: 'Attendance',
    keywords: ['হাজিরা', 'ওভারটাইম', 'অ্যাটেনডেন্স', 'attendance', 'overtime', 'ot', 'present', 'absent', 'leave'],
  },
  {
    id: 'salary',
    group: 'main',
    tab: 'salary',
    labelBn: 'বেতন',
    labelEn: 'Salary',
    keywords: ['বেতন', 'পে-স্লিপ', 'স্যালারি', 'salary', 'payslip', 'bonus', 'বোনাস'],
  },
  {
    id: 'expenses',
    group: 'main',
    tab: 'expenses',
    labelBn: 'হিসাব',
    labelEn: 'Accounts',
    keywords: ['হিসাব', 'খরচ', 'আয়', 'ধার', 'ঋণ', 'বাজেট', 'accounts', 'expense', 'income', 'budget', 'loan'],
  },
  // More (আরও) — every secondary destination directly visible, no duplicates, no arrows/plus
  {
    id: 'reports',
    group: 'more',
    tab: 'more',
    subView: 'reports',
    labelBn: 'রিপোর্ট ও বিশ্লেষণ',
    labelEn: 'Reports & Analytics',
    keywords: ['রিপোর্ট', 'বিশ্লেষণ', 'চার্ট', 'report', 'analytics', 'chart', 'export', 'pdf'],
  },
  {
    id: 'documents',
    group: 'more',
    tab: 'more',
    subView: 'documents',
    labelBn: 'ডকুমেন্ট ভল্ট',
    labelEn: 'Document Vault',
    keywords: ['ডকুমেন্ট', 'ভল্ট', 'কাগজ', 'এনআইডি', 'document', 'vault', 'nid', 'file'],
  },
  {
    id: 'calculator',
    group: 'more',
    tab: 'more',
    subView: 'calculator',
    labelBn: 'ক্যালকুলেটর ও আইন',
    labelEn: 'Calculators & Law',
    keywords: ['ক্যালকুলেটর', 'শ্রম আইন', 'আইন', 'মাতৃত্ব', 'গ্র্যাচুইটি', 'calculator', 'law', 'labour'],
  },
  {
    id: 'alarm',
    group: 'more',
    tab: 'more',
    subView: 'alarm',
    labelBn: 'অ্যালার্ম ও রিমাইন্ডার',
    labelEn: 'Alarms & Reminders',
    keywords: ['অ্যালার্ম', 'রিমাইন্ডার', 'স্মরণ', 'alarm', 'reminder', 'alert'],
  },
  {
    id: 'contacts',
    group: 'more',
    tab: 'more',
    subView: 'contacts',
    labelBn: 'যোগাযোগ ও কারখানা',
    labelEn: 'Contacts & Factory',
    keywords: ['যোগাযোগ', 'কারখানা', 'হেল্পলাইন', 'শিফট', 'contact', 'factory', 'shift', 'helpline'],
  },
  {
    id: 'subscriptions',
    group: 'more',
    tab: 'more',
    subView: 'subscriptions',
    labelBn: 'সাবস্ক্রিপশন',
    labelEn: 'Subscription',
    keywords: ['সাবস্ক্রিপশন', 'প্ল্যান', 'পেমেন্ট', 'subscription', 'plan', 'payment', 'pro'],
  },
  {
    id: 'support',
    group: 'more',
    tab: 'more',
    subView: 'support',
    labelBn: 'সাপোর্ট ও নোটিশ',
    labelEn: 'Support & Notices',
    keywords: ['সাপোর্ট', 'সহায়তা', 'নোটিশ', 'ঘোষণা', 'support', 'notice', 'announcement', 'help'],
  },
  {
    id: 'profile',
    group: 'more',
    tab: 'more',
    subView: 'profile',
    labelBn: 'প্রোফাইল',
    labelEn: 'Profile',
    keywords: ['প্রোফাইল', 'আইডি', 'পদবি', 'profile', 'id', 'worker', 'card'],
  },
  {
    id: 'settings',
    group: 'more',
    tab: 'more',
    subView: 'settings',
    labelBn: 'সেটিংস ও ব্যাকআপ',
    labelEn: 'Settings & Backup',
    keywords: ['সেটিংস', 'ব্যাকআপ', 'ভাষা', 'থিম', 'settings', 'backup', 'theme', 'language'],
  },
  {
    id: 'admin',
    group: 'more',
    tab: 'admin',
    labelBn: 'অ্যাডমিন কনসোল',
    labelEn: 'Admin Console',
    keywords: ['অ্যাডমিন', 'কনসোল', 'admin', 'console', 'integrations'],
    requiresAdmin: true,
  },
];

export function buildDesktopNavGroups(isAdminUser: boolean): DesktopNavGroup[] {
  const visible = DESKTOP_NAV_ITEMS.filter((item) => !item.requiresAdmin || isAdminUser);
  return [
    {
      id: 'main',
      titleBn: 'প্রধান',
      titleEn: 'Main',
      items: visible.filter((item) => item.group === 'main'),
    },
    {
      id: 'more',
      titleBn: 'আরও',
      titleEn: 'More',
      items: visible.filter((item) => item.group === 'more'),
    },
  ];
}

export function isDesktopNavItemActive(
  item: DesktopNavItem,
  activeTab: NavTab,
  moreSubView: MoreSubView
): boolean {
  if (item.tab === 'admin') {
    return activeTab === 'admin' || (activeTab === 'more' && moreSubView === 'admin_panel');
  }
  if (item.tab !== 'more') {
    return activeTab === item.tab;
  }
  if (activeTab !== 'more') return false;
  if (item.subView === 'contacts') {
    return moreSubView === 'contacts' || moreSubView === 'factory';
  }
  if (item.subView === 'alarm') {
    return moreSubView === 'alarm' || moreSubView === 'reminders';
  }
  if (item.subView === 'support') {
    return moreSubView === 'support' || moreSubView === 'announcements';
  }
  return moreSubView === item.subView;
}

/**
 * Only show the global month selector on tabs whose figures are month-scoped.
 * Hides it on Vault, Alarm, Profile, Settings, Calculator, Contacts, Support, Subscriptions, Admin.
 */
export function shouldShowMonthSelector(
  activeTab: NavTab,
  moreSubView: MoreSubView
): boolean {
  if (
    activeTab === 'dashboard' ||
    activeTab === 'attendance' ||
    activeTab === 'overtime' ||
    activeTab === 'salary' ||
    activeTab === 'expenses'
  ) {
    return true;
  }
  if (activeTab === 'more') {
    return (
      moreSubView === 'reports' ||
      moreSubView === 'salary' ||
      moreSubView === 'finance' ||
      moreSubView === 'personal_loans'
    );
  }
  return false;
}

export function resolveDesktopHeaderMeta(
  activeTab: NavTab,
  moreSubView: MoreSubView,
  attendanceSubTab: 'attendance' | 'overtime',
  expensesSubTab: 'expenses' | 'loans',
  lang: 'bn' | 'en'
): { title: string; subtitle: string } {
  const pick = (bn: string, en: string) => (lang === 'bn' ? bn : en);

  if (activeTab === 'dashboard') {
    return {
      title: pick('ড্যাশবোর্ড', 'Dashboard'),
      subtitle: pick('মাসিক বেতন, হাজিরা ও খরচের একনজর সারাংশ', 'Overview of monthly salary, attendance & expenses'),
    };
  }
  if (activeTab === 'attendance') {
    return attendanceSubTab === 'overtime'
      ? {
          title: pick('হাজিরা ও ওভারটাইম', 'Attendance & Overtime'),
          subtitle: pick('ওভারটাইম ঘণ্টা, রেট ও মাসিক হিসাব পরিচালনা করুন', 'Track overtime hours, rates & monthly totals'),
        }
      : {
          title: pick('হাজিরা ও ওভারটাইম', 'Attendance & Overtime'),
          subtitle: pick('দৈনিক হাজিরা ক্যালেন্ডার, ছুটি ও ওভারটাইম রেকর্ড', 'Daily attendance calendar, leave & overtime log'),
        };
  }
  if (activeTab === 'salary') {
    return {
      title: pick('বেতন ও পে-স্লিপ', 'Salary & Payslip'),
      subtitle: pick('বেতনের বিস্তারিত ভাঙন, প্রাপ্ত টাকা ও পে-স্লিপ', 'Salary breakdown, received payments & payslips'),
    };
  }
  if (activeTab === 'expenses') {
    return expensesSubTab === 'loans'
      ? {
          title: pick('হিসাব ও ধার-দেনা', 'Accounts & Loans'),
          subtitle: pick('ধার-দেনা, কিস্তি ও ব্যক্তিগত হিসাব পরিচালনা', 'Manage personal loans, dues & accounts'),
        }
      : {
          title: pick('হিসাব ও বাজেট', 'Accounts & Budget'),
          subtitle: pick('আয়, খরচ, বাজেট ও সঞ্চয় লক্ষ্য একসাথে দেখুন', 'Track income, expenses, budgets & savings goals'),
        };
  }
  if (activeTab === 'admin') {
    return {
      title: pick('অ্যাডমিন কনসোল', 'Admin Console'),
      subtitle: pick('প্ল্যাটফর্ম পরিচালনা ও সেটিংস', 'Platform operations & configuration'),
    };
  }

  // More sub-views
  switch (moreSubView) {
    case 'reports':
      return {
        title: pick('রিপোর্ট ও বিশ্লেষণ', 'Reports & Analytics'),
        subtitle: pick('চার্ট, তুলনা ও ডাউনলোডযোগ্য মাসিক রিপোর্ট', 'Charts, comparisons & exportable monthly reports'),
      };
    case 'documents':
      return {
        title: pick('ডকুমেন্ট ভল্ট', 'Document Vault'),
        subtitle: pick('চাকরি ও ব্যক্তিগত কাগজপত্র নিরাপদে সংরক্ষণ করুন', 'Keep job & personal documents securely organized'),
      };
    case 'calculator':
      return {
        title: pick('ক্যালকুলেটর ও শ্রম আইন', 'Calculators & Labour Law'),
        subtitle: pick('বেতন, ওভারটাইম, বোনাস ও শ্রমিক অধিকারের হিসাব', 'Salary, OT, bonus calculators & labour rights'),
      };
    case 'alarm':
    case 'reminders':
      return {
        title: pick('অ্যালার্ম ও রিমাইন্ডার', 'Alarms & Reminders'),
        subtitle: pick('ডিউটি অ্যালার্ম ও গুরুত্বপূর্ণ কাজের স্মরণিকা', 'Shift alarms & important work reminders'),
      };
    case 'contacts':
    case 'factory':
      return {
        title: pick('যোগাযোগ ও কারখানা', 'Contacts & Factory'),
        subtitle: pick('কারখানার তথ্য, শিফট ও জরুরি হেল্পলাইন', 'Factory info, shifts & emergency helplines'),
      };
    case 'subscriptions':
      return {
        title: pick('সাবস্ক্রিপশন ও প্ল্যান', 'Subscription & Plans'),
        subtitle: pick('প্ল্যান নির্বাচন, পেমেন্ট ইতিহাস ও রসিদ', 'Manage plans, payment history & receipts'),
      };
    case 'support':
      return {
        title: pick('সাপোর্ট ও নোটিশ', 'Support & Notices'),
        subtitle: pick('সহায়তা কেন্দ্র, জিজ্ঞাসা ও গুরুত্বপূর্ণ নোটিশ', 'Help desk, FAQs & platform notices'),
      };
    case 'announcements':
      return {
        title: pick('নোটিশ ও ঘোষণা', 'Notices & Announcements'),
        subtitle: pick('অ্যাডমিনের সর্বশেষ আপডেট ও ঘোষণা', 'Latest platform announcements & updates'),
      };
    case 'profile':
      return {
        title: pick('শ্রমিক প্রোফাইল', 'Worker Profile'),
        subtitle: pick('পরিচয় কার্ড, চাকরি ও বেতনের তথ্য পরিচালনা', 'Worker ID card, job history & salary settings'),
      };
    case 'settings':
      return {
        title: pick('সেটিংস ও ব্যাকআপ', 'Settings & Backup'),
        subtitle: pick('অ্যাপের পছন্দ, ডেটা ব্যাকআপ ও নিরাপত্তা', 'App preferences, data backup & security'),
      };
    default:
      return {
        title: pick('আরও টুলস', 'More Tools'),
        subtitle: pick('প্রোফাইল, রিপোর্ট ও সব সহায়ক সুবিধা', 'Profile, reports & all helper tools'),
      };
  }
}

export function buildDesktopSearchDestinations(
  isAdminUser: boolean
): DesktopSearchDestination[] {
  const base: DesktopSearchDestination[] = DESKTOP_NAV_ITEMS.filter(
    (item) => !item.requiresAdmin || isAdminUser
  ).map((item) => ({
    id: item.id,
    tab: item.tab,
    subView: item.subView,
    labelBn: item.labelBn,
    labelEn: item.labelEn,
    sectionBn: item.group === 'main' ? 'প্রধান' : 'আরও',
    sectionEn: item.group === 'main' ? 'Main' : 'More',
    keywords: item.keywords,
    requiresAdmin: item.requiresAdmin,
  }));

  const deepShortcuts: DesktopSearchDestination[] = [
    {
      id: 'shortcut_overtime',
      tab: 'overtime',
      labelBn: 'ওভারটাইম হিসাব',
      labelEn: 'Overtime Log',
      sectionBn: 'হাজিরা এর ভেতরে',
      sectionEn: 'Inside Attendance',
      keywords: ['ওভারটাইম', 'অতিরিক্ত কাজ', 'overtime', 'ot'],
    },
    {
      id: 'shortcut_loans',
      tab: 'expenses',
      subView: 'personal_loans',
      labelBn: 'ধার-দেনা ও ঋণ',
      labelEn: 'Loans & Dues',
      sectionBn: 'হিসাব এর ভেতরে',
      sectionEn: 'Inside Accounts',
      keywords: ['ধার', 'দেনা', 'ঋণ', 'কিস্তি', 'loan', 'debt', 'due'],
    },
    {
      id: 'shortcut_notices',
      tab: 'more',
      subView: 'announcements',
      labelBn: 'নোটিশ বোর্ড',
      labelEn: 'Notice Board',
      sectionBn: 'সাপোর্ট ও নোটিশ',
      sectionEn: 'Support & Notices',
      keywords: ['নোটিশ', 'ঘোষণা', 'notice', 'announcement'],
    },
  ];

  return [...base, ...deepShortcuts];
}

export function filterDesktopSearchDestinations(
  query: string,
  destinations: ReadonlyArray<DesktopSearchDestination>
): DesktopSearchDestination[] {
  const q = query.trim().toLowerCase();
  if (!q) return destinations.slice(0, 8);
  return destinations
    .filter((d) => {
      if (d.labelBn.toLowerCase().includes(q) || d.labelEn.toLowerCase().includes(q)) {
        return true;
      }
      return d.keywords.some((kw) => kw.toLowerCase().includes(q));
    })
    .slice(0, 8);
}
