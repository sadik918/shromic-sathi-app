import React, { useEffect, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import type {
  AdminRole,
  AdminRoleAssignment,
  AdminUserDirectoryEntry,
} from '../utils/adminLogic';
import {
  PRIMARY_SUPER_ADMIN_EMAIL,
  maskEmailForAdmin,
  maskUidForAdmin,
} from '../utils/adminLogic';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';
import { toBengaliDigits } from '../utils/calculations';
import type { ClassifiedFirestoreReadError } from '../utils/cloudSyncHelpers';
import { isTestHostname } from '../utils/firebaseEnvironment';
import { formatMonthLabel } from '../utils/i18n';

export interface AdminUsersMetricsSummary {
  totalRegisteredUsers: number;
  newRegistrationsToday: number;
  activeAccounts: number;
  suspendedAccounts: number;
}

export interface PaginatedUsersResult {
  items: AdminUserDirectoryEntry[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number;
  endIndex: number;
}

export interface AdminUsersSectionProps {
  lang: Language;
  todayISO: string;
  isDemoMode: boolean;
  users: AdminUserDirectoryEntry[];
  roles: AdminRoleAssignment[];
  metrics: AdminUsersMetricsSummary;
  adminCharts: AdminDashboardChartsData;
  directorySyncStatus: 'idle' | 'loading' | 'live' | 'cached' | 'error';
  directoryReadError: ClassifiedFirestoreReadError | null;
  isRefreshingUsers: boolean;
  onRefreshUsers: () => void;
  onExportReport: () => void;

  // Filters & Pagination
  userSearch: string;
  onChangeSearch: (v: string) => void;
  userStatusFilter: 'all' | 'active' | 'suspended';
  onChangeStatusFilter: (v: 'all' | 'active' | 'suspended') => void;
  userMonthFilter: string;
  onChangeMonthFilter: (v: string) => void;
  userRegistrationPeriod: 'all' | 'today';
  onToggleTodayFilter: () => void;
  availableRegistrationMonths: string[];
  hasActiveUserFilters: boolean;
  onResetFilters: () => void;
  paginatedUsers: PaginatedUsersResult;
  userPageSize: number;
  onChangePageSize: (size: number) => void;
  onChangePage: (page: number) => void;

  // Detail Drawer & Actions
  selectedUserDetail: AdminUserDirectoryEntry | null;
  onSelectUserDetail: (u: AdminUserDirectoryEntry | null) => void;
  suspendModalUser: AdminUserDirectoryEntry | null;
  onOpenSuspendModal: (u: AdminUserDirectoryEntry | null) => void;
  suspendReasonInput: string;
  onChangeSuspendReason: (v: string) => void;
  updatingStatusUid: string | null;
  onExecuteStatusChange: (
    targetUser: AdminUserDirectoryEntry,
    targetStatus: 'active' | 'suspended',
    rawReason?: string
  ) => Promise<boolean>;
  onConfirmStatusModalSubmit: (e: React.FormEvent) => void;
  onTriggerSafeRecovery: (u: AdminUserDirectoryEntry) => void;
  onChangeDirectoryUserRole: (
    targetUser: AdminUserDirectoryEntry,
    nextRole: AdminRole | 'ordinary_worker'
  ) => void;

  // Auth/Role lock info
  effectiveRole: AdminRole | 'ordinary_worker';
  actorUid?: string | null;
  actorEmail: string;
}

const TOOLTIP_STYLE: React.CSSProperties = {
  borderRadius: '14px',
  border: '1px solid rgba(148, 163, 184, 0.25)',
  backgroundColor: 'rgba(15, 23, 42, 0.96)',
  color: '#f8fafc',
  fontSize: '12px',
  fontWeight: 600,
  padding: '8px 12px',
  boxShadow: '0 10px 25px -8px rgba(15, 23, 42, 0.4)',
};

const BN_WEEKDAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BN_MONTHS = [
  'জানু',
  'ফেব্রু',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্ট',
  'অক্টো',
  'নভে',
  'ডিসে',
];
const EN_MONTHS = [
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

function formatDateWithWeekday(raw: string, lang: Language): string {
  const datePart = (raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return lang === 'bn' ? toBengaliDigits(datePart || '—') : datePart || '—';
  }
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) {
    return lang === 'bn' ? toBengaliDigits(datePart) : datePart;
  }
  const wd = dt.getUTCDay();
  if (lang === 'bn') {
    return `${BN_WEEKDAYS[wd]}, ${toBengaliDigits(d)} ${BN_MONTHS[(m - 1) % 12]} ${toBengaliDigits(y)}`;
  }
  return `${EN_WEEKDAYS[wd]}, ${d} ${EN_MONTHS[(m - 1) % 12]} ${y}`;
}

function formatShortDate(raw: string, lang: Language): string {
  const datePart = (raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return lang === 'bn' ? toBengaliDigits(datePart || '—') : datePart || '—';
  }
  const [y, m, d] = datePart.split('-').map(Number);
  if (lang === 'bn') {
    return `${toBengaliDigits(d)} ${BN_MONTHS[(m - 1) % 12]} ${toBengaliDigits(y)}`;
  }
  return `${d} ${EN_MONTHS[(m - 1) % 12]} ${y}`;
}

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300',
  'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
];

function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
}

