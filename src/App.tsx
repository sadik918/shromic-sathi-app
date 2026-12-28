import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Banknote,
  BarChart3,
  Bell,
  Calculator,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crown,
  FolderOpen,
  HelpCircle,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Mic,
  Moon,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  User,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { DataProvider, useData } from './context/DataContext';
import { isTestEnvironment } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandWordmark } from './components/BrandWordmark';
import { AuthWelcomeView } from './components/AuthWelcomeView';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { AlarmRingingOverlay, loadSavedAlarms } from './components/AlarmView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { DeveloperCredit } from './components/DeveloperCredit';
import { XonaAssistantWidget } from './components/XonaAssistantWidget';
import type { XonaHighlightTarget } from './utils/xonaSourceTag';

function isTransientDynamicImportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Loading chunk')
  );
}

async function retryDynamicImport<T>(loader: () => Promise<T>, attempt = 0): Promise<T> {
  try {
    return await loader();
  } catch (err) {
    if (isTransientDynamicImportError(err) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      return retryDynamicImport(loader, attempt + 1);
    }
    throw err;
  }
}

const SalaryView = lazy(() =>
  retryDynamicImport(() => import('./components/SalaryView')).then((m) => ({
    default: m.SalaryView,
  }))
);
const AttendanceView = lazy(() =>
  retryDynamicImport(() => import('./components/AttendanceView')).then((m) => ({
    default: m.AttendanceView,
  }))
);
const ExpensesView = lazy(() =>
  retryDynamicImport(() => import('./components/ExpensesView')).then((m) => ({
    default: m.ExpensesView,
  }))
);
const MoreHubView = lazy(() =>
  retryDynamicImport(() => import('./components/MoreHubView')).then((m) => ({
    default: m.MoreHubView,
  }))
);
const VoiceEntryModal = lazy(() =>
  retryDynamicImport(() => import('./components/VoiceEntryModal')).then((m) => ({
    default: m.VoiceEntryModal,
  }))
);

const TabLoadingFallback: React.FC<{ lang: 'bn' | 'en' }> = ({ lang }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading...'}
    className="min-h-[340px] space-y-3.5"
  >
    <div className="h-[118px] rounded-[24px] bg-white/80 dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 wow-shimmer" />
    <div className="grid grid-cols-2 gap-3">
      <div className="h-[88px] rounded-[20px] bg-white/80 dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 wow-shimmer" />
      <div className="h-[88px] rounded-[20px] bg-white/80 dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 wow-shimmer" />
    </div>
    <div className="h-[160px] rounded-[24px] bg-white/80 dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 wow-shimmer" />
  </div>
);
import {
  getCustomToneFromStorage,
  LATEST_CUSTOM_TONE_KEY,
  playAlarmTone,
  stopAlarmSound,
} from './utils/alarmAudio';
import {
  notifyAlarmRingingViaServiceWorker,
  startBackgroundAlarmGuard,
  syncAlarmsWithServiceWorker,
} from './utils/alarmKeepAlive';
import { getAccurateBstNow, syncOnlineAccurateTime } from './utils/networkTime';
import type { AlarmItem, MoreSubView, NavTab } from './types';
import { buildUniqueSortedMonthOptions, formatDateReadable, formatDateWithWeekday, formatMonthLabel, T } from './utils/i18n';
import { parseCalendarReminderMeta, stepMonthISO } from './utils/calendarReminders';
import { toBengaliDigits } from './utils/subscriptionLogic';
import { resolveHeaderSyncStatus } from './utils/syncStatusDisplay';
import { getTimeOfDayGreeting, resolveWorkerDisplayName } from './utils/homeAnalytics';
import { filterVisibleUserAnnouncements } from './utils/homeDashboardV2';
import type { PlatformAnnouncement } from './utils/adminLogic';
import {
  NOTICES_READ_EVENT,
  dismissNoticePopup,
  getDismissedPopupNoticeIds,
  getNextPopupNotice,
  getReadNoticeIds,
  getUnreadPublishedNotices,
  markNoticeAsRead,
} from './utils/supportNoticeV2';
import {
  type DesktopNavItemId,
  buildDesktopNavGroups,
  buildDesktopSearchDestinations,
  filterDesktopSearchDestinations,
  isDesktopNavItemActive,
  resolveDesktopHeaderMeta,
  shouldShowMonthSelector,
} from './utils/desktopNav';

const VALID_NAV_TABS: NavTab[] = [
  'dashboard',
  'overtime',
  'salary',
  'attendance',
  'expenses',
  'more',
];

const VALID_MORE_SUBVIEWS: MoreSubView[] = [
  'menu',
  'profile',
  'contacts',
  'factory',
  'salary',
  'finance',
  'personal_loans',
  'documents',
  'reports',
  'reminders',
  'support',
  'announcements',
  'alarm',
  'calculator',
  'subscriptions',
  'settings',
];

interface WorkspaceShellProps {
  openForgotPasswordOnAuth: boolean;
  onForgotPasswordHandled: () => void;
  signOutAfterReset: boolean;
  onSignOutAfterResetHandled: () => void;
}

