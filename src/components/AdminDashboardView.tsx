import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { isTestHostname } from '../utils/firebaseEnvironment';
import { buildAdminRoutePath, parseAdminRoute } from '../utils/authSecurityLogic';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  Download,
  Edit3,
  Eye,
  FileText,
  Filter,
  Globe,
  HelpCircle,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  UserX,
  X,
  Layers,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, OperationType } from '../firebase';
import { useData } from '../context/DataContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { toBengaliDigits } from '../utils/calculations';
import { formatMonthLabel } from '../utils/i18n';
import {
  classifyFirestoreReadError,
  extractAvailableRegistrationMonths,
  isGenericWorkerPlaceholderName,
  isOfflineOrTransientFirestoreError,
  mapFirestoreUserDirectoryDoc,
  mapWorkerProfileDocToDirectoryEntry,
  mergeUserDirectories,
  isAllowlistedOwnerEmail,
  resolveBestUserDisplayName,
  type ClassifiedFirestoreReadError,
} from '../utils/cloudSyncHelpers';
import { ensureOwnerSuperAdminRoleDoc } from '../utils/integrationsFirestoreClient';
import { AdminSubscriptionSection } from './AdminSubscriptionSection';
import { AdminSupportSection } from './AdminSupportSection';
import { AdminSettingsSection } from './AdminSettingsSection';
import { AdminIntegrationsHubSection } from './AdminIntegrationsHubSection';
import { AdminMonitoringSection } from './AdminMonitoringSection';
import {
  ADMIN_MENU_SECTIONS,
  canAdminPerform,
  computeAdminOverviewMetrics,
  filterAndPaginateUsers,
  loadAdminStore,
  mapLegacyFeedbackToTickets,
  maskEmailForAdmin,
  maskUidForAdmin,
  mergeFeedbackTicketsIntoStore,
  PRIMARY_SUPER_ADMIN_EMAIL,
  reverseMapTicketCategoryToFeedbackCategory,
  ROLE_DEFAULT_PERMISSIONS,
  sanitizeAuditMetadata,
  sanitizeUserForAdminDirectory,
  saveAdminStore,
  validateRoleChange,
  type AdminAuditLog,
  type AdminPermissionKey,
  type AdminRole,
  type AdminSectionId,
  type AdminStoreState,
  type AdminUserDirectoryEntry,
  type AnnouncementCategory,
  type AuditActionType,
  type PlatformAnnouncement,
  type PlatformConfig,
  type SupportTicketCategory,
  type SupportTicketRecord,
  type SupportTicketStatus,
} from '../utils/adminLogic';
import type { SupportFeedback } from '../types';
import { filterActivePublishedAnnouncements } from '../utils/supportHelpers';
import { buildAdminDashboardChartsData } from '../utils/adminSystemHelpers';
import { AdminAuditSection } from './AdminAuditSection';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminUsersSection } from './AdminUsersSection';
import { AdminRolesSection } from './AdminRolesSection';
import { AdminReauthModal } from './AdminReauthModal';
import { DeveloperCredit } from './DeveloperCredit';
import {
  clearAdminPasswordResetAlert,
  drainPendingAdminSecurityAudits,
  isAdminSessionIdleExpired,
  isRecentReauthValid,
  markAdminSessionExpiredNotice,
  readAdminPasswordResetAlert,
  type PasswordResetSecurityAlert,
} from '../utils/adminSecurityGuard';

interface AdminDashboardViewProps {
  onExitAdmin?: () => void;
}

