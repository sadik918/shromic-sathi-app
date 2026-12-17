import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Bell,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Home,
  Megaphone,
  Menu,
  Mic,
  Moon,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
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

const SalaryView = lazy(() =>
  import('./components/SalaryView').then((m) => ({ default: m.SalaryView }))
);
const AttendanceView = lazy(() =>
  import('./components/AttendanceView').then((m) => ({ default: m.AttendanceView }))
);
const ExpensesView = lazy(() =>
  import('./components/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const MoreHubView = lazy(() =>
  import('./components/MoreHubView').then((m) => ({ default: m.MoreHubView }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const VoiceEntryModal = lazy(() =>
  import('./components/VoiceEntryModal').then((m) => ({ default: m.VoiceEntryModal }))
);

const TabLoadingFallback: React.FC<{ lang: 'bn' | 'en' }> = ({ lang }) => (
  <div
    role="status"
    aria-live="polite"
    className="py-16 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400"
  >
    <RefreshCw className="w-5 h-5 text-emerald-600 dark:text-emerald-400 animate-spin" />
    <span>{lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading...'}</span>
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
import { buildUniqueSortedMonthOptions, formatDateReadable, formatMonthLabel, T } from './utils/i18n';
import { parseCalendarReminderMeta } from './utils/calendarReminders';
import { toBengaliDigits } from './utils/subscriptionLogic';
import { resolveHeaderSyncStatus } from './utils/syncStatusDisplay';
import { getTimeOfDayGreeting, resolveWorkerDisplayName } from './utils/homeAnalytics';
import { filterVisibleUserAnnouncements } from './utils/homeDashboardV2';
import type { PlatformAnnouncement } from './utils/adminLogic';

const VALID_NAV_TABS: NavTab[] = [
  'dashboard',
  'overtime',
  'salary',
  'attendance',
  'expenses',
  'more',
  'admin',
];

const VALID_MORE_SUBVIEWS: MoreSubView[] = [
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
  'admin_panel',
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
      if (storedTab && VALID_NAV_TABS.includes(storedTab as NavTab)) {
        return storedTab as NavTab;
      }
    }
    return 'dashboard';
  });
  const [moreSubView, setMoreSubView] = useState<MoreSubView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlSub = params.get('sub');
      if (urlSub && VALID_MORE_SUBVIEWS.includes(urlSub as MoreSubView)) {
        return urlSub as MoreSubView;
      }
      const storedSub = localStorage.getItem('shromik_sathi_more_subview');
      if (storedSub && VALID_MORE_SUBVIEWS.includes(storedSub as MoreSubView)) {
        return storedSub as MoreSubView;
      }
    }
    return 'profile';
  });
  const [moreMenuTrigger, setMoreMenuTrigger] = useState(0);
  const [renewalModalTrigger, setRenewalModalTrigger] = useState(0);
  const [attendanceFocusDate, setAttendanceFocusDate] = useState<string | undefined>(undefined);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [isNoticePopoverOpen, setIsNoticePopoverOpen] = useState(false);
  const [isQuickEntrySheetOpen, setIsQuickEntrySheetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = React.useRef<number | null>(null);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const lastTriggeredKeyRef = React.useRef<string>('');
  const remindersRef = React.useRef(reminders);
  const syncedAlarmsRef = React.useRef(syncedAlarms);
  remindersRef.current = reminders;
  syncedAlarmsRef.current = syncedAlarms;

  const visibleAnnouncements = React.useMemo<PlatformAnnouncement[]>(
    () => filterVisibleUserAnnouncements(publishedAnnouncements, isAdminUser),
    [publishedAnnouncements, isAdminUser]
  );

  const pendingRemindersCount = React.useMemo(
    () => reminders.filter((r) => !r.isCompleted).length,
    [reminders]
  );

  const unreadNoticesCount = visibleAnnouncements.length + pendingRemindersCount;


  // Persist current tab and sub-view so reloading (online or offline) stays on the exact same page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const persistedTab =
        activeTab === 'attendance' && attendanceSubTab === 'overtime' ? 'overtime' : activeTab;
      localStorage.setItem('shromik_sathi_active_tab', persistedTab);
      localStorage.setItem('shromik_sathi_expenses_subtab', expensesSubTab);
      localStorage.setItem('shromik_sathi_more_subview', moreSubView);
    } catch {
      // ignore storage errors
    }
  }, [activeTab, attendanceSubTab, expensesSubTab, moreSubView]);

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
      void import('./components/AttendanceView');
      void import('./components/MoreHubView');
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

  const handleNavigate = (tab: NavTab, sub?: MoreSubView, targetDateISO?: string) => {
    setIsNoticePopoverOpen(false);
    setIsQuickEntrySheetOpen(false);
    if (targetDateISO && /^\d{4}-\d{2}-\d{2}$/.test(targetDateISO)) {
      const targetM = targetDateISO.slice(0, 7);
      if (targetM !== selectedMonth) {
        setSelectedMonth(targetM);
      }
      setAttendanceFocusDate(targetDateISO);
    }
    if (sub === 'admin_panel' && isAdminUser) {
      setActiveTab('admin');
      if (typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
      return;
    }
    if (sub === 'personal_loans' || sub === 'finance') {
      setActiveTab('expenses');
      setExpensesSubTab(sub === 'personal_loans' ? 'loans' : 'expenses');
      if (typeof window !== 'undefined') {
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
    if (sub) {
      setMoreSubView(sub);
    } else if (tab === 'more') {
      setMoreMenuTrigger((prev) => prev + 1);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  };

  // Guarantee scroll always resets to top when switching tabs or More sub-views
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, [activeTab, moreSubView, attendanceSubTab, expensesSubTab]);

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

  const desktopNavItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: lang === 'bn' ? 'হোম' : 'Home', icon: <Home className="w-4 h-4 shrink-0" /> },
    { id: 'attendance', label: lang === 'bn' ? 'হাজিরা' : 'Attendance', icon: <CalendarCheck2 className="w-4 h-4 shrink-0" /> },
    { id: 'salary', label: lang === 'bn' ? 'বেতন' : 'Salary', icon: <Banknote className="w-4 h-4 shrink-0" /> },
    { id: 'expenses', label: lang === 'bn' ? 'হিসাব' : 'Accounts', icon: <Wallet className="w-4 h-4 shrink-0" /> },
    { id: 'overtime', label: lang === 'bn' ? 'ওভারটাইম' : 'Overtime', icon: <Clock className="w-4 h-4 shrink-0" /> },
    { id: 'more', label: lang === 'bn' ? 'আরও' : 'More', icon: <Menu className="w-4 h-4 shrink-0" /> },
    ...(isAdminUser
      ? [
          {
            id: 'admin' as NavTab,
            label: lang === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Panel',
            icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
          },
        ]
      : []),
  ];

  // Strictly 5 mobile bottom navigation destinations: হোম, হাজিরা, বেতন, হিসাব, আরও
  const mobileNavItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: lang === 'bn' ? 'হোম' : 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'attendance', label: lang === 'bn' ? 'হাজিরা' : 'Attend', icon: <CalendarCheck2 className="w-5 h-5" /> },
    { id: 'salary', label: lang === 'bn' ? 'বেতন' : 'Salary', icon: <Banknote className="w-5 h-5" /> },
    { id: 'expenses', label: lang === 'bn' ? 'হিসাব' : 'Accounts', icon: <Wallet className="w-5 h-5" /> },
    { id: 'more', label: lang === 'bn' ? 'আরও' : 'More', icon: <Menu className="w-5 h-5" /> },
  ];
  const isAdminModeActive =
    isAdminUser &&
    (activeTab === 'admin' || (activeTab === 'more' && moreSubView === 'admin_panel'));

  if (isAdminModeActive) {
    return (
      <div
        className={`min-h-screen lg:fixed lg:inset-x-0 lg:bottom-0 lg:w-screen lg:overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${
          isTestEnvironment ? 'lg:top-8 lg:h-[calc(100dvh-32px)]' : 'lg:inset-0 lg:h-dvh'
        }`}
      >
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center text-xs font-bold text-slate-500">
              লোড হচ্ছে...
            </div>
          }
        >
          <AdminDashboardView
            onExitAdmin={() => {
              if (moreSubView === 'admin_panel') {
                setMoreSubView('profile');
              }
              handleNavigate('dashboard');
            }}
          />
        </Suspense>

        <AlarmRingingOverlay
          ringingAlarm={ringingAlarm}
          onDismiss={handleDismissRingingAlarm}
          onSnooze={handleSnoozeRingingAlarm}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFBF2] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col pb-40 md:pb-10">
      {/* Top App Bar (56px): Avatar + Greeting, Current-Month Pill, Bell Notices, Dark/Language Toggles */}
      <header
        className={`sticky ${
          isTestEnvironment ? 'top-8' : 'top-0'
        } z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#D1FAE5] dark:border-slate-800 no-print`}
      >
        <div className="max-w-[1120px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Left: Avatar + Greeting + Subtle Sync Indicator */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              data-testid="header-avatar-greeting-btn"
              onClick={() => handleNavigate('more', 'profile')}
              className="flex items-center gap-2 min-w-0 text-left rounded-2xl py-1 pr-1 hover:bg-[#D1FAE5]/35 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#D1FAE5] dark:bg-emerald-950/80 border border-emerald-300/70 dark:border-emerald-800 flex items-center justify-center overflow-hidden shrink-0">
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
              <span className="min-w-0 flex flex-col leading-tight">
                <span className="text-[11px] font-semibold text-[#059669] dark:text-emerald-400 truncate">
                  <span className="sm:hidden">
                    {timeGreeting.replace(/^আসসালামু আলাইকুম,\s*/, '')}
                  </span>
                  <span className="hidden sm:inline">{timeGreeting}</span>
                </span>
                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate max-w-[105px] sm:max-w-[200px]">
                  {workerDisplayName}
                </span>
              </span>
            </button>

            {syncStatusUI.isOffline ? (
              <span
                role="status"
                data-testid="header-offline-status-badge"
                title={syncStatusUI.tooltip}
                aria-label={syncStatusUI.accessibleLabel}
                className="w-7 h-7 rounded-full border border-amber-300/80 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/75 inline-flex items-center justify-center shrink-0"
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

          {/* Right: Month Pill, Bell, Admin (if admin), Language Toggle, Dark Toggle */}
          <div
            data-testid="header-quick-controls"
            className="flex items-center gap-1 sm:gap-1.5 shrink-0"
          >
            {/* Current-Month Pill */}
            <div
              data-testid="header-month-pill"
              className="h-9 px-2 sm:px-3 rounded-full bg-[#FFFBF2] dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800/80 inline-flex items-center gap-1 shrink-0"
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

            {/* Bell (Real Admin Notices & Reminders) */}
            <div className="relative">
              <button
                type="button"
                data-testid="header-bell-btn"
                onClick={() => setIsNoticePopoverOpen((v) => !v)}
                aria-expanded={isNoticePopoverOpen}
                aria-label={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                title={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100/90 hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Bell className="w-4 h-4 text-[#064E3B] dark:text-emerald-400" />
                {unreadNoticesCount > 0 && (
                  <span
                    data-testid="header-bell-badge"
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F59E0B] text-slate-950 text-[10px] font-extrabold leading-none flex items-center justify-center tabular-nums"
                  >
                    {lang === 'bn' ? toBengaliDigits(unreadNoticesCount) : unreadNoticesCount}
                  </span>
                )}
              </button>

              {isNoticePopoverOpen && (
                <>
                  <div
                    onClick={() => setIsNoticePopoverOpen(false)}
                    className="fixed inset-0 z-40"
                    aria-hidden="true"
                  />
                  <div
                    data-testid="header-notice-popover"
                    role="dialog"
                    aria-label={lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}
                    className={`fixed sm:absolute right-3 sm:right-0 ${
                      isTestEnvironment ? 'top-[94px] sm:top-11' : 'top-[62px] sm:top-11'
                    } w-[calc(100vw-24px)] sm:w-80 z-50 rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 shadow-xl p-4 space-y-3`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Megaphone className="w-4 h-4 text-[#059669]" />
                        <span>{lang === 'bn' ? 'নোটিশ ও রিমাইন্ডার' : 'Notices & Reminders'}</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsNoticePopoverOpen(false)}
                        aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                        className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4 text-slate-500" />
                      </button>
                    </div>

                    {visibleAnnouncements.length === 0 && pendingRemindersCount === 0 ? (
                      <p className="py-4 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
                        {lang === 'bn' ? 'কোনো নতুন নোটিশ নেই' : 'No new notices'}
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {visibleAnnouncements.slice(0, 3).map((ann) => (
                          <button
                            key={ann.id}
                            type="button"
                            onClick={() => handleNavigate('more', 'announcements')}
                            className="w-full text-left p-2.5 rounded-xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 hover:border-emerald-400 transition-colors cursor-pointer space-y-0.5"
                          >
                            <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {lang === 'bn' ? ann.titleBn || ann.titleEn : ann.titleEn || ann.titleBn}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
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
                            className="w-full text-left p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 text-xs font-bold text-amber-900 dark:text-amber-200 cursor-pointer"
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
                        className="flex-1 min-h-[40px] rounded-xl bg-[#064E3B] hover:bg-[#059669] text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'সব নোটিশ' : 'All Notices'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('more', 'reminders')}
                        className="flex-1 min-h-[40px] rounded-xl border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'রিমাইন্ডার' : 'Reminders'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {isAdminUser && (
              <button
                type="button"
                data-testid="header-admin-btn"
                onClick={() => handleNavigate(activeTab === 'admin' ? 'dashboard' : 'admin')}
                aria-label={lang === 'bn' ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
                title={lang === 'bn' ? 'অ্যাডমিন ড্যাশবোর্ড' : 'Admin Dashboard'}
                className={`h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer ${
                  activeTab === 'admin'
                    ? 'bg-[#064E3B] text-white border-[#064E3B]'
                    : 'bg-emerald-50/90 hover:bg-emerald-100 dark:bg-emerald-950/60 border-[#D1FAE5] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</span>
              </button>
            )}

            {/* Language Toggle */}
            <button
              type="button"
              data-testid="header-lang-toggle-btn"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
              title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-xl bg-slate-100/90 hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer whitespace-nowrap"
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
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100/90 hover:bg-[#D1FAE5]/60 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700 dark:text-slate-300" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className={`fixed ${
            isTestEnvironment ? 'top-24' : 'top-16'
          } left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 rounded-xl bg-emerald-800 dark:bg-emerald-900 border border-emerald-700/60 text-white px-4 py-2.5 text-xs font-semibold shadow-lg no-print`}
        >
          {toastMsg}
        </div>
      )}

      {/* Clean, Subtitle-Free Responsive Subscription Banner (Main Rule: only when Admin Mode is ON and user is unsubscribed or within Admin's renewal threshold) */}
      {subscriptionRenewalNotice.shouldShowBanner && activeTab !== 'admin' && (
        <div
          data-testid="subscription-renewal-banner"
          data-banner-mode={subscriptionRenewalNotice.bannerMode}
          role="region"
          aria-label={lang === 'bn' ? 'সাবস্ক্রিপশন নোটিশ' : 'Subscription Notice'}
          className="w-full max-w-[1120px] mx-auto px-4 sm:px-6 pt-3 no-print"
        >
          <div className="rounded-[24px] bg-white dark:bg-slate-900 border border-amber-300/90 dark:border-amber-500/40 px-4 py-2.5 shadow-xs flex items-center justify-between gap-2 sm:gap-4">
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

      {/* Centered Desktop (1120px) + Mobile-First Workspace Shell */}
      <div className="flex-1 w-full max-w-[1120px] mx-auto px-4 sm:px-6 py-4 md:py-5 md:flex md:items-start md:gap-5">
        {/* Desktop Sidebar (Replaces mobile bottom nav on >= md viewports) */}
        <aside
          data-testid="desktop-sidebar-nav"
          aria-label="Primary Sidebar Navigation"
          className={`hidden md:flex md:flex-col w-[224px] shrink-0 sticky ${
            isTestEnvironment ? 'top-[104px]' : 'top-[72px]'
          } rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-3.5 shadow-[0_6px_24px_-8px_rgba(6,78,59,0.08)] space-y-3 no-print`}
        >
          <a
            href="#dashboard"
            data-testid="header-brand-link"
            aria-label={dict.appTitle}
            onClick={(e) => {
              e.preventDefault();
              handleNavigate('dashboard');
            }}
            className="flex items-center gap-2.5 px-2 pb-3 border-b border-slate-100 dark:border-slate-800 whitespace-nowrap"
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
            <BrandWordmark size="header" dataTestId="header-brand-wordmark" />
          </a>

          <nav className="space-y-1 flex-1">
            {desktopNavItems.map((item) => {
              const isActive =
                item.id === 'attendance'
                  ? activeTab === 'attendance' && attendanceSubTab === 'attendance'
                  : item.id === 'overtime'
                  ? activeTab === 'attendance' && attendanceSubTab === 'overtime'
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[46px] px-3 py-2 rounded-2xl text-sm flex items-center gap-3 transition-all cursor-pointer whitespace-nowrap active:scale-[0.98] ${
                    isActive
                      ? 'bg-gradient-to-r from-[#064E3B] to-[#059669] text-white font-bold shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 font-semibold hover:bg-[#D1FAE5]/45 dark:hover:bg-slate-800 hover:text-[#064E3B] dark:hover:text-emerald-300'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            data-testid="desktop-quick-entry-btn"
            onClick={() => setIsQuickEntrySheetOpen(true)}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#059669] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'দ্রুত এন্ট্রি' : 'Quick Entry'}</span>
          </button>

          <PWAInstallButton lang={lang} variant="header" />
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 overflow-x-clip">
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

          {(activeTab === 'dashboard' || (activeTab === 'admin' && !isAdminUser)) && (
            <DashboardView
              onNavigateTab={handleNavigate}
              onOpenVoiceModal={() => setVoiceModalOpen(true)}
            />
          )}
          <Suspense fallback={<TabLoadingFallback lang={lang} />}>
            {activeTab === 'salary' && <SalaryView />}
            {activeTab === 'attendance' && (
              <AttendanceView
                initialSelectedDate={attendanceFocusDate}
                initialSubTab={attendanceSubTab}
                onSubTabChange={setAttendanceSubTab}
                onOpenSettings={() => handleNavigate('more', 'profile')}
                onOpenReports={() => handleNavigate('more', 'reports')}
              />
            )}
            {activeTab === 'expenses' && (
              <ExpensesView
                initialSubTab={expensesSubTab}
                onSubTabChange={setExpensesSubTab}
              />
            )}
            {activeTab === 'more' && (
              <MoreHubView
                activeSubView={moreSubView}
                onChangeSubView={(sub) => setMoreSubView(sub)}
                onNavigateTab={handleNavigate}
                openDrawerTrigger={moreMenuTrigger}
                openRenewalTrigger={renewalModalTrigger}
              />
            )}
            {isAdminUser && activeTab === 'admin' && (
              <AdminDashboardView onExitAdmin={() => handleNavigate('dashboard')} />
            )}
          </Suspense>
        </main>
      </div>

      {/* Centre Round Quick-Entry "+" Floating Button (56px, Emerald Gradient) */}
      <button
        type="button"
        data-testid="mobile-center-quick-add-btn"
        onClick={() => setIsQuickEntrySheetOpen(true)}
        aria-label={lang === 'bn' ? 'দ্রুত এন্ট্রি যোগ করুন' : 'Quick Entry'}
        className="md:hidden fixed bottom-[76px] left-1/2 -translate-x-1/2 z-40 w-14 h-14 rounded-full bg-gradient-to-br from-[#064E3B] to-[#059669] text-white shadow-[0_10px_24px_-6px_rgba(5,150,105,0.55)] ring-4 ring-[#FFFBF2] dark:ring-slate-950 flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer no-print"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Fixed Mobile Bottom Navigation Bar: Exactly 5 items (হোম, হাজিরা, বেতন, হিসাব, আরও), height 68px */}
      <nav
        data-testid="mobile-bottom-nav"
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[68px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-[#D1FAE5] dark:border-slate-800 grid grid-cols-5 items-center px-1.5 no-print shadow-[0_-6px_24px_-8px_rgba(6,78,59,0.12)]"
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
              <span className="text-xs leading-tight mt-1 whitespace-nowrap">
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
        onDismiss={handleDismissRingingAlarm}
        onSnooze={handleSnoozeRingingAlarm}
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