const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  openForgotPasswordOnAuth,
  onForgotPasswordHandled,
  signOutAfterReset,
  onSignOutAfterResetHandled,
}) => {
  const {
    user,
    authReady,
    cloudDataLoaded,
    cloudSyncError,
    clearCloudSyncError,
    firebaseSetupError,
    isDemoMode,
    needsOnboarding,
    pendingWritesCount,
    offlinePendingCount,
    isOnline,
    syncState,
    syncOfflineDataToCloud,
    currentMonthISO,
    selectedMonth,
    setSelectedMonth,
    darkMode,
    toggleDarkMode,
    lang,
    setLang,
    profile,
    overtime,
    attendance,
    salaryRecords,
    payments,
    expenses,
    reminders,
    alarms: syncedAlarms,
    publishedAnnouncements,
    isAdminUser,
    subscriptionRenewalNotice,
    logout,
  } = useData();

  useEffect(() => {
    if (!signOutAfterReset || !authReady) return;
    if (user) {
      void logout();
    }
    onSignOutAfterResetHandled();
  }, [signOutAfterReset, authReady, user, logout, onSignOutAfterResetHandled]);

  const totalPendingSyncCount = pendingWritesCount + offlinePendingCount;
  const syncStatusUI = resolveHeaderSyncStatus({
    syncState,
    pendingCount: totalPendingSyncCount,
    lang,
  });

  const monthOptions = React.useMemo(
    () =>
      buildUniqueSortedMonthOptions({
        anchorMonthISO: currentMonthISO,
        selectedMonth,
        recentCount: 12,
        extraMonths: [
          ...overtime.map((o) => o.month || o.date?.slice(0, 7)),
          ...attendance.map((a) => a.month || a.date?.slice(0, 7)),
          ...salaryRecords.map((s) => s.month),
          ...payments.map((p) => p.month || p.paymentDate?.slice(0, 7)),
          ...expenses.map((e) => e.month || e.date?.slice(0, 7)),
        ],
      }),
    [
      currentMonthISO,
      selectedMonth,
      overtime,
      attendance,
      salaryRecords,
      payments,
      expenses,
    ]
  );
  const [attendanceSubTab, setAttendanceSubTab] = useState<'attendance' | 'overtime'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      if (urlTab === 'overtime' || (urlTab === 'attendance' && urlSub === 'overtime')) {
        return 'overtime';
      }
      const storedTab = localStorage.getItem('shromik_sathi_active_tab');
      if (storedTab === 'overtime') {
        return 'overtime';
      }
    }
    return 'attendance';
  });
  const [expensesSubTab, setExpensesSubTab] = useState<'expenses' | 'loans'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      if (
        urlTab === 'loans' ||
        urlSub === 'personal_loans' ||
        (urlTab === 'expenses' && urlSub === 'loans')
      ) {
        return 'loans';
      }
      const storedSub = localStorage.getItem('shromik_sathi_expenses_subtab');
      const storedTab = localStorage.getItem('shromik_sathi_active_tab');
      const storedMoreSub = localStorage.getItem('shromik_sathi_more_subview');
      if (
        storedTab === 'loans' ||
        (storedTab === 'expenses' && storedSub === 'loans') ||
        (storedTab === 'more' && storedMoreSub === 'personal_loans')
      ) {
        return 'loans';
      }
    }
    return 'expenses';
  });
  const [calculatorLawSubTab, setCalculatorLawSubTab] = useState<'calculators' | 'law'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      const urlSubTab = params.get('subtab');
      if (
        urlTab === 'law' ||
        urlTab === 'labour_law' ||
        urlSub === 'law' ||
        urlSub === 'labour_law' ||
        urlSubTab === 'law'
      ) {
        return 'law';
      }
      if (urlTab === 'calculator' || urlSub === 'calculator') {
        return 'calculators';
      }
      const storedSubTab = localStorage.getItem('shromik_sathi_calc_law_subtab');
      if (storedSubTab === 'law') {
        return 'law';
      }
    }
    return 'calculators';
  });
  const [alarmReminderSubTab, setAlarmReminderSubTab] = useState<'alarm' | 'reminders'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      const urlSubTab = params.get('subtab');
      if (urlTab === 'reminders' || urlSub === 'reminders' || urlSubTab === 'reminders') {
        return 'reminders';
      }
      if (urlTab === 'alarm' || urlSub === 'alarm' || urlSubTab === 'alarm') {
        return 'alarm';
      }
      const storedSubTab = localStorage.getItem('shromik_sathi_alarm_rem_subtab');
      if (storedSubTab === 'reminders') {
        return 'reminders';
      }
    }
    return 'alarm';
  });
  const [contactsFactorySubTab, setContactsFactorySubTab] = useState<'contacts' | 'factory'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      const urlSubTab = params.get('subtab');
      if (urlTab === 'factory' || urlSub === 'factory' || urlSubTab === 'factory') {
        return 'factory';
      }
      if (urlTab === 'contacts' || urlSub === 'contacts' || urlSubTab === 'contacts') {
        return 'contacts';
      }
      const storedSubTab = localStorage.getItem('shromik_sathi_contacts_factory_subtab');
      if (storedSubTab === 'factory') {
        return 'factory';
      }
    }
    return 'contacts';
  });
  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      if (urlTab === 'overtime') {
        return 'attendance';
      }
      if (urlTab === 'loans' || urlSub === 'personal_loans') {
        return 'expenses';
      }
      if (
        urlTab === 'calculator' ||
        urlTab === 'law' ||
        urlTab === 'labour_law' ||
        urlTab === 'alarm' ||
        urlTab === 'reminders' ||
        urlTab === 'contacts' ||
        urlTab === 'factory' ||
        urlSub === 'law' ||
        urlSub === 'labour_law' ||
        urlSub === 'alarm' ||
        urlSub === 'reminders' ||
        urlSub === 'contacts' ||
        urlSub === 'factory'
      ) {
        return 'more';
      }
      if (urlTab && VALID_NAV_TABS.includes(urlTab as NavTab)) {
        return urlTab as NavTab;
      }
      const storedTab = localStorage.getItem('shromik_sathi_active_tab');
      const storedMoreSub = localStorage.getItem('shromik_sathi_more_subview');
      if (storedTab === 'overtime') {
        return 'attendance';
      }
      if (storedTab === 'loans' || (storedTab === 'more' && storedMoreSub === 'personal_loans')) {
        return 'expenses';
      }
      if (
        storedTab === 'calculator' ||
        storedTab === 'law' ||
        storedTab === 'alarm' ||
        storedTab === 'reminders' ||
        storedTab === 'contacts' ||
        storedTab === 'factory'
      ) {
        return 'more';
      }
      if (storedTab && VALID_NAV_TABS.includes(storedTab as NavTab)) {
        return storedTab as NavTab;
      }
    }
    return 'dashboard';
  });
  const [moreSubView, setMoreSubView] = useState<MoreSubView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab') || params.get('view');
      const urlSub = params.get('sub');
      if (
        urlTab === 'calculator' ||
        urlTab === 'law' ||
        urlTab === 'labour_law' ||
        urlSub === 'law' ||
        urlSub === 'labour_law'
      ) {
        return 'calculator';
      }
      if (
        urlTab === 'alarm' ||
        urlTab === 'reminders' ||
        urlSub === 'alarm' ||
        urlSub === 'reminders'
      ) {
        return 'alarm';
      }
      if (
        urlTab === 'contacts' ||
        urlTab === 'factory' ||
        urlSub === 'contacts' ||
        urlSub === 'factory'
      ) {
        return 'contacts';
      }
      if (urlSub && VALID_MORE_SUBVIEWS.includes(urlSub as MoreSubView)) {
        return urlSub as MoreSubView;
      }
      const storedSub = localStorage.getItem('shromik_sathi_more_subview');
      if (storedSub === 'reminders') {
        return 'alarm';
      }
      if (storedSub === 'factory') {
        return 'contacts';
      }
      if (storedSub && VALID_MORE_SUBVIEWS.includes(storedSub as MoreSubView)) {
        return storedSub as MoreSubView;
      }
    }
    return 'menu';
  });
  const [moreMenuTrigger, setMoreMenuTrigger] = useState(0);
  const [renewalModalTrigger, setRenewalModalTrigger] = useState(0);
  const [attendanceFocusDate, setAttendanceFocusDate] = useState<string | undefined>(undefined);
  const [xonaHighlight, setXonaHighlight] = useState<XonaHighlightTarget | null>(null);
  const skipNextScrollTopRef = React.useRef(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [isNoticePopoverOpen, setIsNoticePopoverOpen] = useState(false);
  const noticePopoverContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const avatarMenuContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [desktopSearchQuery, setDesktopSearchQuery] = useState('');
  const [isDesktopSearchOpen, setIsDesktopSearchOpen] = useState(false);
  const desktopSearchContainerRef = React.useRef<HTMLDivElement | null>(null);
  const [isQuickEntrySheetOpen, setIsQuickEntrySheetOpen] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = React.useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const scrolled = window.scrollY > 6;
      setIsHeaderScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isAvatarMenuOpen && !isDesktopSearchOpen) return;
    const handleOutside = (event: PointerEvent) => {
      if (
        isAvatarMenuOpen &&
        avatarMenuContainerRef.current &&
        !avatarMenuContainerRef.current.contains(event.target as Node)
      ) {
        setIsAvatarMenuOpen(false);
      }
      if (
        isDesktopSearchOpen &&
        desktopSearchContainerRef.current &&
        !desktopSearchContainerRef.current.contains(event.target as Node)
      ) {
        setIsDesktopSearchOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAvatarMenuOpen(false);
        setIsDesktopSearchOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isAvatarMenuOpen, isDesktopSearchOpen]);

  useEffect(() => {
    if (!isNoticePopoverOpen) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const container = noticePopoverContainerRef.current;
      if (!container) return;
      if (!container.contains(event.target as Node)) {
        setIsNoticePopoverOpen(false);
      }
    };
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNoticePopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    document.addEventListener('keydown', handleEscapeKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [isNoticePopoverOpen]);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const lastTriggeredKeyRef = React.useRef<string>('');
  const remindersRef = React.useRef(reminders);
  const syncedAlarmsRef = React.useRef(syncedAlarms);
  remindersRef.current = reminders;
  syncedAlarmsRef.current = syncedAlarms;

  const [noticeReadTick, setNoticeReadTick] = useState(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onReadUpdate = () => setNoticeReadTick((t) => t + 1);
    window.addEventListener(NOTICES_READ_EVENT, onReadUpdate);
    window.addEventListener('storage', onReadUpdate);
    return () => {
      window.removeEventListener(NOTICES_READ_EVENT, onReadUpdate);
      window.removeEventListener('storage', onReadUpdate);
    };
  }, []);

  const visibleAnnouncements = React.useMemo<PlatformAnnouncement[]>(
    () => filterVisibleUserAnnouncements(publishedAnnouncements, isAdminUser),
    [publishedAnnouncements, isAdminUser]
  );

  const unreadPublishedNotices = React.useMemo<PlatformAnnouncement[]>(
    () =>
      getUnreadPublishedNotices(
        publishedAnnouncements,
        getReadNoticeIds(user?.uid || null),
        isAdminUser
      ),
    [publishedAnnouncements, user?.uid, isAdminUser, noticeReadTick]
  );

  const pendingPopupNotice = React.useMemo<PlatformAnnouncement | null>(
    () =>
      !isAdminUser
        ? getNextPopupNotice(
            publishedAnnouncements,
            getReadNoticeIds(user?.uid || null),
            getDismissedPopupNoticeIds(user?.uid || null),
            isAdminUser
          )
        : null,
    [publishedAnnouncements, user?.uid, isAdminUser, noticeReadTick]
  );

  const pendingRemindersCount = React.useMemo(
    () => reminders.filter((r) => !r.isCompleted).length,
    [reminders]
  );

  const unreadNoticesCount = unreadPublishedNotices.length + pendingRemindersCount;


  // Persist current tab and sub-view so reloading (online or offline) stays on the exact same page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const persistedTab =
        activeTab === 'attendance' && attendanceSubTab === 'overtime' ? 'overtime' : activeTab;
      localStorage.setItem('shromik_sathi_active_tab', persistedTab);
      localStorage.setItem('shromik_sathi_expenses_subtab', expensesSubTab);
      localStorage.setItem('shromik_sathi_more_subview', moreSubView);
      localStorage.setItem('shromik_sathi_calc_law_subtab', calculatorLawSubTab);
      localStorage.setItem('shromik_sathi_alarm_rem_subtab', alarmReminderSubTab);
      localStorage.setItem('shromik_sathi_contacts_factory_subtab', contactsFactorySubTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab, attendanceSubTab, expensesSubTab, moreSubView, calculatorLawSubTab, alarmReminderSubTab, contactsFactorySubTab]);

  // Keep Service Worker and Background Alarm Guard synchronized with active alarms
  useEffect(() => {
    const activeAlarms =
      user && !isDemoMode
        ? cloudDataLoaded
          ? syncedAlarms
          : loadSavedAlarms(user.uid)
        : loadSavedAlarms();
    void syncAlarmsWithServiceWorker(activeAlarms);
    const hasEnabled = activeAlarms.some((a) => a.isEnabled);
    if (hasEnabled) {
      startBackgroundAlarmGuard(
        () => activeAlarms,
        (triggered) => {
          setRingingAlarm(triggered);
        }
      );
    }
  }, [user, isDemoMode, cloudDataLoaded, syncedAlarms]);

  // Listen for Service Worker background alarm triggers, notification button actions, and ?ring=1 wakeup URL
  useEffect(() => {
    const triggerRingingWithCachedAudio = async (triggered: AlarmItem) => {
      setRingingAlarm(triggered);
      const stored = await getCustomToneFromStorage(
        triggered.customToneId || LATEST_CUSTOM_TONE_KEY
      );
      playAlarmTone('custom_device', stored?.dataUrl, true);
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('ring') === '1') {
        const alarmId = params.get('alarmId');
        const activeAlarms =
          user && !isDemoMode
            ? cloudDataLoaded
              ? syncedAlarms
              : loadSavedAlarms(user.uid)
            : loadSavedAlarms();
        const found =
          (alarmId ? activeAlarms.find((a) => a.id === alarmId) : undefined) ||
          activeAlarms.find((a) => a.isEnabled);
        if (found) {
          void triggerRingingWithCachedAudio(found);
        }
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('ring');
          url.searchParams.delete('alarmId');
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        } catch {
          // ignore
        }
      }
    }

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = async (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'SW_ALARM_TRIGGERED' && data.alarm) {
        await triggerRingingWithCachedAudio(data.alarm as AlarmItem);
      } else if (data.type === 'SW_NOTIFICATION_ACTION') {
        if (data.action === 'dismiss') {
          stopAlarmSound();
          setRingingAlarm(null);
        } else if (data.action === 'snooze_5') {
          stopAlarmSound();
          setRingingAlarm(null);
        } else if (data.action === 'open' && data.alarmId) {
          const activeAlarms =
            user && !isDemoMode
              ? cloudDataLoaded
                ? syncedAlarms
                : loadSavedAlarms(user.uid)
              : loadSavedAlarms();
          const found = activeAlarms.find((a) => a.id === data.alarmId);
          if (found) {
            await triggerRingingWithCachedAudio(found);
          }
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [user, isDemoMode, cloudDataLoaded, syncedAlarms]);

  // Synchronize online accurate time on startup and periodically
  useEffect(() => {
    syncOnlineAccurateTime();
    const syncTimer = setInterval(() => {
      syncOnlineAccurateTime();
    }, 120000);
    return () => clearInterval(syncTimer);
  }, []);

  // Gently preload secondary tab chunks on idle so offline/online tab switches feel instantaneous
  useEffect(() => {
    if (typeof window === 'undefined' || (!user && !isDemoMode) || needsOnboarding) return;
    let cancelled = false;
    const warmChunks = () => {
      if (cancelled) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void import('./components/AttendanceView')
        .catch(() => undefined)
        .then(() => {
          if (cancelled) return undefined;
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return undefined;
          return import('./components/MoreHubView').catch(() => undefined);
        });
    };
    const idleApi = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof idleApi.requestIdleCallback === 'function') {
      const idleId = idleApi.requestIdleCallback(warmChunks, { timeout: 2000 });
      return () => {
        cancelled = true;
        idleApi.cancelIdleCallback?.(idleId);
      };
    }
    const timer = window.setTimeout(warmChunks, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [user, isDemoMode, needsOnboarding]);

  // Global Alarm Interval Check (checks every 5s using accurate online-synced Bangladesh Standard Time)
  useEffect(() => {
    const checkAlarms = async () => {
      const bstNow = getAccurateBstNow();
      const currentDay = bstNow.dayOfWeek;
      const currentTimeStr = bstNow.time24;
      const triggerKey = `${bstNow.dateISO}_${currentTimeStr}`;

      if (triggerKey === lastTriggeredKeyRef.current) return;

      const alarms =
        user && !isDemoMode
          ? cloudDataLoaded
            ? syncedAlarmsRef.current
            : loadSavedAlarms(user.uid)
          : loadSavedAlarms();
      const matching = alarms.find(
        (a) => a.isEnabled && a.time === currentTimeStr && a.repeatDays.includes(currentDay)
      );

      if (matching) {
        lastTriggeredKeyRef.current = triggerKey;
        setRingingAlarm(matching);
        void notifyAlarmRingingViaServiceWorker(matching);
        const stored = await getCustomToneFromStorage(
          matching.customToneId || LATEST_CUSTOM_TONE_KEY
        );
        playAlarmTone('custom_device', stored?.dataUrl, true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([400, 200, 400, 200, 400]);
        }
        return;
      }

      // Also check Calendar Notes / Reminders with Advance Alarm enabled
      const matchingCalRem = remindersRef.current.find((r) => {
        if (r.isCompleted) return false;
        const parsed = parseCalendarReminderMeta(r);
        return (
          parsed.alarmEnabled &&
          parsed.triggerDate === bstNow.dateISO &&
          parsed.triggerTime === currentTimeStr
        );
      });

      if (matchingCalRem) {
        const parsed = parseCalendarReminderMeta(matchingCalRem);
        lastTriggeredKeyRef.current = triggerKey;
        const remAlarmItem: AlarmItem = {
          id: `cal_rem_${matchingCalRem.id}`,
          time: parsed.triggerTime,
          label: `${matchingCalRem.title}${parsed.cleanNotes ? ` — ${parsed.cleanNotes}` : ''} (${parsed.offsetLabelBn})`,
          isEnabled: true,
          repeatDays: [currentDay],
          toneId: 'custom_device',
        };
        setRingingAlarm(remAlarmItem);
        const stored = await getCustomToneFromStorage(LATEST_CUSTOM_TONE_KEY);
        playAlarmTone('custom_device', stored?.dataUrl, true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([400, 200, 400, 200, 400]);
        }
      }
    };

    const interval = setInterval(checkAlarms, 5000);
    return () => clearInterval(interval);
  }, [user, isDemoMode, cloudDataLoaded]);

  const handleDismissRingingAlarm = () => {
    stopAlarmSound();
    setRingingAlarm(null);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          (navigator.serviceWorker.controller || reg.active)?.postMessage({
            type: 'CLEAR_RINGING_ALARM',
          });
        })
        .catch(() => {});
    }
  };

  const handleSnoozeRingingAlarm = (minutes = 5) => {
    const current = ringingAlarm;
    stopAlarmSound();
    setRingingAlarm(null);
    showToast(
      lang === 'bn'
        ? `অ্যালার্ম ${minutes} মিনিটের জন্য স্নুজ করা হয়েছে`
        : `Alarm snoozed for ${minutes} min`
    );
    setTimeout(async () => {
      if (current) {
        setRingingAlarm(current);
        const stored = await getCustomToneFromStorage(
          current.customToneId || LATEST_CUSTOM_TONE_KEY
        );
        playAlarmTone('custom_device', stored?.dataUrl, true);
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([400, 200, 400, 200, 400]);
        }
      }
    }, minutes * 60 * 1000);
  };

  const dict = T[lang];
  const bstHour = Number(getAccurateBstNow().hh);
  const timeGreeting = getTimeOfDayGreeting(Number.isFinite(bstHour) ? bstHour : 9, lang);
  const workerDisplayName = resolveWorkerDisplayName({
    profileFullName: profile.fullName,
    authDisplayName: user?.displayName,
    email: user?.email,
    lang,
  });

  const handleNavigate = (
    tab: NavTab,
    sub?: MoreSubView,
    targetDateISO?: string,
    subTabHint?: 'calculators' | 'law' | 'alarm' | 'reminders' | 'contacts' | 'factory',
    highlightRecordId?: string
  ) => {
    setIsNoticePopoverOpen(false);
    setIsAvatarMenuOpen(false);
    setIsDesktopSearchOpen(false);
    setDesktopSearchQuery('');
    setIsQuickEntrySheetOpen(false);
    if (highlightRecordId) {
      skipNextScrollTopRef.current = true;
      setXonaHighlight({
        id: highlightRecordId,
        dateISO: targetDateISO,
        token: Date.now(),
      });
    }
    if (targetDateISO && /^\d{4}-\d{2}-\d{2}$/.test(targetDateISO)) {
      const targetM = targetDateISO.slice(0, 7);
      if (targetM !== selectedMonth) {
        setSelectedMonth(targetM);
      }
      setAttendanceFocusDate(
        highlightRecordId?.startsWith('att_') ? undefined : targetDateISO
      );
    } else if (highlightRecordId?.startsWith('att_')) {
      setAttendanceFocusDate(undefined);
    }
    // Admin panel is strictly accessible only via the browser admin gate (/admin, /admin-login).
    if (tab === 'admin' || sub === 'admin_panel') {
      setActiveTab('dashboard');
      setMoreSubView('menu');
      if (typeof window !== 'undefined' && !highlightRecordId) {
        window.scrollTo(0, 0);
      }
      return;
    }
    if (sub === 'personal_loans' || sub === 'finance') {
      setActiveTab('expenses');
      setExpensesSubTab(sub === 'personal_loans' ? 'loans' : 'expenses');
      if (typeof window !== 'undefined' && !highlightRecordId) {
        window.scrollTo(0, 0);
      }
      return;
    }
    if (tab === 'overtime') {
      setActiveTab('attendance');
      setAttendanceSubTab('overtime');
    } else if (tab === 'attendance') {
      setActiveTab('attendance');
      setAttendanceSubTab('attendance');
    } else if (tab === 'expenses') {
      setActiveTab('expenses');
      setExpensesSubTab('expenses');
    } else {
      setActiveTab(tab);
    }
    if (sub === 'calculator' && (subTabHint === 'calculators' || subTabHint === 'law')) {
      setCalculatorLawSubTab(subTabHint);
    }
    if (sub === 'reminders') {
      setAlarmReminderSubTab('reminders');
      setMoreSubView('alarm');
    } else if (sub === 'alarm') {
      if (subTabHint === 'alarm' || subTabHint === 'reminders') {
        setAlarmReminderSubTab(subTabHint);
      } else {
        setAlarmReminderSubTab('alarm');
      }
      setMoreSubView('alarm');
    } else if (sub === 'factory') {
      setContactsFactorySubTab('factory');
      setMoreSubView('contacts');
    } else if (sub === 'contacts') {
      setContactsFactorySubTab(subTabHint === 'factory' ? 'factory' : 'contacts');
      setMoreSubView('contacts');
    } else if (sub) {
      setMoreSubView(sub);
    } else if (tab === 'more') {
      setMoreSubView('menu');
      setMoreMenuTrigger((prev) => prev + 1);
    }
    if (typeof window !== 'undefined' && !highlightRecordId) {
      window.scrollTo(0, 0);
    }
  };

  // Guarantee scroll always resets to top when switching tabs or More sub-views
  // (skip when navigating from Xona "হিসাবে দেখুন" so the target entry scrollIntoView isn't overridden).
  useEffect(() => {
    if (skipNextScrollTopRef.current) {
      skipNextScrollTopRef.current = false;
      return;
    }
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [activeTab, moreSubView, attendanceSubTab, expensesSubTab, calculatorLawSubTab, alarmReminderSubTab, contactsFactorySubTab]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(toastTimerRef.current);
    }
    if (typeof window !== 'undefined') {
      toastTimerRef.current = window.setTimeout(() => {
        setToastMsg('');
        toastTimerRef.current = null;
      }, 3800);
    }
  };

  if ((!authReady || (Boolean(user) && !cloudDataLoaded)) && !isDemoMode) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm font-medium">
        <div className="w-16 h-16 rounded-full bg-white p-1 shadow-xs border border-emerald-100 dark:border-slate-700 flex items-center justify-center">
          <img
            src="/logo-128.png"
            alt="শ্রমিক সাথী লোগো"
            width={60}
            height={60}
            decoding="async"
            className="w-full h-full object-contain"
          />
        </div>
        <span>লোড হচ্ছে... (Loading Shromik Sathi...)</span>
      </div>
    );
  }

  if (!user && !isDemoMode) {
    return (
      <AuthWelcomeView
        openForgotPasswordOnMount={openForgotPasswordOnAuth}
        onForgotPasswordOpened={onForgotPasswordHandled}
      />
    );
  }

  if (needsOnboarding) {
    return <OnboardingView />;
  }

  const getDesktopNavIcon = (id: DesktopNavItemId): React.ReactNode => {
    const cls = 'w-[18px] h-[18px] shrink-0';
    switch (id) {
      case 'dashboard':
        return <Home className={cls} />;
      case 'attendance':
        return <CalendarCheck2 className={cls} />;
      case 'salary':
        return <Banknote className={cls} />;
      case 'expenses':
        return <Wallet className={cls} />;
      case 'reports':
        return <BarChart3 className={cls} />;
      case 'documents':
        return <FolderOpen className={cls} />;
      case 'calculator':
        return <Calculator className={cls} />;
      case 'alarm':
        return <AlarmClock className={cls} />;
      case 'contacts':
        return <Phone className={cls} />;
      case 'subscriptions':
        return <Crown className={cls} />;
      case 'support':
        return <HelpCircle className={cls} />;
      case 'profile':
        return <User className={cls} />;
      case 'settings':
        return <Settings className={cls} />;
    }
  };

  const desktopNavGroups = buildDesktopNavGroups(false);
  const desktopSearchDestinations = buildDesktopSearchDestinations(false);
  const filteredSearchResults = filterDesktopSearchDestinations(
    desktopSearchQuery,
    desktopSearchDestinations
  );
  const desktopHeaderMeta = resolveDesktopHeaderMeta(
    activeTab,
    moreSubView,
    attendanceSubTab,
    expensesSubTab,
    lang
  );
  const showMonthSelector = shouldShowMonthSelector(activeTab, moreSubView);

  // Strictly 5 mobile bottom navigation destinations: হোম, হাজিরা, বেতন, হিসাব, আরও
  const mobileNavItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: lang === 'bn' ? 'হোম' : 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'attendance', label: lang === 'bn' ? 'হাজিরা' : 'Attend', icon: <CalendarCheck2 className="w-5 h-5" /> },
    { id: 'salary', label: lang === 'bn' ? 'বেতন' : 'Salary', icon: <Banknote className="w-5 h-5" /> },
    { id: 'expenses', label: lang === 'bn' ? 'হিসাব' : 'Accounts', icon: <Wallet className="w-5 h-5" /> },
    { id: 'more', label: lang === 'bn' ? 'আরও' : 'More', icon: <Menu className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-screen w-full bg-[#FFFBF2] sm:bg-[#F4F7F5] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col sm:flex-row pb-[calc(148px+env(safe-area-inset-bottom,0px))] sm:pb-0 overflow-x-clip">
      {/* Flush Full-Height Left Sidebar (Tablet 640-1023px 68px icon rail / Desktop 1024px+ 240px grouped) */}
      <aside
        data-testid="desktop-sidebar-nav"
        aria-label="Primary Sidebar Navigation"
        className={`hidden sm:flex sm:flex-col shrink-0 fixed left-0 bottom-0 z-40 w-[68px] lg:w-[240px] bg-white dark:bg-slate-900 border-r border-slate-200/90 dark:border-slate-800 transition-[width] duration-200 no-print ${
          isTestEnvironment ? 'top-8' : 'top-0'
        }`}
      >
        {/* Brand Header */}
        <a
          href="#dashboard"
          data-testid="header-brand-link"
          aria-label={dict.appTitle}
          onClick={(e) => {
            e.preventDefault();
            handleNavigate('dashboard');
          }}
          className="h-16 px-2.5 lg:px-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-center lg:justify-start gap-2.5 shrink-0 whitespace-nowrap"
        >
          <span className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/80 p-0.5 border border-[#D1FAE5] dark:border-emerald-800 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src="/logo-128.png"
              alt="শ্রমিক সাথী লোগো"
              data-testid="header-brand-logo"
              width={32}
              height={32}
              decoding="async"
              className="w-full h-full object-contain rounded-full"
            />
          </span>
          <span className="hidden lg:inline-flex min-w-0">
            <BrandWordmark size="header" dataTestId="header-brand-wordmark" />
          </span>
        </a>

        {/* Grouped Nav Lists: প্রধান & আরও (Zero duplicates, zero arrows/plus inside rows) */}
        <nav className="flex-1 min-h-0 overflow-y-auto px-2.5 lg:px-3.5 py-4 space-y-5">
          {desktopNavGroups.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="hidden lg:block px-3 pb-1 text-[11px] font-bold tracking-wide text-slate-400 dark:text-slate-500">
                {lang === 'bn' ? group.titleBn : group.titleEn}
              </p>
              {group.items.map((item) => {
                const isActive = isDesktopNavItemActive(item, activeTab, moreSubView);
                const label = lang === 'bn' ? item.labelBn : item.labelEn;
                const badgeCount =
                  item.id === 'alarm'
                    ? pendingRemindersCount
                    : item.id === 'support'
                    ? unreadNoticesCount
                    : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`nav-${item.id}`}
                    aria-current={isActive ? 'page' : undefined}
                    title={label}
                    aria-label={label}
                    onClick={() => handleNavigate(item.tab, item.subView)}
                    className={`relative w-full min-h-[42px] px-2.5 lg:px-3 py-2 rounded-xl text-[13.5px] flex items-center justify-center lg:justify-start gap-3 transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white font-bold shadow-[0_4px_12px_-4px_rgba(6,78,59,0.4)]'
                        : 'text-slate-600 dark:text-slate-300 font-semibold hover:bg-emerald-50/80 dark:hover:bg-slate-800/80 hover:text-[#064E3B] dark:hover:text-emerald-300'
                    }`}
                  >
                    <span className="shrink-0">{getDesktopNavIcon(item.id)}</span>
                    <span className="hidden lg:inline truncate flex-1 text-left">{label}</span>
                    {badgeCount > 0 && (
                      <>
                        <span
                          className={`hidden lg:inline-flex min-w-[20px] h-5 px-1.5 rounded-md text-[11px] font-bold font-mono tabular-nums items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                          }`}
                        >
                          {lang === 'bn' ? toBengaliDigits(badgeCount) : badgeCount}
                        </span>
                        <span
                          className="lg:hidden absolute top-1.5 right-2 w-2 h-2 rounded-full bg-amber-500"
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Sidebar Actions */}
        <div className="p-2.5 lg:p-3.5 border-t border-slate-100 dark:border-slate-800/80 space-y-2 shrink-0">
          <button
            type="button"
            data-testid="desktop-quick-entry-btn"
            onClick={() => setIsQuickEntrySheetOpen(true)}
            title={lang === 'bn' ? 'দ্রুত এন্ট্রি' : 'Quick Entry'}
            aria-label={lang === 'bn' ? 'দ্রুত এন্ট্রি' : 'Quick Entry'}
            className="w-full min-h-[44px] px-2 lg:px-3.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">
              {lang === 'bn' ? 'দ্রুত এন্ট্রি' : 'Quick Entry'}
            </span>
          </button>
          <div className="hidden lg:block">
            <PWAInstallButton lang={lang} variant="header" />
          </div>
        </div>
      </aside>

      {/* Right Workspace Column (Topbar + Main Content + Footer) */}
      <div className="flex-1 min-w-0 flex flex-col sm:pl-[68px] lg:pl-[240px] transition-[padding] duration-200">
        {/* Top App Bar: Mobile EXACT 56px one row (logo+title left, bell+avatar right) / Tablet+Desktop 64px */}
        <header
          data-testid="app-top-header"
          className={`sticky ${
            isTestEnvironment ? 'top-8' : 'top-0'
          } z-30 h-[calc(56px+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] sm:h-16 sm:pt-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#D1FAE5] sm:border-slate-200/80 dark:border-slate-800 transition-shadow duration-200 no-print ${
            isHeaderScrolled
              ? 'shadow-[0_6px_20px_-10px_rgba(6,78,59,0.2)] dark:shadow-[0_8px_24px_-10px_rgba(0,0,0,0.7)]'
              : ''
          }`}
        >
          <div className="ss-container h-full flex items-center justify-between gap-2 lg:gap-4 min-w-0">
            {/* Left — Mobile: Small logo + ONE short title (app name on Home, tab title elsewhere) / Tablet+Desktop: Page title + subtitle */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <a
                href="#dashboard"
                data-testid="mobile-header-brand-title"
                onClick={(e) => {
                  e.preventDefault();
                  handleNavigate('dashboard');
                }}
                className="sm:hidden flex items-center gap-2.5 min-w-0 flex-1 min-h-[48px] py-1 rounded-xl focus-visible:outline-2 focus-visible:outline-emerald-700"
              >
                <span className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-950/80 p-0.5 border border-[#D1FAE5] dark:border-emerald-800 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src="/logo-128.png"
                    alt=""
                    aria-hidden="true"
                    width={28}
                    height={28}
                    decoding="async"
                    className="w-full h-full object-contain rounded-full"
                  />
                </span>
                <span className="text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white truncate leading-none">
                  {activeTab === 'dashboard'
                    ? lang === 'bn'
                      ? 'শ্রমিক সাথী'
                      : 'Shromik Sathi'
                    : desktopHeaderMeta.title}
                </span>
              </a>

              {/* Desktop / Tablet Title + Concise Subtitle (xl+ only to prevent 1024px crowding) */}
              <div className="hidden sm:flex flex-col min-w-0 leading-tight">
                <h1 className="text-[clamp(1rem,0.55vw+0.82rem,1.25rem)] font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                  {desktopHeaderMeta.title}
                </h1>
                <p className="hidden xl:block text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {desktopHeaderMeta.subtitle}
                </p>
              </div>

              {syncStatusUI.isOffline ? (
                <span
                  role="status"
                  data-testid="header-offline-status-badge"
                  title={syncStatusUI.tooltip}
                  aria-label={syncStatusUI.accessibleLabel}
                  className="hidden sm:inline-flex w-7 h-7 rounded-full border border-amber-300/80 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/75 items-center justify-center shrink-0"
                >
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="header-sync-status-btn"
                  onClick={() => {
                    if (typeof navigator === 'undefined' || navigator.onLine) {
                      void syncOfflineDataToCloud(true);
                    }
                  }}
                  title={syncStatusUI.tooltip}
                  aria-label={syncStatusUI.accessibleLabel}
                  className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                >
                  {syncState === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 text-sky-500 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            {/* Right — Mobile: ONLY Bell + Avatar (>=48px tap targets) / Tablet+Desktop: Month, Search, Bell, EN, Theme, Avatar Menu */}
            <div
              data-testid="header-quick-controls"
              className="flex items-center gap-0 sm:gap-2 shrink-0"
            >
              {/* Single Global Month Selector in header (Tablet+Desktop only; mobile renders one compact pill row under header) */}
              {showMonthSelector && (
                <div
                  data-testid="header-month-pill"
                  className="hidden sm:inline-flex h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 items-center gap-1.5 shrink-0"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#064E3B] dark:text-emerald-400 shrink-0" />
                  <label htmlFor="global-month-select" className="sr-only">
                    {lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
                  </label>
                  <select
                    id="global-month-select"
                    aria-label={lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-transparent text-xs font-bold text-[#064E3B] dark:text-emerald-200 focus:outline-none cursor-pointer pr-0.5 max-w-[96px] sm:max-w-none"
                  >
                    {monthOptions.map((m) => (
                      <option
                        key={m}
                        value={m}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        {formatMonthLabel(m, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Desktop Quick Search Jump (xl+ to keep 1024px topbar uncrowded) */}
              <div ref={desktopSearchContainerRef} className="hidden xl:block relative">
                <div className="relative flex items-center">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    data-testid="desktop-search-input"
                    value={desktopSearchQuery}
                    onFocus={() => setIsDesktopSearchOpen(true)}
                    onChange={(e) => {
                      setDesktopSearchQuery(e.target.value);
                      setIsDesktopSearchOpen(true);
                    }}
                    placeholder={lang === 'bn' ? 'পাতা খুঁজুন...' : 'Jump to...'}
                    aria-label={lang === 'bn' ? 'পাতা খুঁজুন' : 'Search pages'}
                    className="h-9 w-[clamp(164px,14vw,224px)] pl-8 pr-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition-colors"
                  />
                </div>
                {isDesktopSearchOpen && (
                  <div
                    data-testid="desktop-search-dropdown"
                    role="listbox"
                    className="absolute right-0 top-[calc(100%+8px)] w-[260px] z-50 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-0.5 max-h-80 overflow-y-auto"
                  >
                    {filteredSearchResults.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-center text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'কিছু পাওয়া যায়নি' : 'No matching page'}
                      </p>
                    ) : (
                      filteredSearchResults.map((dest) => (
                        <button
                          key={dest.id}
                          type="button"
                          role="option"
                          onClick={() => handleNavigate(dest.tab, dest.subView)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {lang === 'bn' ? dest.labelBn : dest.labelEn}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400 shrink-0">
                            {lang === 'bn' ? dest.sectionBn : dest.sectionEn}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Bell (Real Admin Notices & Reminders) */}
              <div ref={noticePopoverContainerRef} className="relative">
                <button
                  type="button"
                  data-testid="header-bell-btn"
                  onClick={() => {
                    setIsAvatarMenuOpen(false);
                    setIsDesktopSearchOpen(false);
                    setIsNoticePopoverOpen((v) => !v);
                  }}
                  aria-expanded={isNoticePopoverOpen}
                  aria-haspopup="dialog"
                  aria-label={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                  title={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                  className="relative w-12 h-12 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <span
                    className={`relative w-9 h-9 rounded-full sm:rounded-xl border flex items-center justify-center transition-colors ${
                      isNoticePopoverOpen
                        ? 'bg-emerald-100/90 dark:bg-emerald-950/80 border-emerald-400/80 dark:border-emerald-700 text-[#064E3B] dark:text-emerald-300 shadow-xs'
                        : 'bg-[#FFFBF2] sm:bg-white hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border-[#D1FAE5] sm:border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Bell className="w-[18px] h-[18px] sm:w-4 sm:h-4 text-[#064E3B] dark:text-emerald-400" />
                    {unreadNoticesCount > 0 && (
                      <span
                        data-testid="header-bell-badge"
                        className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F59E0B] text-slate-950 text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-2xs"
                      >
                        {lang === 'bn' ? toBengaliDigits(unreadNoticesCount) : unreadNoticesCount}
                      </span>
                    )}
                  </span>
                </button>

                {isNoticePopoverOpen && (
                  <div
                    data-testid="header-notice-popover"
                    role="dialog"
                    aria-label={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                    className="fixed sm:absolute right-3 sm:right-0 top-[calc(100%+8px)] sm:top-[calc(100%+10px)] w-[calc(100vw-24px)] sm:w-[340px] max-w-[360px] z-50 rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 shadow-[0_18px_48px_-14px_rgba(6,78,59,0.24)] dark:shadow-[0_20px_50px_-14px_rgba(0,0,0,0.65)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Megaphone className="w-3.5 h-3.5" />
                        </span>
                        <span>{lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsNoticePopoverOpen(false)}
                        aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                        className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      </button>
                    </div>

                    {visibleAnnouncements.length === 0 && pendingRemindersCount === 0 ? (
                      <div className="py-6 text-center space-y-1.5">
                        <span className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                          <Bell className="w-4.5 h-4.5" />
                        </span>
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {lang === 'bn' ? 'কোনো নতুন নোটিশ নেই' : 'No new notices'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'bn'
                            ? 'নতুন ঘোষণা বা রিমাইন্ডার এলে এখানে দেখা যাবে।'
                            : 'New notices and reminders will appear here.'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
                        {visibleAnnouncements.slice(0, 3).map((ann) => (
                          <button
                            key={ann.id}
                            type="button"
                            onClick={() => handleNavigate('more', 'announcements')}
                            className="w-full text-left p-3 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/75 border border-[#D1FAE5] dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors cursor-pointer space-y-1"
                          >
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {lang === 'bn' ? ann.titleBn || ann.titleEn : ann.titleEn || ann.titleBn}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                              {lang === 'bn' ? ann.messageBn || ann.messageEn : ann.messageEn || ann.messageBn}
                            </p>
                            {(ann.publishedAt || ann.createdAt) && (
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateReadable((ann.publishedAt || ann.createdAt).slice(0, 10), lang)}
                              </p>
                            )}
                          </button>
                        ))}
                        {pendingRemindersCount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleNavigate('more', 'reminders')}
                            className="w-full text-left p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 hover:border-amber-400 text-xs font-bold text-amber-900 dark:text-amber-200 transition-colors cursor-pointer"
                          >
                            {lang === 'bn'
                              ? `${toBengaliDigits(pendingRemindersCount)}টি বাকি রিমাইন্ডার আছে`
                              : `${pendingRemindersCount} active reminder(s)`}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleNavigate('more', 'announcements')}
                        className="flex-1 min-h-[42px] rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'সব নোটিশ' : 'All Notices'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('more', 'reminders')}
                        className="flex-1 min-h-[42px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'রিমাইন্ডার' : 'Reminders'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile Avatar Button ONLY (48x48px tap target, opens Profile — no name/greeting in header) */}
              <button
                type="button"
                data-testid="header-mobile-avatar-btn"
                onClick={() => handleNavigate('more', 'profile')}
                aria-label={lang === 'bn' ? 'প্রোফাইল খুলুন' : 'Open Profile'}
                className="sm:hidden w-12 h-12 flex items-center justify-center rounded-full active:scale-[0.96] transition-transform cursor-pointer shrink-0 -mr-1.5"
              >
                <span className="w-9 h-9 rounded-full bg-[#D1FAE5] dark:bg-emerald-950/80 border border-emerald-300/80 dark:border-emerald-800 flex items-center justify-center overflow-hidden">
                  {profile.photoUrl || user?.photoURL ? (
                    <img
                      src={profile.photoUrl || user?.photoURL || ''}
                      alt={workerDisplayName}
                      data-testid="header-user-avatar-img"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span
                      data-testid="header-user-avatar-fallback"
                      className="text-sm font-extrabold text-[#064E3B] dark:text-emerald-200"
                    >
                      {(workerDisplayName || 'স').trim().charAt(0)}
                    </span>
                  )}
                </span>
              </button>

              {/* Language Toggle (Tablet+Desktop header only; mobile uses Profile / আরও Menu) */}
              <button
                type="button"
                data-testid="header-lang-toggle-btn"
                onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
                title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
                className="hidden sm:flex h-9 px-2.5 rounded-xl bg-white hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 items-center justify-center transition-colors shrink-0 cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? 'EN' : 'বাং'}
              </button>

              {/* Dark / Light Theme Toggle */}
              <button
                type="button"
                data-testid="header-theme-toggle-btn"
                onClick={toggleDarkMode}
                aria-label={
                  darkMode
                    ? lang === 'bn'
                      ? 'লাইট মোড চালু করুন'
                      : 'Switch to Light Mode'
                    : lang === 'bn'
                    ? 'ডার্ক মোড চালু করুন'
                    : 'Switch to Dark Mode'
                }
                title={
                  darkMode
                    ? lang === 'bn'
                      ? 'লাইট মোড চালু করুন'
                      : 'Switch to Light Mode'
                    : lang === 'bn'
                    ? 'ডার্ক মোড চালু করুন'
                    : 'Switch to Dark Mode'
                }
                className="hidden sm:flex w-9 h-9 rounded-xl bg-slate-100/90 md:bg-white hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-500" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                )}
              </button>

              {/* Desktop / Tablet Avatar Dropdown Menu */}
              <div ref={avatarMenuContainerRef} className="hidden sm:block relative">
                <button
                  type="button"
                  data-testid="desktop-avatar-menu-btn"
                  onClick={() => {
                    setIsNoticePopoverOpen(false);
                    setIsDesktopSearchOpen(false);
                    setIsAvatarMenuOpen((v) => !v);
                  }}
                  aria-expanded={isAvatarMenuOpen}
                  aria-haspopup="menu"
                  className="h-9 pl-1 pr-2 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <span className="w-7 h-7 rounded-full bg-[#D1FAE5] dark:bg-emerald-950/80 border border-emerald-300/70 dark:border-emerald-800 flex items-center justify-center overflow-hidden shrink-0">
                    {profile.photoUrl || user?.photoURL ? (
                      <img
                        src={profile.photoUrl || user?.photoURL || ''}
                        alt={workerDisplayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs font-extrabold text-[#064E3B] dark:text-emerald-200">
                        {(workerDisplayName || 'স').trim().charAt(0)}
                      </span>
                    )}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                </button>

                {isAvatarMenuOpen && (
                  <div
                    data-testid="desktop-avatar-menu-dropdown"
                    role="menu"
                    className="absolute right-0 top-[calc(100%+8px)] w-60 z-50 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2 space-y-1"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                        {timeGreeting}
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {workerDisplayName}
                      </p>
                      {(profile.designation || user?.email) && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {profile.designation || user?.email}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('more', 'profile')}
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <User className="w-4 h-4 text-slate-500" />
                      <span>{lang === 'bn' ? 'প্রোফাইল ও আইডি' : 'Profile & ID'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('more', 'settings')}
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-500" />
                      <span>{lang === 'bn' ? 'সেটিংস ও ব্যাকআপ' : 'Settings & Backup'}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleNavigate('more', 'support')}
                      className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4 text-slate-500" />
                      <span>{lang === 'bn' ? 'সাপোর্ট ও নোটিশ' : 'Support & Notices'}</span>
                    </button>
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsAvatarMenuOpen(false);
                          void logout();
                        }}
                        className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center gap-2.5 cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>{lang === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Toast Notification */}
        {toastMsg && (
          <div
            role="status"
            className={`fixed ${
              isTestEnvironment ? 'top-24' : 'top-16'
            } left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 rounded-xl bg-emerald-800 dark:bg-emerald-900 border border-emerald-700/60 text-white px-4 py-2.5 text-xs font-semibold shadow-lg no-print`}
          >
            {toastMsg}
          </div>
        )}

        {/* Clean, Subtitle-Free Responsive Subscription Banner */}
        {subscriptionRenewalNotice.shouldShowBanner && (
          <div
            data-testid="subscription-renewal-banner"
            data-banner-mode={subscriptionRenewalNotice.bannerMode}
            role="region"
            aria-label={lang === 'bn' ? 'সাবস্ক্রিপশন নোটিশ' : 'Subscription Notice'}
            className="ss-container pt-3 lg:pt-4 no-print"
          >
            <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-amber-300/90 dark:border-amber-500/40 px-3 py-2.5 sm:px-4 shadow-xs flex items-center justify-between gap-2 sm:gap-4 min-w-0">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-amber-100/90 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-400/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </span>
                <span
                  data-testid="subscription-renewal-text"
                  className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-snug"
                >
                  {subscriptionRenewalNotice.bannerMode === 'no_subscription' ? (
                    lang === 'bn' ? (
                      <>
                        আপনার কোনো{' '}
                        <span className="text-amber-700 dark:text-amber-300">
                          সাবস্ক্রিপশন নেওয়া নেই
                        </span>
                      </>
                    ) : (
                      <>
                        No active{' '}
                        <span className="text-amber-700 dark:text-amber-300">
                          subscription
                        </span>
                      </>
                    )
                  ) : subscriptionRenewalNotice.bannerMode === 'expired' ? (
                    lang === 'bn' ? (
                      <>
                        সাবস্ক্রিপশনের{' '}
                        <span className="text-rose-600 dark:text-rose-400">
                          মেয়াদ শেষ হয়েছে
                        </span>
                      </>
                    ) : (
                      <>
                        Subscription{' '}
                        <span className="text-rose-600 dark:text-rose-400">
                          expired
                        </span>
                      </>
                    )
                  ) : lang === 'bn' ? (
                    <>
                      সাবস্ক্রিপশনের{' '}
                      <span className="text-amber-700 dark:text-amber-300">
                        {toBengaliDigits(subscriptionRenewalNotice.daysRemaining)} দিন
                      </span>{' '}
                      বাকি আছে
                    </>
                  ) : (
                    <>
                      Subscription:{' '}
                      <span className="text-amber-700 dark:text-amber-300">
                        {subscriptionRenewalNotice.daysRemaining} days
                      </span>{' '}
                      left
                    </>
                  )}
                </span>
              </div>

              <button
                type="button"
                data-testid="subscription-renew-cta-btn"
                onClick={() => {
                  setActiveTab('more');
                  setMoreSubView('subscriptions');
                  if (subscriptionRenewalNotice.shouldShowRenewal) {
                    setRenewalModalTrigger((prev) => prev + 1);
                  }
                  window.scrollTo(0, 0);
                }}
                className="min-h-[38px] px-3 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-transform active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {subscriptionRenewalNotice.bannerMode === 'no_subscription'
                    ? lang === 'bn'
                      ? 'সাবস্ক্রিপশন নিন'
                      : 'Get Subscription'
                    : lang === 'bn'
                    ? 'রিনিউ করুন'
                    : 'Renew'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area (16px mobile padding, fluid max 1280px -> 1400px at 1440px -> balanced ultrawide) */}
        <main className="flex-1 min-w-0 ss-container py-3.5 sm:py-5 md:py-6 overflow-x-clip">
          {/* Mobile-only slim offline indicator (keeps 56px header uncluttered) */}
          {syncStatusUI.isOffline && (
            <div
              role="status"
              data-testid="mobile-offline-pill"
              className="sm:hidden mb-3 px-3.5 py-2 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/90 dark:border-amber-800/70 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2 no-print"
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{syncStatusUI.tooltip}</span>
            </div>
          )}

          {/* Mobile-only single compact Month Selector Pill Row under header (relevant tabs only) */}
          {showMonthSelector && (
            <div
              data-testid="mobile-month-pill-row"
              className="sm:hidden mb-3.5 flex items-center justify-between gap-1 rounded-2xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_4px_14px_-8px_rgba(6,78,59,0.1)] p-1 no-print"
            >
              <button
                type="button"
                data-testid="mobile-prev-month-btn"
                aria-label={lang === 'bn' ? 'আগের মাস' : 'Previous month'}
                onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, -1))}
                className="w-11 h-11 rounded-xl hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0 active:scale-[0.96] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2">
                <Calendar className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
                <label htmlFor="mobile-global-month-select" className="sr-only">
                  {lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
                </label>
                <select
                  id="mobile-global-month-select"
                  aria-label={lang === 'bn' ? 'মাস নির্বাচন করুন' : 'Select Month'}
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-sm font-extrabold text-[#064E3B] dark:text-emerald-200 focus:outline-none cursor-pointer truncate max-w-full"
                >
                  {monthOptions.map((m) => (
                    <option
                      key={m}
                      value={m}
                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    >
                      {formatMonthLabel(m, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                data-testid="mobile-next-month-btn"
                aria-label={lang === 'bn' ? 'পরের মাস' : 'Next month'}
                onClick={() => setSelectedMonth(stepMonthISO(selectedMonth, 1))}
                className="w-11 h-11 rounded-xl hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0 active:scale-[0.96] transition-all cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
          {firebaseSetupError && (
            <div
              role="alert"
              data-testid="firebase-setup-error-banner"
              className="mb-3.5 rounded-[24px] border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-900 dark:text-rose-200 flex items-center gap-2.5 no-print"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span className="font-semibold leading-snug">
                {lang === 'bn' ? firebaseSetupError.messageBn : firebaseSetupError.messageEn}
              </span>
            </div>
          )}
          {cloudSyncError && isOnline && (
            <div
              role="alert"
              data-testid="cloud-sync-error-banner"
              className="mb-3.5 rounded-[24px] border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/50 px-4 py-3 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2.5 no-print"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="font-medium leading-snug">{cloudSyncError}</span>
              </div>
              <button
                type="button"
                onClick={clearCloudSyncError}
                aria-label={lang === 'bn' ? 'সতর্কবার্তা বন্ধ করুন' : 'Dismiss sync error'}
                className="w-8 h-8 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(activeTab === 'dashboard' || activeTab === 'admin') && (
            <DashboardView
              onNavigateTab={handleNavigate}
              onOpenVoiceModal={() => setVoiceModalOpen(true)}
              highlightTarget={xonaHighlight}
            />
          )}
          <Suspense fallback={<TabLoadingFallback lang={lang} />}>
            {activeTab === 'salary' && <SalaryView highlightTarget={xonaHighlight} />}
            {activeTab === 'attendance' && (
              <AttendanceView
                initialSelectedDate={
                  xonaHighlight?.id?.startsWith('att_') ? undefined : attendanceFocusDate
                }
                initialSubTab={attendanceSubTab}
                onSubTabChange={setAttendanceSubTab}
                onOpenSettings={() => handleNavigate('more', 'profile')}
                highlightTarget={xonaHighlight}
              />
            )}
            {activeTab === 'expenses' && (
              <ExpensesView
                initialSubTab={expensesSubTab}
                onSubTabChange={setExpensesSubTab}
                highlightTarget={xonaHighlight}
              />
            )}
            {activeTab === 'more' && (
              <MoreHubView
                activeSubView={moreSubView}
                onChangeSubView={(sub) => setMoreSubView(sub)}
                onNavigateTab={handleNavigate}
                openDrawerTrigger={moreMenuTrigger}
                openRenewalTrigger={renewalModalTrigger}
                calculatorSubTab={calculatorLawSubTab}
                onChangeCalculatorSubTab={setCalculatorLawSubTab}
                alarmSubTab={alarmReminderSubTab}
                onChangeAlarmSubTab={setAlarmReminderSubTab}
                contactsFactorySubTab={contactsFactorySubTab}
                onChangeContactsFactorySubTab={setContactsFactorySubTab}
                highlightTarget={xonaHighlight}
              />
            )}
          </Suspense>

          {!(activeTab === 'more' && moreSubView === 'subscriptions') && (
              <footer className="mt-6 pt-4 pb-2 border-t border-slate-200/70 dark:border-slate-800/80 no-print">
                <DeveloperCredit />
              </footer>
            )}
        </main>
      </div>

      {/* Centre Round Quick-Entry "+" Floating Button (56px, Emerald Gradient, safe-area aware) */}
      <button
        type="button"
        data-testid="mobile-center-quick-add-btn"
        onClick={() => setIsQuickEntrySheetOpen(true)}
        aria-label={lang === 'bn' ? 'দ্রুত এন্ট্রি যোগ করুন' : 'Quick Entry'}
        className="sm:hidden fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-[0_10px_24px_-6px_rgba(5,150,105,0.55)] ring-4 ring-[#FFFBF2] dark:ring-slate-950 flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer no-print"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Fixed Mobile Bottom Navigation Bar (<640px): Exactly 5 items (হোম, হাজিরা, বেতন, হিসাব, আরও), height 68px + safe-area */}
      <nav
        data-testid="mobile-bottom-nav"
        aria-label="Mobile Bottom Navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 h-[calc(68px+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#D1FAE5] dark:border-slate-800 grid grid-cols-5 items-center px-1.5 no-print shadow-[0_-6px_24px_-8px_rgba(6,78,59,0.12)]"
      >
        {mobileNavItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`mobile-nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleNavigate(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center rounded-2xl transition-all cursor-pointer active:scale-[0.98] ${
                isActive
                  ? 'text-[#064E3B] dark:text-emerald-400 font-bold bg-[#D1FAE5]/45 dark:bg-emerald-950/60'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.icon}
              <span className="text-[11px] min-[360px]:text-[12px] leading-tight mt-0.5 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Quick Entry Action Sheet (triggered by + button) */}
      {isQuickEntrySheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="quick-entry-sheet"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 no-print"
        >
          <div
            onClick={() => setIsQuickEntrySheetOpen(false)}
            className="fixed inset-0"
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'দ্রুত এন্ট্রি' : 'Quick Entry'}
              </h2>
              <button
                type="button"
                onClick={() => setIsQuickEntrySheetOpen(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleNavigate('attendance')}
                className="min-h-[56px] p-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2.5 hover:bg-[#D1FAE5]/40 active:scale-[0.98] transition-all cursor-pointer"
              >
                <CalendarCheck2 className="w-5 h-5 shrink-0" />
                <span>{lang === 'bn' ? 'হাজিরা দিন' : 'Attendance'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('overtime')}
                className="min-h-[56px] p-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2.5 hover:bg-[#D1FAE5]/40 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Clock className="w-5 h-5 shrink-0" />
                <span>{lang === 'bn' ? 'ওভারটাইম যোগ' : 'Overtime'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('expenses')}
                className="min-h-[56px] p-3.5 rounded-2xl bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2.5 hover:bg-[#D1FAE5]/40 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Wallet className="w-5 h-5 shrink-0" />
                <span>{lang === 'bn' ? 'খরচ যোগ' : 'Add Expense'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsQuickEntrySheetOpen(false);
                  setVoiceModalOpen(true);
                }}
                className="min-h-[56px] p-3.5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold flex items-center gap-2.5 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Mic className="w-5 h-5 shrink-0" />
                <span>{lang === 'bn' ? 'ভয়েস এন্ট্রি' : 'Voice Entry'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bengali Voice Entry Modal */}
      {voiceModalOpen && (
        <Suspense fallback={null}>
          <VoiceEntryModal
            isOpen={voiceModalOpen}
            onClose={() => setVoiceModalOpen(false)}
            onSuccessToast={showToast}
            onNavigateTab={handleNavigate}
          />
        </Suspense>
      )}

      {/* Global Alarm Ringing Overlay Modal */}
      <AlarmRingingOverlay
        ringingAlarm={ringingAlarm}
        lang={lang}
        onDismiss={handleDismissRingingAlarm}
        onSnooze={handleSnoozeRingingAlarm}
      />

      {/* One-time Published Notice Popup (shows once per notice per user) */}
      {pendingPopupNotice && !ringingAlarm && !isNoticePopoverOpen && (
        <div
          data-testid="one-time-notice-popup"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? pendingPopupNotice.titleBn : pendingPopupNotice.titleEn || pendingPopupNotice.titleBn}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
        >
          <div className="w-full max-w-md rounded-[24px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 p-5 space-y-3 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#059669] flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#064E3B] dark:text-emerald-300 leading-snug">
                  {lang === 'bn'
                    ? pendingPopupNotice.titleBn || pendingPopupNotice.titleEn
                    : pendingPopupNotice.titleEn || pendingPopupNotice.titleBn}
                </h3>
                <p className="text-[14px] text-[#374151] dark:text-slate-300">
                  {formatDateWithWeekday((pendingPopupNotice.publishedAt || pendingPopupNotice.createdAt || getAccurateBstNow().dateISO).slice(0, 10), lang)}
                </p>
              </div>
            </div>
            <p className="text-[15px] text-[#1F2937] dark:text-slate-100 whitespace-pre-line leading-relaxed">
              {lang === 'bn'
                ? pendingPopupNotice.messageBn || pendingPopupNotice.messageEn
                : pendingPopupNotice.messageEn || pendingPopupNotice.messageBn}
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                data-testid="notice-popup-later-btn"
                onClick={() => dismissNoticePopup(user?.uid || null, pendingPopupNotice.id)}
                className="min-h-[48px] px-4 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-200 font-semibold text-[14px] cursor-pointer"
              >
                {lang === 'bn' ? 'পরে দেখব' : 'Later'}
              </button>
              <button
                type="button"
                data-testid="notice-popup-read-btn"
                onClick={() => markNoticeAsRead(user?.uid || null, pendingPopupNotice.id)}
                className="min-h-[48px] px-4 rounded-[14px] bg-[#064E3B] hover:bg-[#047857] text-white font-semibold text-[14px] cursor-pointer"
              >
                {lang === 'bn' ? 'পড়েছি' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}

      <XonaAssistantWidget
        userId={user?.uid || 'guest'}
        activeTab={
          activeTab === 'attendance' && attendanceSubTab === 'overtime'
            ? 'overtime'
            : activeTab
        }
        moreSubView={moreSubView}
        attendanceSubTab={attendanceSubTab}
        expensesSubTab={expensesSubTab}
        calculatorLawSubTab={calculatorLawSubTab}
        alarmReminderSubTab={alarmReminderSubTab}
        contactsFactorySubTab={contactsFactorySubTab}
        lang={lang}
        suppressed={false}
        onNavigate={handleNavigate}
        onNavigateSupport={() => handleNavigate('more', 'support')}
      />
    </div>
  );
};

export interface AppProps {
  openForgotPasswordOnAuth?: boolean;
  onForgotPasswordHandled?: () => void;
  signOutAfterReset?: boolean;
  onSignOutAfterResetHandled?: () => void;
}

const NOOP = () => {};

export default function App({
  openForgotPasswordOnAuth = false,
  onForgotPasswordHandled = NOOP,
  signOutAfterReset = false,
  onSignOutAfterResetHandled = NOOP,
}: AppProps = {}) {
  return (
    <ErrorBoundary>
      <DataProvider>
        <WorkspaceShell
          openForgotPasswordOnAuth={openForgotPasswordOnAuth}
          onForgotPasswordHandled={onForgotPasswordHandled}
          signOutAfterReset={signOutAfterReset}
          onSignOutAfterResetHandled={onSignOutAfterResetHandled}
        />
      </DataProvider>
    </ErrorBoundary>
  );
}
