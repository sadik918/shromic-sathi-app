import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  History,
  KeyRound,
  Megaphone,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserCog,
  UserX,
  Users,
} from 'lucide-react';
import type { Language } from '../types';
import type {
  AdminAuditLog,
  AdminSectionId,
  AdminStoreState,
  AuditActionType,
} from '../utils/adminLogic';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';
import { toBengaliDigits } from '../utils/calculations';

type RangeKey = '7d' | '30d' | '90d' | 'all';
type BreakdownTab = 'auth' | 'verified' | 'support';

export interface AdminOverviewMetrics {
  totalRegisteredUsers: number;
  newRegistrationsToday: number;
  newRegistrationsThisMonth: number;
  activeAccounts: number;
  suspendedAccounts: number;
  pendingSupportTickets: number;
  unresolvedTechnicalIssues: number;
  announcementsPublished: number;
}

export interface AdminOverviewSectionProps {
  store: AdminStoreState;
  metrics: AdminOverviewMetrics;
  adminCharts: AdminDashboardChartsData;
  lang: Language;
  todayISO: string;
  isOnline: boolean;
  isRefreshingUsers: boolean;
  onRefreshUsers: () => void;
  onExportReport: () => void;
  onRunHealthCheck: () => void;
  onNavigateSection: (sec: AdminSectionId) => void;
  onOpenSecuritySettings: () => void;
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

const RANGE_META: Array<{ id: RangeKey; bn: string; en: string; days: number | null }> = [
  { id: '7d', bn: '৭ দিন', en: '7D', days: 7 },
  { id: '30d', bn: '৩০ দিন', en: '30D', days: 30 },
  { id: '90d', bn: '৯০ দিন', en: '90D', days: 90 },
  { id: 'all', bn: 'সব সময়', en: 'All', days: null },
];

const AUDIT_ACTION_BN: Record<AuditActionType, string> = {
  admin_login: 'অ্যাডমিন পোর্টালে লগইন সম্পন্ন',
  admin_login_failed: 'অ্যাডমিন লগইন প্রচেষ্টা ব্যর্থ',
  admin_login_denied: 'অনুমতিবিহীন লগইন প্রচেষ্টা বাতিল',
  admin_session_timeout: 'নিষ্ক্রিয়তার কারণে সেশন শেষ',
  password_reset_blocked: 'পাসওয়ার্ড রিসেট অনুরোধ বন্ধ করা হয়েছে',
  password_reset_alert: 'পাসওয়ার্ড রিসেট নিরাপত্তা সতর্কতা',
  reauth_verified: 'পুনঃযাচাইকরণ সফল হয়েছে',
  user_suspended: 'ব্যবহারকারী অ্যাকাউন্ট স্থগিত',
  user_reactivated: 'ব্যবহারকারী অ্যাকাউন্ট পুনরায় চালু',
  account_recovery_triggered: 'অ্যাকাউন্ট পুনরুদ্ধার প্রক্রিয়া চালু',
  role_updated: 'অ্যাডমিন রোল পরিবর্তন',
  announcement_published: 'নতুন ঘোষণা প্রকাশিত',
  announcement_archived: 'ঘোষণা আর্কাইভ করা হয়েছে',
  config_updated: 'অ্যাপ সেটিংস হালনাগাদ',
  policy_updated: 'বেতন ও ওভারটাইম নীতিমালা হালনাগাদ',
  ticket_assigned: 'সাপোর্ট টিকিট দায়িত্ব প্রদান',
  ticket_status_updated: 'সাপোর্ট টিকিটের অবস্থা পরিবর্তন',
  error_resolved: 'সিস্টেম ত্রুটি সমাধানকৃত',
  backup_verified: 'ডাটাবেস ব্যাকআপ যাচাই সম্পন্ন',
  account_security_updated: 'অ্যাকাউন্ট নিরাপত্তা তথ্য হালনাগাদ',
};

const AUDIT_ACTION_EN: Record<AuditActionType, string> = {
  admin_login: 'Admin portal sign-in',
  admin_login_failed: 'Failed admin sign-in attempt',
  admin_login_denied: 'Unauthorized sign-in blocked',
  admin_session_timeout: 'Session ended due to inactivity',
  password_reset_blocked: 'Password reset request blocked',
  password_reset_alert: 'Password reset security alert',
  reauth_verified: 'Re-authentication verified',
  user_suspended: 'User account suspended',
  user_reactivated: 'User account reactivated',
  account_recovery_triggered: 'Account recovery initiated',
  role_updated: 'Admin role updated',
  announcement_published: 'Announcement published',
  announcement_archived: 'Announcement archived',
  config_updated: 'App settings updated',
  policy_updated: 'Wage policy updated',
  ticket_assigned: 'Support ticket assigned',
  ticket_status_updated: 'Support ticket status updated',
  error_resolved: 'System issue resolved',
  backup_verified: 'Database backup verified',
  account_security_updated: 'Account security updated',
};

function parseDateMs(raw?: string): number | null {
  if (!raw) return null;
  const iso = raw.length === 10 ? `${raw}T00:00:00Z` : raw;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

function formatDateDisplay(raw: string, lang: Language): string {
  const datePart = (raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return lang === 'bn' ? toBengaliDigits(datePart) : datePart;
  }
  const [y, m, d] = datePart.split('-').map(Number);
  const bnMonths = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্ট', 'অক্টো', 'নভে', 'ডিসে'];
  const enMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (lang === 'bn') {
    return `${toBengaliDigits(d)} ${bnMonths[(m - 1) % 12]} ${toBengaliDigits(y)}`;
  }
  return `${d} ${enMonths[(m - 1) % 12]} ${y}`;
}

function buildSparklinePoints(values: number[], width = 88, height = 28): string {
  if (values.length === 0) return '';
  if (values.length === 1) {
    return `0,${height - 6} ${width},${height - 6}`;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const padY = 4;
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y =
        span === 0
          ? height / 2
          : padY + (1 - (v - min) / span) * (height - padY * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function getAuditVisual(log: AdminAuditLog) {
  if (log.outcome === 'denied' || log.outcome === 'failed' || log.actionType === 'user_suspended') {
    return {
      icon: <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />,
      dotBg: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800/80',
      chipCls: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50',
      chipBn: log.outcome === 'denied' ? 'অনুমতি নেই' : 'ব্যর্থ',
      chipEn: log.outcome === 'denied' ? 'Denied' : 'Failed',
    };
  }
  if (
    log.actionType === 'password_reset_alert' ||
    log.actionType === 'password_reset_blocked' ||
    log.actionType === 'admin_session_timeout'
  ) {
    return {
      icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
      dotBg: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/80',
      chipCls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
      chipBn: 'সতর্কতা',
      chipEn: 'Alert',
    };
  }
  if (
    log.actionType === 'config_updated' ||
    log.actionType === 'policy_updated' ||
    log.actionType === 'role_updated'
  ) {
    return {
      icon: <UserCog className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />,
      dotBg: 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800/80',
      chipCls: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50',
      chipBn: 'হালনাগাদ',
      chipEn: 'Updated',
    };
  }
  if (log.actionType === 'account_security_updated' || log.actionType === 'reauth_verified') {
    return {
      icon: <KeyRound className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />,
      dotBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/80',
      chipCls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
      chipBn: 'নিরাপদ',
      chipEn: 'Verified',
    };
  }
  return {
    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />,
    dotBg: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800/80',
    chipCls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
    chipBn: 'সম্পন্ন',
    chipEn: 'Success',
  };
}

function getBanglaActivityTitle(log: AdminAuditLog): string {
  const mapped = AUDIT_ACTION_BN[log.actionType];
  if (mapped) return mapped;
  return /[\u0980-\u09FF]/.test(log.targetLabel) ? log.targetLabel : 'অ্যাডমিন কার্যক্রম সম্পন্ন';
}

function getBanglaActivityDetail(log: AdminAuditLog): string {
  if (/[\u0980-\u09FF]/.test(log.reason)) return log.reason;
  const actor = log.actorName || 'অ্যাডমিন';
  if (log.actionType === 'admin_login') {
    return `${actor} নিরাপদে অ্যাডমিন পোর্টালে প্রবেশ করেছেন।`;
  }
  if (log.actionType === 'backup_verified') {
    return `${actor} ক্লাউড ডাটাবেস ও সিঙ্ক অবস্থা যাচাই করেছেন।`;
  }
  if (log.actionType === 'admin_session_timeout') {
    return '৩০ মিনিট নিষ্ক্রিয় থাকার কারণে অ্যাডমিন সেশন বন্ধ হয়েছে।';
  }
  if (log.actionType === 'password_reset_alert') {
    return 'পাসওয়ার্ড রিসেট সতর্কতা পর্যালোচনা ও নিষ্পত্তি করা হয়েছে।';
  }
  if (log.actionType === 'role_updated') {
    return `${actor} একজন ব্যবহারকারীর অ্যাডমিন রোল পরিবর্তন করেছেন।`;
  }
  if (log.actionType === 'user_suspended') {
    return `${actor} নীতিমালা অনুযায়ী একটি অ্যাকাউন্ট স্থগিত করেছেন।`;
  }
  if (log.actionType === 'user_reactivated') {
    return `${actor} স্থগিত অ্যাকাউন্টটি পুনরায় চালু করেছেন।`;
  }
  if (log.actionType === 'announcement_published') {
    return `${actor} ব্যবহারকারীদের জন্য নতুন ঘোষণা প্রকাশ করেছেন।`;
  }
  if (log.actionType === 'announcement_archived') {
    return `${actor} একটি ঘোষণা আর্কাইভ তালিকায় সরিয়েছেন।`;
  }
  if (log.actionType === 'account_security_updated') {
    return `${actor} অ্যাডমিন অ্যাকাউন্টের নিরাপত্তা তথ্য হালনাগাদ করেছেন।`;
  }
  return `${actor} কর্তৃক কার্যক্রমটি সফলভাবে রেকর্ড হয়েছে।`;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  store,
  metrics,
  adminCharts,
  lang,
  todayISO,
  isOnline,
  isRefreshingUsers,
  onRefreshUsers,
  onExportReport,
  onRunHealthCheck,
  onNavigateSection,
  onOpenSecuritySettings,
}) => {
  const [range, setRange] = useState<RangeKey>('30d');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('auth');

  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? toBengaliDigits(n) : String(n));

  const anchorMs = useMemo(() => {
    const parsed = parseDateMs(todayISO);
    return parsed ?? Date.now();
  }, [todayISO]);

  const activeRangeMeta = RANGE_META.find((r) => r.id === range) || RANGE_META[1];

  // Real period deltas computed from user registration & ticket timestamps (never fabricated)
  const periodStats = useMemo(() => {
    const days = activeRangeMeta.days;
    const msPerDay = 86_400_000;
    const currentStart = days ? anchorMs - days * msPerDay : null;
    const prevStart = days ? anchorMs - days * 2 * msPerDay : null;

    let currentUsers = 0;
    let prevUsers = 0;
    let currentTickets = 0;
    let prevTickets = 0;

    for (const u of store.users) {
      const t = u.createdAtMs ?? parseDateMs(u.registeredAt);
      if (t === null) continue;
      if (currentStart === null) {
        currentUsers += 1;
      } else if (t >= currentStart && t <= anchorMs + msPerDay) {
        currentUsers += 1;
      } else if (prevStart !== null && t >= prevStart && t < currentStart) {
        prevUsers += 1;
      }
    }

    for (const tk of store.tickets) {
      const t = parseDateMs(tk.createdAt);
      if (t === null) continue;
      if (currentStart === null) {
        currentTickets += 1;
      } else if (t >= currentStart && t <= anchorMs + msPerDay) {
        currentTickets += 1;
      } else if (prevStart !== null && t >= prevStart && t < currentStart) {
        prevTickets += 1;
      }
    }

    // Build real 6-bucket sparklines from actual user & ticket timestamps
    const trendPoints = adminCharts.overview.monthlyGrowthTrend;
    const usersSpark = trendPoints.map((pt) => pt.activeWorkers);
    const activeSpark = trendPoints.map((pt) => pt.activeWorkers);

    const ticketSpark = trendPoints.map((pt) =>
      store.tickets.filter((tk) => (tk.createdAt || '').slice(0, 7) <= pt.monthKey).length
    );

    const activeRatio =
      metrics.totalRegisteredUsers > 0
        ? Math.round((metrics.activeAccounts / metrics.totalRegisteredUsers) * 100)
        : 0;

    return {
      currentUsers,
      prevUsers,
      userDelta: currentUsers - prevUsers,
      currentTickets,
      prevTickets,
      ticketDelta: currentTickets - prevTickets,
      usersSpark,
      activeSpark,
      ticketSpark,
      activeRatio,
    };
  }, [activeRangeMeta.days, anchorMs, store.users, store.tickets, adminCharts.overview.monthlyGrowthTrend, metrics.totalRegisteredUsers, metrics.activeAccounts]);

  // Consolidated 3-in-1 breakdown data (single source of truth from adminCharts.overview)
  const activeBreakdown = useMemo(() => {
    if (breakdownTab === 'auth') {
      return {
        slices: adminCharts.overview.wageBreakdownPie,
        centerVal: fmt(metrics.totalRegisteredUsers),
        centerLabel: isBn ? 'মোট ইউজার' : 'Total Users',
        unit: isBn ? ' জন' : ' users',
        subtitle: isBn
          ? 'লগইন মাধ্যম ও অ্যাকাউন্টের অবস্থা'
          : 'Sign-in method & account status',
      };
    }
    if (breakdownTab === 'verified') {
      const verifiedCount = store.users.filter((u) => u.emailVerified).length;
      const pct =
        store.users.length > 0 ? Math.round((verifiedCount / store.users.length) * 100) : 0;
      return {
        slices: adminCharts.overview.industrialZonePie,
        centerVal: `${fmt(pct)}%`,
        centerLabel: isBn ? 'ভেরিফাইড হার' : 'Verified Rate',
        unit: isBn ? ' জন' : ' users',
        subtitle: isBn
          ? `মোট ${fmt(store.users.length)} জন ব্যবহারকারীর ইমেইল যাচাই`
          : `Email verification across ${store.users.length} accounts`,
      };
    }
    const totalSupportItems = store.tickets.length + store.announcements.length;
    return {
      slices: adminCharts.overview.shiftDistributionPie,
      centerVal: fmt(totalSupportItems),
      centerLabel: isBn ? 'টিকিট ও নোটিশ' : 'Tickets & Notices',
      unit: isBn ? 'টি' : '',
      subtitle: isBn
        ? `${fmt(store.tickets.length)}টি টিকিট · ${fmt(store.announcements.length)}টি নোটিশ`
        : `${store.tickets.length} tickets · ${store.announcements.length} notices`,
    };
  }, [breakdownTab, adminCharts.overview, metrics.totalRegisteredUsers, store.users, store.tickets.length, store.announcements.length, isBn]);

  // Growth trend chart data + latest annotated point + plain-language insight
  const growthChart = useMemo(() => {
    const raw = adminCharts.overview.monthlyGrowthTrend;
    const rows = raw.map((pt) => ({
      ...pt,
      displayMonth: isBn ? pt.labelBn : pt.labelEn,
    }));
    const hasData = rows.some((r) => r.activeWorkers > 0 || r.newRegistrations > 0);
    const latest = rows[rows.length - 1];
    const previous = rows[rows.length - 2];
    const monthlyDiff = latest && previous ? latest.activeWorkers - previous.activeWorkers : 0;
    const insightBn = !hasData
      ? 'প্রকৃত রেজিস্ট্রেশন যুক্ত হলে এখানে মাসভিত্তিক প্রবৃদ্ধি দেখা যাবে।'
      : `চলতি মাসে নতুন +${toBengaliDigits(latest?.newRegistrations ?? 0)} জন যুক্ত হয়েছেন; মোট সক্রিয় অ্যাকাউন্ট ${toBengaliDigits(periodStats.activeRatio)}%।`;
    const insightEn = !hasData
      ? 'Monthly growth trend will populate once real registrations arrive.'
      : `+${latest?.newRegistrations ?? 0} new signups this month · ${periodStats.activeRatio}% active account rate.`;

    return { rows, hasData, latest, monthlyDiff, insightBn, insightEn };
  }, [adminCharts.overview.monthlyGrowthTrend, isBn, periodStats.activeRatio]);

  // Registration cohort bar data (emerald monochrome progression, thick labeled bars)
  const cohortChart = useMemo(() => {
    const palette = ['#047857', '#0D9488', '#34D399'];
    const rows = adminCharts.overview.cohortRegistrationBar.map((b, idx) => ({
      ...b,
      displayLabel: isBn ? b.labelBn : b.labelEn,
      color: palette[idx % palette.length],
    }));
    const total = rows.reduce((s, r) => s + r.primaryValue, 0);
    const nonZeroCount = rows.filter((r) => r.primaryValue > 0).length;
    return { rows, total, nonZeroCount };
  }, [adminCharts.overview.cohortRegistrationBar, isBn]);

  // Deduplicated recent activity timeline (Bangla-only when lang === 'bn')
  const recentActivity = useMemo(() => {
    const seen = new Set<string>();
    const out: AdminAuditLog[] = [];
    for (const log of store.auditLogs) {
      const key = `${log.actionType}|${log.targetId}|${(log.timestamp || '').slice(0, 16)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(log);
      if (out.length >= 6) break;
    }
    return out;
  }, [store.auditLogs]);

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  return (
    <div data-testid="admin-overview-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Subtitle + Range Selector + Actions       */}
      {/* ================================================================= */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'ড্যাশবোর্ড' : 'Dashboard'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              {isBn
                ? 'প্ল্যাটফর্মের সারসংক্ষেপ ও প্রবৃদ্ধি'
                : 'Platform overview & growth insights'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDateDisplay(todayISO, lang)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn ? activeRangeMeta.bn : `Last ${activeRangeMeta.en}`}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Date-range segmented selector */}
          <div
            role="tablist"
            aria-label={isBn ? 'সময়সীমা নির্বাচন' : 'Select date range'}
            className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03)]"
          >
            {RANGE_META.map((item) => {
              const active = range === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`admin-range-${item.id}`}
                  onClick={() => setRange(item.id)}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isBn ? item.bn : item.en}
                </button>
              );
            })}
          </div>

          {/* Refresh */}
          <button
            type="button"
            data-testid="admin-overview-refresh-btn"
            onClick={onRefreshUsers}
            disabled={isRefreshingUsers}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 ${
                isRefreshingUsers ? 'animate-spin' : ''
              }`}
            />
            <span className="hidden sm:inline">{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>

          {/* Export primary action */}
          <button
            type="button"
            data-testid="admin-overview-export-btn"
            onClick={onExportReport}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 HERO KPI CARDS (Total, Active, Pending Support, MRR)         */}
      {/* ================================================================= */}
      <div
        data-testid="admin-overview-hero-kpis"
        className="ss-kpi-grid-4"
      >
        {/* KPI 1: Total Users */}
        <button
          type="button"
          onClick={() => onNavigateSection('users')}
          className={`${cardSurface} text-left p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
              {isBn ? 'মোট ইউজার' : 'Total Users'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                {fmt(metrics.totalRegisteredUsers)}
              </p>
              <p
                className={`text-[11.5px] font-semibold mt-2 tabular-nums ${
                  periodStats.currentUsers > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {activeRangeMeta.days === null
                  ? isBn
                    ? 'সর্বমোট নিবন্ধিত'
                    : 'All-time total'
                  : periodStats.userDelta > 0
                  ? isBn
                    ? `+${fmt(periodStats.userDelta)} পূর্বের তুলনায়`
                    : `+${periodStats.userDelta} vs prev.`
                  : isBn
                  ? `${fmt(periodStats.currentUsers)} নতুন (${activeRangeMeta.bn})`
                  : `${periodStats.currentUsers} new (${activeRangeMeta.en})`}
              </p>
            </div>

            <svg
              width="76"
              height="28"
              viewBox="0 0 88 28"
              aria-hidden="true"
              className="hidden sm:block shrink-0 overflow-visible"
            >
              <polyline
                fill="none"
                stroke="#059669"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={buildSparklinePoints(periodStats.usersSpark)}
              />
            </svg>
          </div>
        </button>

        {/* KPI 2: Active Accounts */}
        <button
          type="button"
          onClick={() => onNavigateSection('users')}
          className={`${cardSurface} text-left p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
              {isBn ? 'সক্রিয় অ্যাকাউন্ট' : 'Active Accounts'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                {fmt(metrics.activeAccounts)}
              </p>
              <p className="text-[11.5px] font-semibold mt-2 tabular-nums text-emerald-700 dark:text-emerald-400">
                {isBn
                  ? `${fmt(periodStats.activeRatio)}% সক্রিয় হার`
                  : `${periodStats.activeRatio}% active rate`}
              </p>
            </div>

            <svg
              width="76"
              height="28"
              viewBox="0 0 88 28"
              aria-hidden="true"
              className="hidden sm:block shrink-0 overflow-visible"
            >
              <polyline
                fill="none"
                stroke="#0D9488"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={buildSparklinePoints(periodStats.activeSpark)}
              />
            </svg>
          </div>
        </button>

        {/* KPI 3: Pending Support Tickets */}
        <button
          type="button"
          onClick={() => onNavigateSection('support')}
          className={`${cardSurface} text-left p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-amber-300 dark:hover:border-amber-800 transition-colors cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
              {isBn ? 'অপেক্ষমাণ সাপোর্ট' : 'Pending Support'}
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                metrics.pendingSupportTickets > 0
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 w-full">
            <div className="min-w-0">
              <p
                className={`text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight leading-none ${
                  metrics.pendingSupportTickets > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {fmt(metrics.pendingSupportTickets)}
              </p>
              <p className="text-[11.5px] font-medium mt-2 tabular-nums text-slate-500 dark:text-slate-400">
                {metrics.pendingSupportTickets > 0
                  ? isBn
                    ? `মোট ${fmt(store.tickets.length)}টির মধ্যে বাকি`
                    : `of ${store.tickets.length} total tickets`
                  : isBn
                  ? 'সব টিকিট সমাধানকৃত'
                  : 'All tickets resolved'}
              </p>
            </div>

            <svg
              width="76"
              height="28"
              viewBox="0 0 88 28"
              aria-hidden="true"
              className="hidden sm:block shrink-0 overflow-visible"
            >
              <polyline
                fill="none"
                stroke={metrics.pendingSupportTickets > 0 ? '#D97706' : '#059669'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={buildSparklinePoints(periodStats.ticketSpark)}
              />
            </svg>
          </div>
        </button>

        {/* KPI 4: Monthly Revenue (MRR) — honest ৳0 when 100% Free */}
        <button
          type="button"
          onClick={() => onNavigateSection('subscriptions')}
          className={`${cardSurface} text-left p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
              {isBn ? 'মাসিক আয় (MRR)' : 'Monthly Revenue'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 w-full">
            <div className="min-w-0">
              <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                {isBn ? '৳০' : '৳0'}
              </p>
              <p className="text-[11.5px] font-medium mt-2 text-slate-500 dark:text-slate-400">
                {isBn ? '১০০% ফ্রি প্ল্যান সক্রিয়' : '100% free tier active'}
              </p>
            </div>

            <svg
              width="76"
              height="28"
              viewBox="0 0 88 28"
              aria-hidden="true"
              className="hidden sm:block shrink-0"
            >
              <line
                x1="0"
                y1="20"
                x2="88"
                y2="20"
                stroke="#94A3B8"
                strokeWidth="1.75"
                strokeDasharray="3 4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </button>
      </div>

      {/* ================================================================= */}
      {/* 3. COMPACT SECONDARY STATS STRIP (Zero suspended = emerald!)      */}
      {/* ================================================================= */}
      <div
        data-testid="admin-overview-secondary-strip"
        className={`${cardSurface} grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800 overflow-hidden`}
      >
        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 block">
              {isBn ? 'আজকের নতুন' : 'New today'}
            </span>
            <span className="text-[18px] font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 block">
              {fmt(metrics.newRegistrationsToday)}
            </span>
          </div>
          <span
            className={`text-[11px] font-semibold ${
              metrics.newRegistrationsToday > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            {isBn ? 'জন' : 'users'}
          </span>
        </div>

        <div className="px-4 py-3.5 flex items-center justify-between gap-3 border-l border-slate-100 dark:border-slate-800 md:border-l-0">
          <div className="min-w-0">
            <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 block">
              {isBn ? 'এই মাসে নতুন' : 'New this month'}
            </span>
            <span className="text-[18px] font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 block">
              {fmt(metrics.newRegistrationsThisMonth)}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            {isBn ? 'জন' : 'users'}
          </span>
        </div>

        <div className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 block">
              {isBn ? 'স্থগিত অ্যাকাউন্ট' : 'Suspended'}
            </span>
            <span
              className={`text-[18px] font-bold font-mono tabular-nums mt-0.5 block ${
                metrics.suspendedAccounts > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fmt(metrics.suspendedAccounts)}
            </span>
          </div>
          {metrics.suspendedAccounts > 0 ? (
            <UserX className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {isBn ? 'স্বাভাবিক' : 'Healthy'}
            </span>
          )}
        </div>

        <div className="px-4 py-3.5 flex items-center justify-between gap-3 border-l border-slate-100 dark:border-slate-800 md:border-l-0">
          <div className="min-w-0">
            <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 block">
              {isBn ? 'অমীমাংসিত ত্রুটি' : 'Open errors'}
            </span>
            <span
              className={`text-[18px] font-bold font-mono tabular-nums mt-0.5 block ${
                metrics.unresolvedTechnicalIssues > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fmt(metrics.unresolvedTechnicalIssues)}
            </span>
          </div>
          {metrics.unresolvedTechnicalIssues > 0 ? (
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {isBn ? 'ত্রুটিমুক্ত' : 'Clear'}
            </span>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4. MAIN ANALYTICS: Growth Chart + Consolidated 3-in-1 Breakdown   */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Growth Trend Area Chart */}
        <div
          data-testid="admin-overview-growth-trend-card"
          className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-6 flex flex-col justify-between gap-4`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'ব্যবহারকারী প্রবৃদ্ধি ও সক্রিয়তা' : 'User growth & activity'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'গত ৬ মাসের প্রকৃত সক্রিয় অ্যাকাউন্টের ধারা'
                  : 'Cumulative active accounts over the last 6 months'}
              </p>
            </div>
            {growthChart.hasData && growthChart.latest && (
              <div className="text-right tabular-nums shrink-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                  {isBn ? 'সর্বশেষ মাস' : 'Latest month'}
                </span>
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                  {isBn
                    ? `${fmt(growthChart.latest.activeWorkers)} জন`
                    : `${growthChart.latest.activeWorkers} active`}
                  {growthChart.monthlyDiff > 0 && (
                    <span className="ml-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      (+{fmt(growthChart.monthlyDiff)})
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {!growthChart.hasData ? (
            <div className="h-[220px] flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 text-center gap-2">
              <TrendingUp className="w-6 h-6 text-slate-400" />
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 max-w-xs">
                {isBn ? growthChart.insightBn : growthChart.insightEn}
              </p>
            </div>
          ) : (
            <div className="h-[220px] sm:h-[238px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={growthChart.rows}
                  margin={{ top: 14, right: 14, left: -18, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="premiumEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#059669" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#059669" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.2)"
                  />
                  <XAxis
                    dataKey="displayMonth"
                    interval={0}
                    tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) =>
                      isBn ? toBengaliDigits(Number(v) || 0) : String(v)
                    }
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)} জন`
                        : `${Number(value) || 0} active`,
                      isBn ? 'সক্রিয় অ্যাকাউন্ট' : 'Active accounts',
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="activeWorkers"
                    stroke="#047857"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#premiumEmeraldFill)"
                    isAnimationActive={false}
                  />
                  {growthChart.latest && (
                    <ReferenceDot
                      x={growthChart.latest.displayMonth}
                      y={growthChart.latest.activeWorkers}
                      r={5}
                      fill="#047857"
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <p className="text-slate-600 dark:text-slate-300 font-medium">
              {isBn ? growthChart.insightBn : growthChart.insightEn}
            </p>
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <span>{isBn ? 'ইউজার তালিকা' : 'View users'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Consolidated Breakdown Module (Replaces 3 separate donuts + 100% Free summary) */}
        <div
          data-testid="admin-overview-breakdown-module"
          className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-6 flex flex-col justify-between gap-4`}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'প্ল্যাটফর্ম বিভাজন' : 'Platform breakdown'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {activeBreakdown.subtitle}
                </p>
              </div>
            </div>

            {/* Interactive Segmented Tabs */}
            <div
              role="tablist"
              aria-label={isBn ? 'বিভাজন ধরন' : 'Breakdown category'}
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80"
            >
              {(
                [
                  { id: 'auth', bn: 'লগইন মাধ্যম', en: 'Auth' },
                  { id: 'verified', bn: 'ভেরিফিকেশন', en: 'Verified' },
                  { id: 'support', bn: 'সাপোর্ট', en: 'Support' },
                ] as const
              ).map((tab) => {
                const active = breakdownTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`admin-breakdown-tab-${tab.id}`}
                    onClick={() => setBreakdownTab(tab.id)}
                    className={`min-h-[34px] px-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {isBn ? tab.bn : tab.en}
                  </button>
                );
              })}
            </div>
          </div>

          {activeBreakdown.slices.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[142px] w-full max-w-[160px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeBreakdown.slices}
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
                      {activeBreakdown.slices.map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        isBn
                          ? `${toBengaliDigits(Number(value) || 0)}${activeBreakdown.unit}`
                          : `${Number(value) || 0}${activeBreakdown.unit}`,
                        String(name || ''),
                      ]}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                    {activeBreakdown.centerVal}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                    {activeBreakdown.centerLabel}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                {activeBreakdown.slices.map((slice) => (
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
                          width: `${Math.max(4, Math.min(100, slice.percent))}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              {isBn ? 'কোনো তথ্য নেই' : 'No records yet'}
            </div>
          )}

          {/* Compact Subscription Summary (Replaces wasted 100%-free donut card) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {isBn ? 'সাবস্ক্রিপশন প্ল্যান' : 'Subscription tiers'}
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {isBn
                  ? `১০০% ফ্রি (${fmt(metrics.totalRegisteredUsers)} জন) · পেইড ০`
                  : `100% Free (${metrics.totalRegisteredUsers} users) · 0 paid`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('subscriptions')}
              className="min-h-[34px] px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span>{isBn ? 'প্ল্যান' : 'Plans'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. REGISTRATION BARS + DESIGNED QUICK ACTIONS PANEL               */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Registration Cohort Bars */}
        <div
          data-testid="admin-overview-cohort-bar"
          className={`xl:col-span-6 min-w-0 ${cardSurface} p-4 sm:p-6 flex flex-col justify-between gap-4`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'সময়ভিত্তিক নিবন্ধন চিত্র' : 'Registrations by cohort'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'সাম্প্রতিক ও পূর্ববর্তী মাসের নতুন ব্যবহারকারী'
                  : 'Recent monthly signups compared to earlier cohorts'}
              </p>
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
              {isBn ? `মোট ${fmt(cohortChart.total)}` : `${cohortChart.total} total`}
            </span>
          </div>

          {cohortChart.total === 0 ? (
            <div className="h-[188px] flex items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 text-xs font-medium text-slate-500 dark:text-slate-400 px-4 text-center">
              {isBn
                ? 'এখনো নিবন্ধনের তথ্য নেই — নতুন ব্যবহারকারী যুক্ত হলে বার এখানে দেখা যাবে।'
                : 'No registration cohorts yet — bars will appear as workers sign up.'}
            </div>
          ) : cohortChart.nonZeroCount <= 1 ? (
            <div className="space-y-3 py-2">
              {cohortChart.rows.map((row) => (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {row.displayLabel}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {fmt(row.primaryValue)} {isBn ? 'জন' : 'users'}
                    </span>
                  </div>
                  <div className="h-3.5 w-full rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-lg transition-[width]"
                      style={{
                        width:
                          cohortChart.total > 0 && row.primaryValue > 0
                            ? `${Math.max(8, Math.round((row.primaryValue / cohortChart.total) * 100))}%`
                            : '0%',
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 pt-1">
                {isBn
                  ? 'একাধিক মাসে নিবন্ধন জমলে পূর্ণ কলাম চার্ট স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।'
                  : 'Full column comparison appears once signups span multiple months.'}
              </p>
            </div>
          ) : (
            <div className="h-[196px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={cohortChart.rows}
                  margin={{ top: 22, right: 12, left: -18, bottom: 4 }}
                  barCategoryGap="24%"
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.2)"
                  />
                  <XAxis
                    dataKey="displayLabel"
                    interval={0}
                    tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) =>
                      isBn ? toBengaliDigits(Number(v) || 0) : String(v)
                    }
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)} জন`
                        : `${Number(value) || 0} users`,
                      isBn ? 'নিবন্ধিত ব্যবহারকারী' : 'Registered users',
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Bar
                    dataKey="primaryValue"
                    radius={[10, 10, 0, 0]}
                    barSize={48}
                    isAnimationActive={false}
                  >
                    {cohortChart.rows.map((entry) => (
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
          )}
        </div>

        {/* Designed Quick Admin Actions Panel */}
        <div
          data-testid="admin-overview-quick-actions"
          className={`xl:col-span-6 min-w-0 ${cardSurface} p-4 sm:p-6 flex flex-col justify-between gap-4`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'দ্রুত কাজ' : 'Quick actions'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'সাধারণ প্রশাসনিক কাজ এক ট্যাপে সম্পন্ন করুন'
                  : 'Common administrative tasks in one click'}
              </p>
            </div>
            <span
              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                isOnline
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isOnline ? (isBn ? 'ক্লাউড সংযুক্ত' : 'Synced') : isBn ? 'অফলাইন' : 'Offline'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            {[
              {
                key: 'export',
                titleBn: 'রিপোর্ট ডাউনলোড',
                titleEn: 'Export report',
                descBn: 'সারাংশ ও পরিসংখ্যান ফাইল সংরক্ষণ',
                descEn: 'Save sanitized analytics snapshot',
                icon: <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />,
                iconBg: 'bg-emerald-100/80 dark:bg-emerald-950/70',
                onClick: onExportReport,
              },
              {
                key: 'notice',
                titleBn: 'নতুন নোটিশ প্রকাশ',
                titleEn: 'Publish notice',
                descBn: 'সব ব্যবহারকারীকে আপডেট পাঠান',
                descEn: 'Broadcast updates to workers',
                icon: <Megaphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />,
                iconBg: 'bg-teal-100/80 dark:bg-teal-950/70',
                onClick: () => onNavigateSection('settings'),
              },
              {
                key: 'health',
                titleBn: 'ডাটাবেস পরীক্ষা',
                titleEn: 'Health check',
                descBn: 'ব্যাকআপ ও সিঙ্ক যাচাই চালান',
                descEn: 'Verify backup integrity & sync',
                icon: <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />,
                iconBg: 'bg-emerald-100/80 dark:bg-emerald-950/70',
                onClick: onRunHealthCheck,
              },
              {
                key: 'security',
                titleBn: 'নিরাপত্তা ও পাসওয়ার্ড',
                titleEn: 'Security settings',
                descBn: 'লগইন, ইমেইল ও Google সংযোগ',
                descEn: 'Manage login, email & Google link',
                icon: <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />,
                iconBg: 'bg-teal-100/80 dark:bg-teal-950/70',
                onClick: onOpenSecuritySettings,
              },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                data-testid={`admin-quick-action-${item.key}`}
                onClick={item.onClick}
                className="group p-3.5 rounded-2xl bg-[#F4F8F6] hover:bg-emerald-50/90 dark:bg-slate-800/55 dark:hover:bg-slate-800 text-left flex items-start gap-3 transition-colors cursor-pointer"
              >
                <span
                  className={`w-9 h-9 rounded-xl ${item.iconBg} flex items-center justify-center shrink-0`}
                >
                  {item.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                      {isBn ? item.titleBn : item.titleEn}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 shrink-0 transition-colors" />
                  </div>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {isBn ? item.descBn : item.descEn}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 6. RECENT ACTIVITY TIMELINE (Icons, Status Chips, Bangla Only)    */}
      {/* ================================================================= */}
      <div
        data-testid="admin-overview-activity-timeline"
        className={`${cardSurface} p-4 sm:p-6 space-y-4`}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'সাম্প্রতিক অ্যাডমিন কার্যক্রম' : 'Recent admin activity'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? 'সর্বশেষ নিরাপত্তা ও প্রশাসনিক কার্যক্রমের তালিকা'
                : 'Latest security and administrative events'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('audit')}
            className="min-h-[36px] px-3 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <span>{isBn ? 'সব দেখুন' : 'View all'}</span>
            <History className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 text-xs font-medium text-slate-500 dark:text-slate-400">
            {isBn
              ? 'এখনো কোনো অ্যাডমিন কার্যক্রম রেকর্ড হয়নি।'
              : 'No administrative activity recorded yet.'}
          </div>
        ) : (
          <ol className="relative space-y-0">
            {recentActivity.map((log, idx) => {
              const vis = getAuditVisual(log);
              const isLast = idx === recentActivity.length - 1;
              return (
                <li
                  key={log.id}
                  className="relative pl-10 pb-4 last:pb-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5"
                >
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[13px] top-7 bottom-0 w-px bg-slate-200 dark:bg-slate-800"
                    />
                  )}
                  <span
                    className={`absolute left-0 top-0.5 w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${vis.dotBg}`}
                  >
                    {vis.icon}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
                        {isBn
                          ? getBanglaActivityTitle(log)
                          : AUDIT_ACTION_EN[log.actionType] || log.targetLabel}
                      </span>
                      <span
                        className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap ${vis.chipCls}`}
                      >
                        {isBn ? vis.chipBn : vis.chipEn}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed line-clamp-1">
                      {isBn ? getBanglaActivityDetail(log) : log.reason}
                    </p>
                  </div>

                  <span className="text-[11.5px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0 whitespace-nowrap">
                    {formatDateDisplay(log.timestamp, lang)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

export default AdminOverviewSection;