function getRoleLabel(role: AdminRole | 'ordinary_worker', isBn: boolean): string {
  if (role === 'super_admin') return isBn ? 'সুপার অ্যাডমিন' : 'Super Admin';
  if (role === 'admin') return isBn ? 'অ্যাডমিন' : 'Admin';
  if (role === 'support_moderator') return isBn ? 'মডারেটর' : 'Moderator';
  return isBn ? 'সাধারণ ইউজার' : 'Worker';
}

function buildPageNumbers(current: number, total: number): number[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const set = new Set<number>([1, total, current]);
  if (current - 1 >= 1) set.add(current - 1);
  if (current + 1 <= total) set.add(current + 1);
  return Array.from(set).sort((a, b) => a - b);
}

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({
  lang,
  todayISO,
  isDemoMode,
  users,
  roles,
  metrics,
  adminCharts,
  directorySyncStatus,
  directoryReadError,
  isRefreshingUsers,
  onRefreshUsers,
  onExportReport,
  userSearch,
  onChangeSearch,
  userStatusFilter,
  onChangeStatusFilter,
  userMonthFilter,
  onChangeMonthFilter,
  userRegistrationPeriod,
  onToggleTodayFilter,
  availableRegistrationMonths,
  hasActiveUserFilters,
  onResetFilters,
  paginatedUsers,
  userPageSize,
  onChangePageSize,
  onChangePage,
  selectedUserDetail,
  onSelectUserDetail,
  suspendModalUser,
  onOpenSuspendModal,
  suspendReasonInput,
  onChangeSuspendReason,
  updatingStatusUid,
  onExecuteStatusChange,
  onConfirmStatusModalSubmit,
  onTriggerSafeRecovery,
  onChangeDirectoryUserRole,
  effectiveRole,
  actorUid,
  actorEmail,
}) => {
  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? toBengaliDigits(n) : String(n));
  const testBarOffsetClass = isTestHostname() ? 'top-8' : 'top-0';

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  // Close drawer / modal cleanly with Escape key
  useEffect(() => {
    if (!selectedUserDetail && !suspendModalUser) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (suspendModalUser) {
        onOpenSuspendModal(null);
      } else if (selectedUserDetail) {
        onSelectUserDetail(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUserDetail, suspendModalUser, onOpenSuspendModal, onSelectUserDetail]);

  // Keep drawer details synced with live user updates
  const liveSelectedUser = useMemo(() => {
    if (!selectedUserDetail) return null;
    return users.find((u) => u.uid === selectedUserDetail.uid) || selectedUserDetail;
  }, [selectedUserDetail, users]);

  // Derived real stats matching Dashboard
  const stats = useMemo(() => {
    const total = users.length;
    const verified = users.filter((u) => u.emailVerified).length;
    const activeRatio = total > 0 ? Math.round((metrics.activeAccounts / total) * 100) : 0;
    const verifiedRatio = total > 0 ? Math.round((verified / total) * 100) : 0;
    return { total, verified, activeRatio, verifiedRatio };
  }, [users, metrics.activeAccounts]);

  const roleByEmail = useMemo(() => {
    const map = new Map<string, AdminRoleAssignment>();
    for (const r of roles) {
      map.set(r.email.toLowerCase(), r);
    }
    return map;
  }, [roles]);

  const authPieSlices = adminCharts.users.userAuthAndStatusPie;
  const activityBars = useMemo(
    () =>
      adminCharts.users.userActivityBar.map((b) => ({
        ...b,
        displayLabel: isBn ? b.labelBn : b.labelEn,
      })),
    [adminCharts.users.userActivityBar, isBn]
  );
  const pageNumbers = buildPageNumbers(paginatedUsers.currentPage, paginatedUsers.totalPages);

  const syncSubtitle = useMemo(() => {
    if (isDemoMode) return isBn ? 'ডেমো ডিরেক্টরি' : 'Demo directory';
    if (directoryReadError) return isBn ? 'সিঙ্ক ত্রুটি' : 'Sync error';
    if (directorySyncStatus === 'loading') return isBn ? 'লোড হচ্ছে…' : 'Syncing…';
    if (directorySyncStatus === 'cached') return isBn ? 'ক্যাশ করা তালিকা' : 'Cached directory';
    return isBn ? 'ক্লাউড সিঙ্ক সক্রিয়' : 'Live cloud sync';
  }, [isDemoMode, directoryReadError, directorySyncStatus, isBn]);

  const resolveUserRoleMeta = (u: AdminUserDirectoryEntry) => {
    const existingRoleEntry = roleByEmail.get(u.email.toLowerCase());
    const currentUserRole: AdminRole | 'ordinary_worker' =
      existingRoleEntry?.role || (u.role && u.role !== 'user' ? u.role : 'ordinary_worker');
    const isSelfLocked =
      Boolean(actorUid && u.uid === actorUid) ||
      (Boolean(actorEmail.trim()) && u.email.toLowerCase() === actorEmail.toLowerCase());
    const isPrimaryLocked =
      u.email.toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase() ||
      Boolean(existingRoleEntry?.isPrimarySuperAdmin);
    const canEditRole =
      effectiveRole === 'super_admin' && !isSelfLocked && !isPrimaryLocked;
    return { currentUserRole, isSelfLocked, isPrimaryLocked, canEditRole };
  };

  return (
    <div data-testid="admin-users-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Live Subtitle + Actions                   */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'ব্যবহারকারী' : 'Users'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>
              {isBn
                ? `মোট ${fmt(stats.total)} জন নিবন্ধিত`
                : `${stats.total} registered accounts`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `আজ নতুন ${fmt(metrics.newRegistrationsToday)} জন`
                : `${metrics.newRegistrationsToday} new today`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                directoryReadError
                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                  : directorySyncStatus === 'live'
                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                  : ''
              }
            >
              {syncSubtitle}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="admin-refresh-users-btn"
            onClick={onRefreshUsers}
            disabled={isRefreshingUsers}
            aria-label={isBn ? 'ইউজারের তালিকা রিফ্রেশ করুন' : 'Refresh users'}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 ${
                isRefreshingUsers ? 'animate-spin' : ''
              }`}
            />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            data-testid="admin-users-export-btn"
            onClick={onExportReport}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
          </button>
        </div>
      </div>

      {/* Prominent Error / Offline Notice (Hidden when live & healthy to reduce noise) */}
      {!isDemoMode && (directoryReadError || directorySyncStatus === 'cached') && (
        <div
          data-testid="admin-directory-status-bar"
          className={`rounded-[16px] border px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
            directoryReadError
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-amber-50/75 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-semibold">
              {directoryReadError
                ? `${isBn ? directoryReadError.messageBn : directoryReadError.messageEn} [${directoryReadError.code}]`
                : isBn
                ? 'অফলাইন/ক্যাশ করা ইউজার তালিকা দেখানো হচ্ছে।'
                : 'Showing cached user directory (reconnecting…).'}
            </span>
          </div>
          {directoryReadError && (
            <button
              type="button"
              data-testid="admin-directory-retry-btn"
              onClick={onRefreshUsers}
              disabled={isRefreshingUsers}
              className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. 4 BALANCED KPI SUMMARY CARDS (Emerald + Neutral Zero Suspended)*/}
      {/* ================================================================= */}
      <div
        data-testid="admin-users-kpi-row"
        className="ss-kpi-grid-4"
      >
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট ইউজার' : 'Total Users'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(stats.total)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn ? `আজ নতুন +${fmt(metrics.newRegistrationsToday)}` : `+${metrics.newRegistrationsToday} today`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সক্রিয় অ্যাকাউন্ট' : 'Active Accounts'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(metrics.activeAccounts)}
            </p>
            <p className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
              {isBn ? `${fmt(stats.activeRatio)}% সক্রিয় হার` : `${stats.activeRatio}% active rate`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'ভেরিফাইড ইমেইল' : 'Verified Email'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(stats.verified)}
            </p>
            <p className="text-[11.5px] font-semibold text-teal-700 dark:text-teal-400 mt-1.5 tabular-nums">
              {isBn ? `${fmt(stats.verifiedRatio)}% যাচাইকৃত` : `${stats.verifiedRatio}% verified`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'স্থগিত অ্যাকাউন্ট' : 'Suspended'}
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                metrics.suspendedAccounts > 0
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {metrics.suspendedAccounts > 0 ? (
                <UserX className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </span>
          </div>
          <div>
            <p
              className={`text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight leading-none ${
                metrics.suspendedAccounts > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {fmt(metrics.suspendedAccounts)}
            </p>
            <p
              className={`text-[11.5px] font-semibold mt-1.5 ${
                metrics.suspendedAccounts > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {metrics.suspendedAccounts > 0
                ? isBn
                  ? 'পর্যালোচনা প্রয়োজন'
                  : 'Needs review'
                : isBn
                ? 'স্বাভাবিক'
                : 'Healthy'}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. COMPACT DUAL ANALYTICS ROW (Emerald Palette, Insight Titles)   */}
      {/* ================================================================= */}
      <div
        data-testid="admin-users-charts-row"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Auth & Status Donut */}
        <div
          data-testid="admin-users-auth-pie"
          className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
        >
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'লগইন মাধ্যম ও অবস্থা' : 'Sign-in & status mix'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? `মোট ${fmt(stats.total)} জন ব্যবহারকারীর বিভাজন`
                : `Breakdown across ${stats.total} accounts`}
            </p>
          </div>

          {authPieSlices.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              {isBn ? 'কোনো তথ্য নেই' : 'No data yet'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={authPieSlices}
                      dataKey="value"
                      nameKey={isBn ? 'nameBn' : 'nameEn'}
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={2.5}
                      cornerRadius={4}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {authPieSlices.map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        isBn
                          ? `${toBengaliDigits(Number(value) || 0)} জন`
                          : `${Number(value) || 0} users`,
                        String(name || ''),
                      ]}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                    {fmt(stats.total)}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    {isBn ? 'মোট ইউজার' : 'Total'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                {authPieSlices.map((slice) => (
                  <div key={slice.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {isBn ? slice.nameBn : slice.nameEn}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                        {fmt(slice.value)}{' '}
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                          {fmt(slice.percent)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(slice.value > 0 ? 5 : 0, Math.min(100, slice.percent))}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Account Health & Sync Bar Chart */}
        <div
          data-testid="admin-users-activity-bar"
          className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'যাচাইকরণ ও সিঙ্ক তুলনা' : 'Auth, verification & sync'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'লগইন মাধ্যম, ইমেইল যাচাই ও ক্লাউড সিঙ্কের সংখ্যা'
                  : 'User counts across auth provider, verification & sync status'}
              </p>
            </div>
          </div>

          <div className="h-[168px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activityBars}
                margin={{ top: 22, right: 8, left: -20, bottom: 2 }}
                barCategoryGap="22%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.2)"
                />
                <XAxis
                  dataKey="displayLabel"
                  interval={0}
                  tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => (isBn ? toBengaliDigits(Number(v) || 0) : String(v))}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [
                    isBn
                      ? `${toBengaliDigits(Number(value) || 0)} জন`
                      : `${Number(value) || 0} users`,
                    isBn ? 'ব্যবহারকারী' : 'Users',
                  ]}
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: '#f8fafc' }}
                />
                <Bar
                  dataKey="primaryValue"
                  radius={[10, 10, 0, 0]}
                  barSize={44}
                  isAnimationActive={false}
                >
                  {activityBars.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="primaryValue"
                    position="top"
                    content={({ x, y, width, value }) => {
                      const nx = Number(x) || 0;
                      const ny = Number(y) || 0;
                      const nw = Number(width) || 0;
                      const label = isBn
                        ? toBengaliDigits(Number(value) || 0)
                        : String(Number(value) || 0);
                      return (
                        <text
                          x={nx + nw / 2}
                          y={ny - 6}
                          textAnchor="middle"
                          className="fill-slate-700 dark:fill-slate-200 text-[12px] font-bold tabular-nums"
                        >
                          {label}
                        </text>
                      );
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4. DESIGNED SEARCH & FILTER BAR                                   */}
      {/* ================================================================= */}
      <div className={`${cardSurface} p-3.5 sm:p-4 space-y-3`}>
        <div className="flex flex-col xl:flex-row xl:items-center gap-2.5 sm:gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="admin-user-search"
              value={userSearch}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'নাম, ইমেইল বা ইউজার আইডি দিয়ে খুঁজুন…'
                  : 'Search by name, email, or UID…'
              }
              className="w-full min-h-[42px] pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800/80 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900 transition-colors"
            />
            {userSearch && (
              <button
                type="button"
                aria-label={isBn ? 'খোঁজা পরিষ্কার করুন' : 'Clear search'}
                onClick={() => onChangeSearch('')}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Segmented Status Filter */}
            <div
              role="tablist"
              aria-label={isBn ? 'অ্যাকাউন্ট স্ট্যাটাস ফিল্টার' : 'Filter by account status'}
              data-testid="admin-user-status-filter"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80"
            >
              {(
                [
                  { id: 'all', bn: 'সকল', en: 'All' },
                  { id: 'active', bn: 'সক্রিয়', en: 'Active' },
                  { id: 'suspended', bn: 'স্থগিত', en: 'Suspended' },
                ] as const
              ).map((opt) => {
                const active = userStatusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeStatusFilter(opt.id)}
                    className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {isBn ? opt.bn : opt.en}
                  </button>
                );
              })}
            </div>

            {/* New Today Toggle */}
            <button
              type="button"
              data-testid="admin-user-today-filter"
              onClick={onToggleTodayFilter}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                userRegistrationPeriod === 'today'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {isBn
                ? `আজকের নতুন (${fmt(metrics.newRegistrationsToday)})`
                : `Today (${metrics.newRegistrationsToday})`}
            </button>

            {/* Month Select */}
            <select
              aria-label={isBn ? 'নিবন্ধনের মাস' : 'Filter by registration month'}
              data-testid="admin-user-month-filter"
              value={userMonthFilter}
              onChange={(e) => onChangeMonthFilter(e.target.value)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="all">{isBn ? 'সকল মাস' : 'All Months'}</option>
              {availableRegistrationMonths.map((monthKey) => (
                <option key={monthKey} value={monthKey}>
                  {formatMonthLabel(monthKey, lang)}
                </option>
              ))}
            </select>

            {hasActiveUserFilters && (
              <button
                type="button"
                data-testid="admin-user-reset-filters"
                onClick={onResetFilters}
                className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isBn ? 'রিসেট' : 'Reset'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. USERS TABLE (DESKTOP) + STACKED CARDS (MOBILE 375px)           */}
      {/* ================================================================= */}
      <div className={`${cardSurface} overflow-hidden`}>
        {/* Mobile Stacked Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {paginatedUsers.items.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Users className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {isBn ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No matching users found'}
              </p>
              {hasActiveUserFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  {isBn ? 'ফিল্টার রিসেট করুন' : 'Reset filters'}
                </button>
              )}
            </div>
          ) : (
            paginatedUsers.items.map((u) => {
              const { currentUserRole } = resolveUserRoleMeta(u);
              const isSelected = liveSelectedUser?.uid === u.uid;
              return (
                <div
                  key={u.uid}
                  className={`p-4 space-y-3 transition-colors ${
                    isSelected ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                  }`}
                >
                  {/* Top Identity Row */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${getAvatarTone(
                          u.uid || u.displayName
                        )}`}
                      >
                        {getInitials(u.displayName)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white text-sm truncate">
                            {u.displayName}
                          </p>
                          {u.emailVerified && (
                            <CheckCircle2
                              aria-label={isBn ? 'ইমেইল যাচাইকৃত' : 'Email verified'}
                              className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0"
                            />
                          )}
                        </div>
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono truncate mt-0.5">
                          {maskEmailForAdmin(u.email)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 whitespace-nowrap ${
                        u.accountStatus === 'active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {u.accountStatus === 'active'
                        ? isBn
                          ? 'সক্রিয়'
                          : 'Active'
                        : isBn
                        ? 'স্থগিত'
                        : 'Suspended'}
                    </span>
                  </div>

                  {/* Metadata Chips Row */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {isBn ? 'ফ্রি প্ল্যান' : 'Free'}
                    </span>
                    {currentUserRole !== 'ordinary_worker' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {getRoleLabel(currentUserRole, isBn)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateWithWeekday(u.registeredAt, lang)}</span>
                    {u.registeredAt === todayISO && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {isBn ? 'নতুন' : 'New'}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Accessible 48px Touch-Target Actions */}
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      data-testid={`mobile-user-detail-btn-${u.uid}`}
                      onClick={() => onSelectUserDetail(u)}
                      className="flex-1 min-h-[48px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>{isBn ? 'বিস্তারিত' : 'Details'}</span>
                    </button>

                    <button
                      type="button"
                      aria-label={isBn ? 'রিকভারি লিংক পাঠান' : 'Send recovery link'}
                      title={isBn ? 'রিকভারি লিংক পাঠান' : 'Send recovery link'}
                      onClick={() => onTriggerSafeRecovery(u)}
                      className="w-12 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={updatingStatusUid === u.uid}
                      aria-label={
                        u.accountStatus === 'active'
                          ? isBn
                            ? 'সাসপেন্ড করুন'
                            : 'Suspend account'
                          : isBn
                          ? 'পুনরায় সক্রিয় করুন'
                          : 'Reactivate account'
                      }
                      title={
                        u.accountStatus === 'active'
                          ? isBn
                            ? 'সাসপেন্ড'
                            : 'Suspend'
                          : isBn
                          ? 'সক্রিয় করুন'
                          : 'Reactivate'
                      }
                      onClick={() => {
                        if (u.accountStatus === 'suspended') {
                          void onExecuteStatusChange(u, 'active');
                        } else {
                          onOpenSuspendModal(u);
                          onChangeSuspendReason('');
                        }
                      }}
                      className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60 transition-colors ${
                        u.accountStatus === 'active'
                          ? 'bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-400'
                          : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-400'
                      }`}
                    >
                      {u.accountStatus === 'active' ? (
                        <UserX className="w-4 h-4" />
                      ) : (
                        <UserCheck className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Premium Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold">
                <th className="py-3.5 pl-5 pr-3">{isBn ? 'ব্যবহারকারী' : 'User'}</th>
                <th className="py-3.5 px-3">{isBn ? 'প্ল্যান ও রোল' : 'Plan & Role'}</th>
                <th className="py-3.5 px-3">{isBn ? 'যোগদান' : 'Joined'}</th>
                <th className="py-3.5 px-3">{isBn ? 'যাচাই ও মাধ্যম' : 'Auth & Verify'}</th>
                <th className="py-3.5 px-3">{isBn ? 'স্ট্যাটাস' : 'Status'}</th>
                <th className="py-3.5 pl-3 pr-5 text-right">{isBn ? 'কার্যক্রম' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {paginatedUsers.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Users className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {isBn ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No matching users found'}
                      </p>
                      {hasActiveUserFilters && (
                        <button
                          type="button"
                          onClick={onResetFilters}
                          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {isBn ? 'ফিল্টার রিসেট করুন' : 'Reset filters'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedUsers.items.map((u) => {
                  const { currentUserRole } = resolveUserRoleMeta(u);
                  const isSelected = liveSelectedUser?.uid === u.uid;
                  return (
                    <tr
                      key={u.uid}
                      onClick={() => onSelectUserDetail(u)}
                      className={`group cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/55 dark:bg-emerald-950/25'
                          : 'hover:bg-[#F7FAF8] dark:hover:bg-slate-800/35'
                      }`}
                    >
                      {/* User Avatar + Name + Masked Email */}
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${getAvatarTone(
                              u.uid || u.displayName
                            )}`}
                          >
                            {getInitials(u.displayName)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-[13px] text-slate-900 dark:text-white truncate max-w-[200px]">
                                {u.displayName}
                              </span>
                              {u.registeredAt === todayISO && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200 text-[10px] font-bold shrink-0">
                                  {isBn ? 'নতুন' : 'New'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11.5px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                              {maskEmailForAdmin(u.email)}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Plan & Role Chips */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold">
                            {isBn ? 'ফ্রি' : 'Free'}
                          </span>
                          {currentUserRole !== 'ordinary_worker' && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                              {getRoleLabel(currentUserRole, isBn)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Joined Weekday + Date */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span className="text-[12.5px] font-medium text-slate-800 dark:text-slate-200 tabular-nums block">
                          {formatDateWithWeekday(u.registeredAt, lang)}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                          {isBn ? `শেষ: ${formatShortDate(u.lastSeenDate, lang)}` : `Seen: ${formatShortDate(u.lastSeenDate, lang)}`}
                        </span>
                      </td>

                      {/* Auth & Verification */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-[12px]">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {u.authProvider === 'google.com'
                              ? 'Google'
                              : isBn
                              ? 'ইমেইল'
                              : 'Email'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span
                            className={`font-semibold ${
                              u.emailVerified
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {u.emailVerified
                              ? isBn
                                ? 'ভেরিফাইড'
                                : 'Verified'
                              : isBn
                              ? 'অযাচাইকৃত'
                              : 'Unverified'}
                          </span>
                        </div>
                        <span className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500">
                          {maskUidForAdmin(u.uid)}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            u.accountStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {u.accountStatus === 'active'
                            ? isBn
                              ? 'সক্রিয়'
                              : 'Active'
                            : isBn
                            ? 'স্থগিত'
                            : 'Suspended'}
                        </span>
                        {u.suspensionReason && (
                          <p className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-0.5 max-w-[160px] truncate">
                            {u.suspensionReason}
                          </p>
                        )}
                      </td>

                      {/* Icon Actions */}
                      <td
                        className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            data-testid={`user-detail-btn-${u.uid}`}
                            aria-label={isBn ? 'বিস্তারিত দেখুন' : 'View details'}
                            title={isBn ? 'বিস্তারিত দেখুন' : 'View details'}
                            onClick={() => onSelectUserDetail(u)}
                            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-300 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            aria-label={isBn ? 'রিকভারি লিংক পাঠান' : 'Send recovery link'}
                            title={isBn ? 'রিকভারি লিংক পাঠান' : 'Send recovery link'}
                            onClick={() => onTriggerSafeRecovery(u)}
                            className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-teal-700 hover:bg-teal-50 dark:text-slate-400 dark:hover:text-teal-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            data-testid={`toggle-suspend-${u.uid}`}
                            disabled={updatingStatusUid === u.uid}
                            aria-label={
                              u.accountStatus === 'active'
                                ? isBn
                                  ? 'সাসপেন্ড করুন'
                                  : 'Suspend user'
                                : isBn
                                ? 'পুনরায় সক্রিয় করুন'
                                : 'Reactivate user'
                            }
                            title={
                              u.accountStatus === 'active'
                                ? isBn
                                  ? 'সাসপেন্ড'
                                  : 'Suspend'
                                : isBn
                                ? 'সক্রিয় করুন'
                                : 'Reactivate'
                            }
                            onClick={() => {
                              if (u.accountStatus === 'suspended') {
                                void onExecuteStatusChange(u, 'active');
                              } else {
                                onOpenSuspendModal(u);
                                onChangeSuspendReason('');
                              }
                            }}
                            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                              u.accountStatus === 'active'
                                ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40'
                                : 'text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            {u.accountStatus === 'active' ? (
                              <UserX className="w-4 h-4" />
                            ) : (
                              <UserCheck className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Designed Pagination Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span data-testid="admin-user-pagination-summary" className="tabular-nums font-medium">
            {isBn
              ? `দেখানো হচ্ছে ${fmt(paginatedUsers.startIndex)}–${fmt(paginatedUsers.endIndex)} / মোট ${fmt(paginatedUsers.totalItems)} জন`
              : `Showing ${paginatedUsers.startIndex}–${paginatedUsers.endIndex} of ${paginatedUsers.totalItems} users`}
          </span>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
            <label className="inline-flex items-center gap-1.5">
              <span>{isBn ? 'প্রতি পৃষ্ঠা:' : 'Rows:'}</span>
              <select
                aria-label={isBn ? 'প্রতি পৃষ্ঠায় ইউজার সংখ্যা' : 'Users per page'}
                data-testid="admin-user-page-size"
                value={userPageSize}
                onChange={(e) => onChangePageSize(Number(e.target.value) || 10)}
                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value={5}>{isBn ? '৫' : '5'}</option>
                <option value={10}>{isBn ? '১০' : '10'}</option>
                <option value={25}>{isBn ? '২৫' : '25'}</option>
                <option value={50}>{isBn ? '৫০' : '50'}</option>
              </select>
            </label>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label={isBn ? 'পূর্ববর্তী পৃষ্ঠা' : 'Previous page'}
                disabled={paginatedUsers.currentPage <= 1}
                onClick={() => onChangePage(Math.max(1, paginatedUsers.currentPage - 1))}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {pageNumbers.map((num, i) => {
                const prev = pageNumbers[i - 1];
                const showEllipsis = prev && num - prev > 1;
                const active = num === paginatedUsers.currentPage;
                return (
                  <React.Fragment key={num}>
                    {showEllipsis && (
                      <span className="px-1 text-slate-400 select-none">…</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onChangePage(num)}
                      className={`min-w-[34px] h-9 px-2 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {fmt(num)}
                    </button>
                  </React.Fragment>
                );
              })}

              <button
                type="button"
                aria-label={isBn ? 'পরবর্তী পৃষ্ঠা' : 'Next page'}
                disabled={paginatedUsers.currentPage >= paginatedUsers.totalPages}
                onClick={() =>
                  onChangePage(Math.min(paginatedUsers.totalPages, paginatedUsers.currentPage + 1))
                }
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 6. PREMIUM SLIDE-OVER DETAIL DRAWER (Desktop + Mobile Sheet)      */}
      {/* ================================================================= */}
      {liveSelectedUser && (
        <div
          className={`fixed inset-x-0 bottom-0 ${testBarOffsetClass} z-50 flex justify-end`}
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? 'ব্যবহারকারীর বিস্তারিত তথ্য' : 'User details drawer'}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={() => onSelectUserDetail(null)}
          />

          {/* Drawer Panel */}
          <div
            data-testid={`user-detail-panel-${liveSelectedUser.uid}`}
            className="relative z-10 w-full max-w-[440px] h-full bg-white dark:bg-slate-900 shadow-2xl border-l border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0 bg-[#F8FAF9] dark:bg-slate-900">
              <div className="flex items-center gap-3.5 min-w-0">
                <span
                  className={`w-12 h-12 rounded-2xl text-sm font-bold flex items-center justify-center shrink-0 ${getAvatarTone(
                    liveSelectedUser.uid || liveSelectedUser.displayName
                  )}`}
                >
                  {getInitials(liveSelectedUser.displayName)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h3 className="text-[17px] font-bold text-slate-900 dark:text-white truncate">
                      {liveSelectedUser.displayName}
                    </h3>
                    {liveSelectedUser.emailVerified && (
                      <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {maskEmailForAdmin(liveSelectedUser.email)}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold ${
                        liveSelectedUser.accountStatus === 'active'
                          ? 'bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-rose-100/80 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                      }`}
                    >
                      {liveSelectedUser.accountStatus === 'active'
                        ? isBn
                          ? 'সক্রিয়'
                          : 'Active'
                        : isBn
                        ? 'স্থগিত'
                        : 'Suspended'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                      {isBn ? 'ফ্রি প্ল্যান' : 'Free tier'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                aria-label={isBn ? 'ড্রয়ার বন্ধ করুন' : 'Close drawer'}
                onClick={() => onSelectUserDetail(null)}
                className="w-10 h-10 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {/* Account Metadata Grid */}
              <div className="space-y-2.5">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'অ্যাকাউন্ট তথ্য' : 'Account details'}
                </h4>
                <dl className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'ইউজার আইডি' : 'User ID'}
                    </dt>
                    <dd className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {maskUidForAdmin(liveSelectedUser.uid)}
                    </dd>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'লগইন মাধ্যম' : 'Auth provider'}
                    </dt>
                    <dd className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {liveSelectedUser.authProvider === 'google.com'
                        ? 'Google'
                        : isBn
                        ? 'ইমেইল / পাসওয়ার্ড'
                        : 'Email / Password'}
                    </dd>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'যোগদানের দিন' : 'Joined'}
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {formatDateWithWeekday(liveSelectedUser.registeredAt, lang)}
                    </dd>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'সর্বশেষ সক্রিয়' : 'Last seen'}
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {formatShortDate(liveSelectedUser.lastSeenDate, lang)}
                    </dd>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'ক্লাউড সিঙ্ক' : 'Sync status'}
                    </dt>
                    <dd
                      className={`font-bold mt-0.5 ${
                        liveSelectedUser.offlineSyncState === 'synced'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : liveSelectedUser.offlineSyncState === 'pending'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {liveSelectedUser.offlineSyncState === 'synced'
                        ? isBn
                          ? 'সিঙ্ক সম্পন্ন'
                          : 'Synced'
                        : liveSelectedUser.offlineSyncState === 'pending'
                        ? isBn
                          ? 'অপেক্ষমাণ'
                          : 'Pending'
                        : isBn
                        ? 'সিঙ্ক ত্রুটি'
                        : 'Error'}
                    </dd>
                  </div>

                  <div className="p-3 rounded-xl bg-[#F4F7F5] dark:bg-slate-800/55">
                    <dt className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isBn ? 'ভাষা ও সংস্করণ' : 'Locale & app'}
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate font-mono">
                      {liveSelectedUser.language === 'bn' ? 'BN' : 'EN'} · {liveSelectedUser.appVersion}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Role Management (Higher authority only; self & primary locked) */}
              {(() => {
                const { currentUserRole, isSelfLocked, isPrimaryLocked, canEditRole } =
                  resolveUserRoleMeta(liveSelectedUser);
                return (
                  <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-[13px] font-bold text-slate-900 dark:text-white">
                          {isBn ? 'অ্যাকাউন্ট রোল ও অধিকার' : 'Role & permissions'}
                        </h4>
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {isSelfLocked
                            ? isBn
                              ? 'নিরাপত্তার জন্য নিজের রোল পরিবর্তন লক করা আছে।'
                              : 'Your own role is locked for security.'
                            : isPrimaryLocked
                            ? isBn
                              ? 'প্রাথমিক সুপার অ্যাডমিনের রোল লক করা আছে।'
                              : 'Primary Super Admin role is locked.'
                            : effectiveRole !== 'super_admin'
                            ? isBn
                              ? 'শুধুমাত্র সুপার অ্যাডমিন রোল পরিবর্তন করতে পারবেন।'
                              : 'Only a Super Admin can change roles.'
                            : isBn
                            ? 'রোল পরিবর্তন তাৎক্ষণিকভাবে অডিট লগে সংরক্ষিত হয়।'
                            : 'Role changes are logged in the audit trail.'}
                        </p>
                      </div>
                      {!canEditRole && (
                        <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                    </div>

                    {canEditRole ? (
                      <select
                        data-testid={`user-role-select-${liveSelectedUser.uid}`}
                        value={currentUserRole}
                        onChange={(e) =>
                          onChangeDirectoryUserRole(
                            liveSelectedUser,
                            e.target.value as AdminRole | 'ordinary_worker'
                          )
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 cursor-pointer"
                      >
                        <option value="ordinary_worker">
                          {isBn ? 'সাধারণ ইউজার' : 'Ordinary Worker'}
                        </option>
                        <option value="support_moderator">
                          {isBn ? 'সাপোর্ট মডারেটর' : 'Support Moderator'}
                        </option>
                        <option value="admin">{isBn ? 'অ্যাডমিন' : 'Admin'}</option>
                        <option value="super_admin">
                          {isBn ? 'সুপার অ্যাডমিন' : 'Super Admin'}
                        </option>
                      </select>
                    ) : (
                      <div className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        <span>{getRoleLabel(currentUserRole, isBn)}</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Status Timeline */}
              <div className="space-y-3">
                <h4 className="text-[13px] font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>{isBn ? 'স্ট্যাটাস টাইমলাইন' : 'Status timeline'}</span>
                </h4>

                <ol className="relative space-y-0">
                  {liveSelectedUser.statusHistory.map((h, idx) => (
                    <li
                      key={`${h.changedAt}-${idx}`}
                      className="relative pl-8 pb-4 flex flex-col gap-0.5"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute left-[10px] top-6 bottom-0 w-px bg-slate-200 dark:bg-slate-800"
                      />
                      <span
                        className={`absolute left-0 top-0.5 w-5 h-5 rounded-full border flex items-center justify-center ${
                          h.status === 'active'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-400'
                            : 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-400'
                        }`}
                      >
                        {h.status === 'active' ? (
                          <UserCheck className="w-3 h-3" />
                        ) : (
                          <UserX className="w-3 h-3" />
                        )}
                      </span>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {h.status === 'active'
                            ? isBn
                              ? 'অ্যাকাউন্ট সক্রিয়'
                              : 'Account reactivated'
                            : isBn
                            ? 'অ্যাকাউন্ট স্থগিত'
                            : 'Account suspended'}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {formatShortDate(h.changedAt, lang)}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
                        {h.reason}
                      </p>
                      <span className="text-[10.5px] text-slate-400 dark:text-slate-500">
                        {isBn ? `পরিবর্তনকারী: ${h.changedBy}` : `By ${h.changedBy}`}
                      </span>
                    </li>
                  ))}

                  {/* Initial Registration Node (Always truthful from registeredAt) */}
                  <li className="relative pl-8 flex flex-col gap-0.5">
                    <span className="absolute left-0 top-0.5 w-5 h-5 rounded-full border bg-teal-50 border-teal-200 text-teal-700 dark:bg-teal-950/60 dark:border-teal-800 dark:text-teal-400 flex items-center justify-center">
                      <CheckCircle2 className="w-3 h-3" />
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {isBn ? 'অ্যাকাউন্ট নিবন্ধিত হয়েছে' : 'Account created'}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatDateWithWeekday(liveSelectedUser.registeredAt, lang)}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                      {liveSelectedUser.authProvider === 'google.com'
                        ? isBn
                          ? 'Google সাইন-ইন দিয়ে নিবন্ধিত'
                          : 'Registered via Google Sign-In'
                        : isBn
                        ? 'ইমেইল ও পাসওয়ার্ড দিয়ে নিবন্ধিত'
                        : 'Registered with email & password'}
                    </p>
                  </li>
                </ol>
              </div>
            </div>

            {/* Sticky Drawer Footer Actions */}
            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2.5 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => onTriggerSafeRecovery(liveSelectedUser)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <span>{isBn ? 'রিকভারি লিংক' : 'Recovery'}</span>
              </button>

              <button
                type="button"
                disabled={updatingStatusUid === liveSelectedUser.uid}
                onClick={() => {
                  if (liveSelectedUser.accountStatus === 'suspended') {
                    void onExecuteStatusChange(liveSelectedUser, 'active');
                  } else {
                    onOpenSuspendModal(liveSelectedUser);
                    onChangeSuspendReason('');
                  }
                }}
                className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${
                  liveSelectedUser.accountStatus === 'active'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                {liveSelectedUser.accountStatus === 'active' ? (
                  <>
                    <UserX className="w-4 h-4" />
                    <span>{isBn ? 'সাসপেন্ড' : 'Suspend'}</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>{isBn ? 'সক্রিয় করুন' : 'Reactivate'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 7. CONFIRMATION MODAL FOR SUSPEND / REACTIVATE                    */}
      {/* ================================================================= */}
      {suspendModalUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {suspendModalUser.accountStatus === 'active'
                    ? isBn
                      ? 'অ্যাকাউন্ট সাসপেন্ড নিশ্চিতকরণ'
                      : 'Confirm Account Suspension'
                    : isBn
                    ? 'অ্যাকাউন্ট সক্রিয় নিশ্চিতকরণ'
                    : 'Confirm Account Reactivation'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {suspendModalUser.displayName} ({maskEmailForAdmin(suspendModalUser.email)})
                </p>
              </div>
              <button
                type="button"
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                onClick={() => onOpenSuspendModal(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onConfirmStatusModalSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'কারণ / নোট (ঐচ্ছিক)' : 'Reason / Note (Optional)'}
                </label>
                <textarea
                  rows={3}
                  data-testid="suspend-reason-input"
                  value={suspendReasonInput}
                  onChange={(e) => onChangeSuspendReason(e.target.value)}
                  placeholder={
                    isBn
                      ? 'চাইলে সংক্ষিপ্ত কারণ লিখুন (না লিখলেও চলবে)…'
                      : 'Optional short note…'
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 p-3 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={Boolean(updatingStatusUid)}
                  onClick={() => onOpenSuspendModal(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={Boolean(updatingStatusUid)}
                  data-testid="confirm-suspend-submit"
                  className={`min-h-[40px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                    suspendModalUser.accountStatus === 'active'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {updatingStatusUid
                    ? isBn
                      ? 'সংরক্ষণ হচ্ছে…'
                      : 'Saving…'
                    : suspendModalUser.accountStatus === 'active'
                    ? isBn
                      ? 'সাসপেন্ড নিশ্চিত করুন'
                      : 'Confirm Suspend'
                    : isBn
                    ? 'সক্রিয় নিশ্চিত করুন'
                    : 'Confirm Reactivate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersSection;