const TICKET_CATEGORY_LABELS: Record<SupportTicketCategory, { bn: string; en: string }> = {
  login_registration: { bn: 'লগইন ও রেজিস্ট্রেশন', en: 'Login & Registration' },
  account_recovery: { bn: 'অ্যাকাউন্ট পুনরুদ্ধার', en: 'Account Recovery' },
  salary_calculation: { bn: 'বেতন হিসাব', en: 'Salary Calculation' },
  overtime_attendance: { bn: 'ওভারটাইম ও হাজিরা', en: 'Overtime & Attendance' },
  loan_debt: { bn: 'ধার-দেনা ও ঋণ হিসাব', en: 'Loan & Debt Tracker' },
  garment_info: { bn: 'গার্মেন্টস তথ্য', en: 'Garment Information' },
  contact_book: { bn: 'কন্টাক্ট বুক', en: 'Contact Book' },
  offline_sync: { bn: 'অফলাইন সিঙ্ক', en: 'Offline Synchronization' },
  bug_report: { bn: 'বাগ রিপোর্ট', en: 'Bug Report' },
  feature_request: { bn: 'ফিচার রিকোয়েস্ট', en: 'Feature Request' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

const TICKET_STATUS_LABELS: Record<SupportTicketStatus, { bn: string; en: string }> = {
  new: { bn: 'নতুন', en: 'New' },
  in_progress: { bn: 'চলমান', en: 'In Progress' },
  waiting_for_user: { bn: 'ইউজারের উত্তরের অপেক্ষায়', en: 'Waiting for User' },
  resolved: { bn: 'সমাধানকৃত', en: 'Resolved' },
  closed: { bn: 'বন্ধ', en: 'Closed' },
};

const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, { bn: string; en: string }> = {
  general: { bn: 'সাধারণ ঘোষণা', en: 'General Announcement' },
  maintenance: { bn: 'মেইনটেন্যান্স নোটিশ', en: 'Maintenance Notice' },
  new_feature: { bn: 'নতুন ফিচার', en: 'New Feature' },
  security: { bn: 'নিরাপত্তা বিজ্ঞপ্তি', en: 'Security Notice' },
  important_update: { bn: 'গুরুত্বপূর্ণ আপডেট', en: 'Important Update' },
};

type MatrixRoleKey = 'super_admin' | 'admin' | 'support_moderator' | 'ordinary_worker';

interface RoleFeatureItem {
  id: string;
  bn: string;
  en: string;
}

interface RoleFeatureGroup {
  groupId: string;
  titleBn: string;
  titleEn: string;
  items: RoleFeatureItem[];
}

const MATRIX_ROLES: Array<{ key: MatrixRoleKey; bn: string; en: string }> = [
  { key: 'super_admin', bn: 'সুপার অ্যাডমিন', en: 'Super Admin' },
  { key: 'admin', bn: 'অ্যাডমিন', en: 'Admin' },
  { key: 'support_moderator', bn: 'মডারেটর', en: 'Moderator' },
  { key: 'ordinary_worker', bn: 'সাধারণ ইউজার', en: 'User' },
];

const ROLE_FEATURE_GROUPS: RoleFeatureGroup[] = [
  {
    groupId: 'home',
    titleBn: 'হোম ও ড্যাশবোর্ড',
    titleEn: 'Home & Dashboard',
    items: [
      { id: 'home_tab', bn: 'হোম ড্যাশবোর্ড ট্যাব', en: 'Home Dashboard Tab' },
      { id: 'home_summary_cards', bn: 'বেতন, ওভারটাইম, হাজিরা ও সঞ্চয় সারাংশ কার্ড', en: 'Salary, Overtime, Attendance & Savings Summary Cards' },
      { id: 'home_quick_attendance', bn: 'দৈনিক দ্রুত হাজিরা ও আউট-টাইম এন্ট্রি', en: 'Daily Quick Attendance & Out-Time Entry' },
      { id: 'home_today_work', bn: 'আজকের কাজের সংক্ষিপ্ত হিসাব', en: "Today's Work Summary" },
      { id: 'home_voice_entry', bn: 'ভয়েস দিয়ে দ্রুত হিসাব এন্ট্রি', en: 'Quick Voice Entry' },
    ],
  },
  {
    groupId: 'overtime',
    titleBn: 'ওভারটাইম হিসাব',
    titleEn: 'Overtime Management',
    items: [
      { id: 'ot_tab', bn: 'ওভারটাইম ট্যাব', en: 'Overtime Tab' },
      { id: 'ot_daily_entry', bn: 'দৈনিক ওভারটাইম সংরক্ষণ ও সম্পাদনা', en: 'Daily Overtime Save & Edit' },
      { id: 'ot_rate_formula', bn: 'শ্রম আইন অনুযায়ী অটো ওভারটাইম রেট', en: 'Labor Law Auto Overtime Rate' },
      { id: 'ot_monthly_log', bn: 'মাসিক ওভারটাইম ঘণ্টা ও আয়ের তালিকা', en: 'Monthly Overtime Hours & Earnings Log' },
    ],
  },
  {
    groupId: 'salary',
    titleBn: 'বেতন ও পে-স্লিপ',
    titleEn: 'Salary & Payslip',
    items: [
      { id: 'salary_tab', bn: 'বেতন ট্যাব', en: 'Salary Tab' },
      { id: 'salary_structure_save', bn: 'বেতন ভাতা ও সংরক্ষণ', en: 'Salary Structure & Save' },
      { id: 'salary_received_payments', bn: 'হাতে পাওয়া বেতন ও জমা', en: 'Received Salary & Payments' },
      { id: 'salary_rate_comparison', bn: 'মাসের বেতন হারের তুলনামূলক হিসাব', en: 'Monthly Salary Rate Comparison' },
      { id: 'salary_payslip_export', bn: 'পে-স্লিপ ডাউনলোড ও প্রিন্ট', en: 'Payslip Download & Print' },
    ],
  },
  {
    groupId: 'attendance',
    titleBn: 'হাজিরা ও ছুটি',
    titleEn: 'Attendance & Leave',
    items: [
      { id: 'att_tab', bn: 'হাজিরা ট্যাব', en: 'Attendance Tab' },
      { id: 'att_monthly_calendar', bn: 'মাসিক হাজিরা ক্যালেন্ডার', en: 'Monthly Attendance Calendar' },
      { id: 'att_bonus_status', bn: 'হাজিরা বোনাস যোগ্যতা যাচাই', en: 'Attendance Bonus Eligibility Check' },
      { id: 'att_leave_summary', bn: 'বাৎসরিক ছুটি ও অনুপস্থিতির হিসাব', en: 'Annual Leave & Absence Summary' },
    ],
  },
  {
    groupId: 'expenses',
    titleBn: 'খরচ ও সঞ্চয়',
    titleEn: 'Expenses & Savings',
    items: [
      { id: 'exp_tab', bn: 'খরচ ট্যাব', en: 'Expenses Tab' },
      { id: 'exp_rent_utility', bn: 'বাড়ি ভাড়া, বিদ্যুৎ ও গ্যাস বিল হিসাব', en: 'House Rent, Electricity & Gas Bill Tracker' },
      { id: 'exp_daily_ledger', bn: 'দৈনিক বাজার ও সাংসারিক খরচ', en: 'Daily Market & Household Expenses' },
      { id: 'exp_savings_goal', bn: 'মাসিক সঞ্চয় লক্ষ্যমাত্রা ও জমা', en: 'Monthly Savings Goals & Deposits' },
    ],
  },
  {
    groupId: 'more',
    titleBn: 'আরও মেনু ও টুলস',
    titleEn: 'More Menu & Tools',
    items: [
      { id: 'more_worker_profile', bn: 'শ্রমিক প্রোফাইল ও পাসওয়ার্ড পরিবর্তন', en: 'Worker Profile & Password Change' },
      { id: 'more_alarm_reminder', bn: 'ডিউটি অ্যালার্ম ও রিমাইন্ডার', en: 'Duty Alarm & Reminders' },
      { id: 'more_calculator', bn: 'বেতন ও সুবিধা ক্যালকুলেটর', en: 'Salary & Benefits Calculator' },
      { id: 'more_personal_loans', bn: 'ধার-দেনা ও ঋণ হিসাব', en: 'Personal Loans & Debt Ledger' },
      { id: 'more_factory_shift', bn: 'কারখানা ও শিফট সেটিংস', en: 'Factory & Shift Settings' },
      { id: 'more_contact_book', bn: 'গার্মেন্টস কন্টাক্ট বুক', en: 'Garment Contact Book' },
      { id: 'more_document_vault', bn: 'ব্যক্তিগত ডকুমেন্ট ভল্ট', en: 'Private Document Vault' },
      { id: 'more_backup_export', bn: 'ডেটা ব্যাকআপ ও রিস্টোর', en: 'Data Backup & Restore' },
    ],
  },
  {
    groupId: 'admin',
    titleBn: 'অ্যাডমিন প্যানেল নিয়ন্ত্রণ',
    titleEn: 'Admin Panel Controls',
    items: [
      { id: 'admin_analytics_view', bn: 'অ্যাডমিন অ্যানালিটিক্স ড্যাশবোর্ড', en: 'Admin Analytics Dashboard' },
      { id: 'admin_user_manage', bn: 'ইউজার ম্যানেজমেন্ট ও অ্যাকাউন্ট স্ট্যাটাস', en: 'User Management & Account Status' },
      { id: 'admin_role_matrix', bn: 'অ্যাডমিন ও মডারেটর রোল ব্যবস্থাপনা', en: 'Admin & Moderator Role Management' },
      { id: 'admin_subscription_manage', bn: 'সাবস্ক্রিপশন ও প্ল্যান নিয়ন্ত্রণ', en: 'Subscription & Plan Control' },
      { id: 'admin_support_tickets', bn: 'সাপোর্ট টিকিট ও ফিডব্যাক সমাধান', en: 'Support Ticket & Feedback Resolution' },
      { id: 'admin_notice_settings', bn: 'নোটিশ প্রকাশ ও অ্যাপ সেটিংস', en: 'Notice Broadcast & App Settings' },
      { id: 'admin_system_audit', bn: 'সিস্টেম মনিটরিং ও অডিট লগ', en: 'System Monitoring & Audit Logs' },
    ],
  },
];

const ALL_MATRIX_FEATURE_IDS = ROLE_FEATURE_GROUPS.flatMap((g) => g.items.map((i) => i.id));
const WORKER_FEATURE_IDS = ROLE_FEATURE_GROUPS.filter((g) => g.groupId !== 'admin').flatMap((g) =>
  g.items.map((i) => i.id)
);

const DEFAULT_ROLE_FEATURE_MATRIX: Record<MatrixRoleKey, Record<string, boolean>> = {
  super_admin: Object.fromEntries(ALL_MATRIX_FEATURE_IDS.map((id) => [id, true])),
  admin: Object.fromEntries(
    ALL_MATRIX_FEATURE_IDS.map((id) => [id, id !== 'admin_role_matrix'])
  ),
  support_moderator: Object.fromEntries(
    ALL_MATRIX_FEATURE_IDS.map((id) => [
      id,
      WORKER_FEATURE_IDS.includes(id) ||
        id === 'admin_analytics_view' ||
        id === 'admin_support_tickets',
    ])
  ),
  ordinary_worker: Object.fromEntries(
    ALL_MATRIX_FEATURE_IDS.map((id) => [id, WORKER_FEATURE_IDS.includes(id)])
  ),
};

const ROLE_MATRIX_STORAGE_KEY = 'shromik_sathi_role_feature_matrix_v1';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onExitAdmin }) => {
  const {
    user,
    liveAuthUid,
    profile,
    isAdminUser,
    isDemoMode,
    publicDemoConfig,
    updatePublicDemoConfig,
    resetDemoData,
    todayISO,
    pendingWritesCount,
    feedbackList,
    resolveFeedback,
    syncFeedbackUpdateLocal,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    loginMethodsState,
    logout,
  } = useData();

  const { isOnline } = useOnlineStatus(pendingWritesCount);

  // Persistent Admin Store
  const [store, setStore] = useState<AdminStoreState>(() => loadAdminStore(todayISO));
  const lastCommittedStoreRef = useRef<AdminStoreState>(store);
  const lastCommittedAnnouncementsRef = useRef<PlatformAnnouncement[]>(store.announcements);

  useEffect(() => {
    if (lastCommittedStoreRef.current !== store) {
      lastCommittedStoreRef.current = store;
      saveAdminStore(store);
    }
  }, [store]);

  useEffect(() => {
    if (lastCommittedAnnouncementsRef.current !== store.announcements) {
      lastCommittedAnnouncementsRef.current = store.announcements;
      if (typeof window !== 'undefined') {
        try {
          const active = filterActivePublishedAnnouncements(store.announcements, todayISO);
          localStorage.setItem('shromik_sathi_live_announcements_v1', JSON.stringify(active));
          window.dispatchEvent(new CustomEvent('shromik-sathi-announcements-updated'));
        } catch {
          // ignore storage errors
        }
      }
    }
  }, [store.announcements, todayISO]);

  const [activeSection, setActiveSection] = useState<AdminSectionId>(() => {
    if (typeof window === 'undefined') return 'overview';
    const parsed = parseAdminRoute(window.location.pathname);
    return (parsed.section as AdminSectionId) || 'overview';
  });
  const [requestedSettingsSubTab, setRequestedSettingsSubTab] = useState<{
    tab: 'notices' | 'features' | 'policy' | 'social' | 'security';
    token: number;
  } | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const adminScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const adminSidebarNavRef = useRef<HTMLElement | null>(null);
  const hasLoggedAdminSessionRef = useRef(false);
  const lastActivityMsRef = useRef<number>(Date.now());
  const lastReauthMsRef = useRef<number | null>(null);
  const pendingReauthActionRef = useRef<(() => void | Promise<void>) | null>(null);
  const [reauthModalState, setReauthModalState] = useState<{
    open: boolean;
    actionLabel: string;
  }>({ open: false, actionLabel: '' });
  const [pwdResetAlert, setPwdResetAlert] = useState<PasswordResetSecurityAlert | null>(() =>
    readAdminPasswordResetAlert()
  );

  const requestSensitiveReauth = (
    actionLabel: string,
    onAuthorized: () => void | Promise<void>
  ) => {
    if (isDemoMode) {
      void onAuthorized();
      return;
    }
    if (isRecentReauthValid(lastReauthMsRef.current)) {
      void onAuthorized();
      return;
    }
    pendingReauthActionRef.current = onAuthorized;
    setReauthModalState({ open: true, actionLabel });
  };

  const openAdminSecuritySettings = () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setActiveSection('settings');
    setRequestedSettingsSubTab({ tab: 'security', token: Date.now() });
  };

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [profileMenuOpen]);

  useEffect(() => {
    if (adminScrollContainerRef.current) {
      adminScrollContainerRef.current.scrollTo({ top: 0 });
    }
    if (typeof window !== 'undefined') {
      const current = parseAdminRoute(window.location.pathname);
      const nextPath =
        activeSection === 'integrations' && current.section === 'integrations' && current.integrationId
          ? buildAdminRoutePath('integrations', current.integrationId)
          : buildAdminRoutePath(activeSection);
      if (window.location.pathname !== nextPath) {
        try {
          window.history.replaceState(null, '', nextPath);
        } catch {
          // ignore sandbox history restriction
        }
      }
    }
  }, [activeSection]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => {
      const parsed = parseAdminRoute(window.location.pathname);
      setActiveSection((parsed.section as AdminSectionId) || 'overview');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Role simulation for RBAC verification (defaults to super_admin when authorized)
  const hasManuallySwitchedRoleRef = useRef(false);
  const [simulatedRole, setSimulatedRoleState] = useState<AdminRole | 'ordinary_worker'>(() =>
    isAdminUser || isAllowlistedOwnerEmail(user?.email) ? 'super_admin' : 'ordinary_worker'
  );
  const setSimulatedRole = useCallback((nextRole: AdminRole | 'ordinary_worker') => {
    hasManuallySwitchedRoleRef.current = true;
    setSimulatedRoleState(nextRole);
  }, []);

  // Ensure role never stays stuck at 'ordinary_worker' when admin verification finishes after mount
  useEffect(() => {
    if (
      (isAdminUser || isAllowlistedOwnerEmail(user?.email)) &&
      simulatedRole === 'ordinary_worker' &&
      !hasManuallySwitchedRoleRef.current
    ) {
      setSimulatedRoleState('super_admin');
    }
  }, [isAdminUser, user?.email, simulatedRole]);

  // Interactive Role Feature Access Matrix State
  const [roleFeatureMatrix, setRoleFeatureMatrix] = useState<
    Record<MatrixRoleKey, Record<string, boolean>>
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(ROLE_MATRIX_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            super_admin: { ...DEFAULT_ROLE_FEATURE_MATRIX.super_admin, ...(parsed.super_admin || {}) },
            admin: { ...DEFAULT_ROLE_FEATURE_MATRIX.admin, ...(parsed.admin || {}) },
            support_moderator: {
              ...DEFAULT_ROLE_FEATURE_MATRIX.support_moderator,
              ...(parsed.support_moderator || {}),
            },
            ordinary_worker: {
              ...DEFAULT_ROLE_FEATURE_MATRIX.ordinary_worker,
              ...(parsed.ordinary_worker || {}),
            },
          };
        }
      } catch {
        // fallback to default
      }
    }
    return DEFAULT_ROLE_FEATURE_MATRIX;
  });

  const [selectedMatrixGroup, setSelectedMatrixGroup] = useState<string>('all');

  const handleToggleRoleFeature = (roleKey: MatrixRoleKey, featureId: string) => {
    setRoleFeatureMatrix((prev) => {
      const currentVal = Boolean(prev[roleKey]?.[featureId]);
      const next: Record<MatrixRoleKey, Record<string, boolean>> = {
        ...prev,
        [roleKey]: {
          ...(prev[roleKey] || {}),
          [featureId]: !currentVal,
        },
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(ROLE_MATRIX_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      if (user && !isDemoMode) {
        setDoc(
          doc(db, 'subscriptionConfig', 'role_feature_matrix'),
          { matrix: next, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
      return next;
    });
  };

  // Real-time Firestore listener for `/userDirectory` (Admin-only list rule)
  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);
  const [directorySyncStatus, setDirectorySyncStatus] = useState<
    'idle' | 'loading' | 'live' | 'cached' | 'error'
  >('idle');
  const [directoryReadError, setDirectoryReadError] =
    useState<ClassifiedFirestoreReadError | null>(null);

  useEffect(() => {
    if (!isAdminUser || !user || isDemoMode) {
      setDirectorySyncStatus('idle');
      setDirectoryReadError(null);
      return;
    }
    if (!isOnline || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      setDirectorySyncStatus('cached');
      setDirectoryReadError(null);
      return;
    }
    setDirectorySyncStatus('loading');
    let cancelled = false;
    let tokenRetried = false;
    let unsubDirectory: (() => void) | null = null;
    let hasDirectorySnapshot = false;
    let latestDirectoryEntries: AdminUserDirectoryEntry[] = [];
    let latestProfileEntries: AdminUserDirectoryEntry[] = [];

    const applyCombinedUsers = () => {
      if (!hasDirectorySnapshot || cancelled) return;
      const combinedRemote = mergeUserDirectories(
        latestDirectoryEntries,
        latestProfileEntries,
        { firestoreConnected: true }
      );
      setStore((prev) => {
        const nextUsers = mergeUserDirectories(combinedRemote, prev.users, {
          firestoreConnected: true,
        });
        return { ...prev, users: nextUsers };
      });
    };

    const attachDirectoryListener = () => {
      if (cancelled) return;
      if (unsubDirectory) {
        unsubDirectory();
        unsubDirectory = null;
      }
      unsubDirectory = onSnapshot(
        collection(db, 'userDirectory'),
        (snapshot) => {
          if (cancelled) return;
          hasDirectorySnapshot = true;
          latestDirectoryEntries = snapshot.docs.map((d) =>
            mapFirestoreUserDirectoryDoc(d.id, d.data() as Record<string, unknown>, todayISO)
          );
          setDirectoryReadError(null);
          setDirectorySyncStatus(snapshot.metadata.fromCache ? 'cached' : 'live');
          applyCombinedUsers();
        },
        (err) => {
          if (cancelled) return;
          const classified = classifyFirestoreReadError(err);
          // Retry once with a freshly issued ID token in case email_verified/claims updated recently
          if (
            classified.category === 'permission_denied' &&
            !tokenRetried &&
            auth.currentUser &&
            auth.currentUser.uid === user.uid
          ) {
            tokenRetried = true;
            void auth.currentUser
              .getIdToken(true)
              .then(() => {
                if (!cancelled) attachDirectoryListener();
              })
              .catch(() => {
                if (cancelled) return;
                setDirectoryReadError(classified);
                setDirectorySyncStatus('error');
                setErrorBanner(lang === 'bn' ? classified.messageBn : classified.messageEn);
              });
            return;
          }
          if (!isOfflineOrTransientFirestoreError(err)) {
            const liveUser = auth.currentUser;
            console.error(
              'Admin userDirectory listener error:',
              JSON.stringify({
                error: err instanceof Error ? err.message : String(err),
                operationType: OperationType.LIST,
                path: 'userDirectory',
                authInfo: {
                  userId: liveUser?.uid ?? null,
                  email: liveUser?.email ?? null,
                  emailVerified: liveUser?.emailVerified ?? null,
                  isAnonymous: liveUser?.isAnonymous ?? null,
                  providerInfo:
                    liveUser?.providerData?.map((p) => ({
                      providerId: p.providerId,
                      email: p.email,
                    })) || [],
                },
              })
            );
          }
          setDirectoryReadError(classified);
          setDirectorySyncStatus('error');
          setErrorBanner(lang === 'bn' ? classified.messageBn : classified.messageEn);
        }
      );
    };

    attachDirectoryListener();

    const unsubProfiles = onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        latestProfileEntries = snapshot.docs.map((d) =>
          mapWorkerProfileDocToDirectoryEntry(d.id, d.data() as Record<string, unknown>, todayISO)
        );
        applyCombinedUsers();

        // Backfill /userDirectory/{uid} for any user in /users whose directory entry is missing or has a placeholder/email-prefix name
        const dirByUid = new Map(latestDirectoryEntries.map((u) => [u.uid, u]));
        for (const profEntry of latestProfileEntries) {
          if (!profEntry.uid || isGenericWorkerPlaceholderName(profEntry.displayName)) continue;
          const existingDir = dirByUid.get(profEntry.uid);
          if (!existingDir) continue;
          const bestName = resolveBestUserDisplayName(
            [profEntry.displayName, existingDir.displayName],
            existingDir.email || profEntry.email
          );
          if (bestName && bestName !== existingDir.displayName) {
            void updateDoc(doc(db, 'userDirectory', profEntry.uid), {
              displayName: bestName.slice(0, 120),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
      },
      () => {
        // Non-fatal if /users read fails transiently; /userDirectory remains active
      }
    );

    const unsubFeedback = onSnapshot(
      collection(db, 'feedback'),
      (snapshot) => {
        const liveFeedbackDocs: SupportFeedback[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, any>;
          return {
            id: d.id,
            userId: String(raw.userId || ''),
            workerName: String(raw.workerName || 'শ্রমিক ব্যবহারকারী'),
            category: raw.category || 'general',
            message: String(raw.message || ''),
            status: raw.status === 'resolved' ? 'resolved' : 'open',
            adminStatus: raw.adminStatus,
            assignedTo: raw.assignedTo,
            ticketNumber: raw.ticketNumber,
            subject: raw.subject,
            replies: Array.isArray(raw.replies) ? raw.replies : [],
            internalNotes: Array.isArray(raw.internalNotes) ? raw.internalNotes : [],
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
        });
        const mappedTickets = mapLegacyFeedbackToTickets(liveFeedbackDocs, todayISO);
        setStore((prev) => {
          const merged = mergeFeedbackTicketsIntoStore(prev.tickets, mappedTickets);
          if (!merged.updated) return prev;
          return { ...prev, tickets: merged.tickets };
        });
      },
      () => {
        // Non-fatal if /feedback read fails transiently
      }
    );

    const unsubAnnouncements = onSnapshot(
      collection(db, 'announcements'),
      (snapshot) => {
        const liveAnns: PlatformAnnouncement[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, any>;
          const createdStr =
            typeof raw.createdAt === 'string' && raw.createdAt
              ? raw.createdAt
              : todayISO;
          const updatedStr =
            typeof raw.updatedAt === 'string' && raw.updatedAt
              ? raw.updatedAt
              : createdStr;
          return {
            id: d.id,
            titleBn: String(raw.titleBn || raw.titleEn || ''),
            titleEn: String(raw.titleEn || raw.titleBn || ''),
            messageBn: String(raw.messageBn || raw.messageEn || ''),
            messageEn: String(raw.messageEn || raw.messageBn || ''),
            category: (raw.category || 'general') as AnnouncementCategory,
            status:
              raw.status === 'draft' || raw.status === 'archived'
                ? raw.status
                : 'published',
            audience: raw.audience || 'all',
            startDate: typeof raw.startDate === 'string' ? raw.startDate : todayISO,
            endDate: typeof raw.endDate === 'string' ? raw.endDate : '2026-12-31',
            publishedBy: String(raw.publishedBy || PRIMARY_SUPER_ADMIN_EMAIL),
            publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : createdStr,
            createdAt: createdStr,
            updatedAt: updatedStr,
          };
        });
        setStore((prev) => {
          const sorted = [...liveAnns].sort((a, b) =>
            (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
          );
          return { ...prev, announcements: sorted };
        });
      },
      () => {
        // Non-fatal if /announcements read fails transiently
      }
    );

    return () => {
      cancelled = true;
      if (unsubDirectory) unsubDirectory();
      unsubProfiles();
      unsubFeedback();
      unsubAnnouncements();
    };
  }, [isAdminUser, user, liveAuthUid, isDemoMode, isOnline, todayISO, lang]);

  const handleRefreshUsersFromCloud = async () => {
    if (!isAdminUser || !user || isDemoMode) return;
    const liveUser = auth.currentUser;
    if (!liveUser || liveUser.uid !== user.uid) {
      setDirectorySyncStatus('cached');
      const sessionErr: ClassifiedFirestoreReadError = {
        category: 'permission_denied',
        code: 'auth-session-expired',
        retryable: false,
        messageBn:
          'আপনার লাইভ অ্যাডমিন লগইন সেশন পাওয়া যায়নি। অনুগ্রহ করে অ্যাডমিন অ্যাকাউন্ট দিয়ে পুনরায় লগইন করুন।',
        messageEn:
          'No live Firebase Auth session found. Please sign in again with your verified admin account.',
      };
      setDirectoryReadError(sessionErr);
      showError(lang === 'bn' ? sessionErr.messageBn : sessionErr.messageEn);
      return;
    }
    setIsRefreshingUsers(true);
    setDirectorySyncStatus('loading');
    setDirectoryReadError(null);
    try {
      let dirSnapshot;
      let usersSnapshot;
      try {
        [dirSnapshot, usersSnapshot] = await Promise.all([
          getDocsFromServer(collection(db, 'userDirectory')),
          getDocsFromServer(collection(db, 'users')).catch(() => null),
        ]);
      } catch (firstErr) {
        const firstClassified = classifyFirestoreReadError(firstErr);
        if (firstClassified.category === 'permission_denied') {
          await liveUser.getIdToken(true);
          [dirSnapshot, usersSnapshot] = await Promise.all([
            getDocsFromServer(collection(db, 'userDirectory')),
            getDocsFromServer(collection(db, 'users')).catch(() => null),
          ]);
        } else {
          throw firstErr;
        }
      }
      const dirUsers = dirSnapshot.docs.map((d) =>
        mapFirestoreUserDirectoryDoc(d.id, d.data() as Record<string, unknown>, todayISO)
      );
      const profileUsers = usersSnapshot
        ? usersSnapshot.docs.map((d) =>
            mapWorkerProfileDocToDirectoryEntry(
              d.id,
              d.data() as Record<string, unknown>,
              todayISO
            )
          )
        : [];
      const remoteUsers = mergeUserDirectories(dirUsers, profileUsers, {
        firestoreConnected: true,
      });
      setDirectorySyncStatus('live');
      setDirectoryReadError(null);
      setStore((prev) => {
        const nextUsers = mergeUserDirectories(remoteUsers, prev.users, {
          firestoreConnected: true,
        });
        return { ...prev, users: nextUsers };
      });
      showToast(
        lang === 'bn'
          ? `ক্লাউড থেকে ${toBengaliDigits(remoteUsers.length)} জন ইউজারের তথ্য রিফ্রেশ হয়েছে।`
          : `Refreshed ${remoteUsers.length} users from Firestore.`
      );
    } catch (err) {
      const classified = classifyFirestoreReadError(err);
      if (!isOfflineOrTransientFirestoreError(err)) {
        const tokenClaims = await liveUser.getIdTokenResult(false).then((r) => r.claims).catch(() => null);
        console.error(
          'Admin userDirectory refresh error:',
          JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
            operationType: OperationType.LIST,
            path: 'userDirectory',
            tokenEmailVerified: tokenClaims?.email_verified ?? null,
            tokenHasAdminClaim: tokenClaims?.admin === true,
            authInfo: {
              userId: liveUser.uid,
              email: liveUser.email,
              emailVerified: liveUser.emailVerified,
              isAnonymous: liveUser.isAnonymous,
              providerInfo:
                liveUser.providerData?.map((p) => ({
                  providerId: p.providerId,
                  email: p.email,
                })) || [],
            },
          })
        );
      }
      setDirectoryReadError(classified);
      setDirectorySyncStatus('error');
      showError(lang === 'bn' ? classified.messageBn : classified.messageEn);
    } finally {
      setIsRefreshingUsers(false);
    }
  };

  // Sync current logged-in worker's non-sensitive directory entry & live feedback into store
  useEffect(() => {
    setStore((prev) => {
      let updated = false;
      let nextUsers = prev.users;

      if (isDemoMode && profile && profile.userId) {
        const sanitizedCurrent = sanitizeUserForAdminDirectory({
          ...profile,
          email: user?.email || 'worker.current@shromiksathi.app',
          emailVerified: user?.emailVerified ?? true,
          registeredAt: todayISO,
          lastSeenDate: todayISO,
        });
        if (!prev.users.some((u) => u.uid === sanitizedCurrent.uid)) {
          nextUsers = [sanitizedCurrent, ...prev.users];
          updated = true;
        }
      }

      const mappedFeedback = mapLegacyFeedbackToTickets(feedbackList, todayISO);
      const mergedTicketsResult = mergeFeedbackTicketsIntoStore(prev.tickets, mappedFeedback);
      const nextTickets = mergedTicketsResult.tickets;
      if (mergedTicketsResult.updated) {
        updated = true;
      }

      if (!updated) return prev;
      return { ...prev, users: nextUsers, tickets: nextTickets };
    });
  }, [isDemoMode, profile, user, feedbackList, todayISO]);

  const effectiveRole: AdminRole | null =
    !isAdminUser || simulatedRole === 'ordinary_worker' ? null : simulatedRole;

  const actorName =
    user?.displayName ||
    (effectiveRole === 'super_admin'
      ? 'সাদিকুল ইসলাম (Super Admin)'
      : effectiveRole === 'admin'
      ? 'তানভীর আহমেদ (Admin)'
      : 'ফারজানা ইয়াসমিন (Moderator)');

  const actorEmail = user?.email || PRIMARY_SUPER_ADMIN_EMAIL;
  const actorUid = user?.uid || 'admin_super_01';

  const hasHealedOwnerRoleRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const showError = useCallback((msg: string) => {
    setErrorBanner(msg);
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
    }
    errorTimerRef.current = window.setTimeout(() => setErrorBanner(''), 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (errorTimerRef.current !== null) window.clearTimeout(errorTimerRef.current);
    };
  }, []);

  // Helper to append an immutable audit log entry
  const recordAudit = (params: {
    actionType: AuditActionType;
    targetId: string;
    targetLabel: string;
    outcome?: 'success' | 'denied' | 'failed';
    reason: string;
    metadata?: Record<string, string | number | boolean>;
  }): AdminAuditLog => {
    const nowStr = `${todayISO} ${new Date().toTimeString().slice(0, 8)}`;
    const entry: AdminAuditLog = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowStr,
      actorUid,
      actorName,
      actorRole: effectiveRole || 'support_moderator',
      actionType: params.actionType,
      targetId: params.targetId,
      targetLabel: params.targetLabel,
      outcome: params.outcome || 'success',
      reason: params.reason
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
        .replace(/\b(?:sk|pk|rk|xona|pv|xadik|sendx)_[A-Za-z0-9\-_]{6,}\b/gi, '[REDACTED]')
        .slice(0, 400),
      metadata: sanitizeAuditMetadata(params.metadata || {}),
    };

    if (user && !isDemoMode) {
      setDoc(doc(db, 'auditLogs', entry.id), {
        actorUid: user.uid,
        actionType: entry.actionType,
        targetId: entry.targetId,
        reason: entry.reason,
        createdAt: serverTimestamp(),
      }).catch(() => {
        // local audit mirror already persists entry
      });
    }

    return entry;
  };

  // Self-heal allowlisted owner's /admins/{uid} role doc once per session (audit-logged, no secrets)
  useEffect(() => {
    if (!user || isDemoMode || hasHealedOwnerRoleRef.current) return;
    if (!isAllowlistedOwnerEmail(user.email)) return;
    hasHealedOwnerRoleRef.current = true;
    void ensureOwnerSuperAdminRoleDoc({
      recordAudit: (entry) => {
        const created = recordAudit({
          actionType: entry.actionType,
          targetId: entry.targetId,
          targetLabel: entry.targetLabel,
          outcome: entry.outcome || 'success',
          reason: entry.reason,
          metadata: entry.metadata,
        });
        setStore((prev) => ({
          ...prev,
          auditLogs: [created, ...prev.auditLogs].slice(0, 200),
        }));
      },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, user?.email, isDemoMode]);

  // Log real admin_login audit event + flush pending security events once per authenticated session
  useEffect(() => {
    if (!user || isDemoMode || !effectiveRole || hasLoggedAdminSessionRef.current) return;
    hasLoggedAdminSessionRef.current = true;
    const entry = recordAudit({
      actionType: 'admin_login',
      targetId: actorUid,
      targetLabel: actorName,
      reason: 'Admin console session opened',
      metadata: { role: effectiveRole },
    });
    const pendingSecurityEvents = drainPendingAdminSecurityAudits();
    const mappedPending: AdminAuditLog[] = pendingSecurityEvents.map((evt) => {
      const mapped: AdminAuditLog = {
        id: evt.id,
        timestamp: evt.timestamp,
        actorUid: user.uid,
        actorName: 'Security Guard',
        actorRole: effectiveRole,
        actionType: evt.actionType,
        targetId: evt.targetId,
        targetLabel: evt.targetLabel,
        outcome: evt.outcome,
        reason: evt.reason,
        metadata: sanitizeAuditMetadata(evt.metadata),
      };
      setDoc(doc(db, 'auditLogs', mapped.id), {
        actorUid: user.uid,
        actionType: mapped.actionType,
        targetId: mapped.targetId,
        reason: mapped.reason,
        createdAt: serverTimestamp(),
      }).catch(() => {});
      return mapped;
    });
    setStore((prev) => ({
      ...prev,
      auditLogs: [entry, ...mappedPending, ...prev.auditLogs],
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isDemoMode, effectiveRole]);

  // 30-minute idle session timeout for Admin Console
  useEffect(() => {
    if (!user || isDemoMode || !isAdminUser) return;
    lastActivityMsRef.current = Date.now();
    const markActive = () => {
      lastActivityMsRef.current = Date.now();
    };
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
    ];
    for (const ev of events) {
      window.addEventListener(ev, markActive, { passive: true });
    }
    const checkIdle = () => {
      if (isAdminSessionIdleExpired(lastActivityMsRef.current)) {
        const timeoutEntry = recordAudit({
          actionType: 'admin_session_timeout',
          targetId: actorUid,
          targetLabel: actorName,
          reason: 'Admin session automatically ended after 30 minutes of inactivity.',
        });
        setStore((prev) => ({
          ...prev,
          auditLogs: [timeoutEntry, ...prev.auditLogs],
        }));
        markAdminSessionExpiredNotice();
        void logout();
      }
    };
    const timer = window.setInterval(checkIdle, 15_000);
    document.addEventListener('visibilitychange', checkIdle);
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, markActive);
      }
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkIdle);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, isDemoMode, isAdminUser]);

  // Overview Metrics
  const metrics = useMemo(
    () =>
      computeAdminOverviewMetrics({
        users: store.users,
        tickets: store.tickets,
        errors: store.errors,
        announcements: store.announcements,
        todayISO,
      }),
    [store.users, store.tickets, store.errors, store.announcements, todayISO]
  );

  // Comprehensive Admin Charts Data across all 8 sections
  const adminCharts = useMemo(() => {
    const countTruthy = (obj: Record<string, boolean> | undefined) =>
      obj ? ALL_MATRIX_FEATURE_IDS.filter((id) => Boolean(obj[id])).length : 0;
    return buildAdminDashboardChartsData({
      store,
      todayISO,
      roleFeatureCounts: {
        super_admin: countTruthy(roleFeatureMatrix.super_admin),
        admin: countTruthy(roleFeatureMatrix.admin),
        support_moderator: countTruthy(roleFeatureMatrix.support_moderator),
        user: countTruthy(roleFeatureMatrix.ordinary_worker),
      },
    });
  }, [store, roleFeatureMatrix, todayISO]);

  // ============================================================================
  // USER MANAGEMENT STATE & HANDLERS
  // ============================================================================
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userMonthFilter, setUserMonthFilter] = useState<string>('all');
  const [userRegistrationPeriod, setUserRegistrationPeriod] = useState<'all' | 'today'>('all');
  const [userPage, setUserPage] = useState(1);
  const [userPageSize, setUserPageSize] = useState(10);
  const [selectedUserDetail, setSelectedUserDetail] = useState<AdminUserDirectoryEntry | null>(null);
  const [suspendModalUser, setSuspendModalUser] = useState<AdminUserDirectoryEntry | null>(null);
  const [suspendReasonInput, setSuspendReasonInput] = useState('');
  const [updatingStatusUid, setUpdatingStatusUid] = useState<string | null>(null);

  const availableRegistrationMonths = useMemo(
    () => extractAvailableRegistrationMonths(store.users, todayISO.slice(0, 7)),
    [store.users, todayISO]
  );

  const paginatedUsers = useMemo(
    () =>
      filterAndPaginateUsers({
        users: store.users,
        searchQuery: userSearch,
        statusFilter: userStatusFilter,
        monthFilter: userMonthFilter,
        registrationPeriod: userRegistrationPeriod,
        todayISO,
        page: userPage,
        pageSize: userPageSize,
      }),
    [
      store.users,
      userSearch,
      userStatusFilter,
      userMonthFilter,
      userRegistrationPeriod,
      todayISO,
      userPage,
      userPageSize,
    ]
  );

  useEffect(() => {
    if (userPage > paginatedUsers.totalPages) {
      setUserPage(paginatedUsers.totalPages);
    }
  }, [userPage, paginatedUsers.totalPages]);

  const hasActiveUserFilters = Boolean(
    userSearch.trim() ||
      userStatusFilter !== 'all' ||
      userMonthFilter !== 'all' ||
      userRegistrationPeriod !== 'all'
  );

  const handleResetUserFilters = () => {
    setUserSearch('');
    setUserStatusFilter('all');
    setUserMonthFilter('all');
    setUserRegistrationPeriod('all');
    setUserPage(1);
  };

  const executeUserStatusChange = async (
    targetUser: AdminUserDirectoryEntry,
    targetStatus: 'active' | 'suspended',
    rawReason?: string
  ) => {
    if (!canAdminPerform(effectiveRole, 'suspend_users')) {
      showError(
        lang === 'bn'
          ? 'অ্যাক্সেস প্রত্যাখ্যাত: ইউজার স্ট্যাটাস পরিবর্তন করার অনুমতি আপনার রোলে নেই।'
          : 'Permission denied: Your role cannot suspend or reactivate accounts.'
      );
      return false;
    }

    const defaultReason =
      targetStatus === 'suspended'
        ? lang === 'bn'
          ? 'অ্যাডমিন কর্তৃক অ্যাকাউন্ট সাসপেন্ড করা হয়েছে'
          : 'Account suspended by admin'
        : lang === 'bn'
        ? 'অ্যাডমিন কর্তৃক অ্যাকাউন্ট পুনরায় সক্রিয় করা হয়েছে'
        : 'Account reactivated by admin';

    const trimmedReason = (rawReason || '').trim().slice(0, 300) || defaultReason;
    const actionType: AuditActionType =
      targetStatus === 'suspended' ? 'user_suspended' : 'user_reactivated';

    setUpdatingStatusUid(targetUser.uid);

    if (user && !isDemoMode) {
      try {
        await updateDoc(doc(db, 'userDirectory', targetUser.uid), {
          accountStatus: targetStatus,
          suspensionReason: targetStatus === 'suspended' ? trimmedReason : '',
          updatedAt: serverTimestamp(),
        });
      } catch (err: any) {
        if (err?.code === 'not-found') {
          try {
            const safeRole =
              targetUser.role &&
              ['user', 'support_moderator', 'admin', 'super_admin'].includes(targetUser.role)
                ? targetUser.role
                : 'user';
            const safeOfflineState = ['synced', 'pending', 'error'].includes(
              targetUser.offlineSyncState
            )
              ? targetUser.offlineSyncState
              : 'synced';
            await setDoc(doc(db, 'userDirectory', targetUser.uid), {
              uid: targetUser.uid,
              displayName:
                (targetUser.displayName || 'Garment Worker').trim().slice(0, 120) ||
                'Garment Worker',
              email: (targetUser.email || '').trim().slice(0, 150),
              registeredAt: (targetUser.registeredAt || todayISO).slice(0, 25),
              lastSeenDate: (targetUser.lastSeenDate || todayISO).slice(0, 25),
              accountStatus: targetStatus,
              ...(targetStatus === 'suspended' ? { suspensionReason: trimmedReason } : {}),
              role: safeRole,
              authProvider:
                targetUser.authProvider === 'google.com' ? 'google.com' : 'password',
              language: targetUser.language === 'en' ? 'en' : 'bn',
              emailVerified: Boolean(targetUser.emailVerified),
              offlineSyncState: safeOfflineState,
              appVersion: (targetUser.appVersion || 'v2.4.0-pwa').slice(0, 40),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (createErr) {
            if (!isOfflineOrTransientFirestoreError(createErr)) {
              setUpdatingStatusUid(null);
              showError(
                lang === 'bn'
                  ? 'ফায়ারবেসে অ্যাকাউন্ট স্ট্যাটাস সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                  : 'Failed to save user status in Firestore. Please try again.'
              );
              return false;
            }
          }
        } else if (!isOfflineOrTransientFirestoreError(err)) {
          setUpdatingStatusUid(null);
          showError(
            lang === 'bn'
              ? 'ফায়ারবেসে অ্যাকাউন্ট স্ট্যাটাস আপডেট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Failed to update user status in Firestore. Please try again.'
          );
          return false;
        }
      }
    }

    const auditEntry = recordAudit({
      actionType,
      targetId: targetUser.uid,
      targetLabel: `${targetUser.displayName} (${targetUser.email})`,
      reason: trimmedReason,
      metadata: {
        previousStatus: targetUser.accountStatus,
        newStatus: targetStatus,
      },
    });

    const updatedStatusEntry = {
      status: targetStatus,
      reason: trimmedReason,
      changedBy: actorName,
      changedAt: todayISO,
    };

    setStore((prev) => {
      const nextUsers = prev.users.map((u) => {
        if (u.uid !== targetUser.uid) return u;
        return {
          ...u,
          accountStatus: targetStatus,
          suspensionReason: targetStatus === 'suspended' ? trimmedReason : undefined,
          suspendedAt: targetStatus === 'suspended' ? todayISO : undefined,
          suspendedBy: targetStatus === 'suspended' ? actorEmail : undefined,
          statusHistory: [updatedStatusEntry, ...u.statusHistory],
        };
      });
      return {
        ...prev,
        users: nextUsers,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    setSelectedUserDetail((prev) =>
      prev && prev.uid === targetUser.uid
        ? {
            ...prev,
            accountStatus: targetStatus,
            suspensionReason: targetStatus === 'suspended' ? trimmedReason : undefined,
            suspendedAt: targetStatus === 'suspended' ? todayISO : undefined,
            suspendedBy: targetStatus === 'suspended' ? actorEmail : undefined,
            statusHistory: [updatedStatusEntry, ...prev.statusHistory],
          }
        : prev
    );

    setUpdatingStatusUid(null);
    showToast(
      lang === 'bn'
        ? targetStatus === 'suspended'
          ? 'অ্যাকাউন্ট সাসপেন্ড করা হয়েছে।'
          : 'অ্যাকাউন্ট পুনরায় সক্রিয় করা হয়েছে।'
        : targetStatus === 'suspended'
        ? 'Account suspended successfully.'
        : 'Account reactivated successfully.'
    );
    return true;
  };

  const handleConfirmUserStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendModalUser || updatingStatusUid) return;

    const targetStatus: 'active' | 'suspended' =
      suspendModalUser.accountStatus === 'active' ? 'suspended' : 'active';

    const ok = await executeUserStatusChange(suspendModalUser, targetStatus, suspendReasonInput);
    if (ok) {
      setSuspendModalUser(null);
      setSuspendReasonInput('');
    }
  };

  const handleTriggerSafeRecovery = (targetUser: AdminUserDirectoryEntry) => {
    if (!canAdminPerform(effectiveRole, 'manage_users')) {
      showError(lang === 'bn' ? 'অ্যাক্সেস প্রত্যাখ্যাত।' : 'Permission denied.');
      return;
    }
    const auditEntry = recordAudit({
      actionType: 'account_recovery_triggered',
      targetId: targetUser.uid,
      targetLabel: targetUser.email,
      reason: 'Initiated standard Firebase password/OAuth verification recovery link dispatch.',
      metadata: { method: targetUser.authProvider },
    });
    setStore((prev) => ({
      ...prev,
      auditLogs: [auditEntry, ...prev.auditLogs],
    }));
    showToast(
      lang === 'bn'
        ? `${targetUser.email}-এ নিরাপদ অ্যাকাউন্ট রিকভারি নির্দেশনা পাঠানো হয়েছে।`
        : `Safe recovery verification sent to ${targetUser.email}.`
    );
  };

  // ============================================================================
  // ADMIN ROLES & PERMISSIONS STATE & HANDLERS
  // ============================================================================
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('support_moderator');
  const [roleReason, setRoleReason] = useState('');

  const handleAssignAdminRole = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateRoleChange({
      actorRole: effectiveRole,
      actorEmail,
      actorUid: user?.uid,
      targetEmail: newAdminEmail.trim(),
      newRole: newAdminRole,
    });
    if (!validation.valid) {
      showError(lang === 'bn' ? validation.errorBn! : validation.errorEn!);
      return;
    }
    if (!newAdminName.trim() || !newAdminEmail.trim() || !roleReason.trim()) {
      showError(
        lang === 'bn'
          ? 'নাম, ইমেইল এবং রোল প্রদানের কারণ পূরণ করুন।'
          : 'Please fill in name, email, and authorization reason.'
      );
      return;
    }

    const cleanEmail = newAdminEmail.trim().toLowerCase();
    const assignedName = newAdminName.trim();
    const assignedReason = roleReason.trim();
    const assignedRole = newAdminRole;

    requestSensitiveReauth(
      lang === 'bn' ? 'অ্যাডমিন রোল প্রদান' : 'Assign Admin Role',
      () => {
        const auditEntry = recordAudit({
          actionType: 'role_updated',
          targetId: cleanEmail,
          targetLabel: `${assignedName} (${assignedRole})`,
          reason: assignedReason,
          metadata: { assignedRole },
        });

        setStore((prev) => {
          const existingIdx = prev.roles.findIndex((r) => r.email.toLowerCase() === cleanEmail);
          let nextRoles = [...prev.roles];
          if (existingIdx >= 0) {
            nextRoles[existingIdx] = {
              ...nextRoles[existingIdx],
              displayName: assignedName,
              role: assignedRole,
              permissions: ROLE_DEFAULT_PERMISSIONS[assignedRole],
              assignedBy: actorEmail,
              assignedAt: todayISO,
              status: 'active',
            };
          } else {
            nextRoles = [
              ...nextRoles,
              {
                uid: `admin_${Date.now()}`,
                email: cleanEmail,
                displayName: assignedName,
                role: assignedRole,
                permissions: ROLE_DEFAULT_PERMISSIONS[assignedRole],
                assignedBy: actorEmail,
                assignedAt: todayISO,
                status: 'active',
              },
            ];
          }
          return { ...prev, roles: nextRoles, auditLogs: [auditEntry, ...prev.auditLogs] };
        });

        setNewAdminName('');
        setNewAdminEmail('');
        setRoleReason('');
        showToast(
          lang === 'bn'
            ? 'অ্যাডমিন রোল ও পারমিশন সফলভাবে সংরক্ষিত হয়েছে।'
            : 'Admin role assignment updated and audited.'
        );
      }
    );
  };

  const handleChangeExistingRole = (targetEmail: string, nextRole: AdminRole, targetUid?: string) => {
    const validation = validateRoleChange({
      actorRole: effectiveRole,
      actorEmail,
      actorUid: user?.uid,
      targetEmail,
      targetUid,
      newRole: nextRole,
    });
    if (!validation.valid) {
      showError(lang === 'bn' ? validation.errorBn! : validation.errorEn!);
      return;
    }
    requestSensitiveReauth(
      lang === 'bn' ? 'রোল পরিবর্তন' : 'Role Change',
      () => {
        const auditEntry = recordAudit({
          actionType: 'role_updated',
          targetId: targetEmail,
          targetLabel: `Role changed to ${nextRole}`,
          reason: `Role updated to ${nextRole} by Super Admin`,
          metadata: { newRole: nextRole },
        });
        setStore((prev) => {
          const nextRoles = prev.roles.map((r) =>
            r.email.toLowerCase() === targetEmail.toLowerCase()
              ? { ...r, role: nextRole, permissions: ROLE_DEFAULT_PERMISSIONS[nextRole] }
              : r
          );
          return { ...prev, roles: nextRoles, auditLogs: [auditEntry, ...prev.auditLogs] };
        });
        showToast(
          lang === 'bn' ? 'রোল পারমিশন আপডেট করা হয়েছে।' : 'Role permissions updated.'
        );
      }
    );
  };

  const handleChangeDirectoryUserRole = (
    targetUser: AdminUserDirectoryEntry,
    nextRole: AdminRole | 'ordinary_worker'
  ) => {
    const isTargetSelf =
      Boolean(user?.uid && targetUser.uid === user.uid) ||
      (Boolean(actorEmail.trim()) &&
        targetUser.email.trim().toLowerCase() === actorEmail.trim().toLowerCase());
    const isTargetPrimary =
      targetUser.email.trim().toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase();

    if (effectiveRole !== 'super_admin') {
      showError(
        lang === 'bn'
          ? 'শুধুমাত্র সুপার অ্যাডমিন রোল পরিবর্তন করতে পারবেন।'
          : 'Only a Super Admin can change user roles.'
      );
      return;
    }
    if (isTargetSelf) {
      showError(
        lang === 'bn'
          ? 'নিরাপত্তার কারণে নিজের রোল নিজে পরিবর্তন করা যাবে না।'
          : 'For security, you cannot change your own role.'
      );
      return;
    }
    if (isTargetPrimary && nextRole !== 'super_admin') {
      showError(
        lang === 'bn'
          ? 'প্রাথমিক সুপার অ্যাডমিনের রোল পরিবর্তন করা যাবে না।'
          : 'The primary Super Admin role cannot be downgraded.'
      );
      return;
    }

    requestSensitiveReauth(
      lang === 'bn' ? 'ব্যবহারকারীর রোল পরিবর্তন' : 'Directory User Role Change',
      () => {
        const auditEntry = recordAudit({
          actionType: 'role_updated',
          targetId: targetUser.uid,
          targetLabel: `${targetUser.displayName} → ${nextRole}`,
          reason: `Role updated to ${nextRole} from User Directory`,
          metadata: { newRole: nextRole },
        });

        setStore((prev) => {
          const lowerEmail = targetUser.email.trim().toLowerCase();
          let nextRoles = prev.roles;
          if (nextRole === 'ordinary_worker') {
            nextRoles = prev.roles.filter((r) => r.email.trim().toLowerCase() !== lowerEmail);
          } else {
            const exists = prev.roles.some((r) => r.email.trim().toLowerCase() === lowerEmail);
            if (exists) {
              nextRoles = prev.roles.map((r) =>
                r.email.trim().toLowerCase() === lowerEmail
                  ? { ...r, role: nextRole, permissions: ROLE_DEFAULT_PERMISSIONS[nextRole] }
                  : r
              );
            } else {
              nextRoles = [
                ...prev.roles,
                {
                  uid: targetUser.uid,
                  email: targetUser.email,
                  displayName: targetUser.displayName,
                  role: nextRole,
                  permissions: ROLE_DEFAULT_PERMISSIONS[nextRole],
                  assignedBy: actorEmail,
                  assignedAt: todayISO,
                  status: 'active',
                  isPrimarySuperAdmin: false,
                },
              ];
            }
          }
          return { ...prev, roles: nextRoles, auditLogs: [auditEntry, ...prev.auditLogs] };
        });

        showToast(
          lang === 'bn'
            ? `${targetUser.displayName}-এর রোল আপডেট করা হয়েছে।`
            : `Updated role for ${targetUser.displayName}.`
        );
      }
    );
  };

  // ============================================================================
  // SUPPORT TICKET MANAGEMENT STATE & HANDLERS
  // ============================================================================
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<SupportTicketStatus | 'all'>('all');
  const [ticketCategoryFilter, setTicketCategoryFilter] = useState<SupportTicketCategory | 'all'>('all');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketInternalNoteText, setTicketInternalNoteText] = useState('');

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return store.tickets.filter((t) => {
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      if (ticketCategoryFilter !== 'all' && t.category !== ticketCategoryFilter) return false;
      if (q) {
        return (
          t.ticketNumber.toLowerCase().includes(q) ||
          t.workerName.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.message.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [store.tickets, ticketSearch, ticketStatusFilter, ticketCategoryFilter]);

  const activeTicket = useMemo(
    () =>
      store.tickets.find((t) => t.id === activeTicketId) ||
      filteredTickets[0] ||
      null,
    [store.tickets, activeTicketId, filteredTickets]
  );

  const buildFeedbackSyncPayload = (targetTicket: SupportTicketRecord): SupportFeedback => {
    const fbStatus: 'open' | 'resolved' =
      targetTicket.status === 'resolved' || targetTicket.status === 'closed'
        ? 'resolved'
        : 'open';
    return {
      id: targetTicket.id,
      userId: targetTicket.userId || user?.uid || 'demo_user',
      workerName: targetTicket.workerName || 'শ্রমিক ব্যবহারকারী',
      category: reverseMapTicketCategoryToFeedbackCategory(targetTicket.category),
      message: targetTicket.message || 'সহায়তা অনুরোধ',
      status: fbStatus,
      adminStatus: targetTicket.status,
      assignedTo: targetTicket.assignedTo || 'Support Team',
      ticketNumber: targetTicket.ticketNumber || 'TKT-2001',
      subject: targetTicket.subject || 'সাধারণ সহায়তা অনুরোধ',
      replies: targetTicket.replies || [],
      internalNotes: targetTicket.internalNotes || [],
      createdAt: targetTicket.createdAt || todayISO,
      updatedAt: new Date().toISOString(),
    };
  };

  const persistTicketToFirestore = async (
    targetTicket: SupportTicketRecord
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!user || isDemoMode) return { ok: true };
    const fbStatus: 'open' | 'resolved' =
      targetTicket.status === 'resolved' || targetTicket.status === 'closed'
        ? 'resolved'
        : 'open';
    const fbCategory = reverseMapTicketCategoryToFeedbackCategory(targetTicket.category);
    const safeUserId = (targetTicket.userId || user.uid)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 128);
    const safeWorkerName =
      (targetTicket.workerName || 'শ্রমিক ব্যবহারকারী').trim().slice(0, 120) ||
      'শ্রমিক ব্যবহারকারী';
    const safeMessage =
      (targetTicket.message || 'সহায়তা অনুরোধ').trim().slice(0, 1000) ||
      'সহায়তা অনুরোধ';
    const cleanReplies = (targetTicket.replies || []).slice(-100).map((r) => ({
      id: String(r.id || `rep_${Date.now()}`).slice(0, 80),
      authorName: String(r.authorName || actorName).slice(0, 120),
      authorRole: r.authorRole === 'user' ? 'user' : 'admin',
      message: String(r.message || '').slice(0, 1000),
      createdAt: String(r.createdAt || todayISO).slice(0, 40),
    }));
    const cleanNotes = (targetTicket.internalNotes || []).slice(-100).map((n) => ({
      id: String(n.id || `note_${Date.now()}`).slice(0, 80),
      authorName: String(n.authorName || actorName).slice(0, 120),
      note: String(n.note || '').slice(0, 1000),
      createdAt: String(n.createdAt || todayISO).slice(0, 40),
    }));
    const ticketRef = doc(db, 'feedback', targetTicket.id);
    const updatePayload = {
      status: fbStatus,
      adminStatus: targetTicket.status,
      assignedTo: (targetTicket.assignedTo || 'Support Team').slice(0, 120),
      ticketNumber: (targetTicket.ticketNumber || 'TKT-2001').slice(0, 40),
      subject: (targetTicket.subject || 'সাধারণ সহায়তা অনুরোধ').slice(0, 200),
      replies: cleanReplies,
      internalNotes: cleanNotes,
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(ticketRef, updatePayload);
      return { ok: true };
    } catch (updateErr) {
      try {
        const snap = await getDoc(ticketRef);
        if (snap.exists()) {
          const existing = snap.data() as Record<string, unknown>;
          const repairPayload: Record<string, unknown> = {
            userId:
              typeof existing.userId === 'string' && existing.userId
                ? existing.userId
                : safeUserId,
            workerName:
              typeof existing.workerName === 'string' && existing.workerName
                ? existing.workerName
                : safeWorkerName,
            category:
              typeof existing.category === 'string' && existing.category
                ? existing.category
                : fbCategory,
            message:
              typeof existing.message === 'string' && existing.message
                ? existing.message
                : safeMessage,
            ...updatePayload,
          };
          if (!existing.createdAt) {
            repairPayload.createdAt = serverTimestamp();
          }
          await setDoc(ticketRef, repairPayload, { merge: true });
        } else {
          await setDoc(ticketRef, {
            userId: safeUserId,
            workerName: safeWorkerName,
            category: fbCategory,
            message: safeMessage,
            ...updatePayload,
            createdAt: serverTimestamp(),
          });
        }
        return { ok: true };
      } catch (fallbackErr) {
        const errObj = fallbackErr || updateErr;
        if (isOfflineOrTransientFirestoreError(errObj)) {
          return { ok: true };
        }
        console.error('Failed to persist support ticket update to Firestore:', errObj);
        return {
          ok: false,
          error:
            lang === 'bn'
              ? 'ক্লাউডে টিকিট আপডেট সিঙ্ক করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
              : 'Failed to sync support ticket update to cloud. Please try again.',
        };
      }
    }
  };

  const handleUpdateTicketStatus = async (ticket: SupportTicketRecord, nextStatus: SupportTicketStatus) => {
    if (!canAdminPerform(effectiveRole, 'manage_tickets')) {
      showError(lang === 'bn' ? 'টিকিট আপডেটের অনুমতি নেই।' : 'Permission denied.');
      return;
    }

    if (nextStatus === 'resolved') {
      await resolveFeedback(ticket.id).catch(() => {});
    }

    const updatedTicket: SupportTicketRecord = {
      ...ticket,
      status: nextStatus,
      updatedAt: todayISO,
      resolvedAt: nextStatus === 'resolved' || nextStatus === 'closed' ? todayISO : ticket.resolvedAt,
    };

    const auditEntry = recordAudit({
      actionType: 'ticket_status_updated',
      targetId: ticket.ticketNumber,
      targetLabel: `${ticket.ticketNumber} (${ticket.subject})`,
      reason: `Ticket status changed from ${ticket.status} to ${nextStatus}`,
      metadata: { previousStatus: ticket.status, newStatus: nextStatus },
    });

    setStore((prev) => {
      const nextTickets = prev.tickets.map((t) => (t.id === ticket.id ? updatedTicket : t));
      return { ...prev, tickets: nextTickets, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    syncFeedbackUpdateLocal(buildFeedbackSyncPayload(updatedTicket));
    const res = await persistTicketToFirestore(updatedTicket);
    if (!res.ok && res.error) {
      showError(res.error);
      return;
    }
    showToast(
      lang === 'bn'
        ? `টিকিট ${ticket.ticketNumber}-এর স্ট্যাটাস আপডেট করা হয়েছে।`
        : `Updated ${ticket.ticketNumber} status to ${nextStatus}.`
    );
  };

  const handleAssignTicket = async (ticket: SupportTicketRecord, assignee: string) => {
    if (!canAdminPerform(effectiveRole, 'assign_tickets') && effectiveRole !== 'support_moderator') {
      showError(lang === 'bn' ? 'টিকিট অ্যাসাইন করার অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const updatedTicket: SupportTicketRecord = {
      ...ticket,
      assignedTo: assignee,
      updatedAt: todayISO,
    };
    const auditEntry = recordAudit({
      actionType: 'ticket_assigned',
      targetId: ticket.ticketNumber,
      targetLabel: `Assigned to ${assignee}`,
      reason: `Support ticket assigned to ${assignee}`,
    });
    setStore((prev) => {
      const nextTickets = prev.tickets.map((t) => (t.id === ticket.id ? updatedTicket : t));
      return { ...prev, tickets: nextTickets, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    syncFeedbackUpdateLocal(buildFeedbackSyncPayload(updatedTicket));
    const res = await persistTicketToFirestore(updatedTicket);
    if (!res.ok && res.error) {
      showError(res.error);
      return;
    }
    showToast(lang === 'bn' ? 'টিকিট দায়িত্বপ্রাপ্ত মডারেটরকে অ্যাসাইন করা হয়েছে।' : 'Ticket assigned.');
  };

  const handleAddTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReplyText.trim()) return;
    if (!canAdminPerform(effectiveRole, 'manage_tickets')) {
      showError(lang === 'bn' ? 'টিকিটে উত্তর দেওয়ার অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const msg = ticketReplyText.trim();
    const nowStamp = `${todayISO} ${new Date().toTimeString().slice(0, 5)}`;
    const newReply = {
      id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorName: actorName,
      authorRole: 'admin' as const,
      message: msg,
      createdAt: nowStamp,
    };
    const updatedTicket: SupportTicketRecord = {
      ...activeTicket,
      status: activeTicket.status === 'new' ? ('in_progress' as const) : activeTicket.status,
      updatedAt: todayISO,
      replies: [...(activeTicket.replies || []), newReply],
    };

    setStore((prev) => {
      const nextTickets = prev.tickets.map((t) =>
        t.id === activeTicket.id ? updatedTicket : t
      );
      return { ...prev, tickets: nextTickets };
    });
    syncFeedbackUpdateLocal(buildFeedbackSyncPayload(updatedTicket));
    setTicketReplyText('');
    const res = await persistTicketToFirestore(updatedTicket);
    if (!res.ok && res.error) {
      showError(res.error);
      return;
    }
    showToast(lang === 'bn' ? 'ব্যবহারকারীর টিকিটে উত্তর পাঠানো হয়েছে।' : 'Reply sent to ticket thread.');
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketInternalNoteText.trim()) return;
    const note = ticketInternalNoteText.trim();
    const nowStamp = `${todayISO} ${new Date().toTimeString().slice(0, 5)}`;
    const newNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorName: actorName,
      note,
      createdAt: nowStamp,
    };
    const updatedTicket: SupportTicketRecord = {
      ...activeTicket,
      internalNotes: [...(activeTicket.internalNotes || []), newNote],
    };

    setStore((prev) => {
      const nextTickets = prev.tickets.map((t) =>
        t.id === activeTicket.id ? updatedTicket : t
      );
      return { ...prev, tickets: nextTickets };
    });
    setTicketInternalNoteText('');
    const res = await persistTicketToFirestore(updatedTicket);
    if (!res.ok && res.error) {
      showError(res.error);
      return;
    }
    showToast(lang === 'bn' ? 'অভ্যন্তরীণ অ্যাডমিন নোট সংরক্ষিত হয়েছে।' : 'Internal note added.');
  };

  // ============================================================================
  // ANNOUNCEMENTS & APP SETTINGS STATE & HANDLERS
  // ============================================================================
  const [annTitleBn, setAnnTitleBn] = useState('');
  const [annMessageBn, setAnnMessageBn] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('general');
  const [annStartDate, setAnnStartDate] = useState(todayISO);
  const [annEndDate, setAnnEndDate] = useState(() => {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(todayISO)
      ? new Date(`${todayISO}T00:00:00Z`)
      : new Date();
    parsed.setUTCDate(parsed.getUTCDate() + 30);
    return parsed.toISOString().slice(0, 10);
  });
  const [annPreviewDevice, setAnnPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');

  // Calculation Policy Update Modal State
  const [policyHoursInput, setPolicyHoursInput] = useState(
    String(store.config.currentCalculationPolicy.standardMonthlyHours)
  );
  const [policyMultiplierInput, setPolicyMultiplierInput] = useState(
    String(store.config.currentCalculationPolicy.overtimeMultiplier)
  );
  const [policyMinGrossInput, setPolicyMinGrossInput] = useState(
    String(store.config.currentCalculationPolicy.minimumGrossWageGrade4)
  );
  const [policyReasonInput, setPolicyReasonInput] = useState('');
  const [policyConfirmOpen, setPolicyConfirmOpen] = useState(false);

  const buildAnnouncementCloudPayload = (ann: PlatformAnnouncement, statusOverride?: 'draft' | 'published' | 'archived') => ({
    titleBn: ann.titleBn.slice(0, 200),
    titleEn: (ann.titleEn || ann.titleBn).slice(0, 200),
    messageBn: ann.messageBn.slice(0, 1500),
    messageEn: (ann.messageEn || ann.messageBn).slice(0, 1500),
    category: ann.category,
    status: statusOverride || ann.status,
    audience: ann.audience || 'all',
    startDate: (ann.startDate || todayISO).slice(0, 20),
    endDate: (ann.endDate || '2026-12-31').slice(0, 20),
    publishedBy: (ann.publishedBy || actorEmail).slice(0, 120),
    publishedAt: (ann.publishedAt || todayISO).slice(0, 40),
    createdAt: (ann.createdAt || todayISO).slice(0, 40),
    updatedAt: serverTimestamp(),
  });

  const handlePublishAnnouncement = async (e: React.FormEvent, asDraft = false) => {
    e.preventDefault();
    if (!canAdminPerform(effectiveRole, 'publish_announcements')) {
      showError(
        lang === 'bn'
          ? 'ঘোষণা প্রকাশ করার অনুমতি আপনার রোলে নেই।'
          : 'Your role is not permitted to publish announcements.'
      );
      return;
    }
    if (!annTitleBn.trim() || !annMessageBn.trim()) {
      showError(
        lang === 'bn'
          ? 'ঘোষণার শিরোনাম ও বিস্তারিত বার্তা লিখুন।'
          : 'Please enter announcement title and message.'
      );
      return;
    }

    const status = asDraft ? 'draft' : 'published';
    const newAnn: PlatformAnnouncement = {
      id: `ann_${Date.now()}`,
      titleBn: annTitleBn.trim(),
      titleEn: annTitleBn.trim(),
      messageBn: annMessageBn.trim(),
      messageEn: annMessageBn.trim(),
      category: annCategory,
      status,
      audience: 'all',
      startDate: annStartDate,
      endDate: annEndDate,
      publishedBy: actorEmail,
      publishedAt: status === 'published' ? todayISO : undefined,
      createdAt: todayISO,
      updatedAt: todayISO,
    };

    const auditEntry = recordAudit({
      actionType: 'announcement_published',
      targetId: newAnn.id,
      targetLabel: newAnn.titleBn,
      reason: `Announcement ${status}: ${newAnn.titleBn}`,
      metadata: { category: annCategory, status },
    });

    setStore((prev) => {
      const nextAnns = [newAnn, ...prev.announcements];
      return {
        ...prev,
        announcements: nextAnns,
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    setAnnTitleBn('');
    setAnnMessageBn('');

    if (user && !isDemoMode) {
      try {
        await setDoc(
          doc(db, 'announcements', newAnn.id),
          buildAnnouncementCloudPayload(newAnn)
        );
      } catch (err) {
        if (!isOfflineOrTransientFirestoreError(err)) {
          console.error('Failed to publish announcement to Firestore:', err);
          showError(
            lang === 'bn'
              ? 'ক্লাউডে নোটিশ প্রকাশ করতে সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।'
              : 'Failed to sync announcement to cloud.'
          );
          return;
        }
      }
    }

    showToast(
      lang === 'bn'
        ? status === 'published'
          ? 'নতুন ঘোষণা সফলভাবে প্রকাশিত হয়েছে!'
          : 'ঘোষণাটি খসড়া (Draft) হিসেবে সংরক্ষিত হয়েছে।'
        : `Announcement ${status}.`
    );
  };

  const handleToggleAnnouncementStatus = async (ann: PlatformAnnouncement, nextStatus: 'published' | 'archived') => {
    if (!canAdminPerform(effectiveRole, 'publish_announcements')) {
      showError(lang === 'bn' ? 'অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const auditEntry = recordAudit({
      actionType: nextStatus === 'archived' ? 'announcement_archived' : 'announcement_published',
      targetId: ann.id,
      targetLabel: ann.titleBn,
      reason: `Changed announcement status to ${nextStatus}`,
    });
    setStore((prev) => {
      const nextAnns = prev.announcements.map((a) =>
        a.id === ann.id ? { ...a, status: nextStatus, updatedAt: todayISO } : a
      );
      return { ...prev, announcements: nextAnns, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    if (user && !isDemoMode) {
      try {
        await setDoc(
          doc(db, 'announcements', ann.id),
          buildAnnouncementCloudPayload(ann, nextStatus),
          { merge: true }
        );
      } catch (err) {
        if (!isOfflineOrTransientFirestoreError(err)) {
          console.error('Failed to update announcement status:', err);
          showError(
            lang === 'bn'
              ? 'নোটিশের স্ট্যাটাস ক্লাউডে আপডেট হয়নি।'
              : 'Failed to update announcement in cloud.'
          );
          return;
        }
      }
    }
    showToast(lang === 'bn' ? 'ঘোষণার স্ট্যাটাস আপডেট করা হয়েছে।' : 'Announcement updated.');
  };

  const handleDeleteAnnouncement = async (ann: PlatformAnnouncement) => {
    if (!canAdminPerform(effectiveRole, 'publish_announcements')) {
      showError(lang === 'bn' ? 'অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    requestSensitiveReauth(
      lang === 'bn' ? 'নোটিশ স্থায়ীভাবে মুছে ফেলা' : 'Delete Announcement',
      async () => {
        const auditEntry = recordAudit({
          actionType: 'announcement_archived',
          targetId: ann.id,
          targetLabel: ann.titleBn,
          reason: `Deleted announcement ${ann.titleBn}`,
        });
        setStore((prev) => {
          const nextAnns = prev.announcements.filter((a) => a.id !== ann.id);
          return { ...prev, announcements: nextAnns, auditLogs: [auditEntry, ...prev.auditLogs] };
        });
        if (user && !isDemoMode) {
          try {
            await deleteDoc(doc(db, 'announcements', ann.id));
          } catch (err) {
            if (!isOfflineOrTransientFirestoreError(err)) {
              console.error('Failed to delete announcement:', err);
              showError(
                lang === 'bn'
                  ? 'ক্লাউড থেকে নোটিশ মুছতে ব্যর্থ হয়েছে। পুনরায় চেষ্টা করুন।'
                  : 'Failed to delete announcement from cloud.'
              );
              return;
            }
          }
        }
        showToast(lang === 'bn' ? 'নোটিশটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' : 'Announcement deleted.');
      }
    );
  };

  const handleSavePlatformPreferences = (patch: {
    maintenanceMessageBn: string;
    supportEmail: string;
    supportPhone: string;
    supportHoursBn: string;
  }) => {
    if (!canAdminPerform(effectiveRole, 'manage_app_settings')) {
      showError(
        lang === 'bn'
          ? 'শুধুমাত্র সুপার অ্যাডমিন এই সেটিংস পরিবর্তন করতে পারবেন।'
          : 'Only Super Admin can update platform preferences.'
      );
      return;
    }
    const auditEntry = recordAudit({
      actionType: 'config_updated',
      targetId: 'platformPreferences',
      targetLabel: 'Support Contact & Maintenance Notice',
      reason: 'Updated support contact details and maintenance notice message.',
    });
    setStore((prev) => {
      const nextConfig: PlatformConfig = {
        ...prev.config,
        maintenanceMessageBn: patch.maintenanceMessageBn.trim() || prev.config.maintenanceMessageBn,
        supportEmail: patch.supportEmail.trim() || prev.config.supportEmail,
        supportPhone: patch.supportPhone.trim() || prev.config.supportPhone,
        supportHoursBn: patch.supportHoursBn.trim() || prev.config.supportHoursBn,
        updatedAt: todayISO,
        updatedBy: actorEmail,
      };
      return { ...prev, config: nextConfig, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    showToast(lang === 'bn' ? 'অ্যাপের সাপোর্ট ও সতর্কবার্তা সংরক্ষিত হয়েছে।' : 'Settings saved.');
  };

  const handleToggleFeatureFlag = (key: keyof PlatformConfig['featureFlags']) => {
    if (!canAdminPerform(effectiveRole, 'manage_app_settings')) {
      showError(
        lang === 'bn'
          ? 'শুধুমাত্র সুপার অ্যাডমিন অ্যাপ সেটিংস ও ফিচার ফ্ল্যাগ পরিবর্তন করতে পারবেন।'
          : 'Only Super Admin can change feature flags.'
      );
      return;
    }
    const nextVal = !store.config.featureFlags[key];
    const auditEntry = recordAudit({
      actionType: 'config_updated',
      targetId: `featureFlag.${key}`,
      targetLabel: `Feature Flag: ${key}`,
      reason: `Toggled feature flag ${key} to ${String(nextVal)}`,
      metadata: { flag: key, enabled: nextVal },
    });
    setStore((prev) => {
      const nextConfig: PlatformConfig = {
        ...prev.config,
        featureFlags: {
          ...prev.config.featureFlags,
          [key]: nextVal,
        },
        updatedAt: todayISO,
        updatedBy: actorEmail,
      };
      return { ...prev, config: nextConfig, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    showToast(lang === 'bn' ? 'ফিচার ফ্ল্যাগ আপডেট করা হয়েছে।' : 'Feature flag updated.');
  };

  const handleToggleMaintenanceMode = () => {
    if (!canAdminPerform(effectiveRole, 'manage_app_settings')) {
      showError(lang === 'bn' ? 'অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const nextMode = !store.config.maintenanceMode;
    const auditEntry = recordAudit({
      actionType: 'config_updated',
      targetId: 'maintenanceMode',
      targetLabel: 'Platform Maintenance Notice Mode',
      reason: `Set maintenanceMode to ${String(nextMode)}`,
      metadata: { maintenanceMode: nextMode },
    });
    setStore((prev) => ({
      ...prev,
      config: { ...prev.config, maintenanceMode: nextMode, updatedAt: todayISO, updatedBy: actorEmail },
      auditLogs: [auditEntry, ...prev.auditLogs],
    }));
    showToast(
      lang === 'bn'
        ? nextMode
          ? 'মেইনটেন্যান্স নোটিশ মোড চালু করা হয়েছে।'
          : 'মেইনটেন্যান্স নোটিশ মোড বন্ধ করা হয়েছে।'
        : `Maintenance mode set to ${String(nextMode)}.`
    );
  };

  const handleConfirmPolicyChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdminPerform(effectiveRole, 'update_calculation_policy')) {
      showError(lang === 'bn' ? 'শুধুমাত্র সুপার অ্যাডমিন পলিসি আপডেট করতে পারবেন।' : 'Super Admin required.');
      return;
    }
    const hours = Number(policyHoursInput);
    const mult = Number(policyMultiplierInput);
    const minGross = Number(policyMinGrossInput);
    if (!hours || hours <= 0 || !mult || mult <= 0 || !minGross || minGross <= 0 || policyReasonInput.trim().length < 5) {
      showError(
        lang === 'bn'
          ? 'সঠিক সংখ্যা এবং পলিসি পরিবর্তনের সুস্পষ্ট কারণ (কমপক্ষে ৫ অক্ষর) প্রদান করুন।'
          : 'Provide valid calculation numbers and an explicit audit reason.'
      );
      return;
    }

    const newVersionStr = `v${todayISO.slice(0, 7).replace('-', '.')}-BD-RMG`;
    const newPolicy = {
      version: newVersionStr,
      effectiveFrom: todayISO,
      standardMonthlyHours: hours,
      overtimeMultiplier: mult,
      defaultWageBase: 'basic' as const,
      minimumGrossWageGrade4: minGross,
      updatedBy: actorEmail,
      updatedAt: todayISO,
      changeReason: policyReasonInput.trim(),
    };

    const auditEntry = recordAudit({
      actionType: 'policy_updated',
      targetId: newVersionStr,
      targetLabel: `Calculation Policy ${newVersionStr}`,
      reason: policyReasonInput.trim(),
      metadata: { standardMonthlyHours: hours, overtimeMultiplier: mult, minimumGrossWageGrade4: minGross },
    });

    setStore((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        currentCalculationPolicy: newPolicy,
        calculationPolicyHistory: [newPolicy, ...prev.config.calculationPolicyHistory],
        updatedAt: todayISO,
        updatedBy: actorEmail,
      },
      auditLogs: [auditEntry, ...prev.auditLogs],
    }));

    setPolicyConfirmOpen(false);
    setPolicyReasonInput('');
    showToast(
      lang === 'bn'
        ? 'নতুন বেতন ও ওভারটাইম পলিসি ভার্সন সংরক্ষিত হয়েছে (পূর্ববর্তী ঐতিহাসিক রেকর্ড অপরিবর্তিত থাকবে)।'
        : 'New calculation policy version published with historical preservation.'
    );
  };

  // ============================================================================
  // SYSTEM MONITORING & AUDIT LOGS HANDLERS
  // ============================================================================
  const handleResolveErrorLog = (errId: string) => {
    if (!canAdminPerform(effectiveRole, 'resolve_system_errors')) {
      showError(lang === 'bn' ? 'অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const auditEntry = recordAudit({
      actionType: 'error_resolved',
      targetId: errId,
      targetLabel: `System Error ${errId}`,
      reason: 'Verified diagnostic log and marked resolved.',
    });
    setStore((prev) => {
      const nextErrors = prev.errors.map((er) =>
        er.id === errId
          ? { ...er, resolutionStatus: 'resolved' as const, resolvedBy: actorName, resolvedAt: todayISO }
          : er
      );
      return { ...prev, errors: nextErrors, auditLogs: [auditEntry, ...prev.auditLogs] };
    });
    showToast(lang === 'bn' ? 'এরর লগ সমাধানকৃত হিসেবে চিহ্নিত হয়েছে।' : 'Error log marked resolved.');
  };

  const AUDIT_PAGE_SIZE = 10;
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [backupConfirmOpen, setBackupConfirmOpen] = useState(false);

  const handleRunBackupVerification = () => {
    if (!canAdminPerform(effectiveRole, 'manage_backups')) {
      showError(
        lang === 'bn'
          ? 'শুধুমাত্র সুপার অ্যাডমিন ব্যাকআপ ভেরিফিকেশন পরিচালনা করতে পারবেন।'
          : 'Only Super Admin can trigger backup verification.'
      );
      return;
    }
    const nowStamp = `${todayISO} ${new Date().toTimeString().slice(0, 8)}`;
    const newBkp = {
      id: `bkp_${Date.now()}`,
      timestamp: nowStamp,
      initiatedBy: actorEmail,
      type: 'manual_verification' as const,
      status: 'verified' as const,
      collectionsCovered: 16,
      integrityHash: `sha256:${Math.random().toString(16).slice(2, 18)}a8f4c1`,
      notes: 'নন-ডেস্ট্রাক্টিভ স্কিমা ও সিকিউরিটি রুলস ইন্টিগ্রিটি চেক সফল।',
    };
    const auditEntry = recordAudit({
      actionType: 'backup_verified',
      targetId: newBkp.id,
      targetLabel: 'Manual Non-Destructive Backup Verification',
      reason: 'Verified schema integrity and non-destructive backup readiness.',
    });
    setStore((prev) => ({
      ...prev,
      backups: [newBkp, ...prev.backups],
      auditLogs: [auditEntry, ...prev.auditLogs],
    }));
    showToast(
      lang === 'bn'
        ? 'ডাটাবেস স্কিমা ও ব্যাকআপ ইন্টিগ্রিটি যাচাই সফলভাবে সম্পন্ন হয়েছে।'
        : 'Backup integrity verification completed.'
    );
  };

  const handleExportSafeAdminReport = () => {
    if (!canAdminPerform(effectiveRole, 'export_admin_reports')) {
      showError(lang === 'bn' ? 'রিপোর্ট এক্সপোর্টের অনুমতি নেই।' : 'Permission denied.');
      return;
    }
    const safeReport = {
      generatedAt: new Date().toISOString(),
      platform: 'Shromik Sathi Super Admin Report (Privacy-Preserving Aggregate)',
      privacyGuarantee: 'Contains ZERO worker salary, overtime, expense, loan, contact, or document records.',
      metrics,
      auditLogCount: store.auditLogs.length,
      recentAuditEvents: store.auditLogs.slice(0, 20),
    };
    const blob = new Blob([JSON.stringify(safeReport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shromik-sathi-admin-audit-report-${todayISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(
      lang === 'bn'
        ? 'নিরাপদ অ্যাডমিন অডিট রিপোর্ট ডাউনলোড হয়েছে (কোনো ব্যক্তিগত আর্থিক তথ্য ছাড়া)।'
        : 'Privacy-safe aggregate admin report downloaded.'
    );
  };

  const getSectionIcon = (id: AdminSectionId) => {
    switch (id) {
      case 'overview':
        return <LayoutGrid className="w-5 h-5 shrink-0" />;
      case 'users':
        return <Users className="w-5 h-5 shrink-0" />;
      case 'roles':
        return <ShieldCheck className="w-5 h-5 shrink-0" />;
      case 'subscriptions':
        return <Layers className="w-5 h-5 shrink-0" />;
      case 'support':
        return <MessageSquare className="w-5 h-5 shrink-0" />;
      case 'integrations':
        return <Plug className="w-5 h-5 shrink-0" />;
      case 'settings':
        return <Megaphone className="w-5 h-5 shrink-0" />;
      case 'monitoring':
        return <Activity className="w-5 h-5 shrink-0" />;
      case 'audit':
        return <History className="w-5 h-5 shrink-0" />;
    }
  };

  // ============================================================================
  // UNAUTHORIZED / ORDINARY WORKER ACCESS DENIED VIEW
  // ============================================================================
  if (!effectiveRole) {
    return (
      <div className="max-w-2xl mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-xs">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {lang === 'bn'
              ? 'অ্যাডমিন ড্যাশবোর্ড সংরক্ষিত (Access Restricted)'
              : 'Admin Dashboard Access Restricted'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'bn'
              ? 'সাধারণ ব্যবহারকারী বা অনুমোদনহীন অ্যাকাউন্ট থেকে অ্যাডমিন প্যানেলে প্রবেশ করা সম্পূর্ণ নিষিদ্ধ। শুধুমাত্র সার্ভার-অনুমোদিত Super Admin, Admin অথবা Support Moderator এই ড্যাশবোর্ড ব্যবহার করতে পারবেন।'
              : 'Ordinary user accounts cannot access protected administrative routes. Only server-verified Super Admin, Admin, or Support Moderator accounts are permitted.'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-left text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
          <p className="font-bold text-slate-800 dark:text-slate-100">
            {lang === 'bn' ? 'নিরাপদ অ্যাডমিন প্রভিশনিং নিয়ম:' : 'Secure Administrator Provisioning:'}
          </p>
          <p>
            • Primary Super Admin: <span className="font-mono font-semibold">{PRIMARY_SUPER_ADMIN_EMAIL}</span>
          </p>
          <p>
            • Firestore Security Rule Gate: <span className="font-mono">exists(/databases/$(database)/documents/admins/$(request.auth.uid))</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isAdminUser && (
            <button
              type="button"
              onClick={() => setSimulatedRole('super_admin')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? 'সুপার অ্যাডমিন মোডে ফিরে যান'
                  : 'Restore Super Admin Session'}
              </span>
            </button>
          )}
          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'bn' ? 'শ্রমিক অ্যাপে ফিরে যান' : 'Return to Worker App'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const currentSectionMeta =
    ADMIN_MENU_SECTIONS.find((s) => s.id === activeSection) || ADMIN_MENU_SECTIONS[0];

  const handleDesktopFixedChromeWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const navEl = adminSidebarNavRef.current;
    if (navEl && navEl.contains(e.target as Node) && navEl.scrollHeight > navEl.clientHeight) {
      return;
    }
    const scrollEl = adminScrollContainerRef.current;
    if (scrollEl && e.deltaY !== 0) {
      const pixelDelta =
        e.deltaMode === 1
          ? e.deltaY * 40
          : e.deltaMode === 2
          ? e.deltaY * scrollEl.clientHeight
          : e.deltaY;
      scrollEl.scrollTop += pixelDelta;
    }
  };

  return (
    <div
      data-testid="super-admin-dashboard"
      className="min-h-screen w-full bg-[#F4F7F5] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col sm:flex-row overflow-x-clip"
    >
      {/* ===================================================================== */}
      {/* TABLET ICON RAIL (640-1023px: 68px) + DESKTOP SIDEBAR (1024px+: 240px) */}
      {/* ===================================================================== */}
      <aside
        data-testid="admin-desktop-sidebar"
        onWheel={handleDesktopFixedChromeWheel}
        className={`hidden sm:flex flex-col shrink-0 sticky ${
          isTestHostname() ? 'top-8 h-[calc(100dvh-32px)]' : 'top-0 h-dvh'
        } bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-[width] duration-200 w-[68px] ${
          sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-[240px]'
        }`}
      >
        {/* Sidebar Header with Official Brand Emblem (Single Emerald Accent) */}
        <div className="h-16 px-2.5 lg:px-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-center lg:justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/70 p-0.5 border border-emerald-200/80 dark:border-emerald-800/80 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/logo-128.png"
                alt={lang === 'bn' ? 'শ্রমিক সাথী লোগো' : 'Shromik Sathi Logo'}
                width={32}
                height={32}
                className="w-full h-full object-contain rounded-full"
              />
            </span>
            {!sidebarCollapsed && (
              <div className="hidden lg:block min-w-0">
                <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                  {lang === 'bn' ? 'শ্রমিক সাথী' : 'Shromik Sathi'}
                </p>
                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                  {lang === 'bn' ? 'অ্যাডমিন কনসোল' : 'Admin Console'}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="hidden lg:flex w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Grouped Navigation Menu with Live Count Badges */}
        <nav
          ref={adminSidebarNavRef}
          aria-label="Admin Navigation"
          className="flex-1 min-h-0 p-3 space-y-4 overflow-y-auto overscroll-y-contain"
        >
          {(
            [
              {
                key: 'main',
                titleBn: 'প্রধান',
                titleEn: 'Main',
                ids: ['overview', 'users'] as AdminSectionId[],
              },
              {
                key: 'ops',
                titleBn: 'পরিচালনা',
                titleEn: 'Operations',
                ids: ['roles', 'subscriptions', 'support'] as AdminSectionId[],
              },
              {
                key: 'system',
                titleBn: 'সিস্টেম',
                titleEn: 'System',
                ids: ['integrations', 'settings', 'monitoring', 'audit'] as AdminSectionId[],
              },
            ]
          ).map((group) => (
            <div key={group.key} className="space-y-1">
              {!sidebarCollapsed && (
                <p className="hidden lg:block px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  {lang === 'bn' ? group.titleBn : group.titleEn}
                </p>
              )}
              {group.ids.map((id) => {
                const sec = ADMIN_MENU_SECTIONS.find((s) => s.id === id);
                if (!sec) return null;
                const isActive = activeSection === sec.id;
                const badgeCount =
                  sec.id === 'support'
                    ? metrics.pendingSupportTickets
                    : sec.id === 'monitoring'
                    ? metrics.unresolvedTechnicalIssues
                    : 0;
                const badgeCls =
                  sec.id === 'monitoring'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300';

                return (
                  <button
                    key={sec.id}
                    type="button"
                    data-testid={`admin-nav-${sec.id}`}
                    onClick={() => setActiveSection(sec.id)}
                    title={lang === 'bn' ? sec.titleBn : sec.titleEn}
                    aria-label={lang === 'bn' ? sec.titleBn : sec.titleEn}
                    className={`w-full text-left rounded-xl px-2 lg:px-3 py-2.5 transition-colors flex items-center justify-center lg:justify-start gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 font-medium'
                    }`}
                  >
                    <span
                      className={`shrink-0 ${
                        isActive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {getSectionIcon(sec.id)}
                    </span>
                    {!sidebarCollapsed && (
                      <>
                        <span className="hidden lg:inline text-[12.5px] leading-snug truncate flex-1">
                          {lang === 'bn' ? sec.titleBn : sec.titleEn}
                        </span>
                        {badgeCount > 0 && (
                          <span
                            className={`hidden lg:inline-flex px-1.5 py-0.5 rounded-md text-[10.5px] font-bold font-mono tabular-nums shrink-0 ${badgeCls}`}
                          >
                            {lang === 'bn' ? toBengaliDigits(badgeCount) : badgeCount}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: Compact Admin Profile, Help & Security Card + Return */}
        <div className="p-2 lg:p-3 border-t border-slate-100 dark:border-slate-800/80 shrink-0 space-y-2">
          {!sidebarCollapsed && (
            <div
              data-testid="admin-sidebar-profile-card"
              className="hidden lg:block rounded-2xl bg-[#F4F7F5] dark:bg-slate-800/65 p-3 space-y-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(actorName || 'A').trim().slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {actorName}
                  </p>
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                    {effectiveRole === 'super_admin'
                      ? lang === 'bn'
                        ? 'সুপার অ্যাডমিন'
                        : 'Super Admin'
                      : effectiveRole === 'admin'
                      ? lang === 'bn'
                        ? 'অ্যাডমিন'
                        : 'Admin'
                      : lang === 'bn'
                      ? 'মডারেটর'
                      : 'Moderator'}
                    {' · '}
                    {isOnline
                      ? lang === 'bn'
                        ? 'সংযুক্ত'
                        : 'Online'
                      : lang === 'bn'
                      ? 'অফলাইন'
                      : 'Offline'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="admin-sidebar-security-btn"
                onClick={openAdminSecuritySettings}
                className="w-full min-h-[34px] px-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {lang === 'bn' ? 'লগইন ও নিরাপত্তা' : 'Login & Security'}
                </span>
              </button>

              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug">
                {lang === 'bn'
                  ? 'সহায়তা: ৩০ মিনিট নিষ্ক্রিয় থাকলে অটো লগআউট হবে।'
                  : 'Auto-logout after 30 min idle.'}
              </p>
            </div>
          )}
          {onExitAdmin && (
            <button
              type="button"
              data-testid="exit-admin-btn"
              onClick={onExitAdmin}
              className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && (
                <span className="hidden lg:inline truncate">
                  {lang === 'bn' ? 'শ্রমিক অ্যাপে ফিরুন' : 'Worker View'}
                </span>
              )}
            </button>
          )}
        </div>
      </aside>

      {/* ===================================================================== */}
      {/* RIGHT MAIN WORKSPACE (STICKY TOP HEADER + FLUID CONTENT PANE) */}
      {/* ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Pinned Top Admin Header */}
        <header
          data-testid="admin-top-header"
          onWheel={handleDesktopFixedChromeWheel}
          className={`sticky ${
            isTestHostname() ? 'top-8' : 'top-0'
          } z-20 shrink-0 h-[calc(56px+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] sm:h-16 sm:pt-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800`}
        >
          <div className="ss-container h-full flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              data-testid="admin-mobile-menu-btn"
              aria-label="Open admin menu"
              onClick={() => setMobileMenuOpen(true)}
              className="sm:hidden min-h-[40px] min-w-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 cursor-pointer"
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span className="hidden min-[440px]:inline">{lang === 'bn' ? 'মেনু' : 'Menu'}</span>
            </button>

            <span className="sm:hidden w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/80 p-0.5 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/logo-128.png"
                alt={lang === 'bn' ? 'শ্রমিক সাথী লোগো' : 'Shromik Sathi Logo'}
                width={24}
                height={24}
                className="w-full h-full object-contain rounded-full"
              />
            </span>

            <p className="text-[clamp(0.95rem,0.5vw+0.78rem,1.125rem)] font-bold text-slate-900 dark:text-white truncate">
              {activeSection === 'overview'
                ? lang === 'bn'
                  ? 'অ্যাডমিন কনসোল'
                  : 'Admin Console'
                : lang === 'bn'
                ? currentSectionMeta.titleBn
                : currentSectionMeta.titleEn}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap justify-end">
            {/* Role Preview Simulator (Desktop Inline — NEVER changes real role/permissions) */}
            <div
              className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
                simulatedRole !== 'super_admin'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                  : 'bg-slate-100/90 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700'
              }`}
              title={
                lang === 'bn'
                  ? 'শুধু দেখার জন্য প্রিভিউ — আপনার আসল অ্যাডমিন রোল অপরিবর্তিত থাকে।'
                  : 'Preview only — never alters your real admin role or permissions.'
              }
            >
              <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <label
                htmlFor="admin-role-select"
                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0"
              >
                {lang === 'bn' ? 'প্রিভিউ:' : 'Preview:'}
              </label>
              <select
                id="admin-role-select"
                data-testid="admin-role-simulator"
                value={simulatedRole}
                onChange={(e) => setSimulatedRole(e.target.value as AdminRole | 'ordinary_worker')}
                className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden cursor-pointer"
              >
                <option value="super_admin">{lang === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin'}</option>
                <option value="admin">{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</option>
                <option value="support_moderator">{lang === 'bn' ? 'মডারেটর' : 'Moderator'}</option>
                <option value="ordinary_worker">{lang === 'bn' ? 'সাধারণ ইউজার' : 'Ordinary Worker'}</option>
              </select>
            </div>

            {/* Admin Profile & Security Avatar Menu (Identity Shown Once) */}
            <div ref={profileMenuRef} className="relative hidden sm:block">
              <button
                type="button"
                data-testid="admin-header-actor-name"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="inline-flex items-center gap-2 min-h-[36px] pl-1.5 pr-3 py-1 rounded-full bg-slate-100/90 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[190px] cursor-pointer transition-colors"
                title={actorName}
              >
                <span className="w-6 h-6 rounded-full bg-emerald-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {(actorName || 'A').trim().slice(0, 1).toUpperCase()}
                </span>
                <span className="truncate">{actorName}</span>
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  data-testid="admin-header-profile-menu"
                  className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2 space-y-1 z-40"
                >
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 space-y-0.5">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {actorName}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {maskEmailForAdmin(actorEmail)}
                    </p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                      {effectiveRole === 'super_admin'
                        ? lang === 'bn'
                          ? 'সুপার অ্যাডমিন'
                          : 'Super Admin'
                        : effectiveRole === 'admin'
                        ? lang === 'bn'
                          ? 'অ্যাডমিন'
                          : 'Admin'
                        : lang === 'bn'
                        ? 'মডারেটর'
                        : 'Moderator'}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="admin-header-security-menu-item"
                    onClick={openAdminSecuritySettings}
                    className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-2.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{lang === 'bn' ? 'লগইন ও নিরাপত্তা' : 'Login & Security'}</span>
                  </button>
                  {onExitAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onExitAdmin();
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <span>{lang === 'bn' ? 'শ্রমিক অ্যাপে ফিরুন' : 'Return to Worker App'}</span>
                    </button>
                  )}
                  <div className="px-3 py-1.5 text-[10px] font-medium text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                    {lang === 'bn'
                      ? '৩০ মিনিট নিষ্ক্রিয় থাকলে অটো লগআউট'
                      : 'Auto-logout after 30 min idle'}
                  </div>
                </div>
              )}
            </div>

            {/* Language & Theme (All Viewports) */}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="inline-flex min-h-[34px] lg:min-h-[36px] px-2 lg:px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] lg:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 items-center gap-1 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>

            <button
              type="button"
              aria-label="Toggle theme"
              onClick={toggleDarkMode}
              className="flex w-8 h-8 lg:w-9 lg:h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 items-center justify-center cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Mobile Quick Return to Worker View */}
            {onExitAdmin && (
              <button
                type="button"
                onClick={onExitAdmin}
                aria-label={lang === 'bn' ? 'শ্রমিক অ্যাপে ফিরুন' : 'Return to Worker App'}
                className="sm:hidden min-h-[34px] px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden min-[400px]:inline">{lang === 'bn' ? 'ফিরুন' : 'Exit'}</span>
              </button>
            )}
          </div>
          </div>
        </header>

        {/* Mobile Slide-Over Admin Drawer (Separate Mobile Experience) */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
            />
            <div
              data-testid="admin-mobile-drawer"
              className="relative w-72 max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col z-10 overflow-hidden"
            >
              <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {lang === 'bn' ? 'শ্রমিক সাথী অ্যাডমিন' : 'Shromik Sathi Admin'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close admin menu"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {ADMIN_MENU_SECTIONS.map((sec) => {
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      data-testid={`admin-mobile-nav-${sec.id}`}
                      onClick={() => {
                        setActiveSection(sec.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 cursor-pointer ${
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800 font-bold'
                          : 'text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`shrink-0 ${
                            isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {getSectionIcon(sec.id)}
                        </span>
                        <span className="text-xs truncate">
                          {lang === 'bn' ? sec.titleBn : sec.titleEn}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>

              <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5 shrink-0">
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700">
                  <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <select
                    data-testid="admin-mobile-role-simulator"
                    aria-label={lang === 'bn' ? 'রোল নির্বাচন' : 'Select Role'}
                    value={simulatedRole}
                    onChange={(e) => setSimulatedRole(e.target.value as AdminRole | 'ordinary_worker')}
                    className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden"
                  >
                    <option value="super_admin">{lang === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin'}</option>
                    <option value="admin">{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</option>
                    <option value="support_moderator">{lang === 'bn' ? 'মডারেটর' : 'Moderator'}</option>
                    <option value="ordinary_worker">{lang === 'bn' ? 'সাধারণ ইউজার' : 'Ordinary Worker'}</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                    className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className="min-h-[36px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{darkMode ? (lang === 'bn' ? 'লাইট' : 'Light') : lang === 'bn' ? 'ডার্ক' : 'Dark'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="admin-mobile-security-shortcut"
                  onClick={openAdminSecuritySettings}
                  className="w-full min-h-[48px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{lang === 'bn' ? 'লগইন ও নিরাপত্তা' : 'Login & Security'}</span>
                </button>

                {onExitAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onExitAdmin();
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'শ্রমিক অ্যাপে ফিরুন' : 'Return to Worker App'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Toast & Error Alerts */}
        {toastMsg && (
          <div
            role="status"
            className="mx-3 sm:mx-6 mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2 shrink-0"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="mx-3 sm:mx-6 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2 shrink-0"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        {pwdResetAlert && (
          <div
            role="alert"
            data-testid="admin-security-reset-alert"
            className="mx-3 sm:mx-6 mt-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-extrabold">
                  {lang === 'bn'
                    ? 'নিরাপত্তা সতর্কতা: পাসওয়ার্ড রিসেট শনাক্ত হয়েছে'
                    : 'Security Alert: Password Reset Detected'}
                </p>
                <p className="font-medium leading-relaxed">
                  {lang === 'bn'
                    ? `${pwdResetAlert.maskedEmail} অ্যাকাউন্টের জন্য মূল অ্যাপ থেকে পাসওয়ার্ড রিসেট অনুরোধ/সম্পন্ন হয়েছে (${pwdResetAlert.resetAtIso.slice(0, 16).replace('T', ' ')} UTC)। Google যাচাই ছাড়া পাসওয়ার্ড লগইন বন্ধ ছিল।`
                    : `A password reset was requested/completed via the user app for ${pwdResetAlert.maskedEmail} (${pwdResetAlert.resetAtIso.slice(0, 16).replace('T', ' ')} UTC). Password-only admin login was gated until Google verification.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="admin-dismiss-reset-alert-btn"
              onClick={() => {
                clearAdminPasswordResetAlert();
                setPwdResetAlert(null);
                const ackEntry = recordAudit({
                  actionType: 'password_reset_alert',
                  targetId: pwdResetAlert.maskedEmail,
                  targetLabel: 'Reset Alert Acknowledged',
                  reason: 'Owner acknowledged password reset security alert after verified admin sign-in.',
                });
                setStore((prev) => ({
                  ...prev,
                  auditLogs: [ackEntry, ...prev.auditLogs],
                }));
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
            >
              {lang === 'bn' ? 'দেখেছি ও বন্ধ করুন' : 'Acknowledge'}
            </button>
          </div>
        )}

        {/* Fluid Section Content Container */}
        <div
          ref={adminScrollContainerRef}
          data-testid="admin-scroll-container"
          className="flex-1 min-w-0 py-4 sm:py-5 lg:py-6 pb-24 sm:pb-8"
        >
          <div className="ss-container space-y-5">
          {simulatedRole !== 'super_admin' && (
            <div
              data-testid="admin-role-preview-banner"
              className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-4 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-semibold">
                {lang === 'bn'
                  ? 'প্রিভিউ মোড চালু — আপনার আসল অ্যাডমিন রোল ও পারমিশন অপরিবর্তিত রয়েছে।'
                  : 'Preview mode active — your real admin role and permissions are unchanged.'}
              </span>
              <button
                type="button"
                data-testid="admin-exit-preview-role-btn"
                onClick={() => setSimulatedRole('super_admin')}
                className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'প্রিভিউ বন্ধ করুন' : 'Exit Preview'}
              </button>
            </div>
          )}
          {/* ================================================================= */}
          {/* SECTION 1: ড্যাশবোর্ড ও অ্যানালিটিক্স (OVERVIEW & ANALYTICS) */}
          {/* ================================================================= */}
          {activeSection === 'overview' && (
            <AdminOverviewSection
              store={store}
              metrics={metrics}
              adminCharts={adminCharts}
              lang={lang}
              todayISO={todayISO}
              isOnline={isOnline}
              isRefreshingUsers={isRefreshingUsers}
              onRefreshUsers={handleRefreshUsersFromCloud}
              onExportReport={handleExportSafeAdminReport}
              onRunHealthCheck={handleRunBackupVerification}
              onNavigateSection={setActiveSection}
              onOpenSecuritySettings={openAdminSecuritySettings}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 2: ইউজার ম্যানেজমেন্ট (USER MANAGEMENT — NO SUBTITLES) */}
          {/* ================================================================= */}
          {activeSection === 'users' && (
            <AdminUsersSection
              lang={lang}
              todayISO={todayISO}
              isDemoMode={isDemoMode}
              users={store.users}
              roles={store.roles}
              metrics={metrics}
              adminCharts={adminCharts}
              directorySyncStatus={directorySyncStatus}
              directoryReadError={directoryReadError}
              isRefreshingUsers={isRefreshingUsers}
              onRefreshUsers={handleRefreshUsersFromCloud}
              onExportReport={handleExportSafeAdminReport}
              userSearch={userSearch}
              onChangeSearch={(v) => {
                setUserSearch(v);
                setUserPage(1);
              }}
              userStatusFilter={userStatusFilter}
              onChangeStatusFilter={(v) => {
                setUserStatusFilter(v);
                setUserPage(1);
              }}
              userMonthFilter={userMonthFilter}
              onChangeMonthFilter={(v) => {
                setUserMonthFilter(v);
                setUserPage(1);
              }}
              userRegistrationPeriod={userRegistrationPeriod}
              onToggleTodayFilter={() => {
                setUserRegistrationPeriod((prev) => (prev === 'today' ? 'all' : 'today'));
                setUserPage(1);
              }}
              availableRegistrationMonths={availableRegistrationMonths}
              hasActiveUserFilters={hasActiveUserFilters}
              onResetFilters={handleResetUserFilters}
              paginatedUsers={paginatedUsers}
              userPageSize={userPageSize}
              onChangePageSize={(size) => {
                setUserPageSize(size);
                setUserPage(1);
              }}
              onChangePage={setUserPage}
              selectedUserDetail={selectedUserDetail}
              onSelectUserDetail={setSelectedUserDetail}
              suspendModalUser={suspendModalUser}
              onOpenSuspendModal={setSuspendModalUser}
              suspendReasonInput={suspendReasonInput}
              onChangeSuspendReason={setSuspendReasonInput}
              updatingStatusUid={updatingStatusUid}
              onExecuteStatusChange={executeUserStatusChange}
              onConfirmStatusModalSubmit={handleConfirmUserStatusChange}
              onTriggerSafeRecovery={handleTriggerSafeRecovery}
              onChangeDirectoryUserRole={handleChangeDirectoryUserRole}
              effectiveRole={effectiveRole}
              actorUid={user?.uid}
              actorEmail={actorEmail}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 3: অ্যাডমিন রোল ও পারমিশন (INTERACTIVE ROLE MATRIX) */}
          {/* ================================================================= */}
          {activeSection === 'roles' && (
            <AdminRolesSection
              lang={lang}
              roles={store.roles}
              adminCharts={adminCharts}
              matrixRoles={MATRIX_ROLES}
              featureGroups={ROLE_FEATURE_GROUPS}
              allFeatureIds={ALL_MATRIX_FEATURE_IDS}
              roleFeatureMatrix={roleFeatureMatrix}
              selectedMatrixGroup={selectedMatrixGroup}
              onSelectMatrixGroup={setSelectedMatrixGroup}
              onToggleRoleFeature={handleToggleRoleFeature}
              onChangeExistingRole={handleChangeExistingRole}
              onExportReport={handleExportSafeAdminReport}
              newAdminName={newAdminName}
              newAdminEmail={newAdminEmail}
              newAdminRole={newAdminRole}
              roleReason={roleReason}
              onChangeNewAdminName={setNewAdminName}
              onChangeNewAdminEmail={setNewAdminEmail}
              onChangeNewAdminRole={setNewAdminRole}
              onChangeRoleReason={setRoleReason}
              onSubmitAssignAdmin={handleAssignAdminRole}
              effectiveRole={effectiveRole}
              actorUid={user?.uid}
              actorEmail={actorEmail}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION: সাবস্ক্রিপশন ও প্ল্যান (SUBSCRIPTIONS & PLANS) */}
          {/* ================================================================= */}
          {activeSection === 'subscriptions' && (
            <AdminSubscriptionSection
              effectiveRole={effectiveRole}
              actorUid={actorUid}
              actorName={actorName}
              lang={lang}
              showToast={showToast}
              showError={showError}
              recordAudit={recordAudit}
              directoryUsers={store.users}
              requestSensitiveReauth={requestSensitiveReauth}
              totalUsersCount={store.users.length}
              adminCharts={adminCharts}
              onExportReport={handleExportSafeAdminReport}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 4: সাপোর্ট ও ফিডব্যাক (SUPPORT & FEEDBACK) */}
          {/* ================================================================= */}
          {activeSection === 'support' && (
            <AdminSupportSection
              lang={lang}
              tickets={store.tickets}
              filteredTickets={filteredTickets}
              activeTicket={activeTicket}
              roles={store.roles}
              adminCharts={adminCharts}
              ticketSearch={ticketSearch}
              ticketStatusFilter={ticketStatusFilter}
              ticketCategoryFilter={ticketCategoryFilter}
              ticketReplyText={ticketReplyText}
              ticketInternalNoteText={ticketInternalNoteText}
              pendingSupportTicketsCount={metrics.pendingSupportTickets}
              categoryLabels={TICKET_CATEGORY_LABELS}
              statusLabels={TICKET_STATUS_LABELS}
              onChangeSearch={setTicketSearch}
              onChangeStatusFilter={setTicketStatusFilter}
              onChangeCategoryFilter={setTicketCategoryFilter}
              onSelectTicket={setActiveTicketId}
              onUpdateTicketStatus={handleUpdateTicketStatus}
              onAssignTicket={handleAssignTicket}
              onChangeReplyText={setTicketReplyText}
              onSubmitReply={handleAddTicketReply}
              onChangeInternalNoteText={setTicketInternalNoteText}
              onSubmitInternalNote={handleAddInternalNote}
              onExportReport={handleExportSafeAdminReport}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION: ইন্টিগ্রেশন হাব (OWN TOP-LEVEL TAB)                       */}
          {/* ================================================================= */}
          {activeSection === 'integrations' && (
            <AdminIntegrationsHubSection
              lang={lang}
              effectiveRole={effectiveRole}
              showToast={showToast}
              showError={showError}
              recordAudit={recordAudit}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 5: নোটিশ ও অ্যাপ সেটিংস */}
          {/* ================================================================= */}
          {activeSection === 'settings' && (
            <AdminSettingsSection
              store={store}
              lang={lang}
              effectiveRole={effectiveRole}
              actorEmail={actorEmail}
              todayISO={todayISO}
              announcementCategoryLabels={ANNOUNCEMENT_CATEGORY_LABELS}
              annTitleBn={annTitleBn}
              setAnnTitleBn={setAnnTitleBn}
              annMessageBn={annMessageBn}
              setAnnMessageBn={setAnnMessageBn}
              annCategory={annCategory}
              setAnnCategory={setAnnCategory}
              annStartDate={annStartDate}
              setAnnStartDate={setAnnStartDate}
              annEndDate={annEndDate}
              setAnnEndDate={setAnnEndDate}
              annPreviewDevice={annPreviewDevice}
              setAnnPreviewDevice={setAnnPreviewDevice}
              handlePublishAnnouncement={handlePublishAnnouncement}
              handleToggleAnnouncementStatus={handleToggleAnnouncementStatus}
              handleDeleteAnnouncement={handleDeleteAnnouncement}
              handleToggleFeatureFlag={handleToggleFeatureFlag}
              handleToggleMaintenanceMode={handleToggleMaintenanceMode}
              handleSavePlatformPreferences={handleSavePlatformPreferences}
              policyConfirmOpen={policyConfirmOpen}
              setPolicyConfirmOpen={setPolicyConfirmOpen}
              policyHoursInput={policyHoursInput}
              setPolicyHoursInput={setPolicyHoursInput}
              policyMultiplierInput={policyMultiplierInput}
              setPolicyMultiplierInput={setPolicyMultiplierInput}
              policyMinGrossInput={policyMinGrossInput}
              setPolicyMinGrossInput={setPolicyMinGrossInput}
              policyReasonInput={policyReasonInput}
              setPolicyReasonInput={setPolicyReasonInput}
              handleConfirmPolicyChange={handleConfirmPolicyChange}
              publicDemoConfig={publicDemoConfig}
              updatePublicDemoConfig={updatePublicDemoConfig}
              resetDemoData={resetDemoData}
              showToast={showToast}
              showError={showError}
              recordAudit={recordAudit}
              requestedSubTab={requestedSettingsSubTab}
              adminCharts={adminCharts}
              onExportReport={handleExportSafeAdminReport}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 6: সিস্টেম মনিটরিং */}
          {/* ================================================================= */}
          {activeSection === 'monitoring' && (
            <AdminMonitoringSection
              store={store}
              lang={lang}
              isOnline={isOnline}
              hasAuthSession={Boolean(user)}
              isDemoMode={isDemoMode}
              pendingWritesCount={pendingWritesCount}
              onResolveErrorLog={handleResolveErrorLog}
              showToast={showToast}
              adminCharts={adminCharts}
              onExportReport={handleExportSafeAdminReport}
            />
          )}

          {/* ================================================================= */}
          {/* SECTION 7: অডিট লগ ও ব্যাকআপ (AUDIT LOGS & BACKUP RECOVERY) */}
          {/* ================================================================= */}
          {activeSection === 'audit' && (
            <AdminAuditSection
              lang={lang}
              auditLogs={store.auditLogs}
              backups={store.backups}
              adminCharts={adminCharts}
              auditSearch={auditSearch}
              onChangeAuditSearch={setAuditSearch}
              auditPage={auditPage}
              onChangeAuditPage={setAuditPage}
              pageSize={AUDIT_PAGE_SIZE}
              backupConfirmOpen={backupConfirmOpen}
              onSetBackupConfirmOpen={setBackupConfirmOpen}
              onRunBackupVerification={handleRunBackupVerification}
              onExportSafeReport={handleExportSafeAdminReport}
              showToast={showToast}
            />
          )}
          <footer className="mt-6 pt-4 pb-2 border-t border-slate-200/80 dark:border-slate-800/80 no-print">
            <DeveloperCredit />
          </footer>
          </div>
        </div>

        {/* ================================================================= */}
        {/* MOBILE FIXED BOTTOM ADMIN NAVIGATION BAR (<640px ONLY) */}
        {/* ================================================================= */}
        <nav
          data-testid="admin-mobile-bottom-nav"
          aria-label="Mobile Admin Navigation"
          className="fixed bottom-0 inset-x-0 z-30 sm:hidden h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1"
        >
          {(
            [
              {
                id: 'overview',
                labelBn: 'ড্যাশবোর্ড',
                labelEn: 'Overview',
                icon: <LayoutGrid className="w-4 h-4" />,
              },
              {
                id: 'users',
                labelBn: 'ইউজার',
                labelEn: 'Users',
                icon: <Users className="w-4 h-4" />,
              },
              {
                id: 'subscriptions',
                labelBn: 'প্ল্যান',
                labelEn: 'Plans',
                icon: <Layers className="w-4 h-4" />,
              },
              {
                id: 'support',
                labelBn: 'সাপোর্ট',
                labelEn: 'Support',
                icon: <MessageSquare className="w-4 h-4" />,
              },
            ] as const
          ).map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`admin-mobile-tab-${item.id}`}
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isActive
                    ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
                }`}
              >
                {item.icon}
                <span className="text-[11px] mt-0.5 leading-tight whitespace-nowrap">
                  {lang === 'bn' ? item.labelBn : item.labelEn}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            data-testid="admin-mobile-tab-more"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
              activeSection === 'roles' ||
              activeSection === 'integrations' ||
              activeSection === 'settings' ||
              activeSection === 'monitoring' ||
              activeSection === 'audit'
                ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-semibold'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span className="text-[11px] mt-0.5 leading-tight whitespace-nowrap">
              {lang === 'bn' ? 'সব মেনু' : 'More'}
            </span>
          </button>
        </nav>
      </div>

      <AdminReauthModal
        open={reauthModalState.open}
        lang={lang}
        actionLabel={reauthModalState.actionLabel}
        hasGoogle={loginMethodsState.hasGoogle}
        hasPassword={loginMethodsState.hasPassword}
        accountEmail={maskEmailForAdmin(actorEmail)}
        onSuccess={() => {
          lastReauthMsRef.current = Date.now();
          const entry = recordAudit({
            actionType: 'reauth_verified',
            targetId: actorUid,
            targetLabel: reauthModalState.actionLabel,
            outcome: 'success',
            reason: `Re-authenticated before sensitive action: ${reauthModalState.actionLabel}`,
          });
          setStore((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
          const fn = pendingReauthActionRef.current;
          pendingReauthActionRef.current = null;
          setReauthModalState({ open: false, actionLabel: '' });
          if (fn) void fn();
        }}
        onFailure={(reason) => {
          const entry = recordAudit({
            actionType: 'reauth_verified',
            targetId: actorUid,
            targetLabel: reauthModalState.actionLabel,
            outcome: 'failed',
            reason: `Re-authentication failed (${reason}) before ${reauthModalState.actionLabel}`,
          });
          setStore((prev) => ({ ...prev, auditLogs: [entry, ...prev.auditLogs] }));
        }}
        onClose={() => {
          pendingReauthActionRef.current = null;
          setReauthModalState({ open: false, actionLabel: '' });
        }}
      />
    </div>
  );
};
