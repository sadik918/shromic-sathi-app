import React, { useMemo, useState } from 'react';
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
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  Database,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { toBengaliDigits } from '../utils/calculations';
import type { AdminStoreState } from '../utils/adminLogic';
import {
  computeSystemHealthSummary,
  filterSystemErrors,
  translateSystemError,
  type AdminDashboardChartsData,
} from '../utils/adminSystemHelpers';

interface AdminMonitoringSectionProps {
  store: AdminStoreState;
  lang: 'bn' | 'en';
  isOnline: boolean;
  hasAuthSession: boolean;
  isDemoMode: boolean;
  pendingWritesCount: number;
  onResolveErrorLog: (errId: string) => void;
  showToast: (msg: string) => void;
  adminCharts?: AdminDashboardChartsData;
  onExportReport?: () => void;
}

const LOCAL_STORAGE_SOFT_QUOTA_KB = 5120; // 5 MB standard browser localStorage budget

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

function measureLocalStorageSnapshot(): { usedKB: number; keysCount: number } {
  if (typeof window === 'undefined') return { usedKB: 0, keysCount: 0 };
  try {
    let totalBytes = 0;
    const keysCount = localStorage.length;
    for (let i = 0; i < keysCount; i += 1) {
      const k = localStorage.key(i);
      if (k) {
        const v = localStorage.getItem(k) || '';
        totalBytes += (k.length + v.length) * 2;
      }
    }
    return {
      usedKB: keysCount === 0 ? 0 : Math.max(1, Math.round(totalBytes / 1024)),
      keysCount,
    };
  } catch {
    return { usedKB: 0, keysCount: 0 };
  }
}

type HealthBadgeLevel = 'PASS' | 'WARN' | 'FAIL';

function badgeClasses(level: HealthBadgeLevel): string {
  if (level === 'PASS') {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70';
  }
  if (level === 'WARN') {
    return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70';
  }
  return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70';
}

export const AdminMonitoringSection: React.FC<AdminMonitoringSectionProps> = ({
  store,
  lang,
  isOnline,
  hasAuthSession,
  isDemoMode,
  pendingWritesCount,
  onResolveErrorLog,
  showToast,
  adminCharts,
  onExportReport,
}) => {
  const isBn = lang === 'bn';
  const formatNum = (n: number) => (isBn ? toBengaliDigits(n) : String(n));

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const [errorStatusFilter, setErrorStatusFilter] = useState<'all' | 'unresolved' | 'resolved'>(
    'all'
  );
  const [storageSnapshot, setStorageSnapshot] = useState(() => measureLocalStorageSnapshot());
  const [lastCheckTime, setLastCheckTime] = useState<string>(() =>
    new Date().toTimeString().slice(0, 8)
  );
  const [lastCheckDate, setLastCheckDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  const storageUsedKB = storageSnapshot.usedKB;
  const storageKeysCount = storageSnapshot.keysCount;
  const storagePercent = Math.min(
    100,
    Math.round((storageUsedKB / LOCAL_STORAGE_SOFT_QUOTA_KB) * 1000) / 10
  );

  const unresolvedCount = useMemo(
    () => store.errors.filter((e) => e.resolutionStatus !== 'resolved').length,
    [store.errors]
  );
  const resolvedCount = useMemo(
    () => store.errors.filter((e) => e.resolutionStatus === 'resolved').length,
    [store.errors]
  );

  const healthSummary = useMemo(
    () =>
      computeSystemHealthSummary({
        isOnline,
        hasAuthSession,
        isDemoMode,
        pendingWritesCount,
        unresolvedErrorsCount: unresolvedCount,
        storageUsedKB,
      }),
    [isOnline, hasAuthSession, isDemoMode, pendingWritesCount, unresolvedCount, storageUsedKB]
  );

  const passedChecksCount = useMemo(
    () => healthSummary.checks.filter((c) => c.ok).length,
    [healthSummary.checks]
  );
  const totalChecksCount = healthSummary.checks.length;

  const filteredErrors = useMemo(
    () => filterSystemErrors(store.errors, errorStatusFilter),
    [store.errors, errorStatusFilter]
  );

  const moduleBars = useMemo(() => {
    if (!adminCharts) return [];
    return adminCharts.monitoring.moduleHealthBar.map((b) => ({
      ...b,
      displayLabel: isBn ? b.labelBn : b.labelEn,
    }));
  }, [adminCharts, isBn]);

  const maxModuleBarVal = useMemo(() => {
    const m = moduleBars.reduce((acc, b) => Math.max(acc, Number(b.primaryValue) || 0), 0);
    return Math.max(4, m);
  }, [moduleBars]);

  // Real data footprint across admin collections (zero fabricated capacity numbers)
  const recordFootprint = useMemo(() => {
    const rows = [
      {
        key: 'users',
        labelBn: 'ব্যবহারকারী তালিকা',
        labelEn: 'User Records',
        count: store.users.length,
        color: '#047857',
      },
      {
        key: 'tickets',
        labelBn: 'সাপোর্ট টিকিট',
        labelEn: 'Support Tickets',
        count: store.tickets.length,
        color: '#059669',
      },
      {
        key: 'announcements',
        labelBn: 'নোটিশ ও ঘোষণা',
        labelEn: 'Notices',
        count: store.announcements.length,
        color: '#0D9488',
      },
      {
        key: 'backups',
        labelBn: 'ব্যাকআপ স্ন্যাপশট',
        labelEn: 'Backup Snapshots',
        count: store.backups.length,
        color: '#10B981',
      },
      {
        key: 'audit',
        labelBn: 'অডিট লগ রেকর্ড',
        labelEn: 'Audit Log Events',
        count: store.auditLogs.length,
        color: '#34D399',
      },
    ];
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    return { rows, total };
  }, [store.users.length, store.tickets.length, store.announcements.length, store.backups.length, store.auditLogs.length]);

  const handleRunLiveDiagnostics = () => {
    const nextSnapshot = measureLocalStorageSnapshot();
    const now = new Date();
    setStorageSnapshot(nextSnapshot);
    setLastCheckTime(now.toTimeString().slice(0, 8));
    setLastCheckDate(now.toISOString().slice(0, 10));
    showToast(
      isBn
        ? 'সিস্টেম পরীক্ষা সম্পন্ন হয়েছে — সব তথ্য আপডেট করা হয়েছে।'
        : 'System health check completed.'
    );
  };

  const bannerTheme =
    healthSummary.overallLevel === 'healthy'
      ? {
          wrap: 'bg-emerald-50/75 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/70',
          label: 'text-emerald-800 dark:text-emerald-300',
          iconWrap: 'bg-emerald-700 text-white',
          scoreWrap:
            'bg-white/90 dark:bg-slate-900 border border-emerald-200/70 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300',
        }
      : healthSummary.overallLevel === 'offline'
      ? {
          wrap: 'bg-slate-100/90 dark:bg-slate-900 border-slate-300/80 dark:border-slate-700',
          label: 'text-slate-800 dark:text-slate-200',
          iconWrap: 'bg-slate-700 text-white',
          scoreWrap:
            'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200',
        }
      : {
          wrap: 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-800/70',
          label: 'text-amber-800 dark:text-amber-300',
          iconWrap: 'bg-amber-600 text-white',
          scoreWrap:
            'bg-white/90 dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/70 text-amber-800 dark:text-amber-300',
        };

  const storageLevel: HealthBadgeLevel =
    storageUsedKB >= 4800 ? 'FAIL' : storageUsedKB >= 4096 ? 'WARN' : 'PASS';
  const queueLevel: HealthBadgeLevel =
    pendingWritesCount > 5 ? 'FAIL' : pendingWritesCount > 0 ? 'WARN' : 'PASS';
  const dbLevel: HealthBadgeLevel = isOnline ? 'PASS' : 'WARN';
  const authLevel: HealthBadgeLevel = 'PASS';

  const queueBarPct = Math.min(100, pendingWritesCount * 10);

  return (
    <div data-testid="admin-monitoring-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Live Subtitle + Actions                   */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'সিস্টেম মনিটরিং' : 'System Monitoring'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span
              className={
                healthSummary.overallLevel === 'healthy'
                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                  : healthSummary.overallLevel === 'offline'
                  ? 'text-slate-700 dark:text-slate-300 font-semibold'
                  : 'text-amber-700 dark:text-amber-400 font-semibold'
              }
            >
              {isBn ? healthSummary.overallLabelBn : healthSummary.overallLabelEn}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${formatNum(passedChecksCount)}/${formatNum(totalChecksCount)} পরীক্ষা উত্তীর্ণ`
                : `${passedChecksCount}/${totalChecksCount} checks passed`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono text-[12px]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {isBn
                ? `সর্বশেষ যাচাই: ${toBengaliDigits(lastCheckTime)}`
                : `Updated ${lastCheckTime}`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onExportReport && (
            <button
              type="button"
              onClick={onExportReport}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="admin-run-health-check-btn"
            onClick={handleRunLiveDiagnostics}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'এখনই পরীক্ষা করুন' : 'Run Health Check'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. OVERALL SYSTEM HEALTH BANNER                                   */}
      {/* ================================================================= */}
      <div
        data-testid="admin-monitoring-health-banner"
        className={`rounded-[20px] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bannerTheme.wrap}`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bannerTheme.iconWrap}`}
          >
            {healthSummary.overallLevel === 'healthy' ? (
              <ShieldCheck className="w-5 h-5" />
            ) : healthSummary.overallLevel === 'offline' ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[15px] font-bold leading-snug ${bannerTheme.label}`}>
                {isBn ? healthSummary.overallLabelBn : healthSummary.overallLabelEn}
              </span>
              <span aria-hidden="true" className="text-slate-400 text-xs">
                ·
              </span>
              <span className="text-[12px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                {isBn
                  ? `${toBengaliDigits(lastCheckDate)} ${toBengaliDigits(lastCheckTime)}`
                  : `${lastCheckDate} ${lastCheckTime}`}
              </span>
            </div>
            <p className="text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
              {isBn ? healthSummary.overallDetailBn : healthSummary.overallDetailEn}
            </p>
          </div>
        </div>

        <div
          className={`self-start sm:self-center shrink-0 rounded-xl px-3.5 py-2 text-center min-w-[92px] ${bannerTheme.scoreWrap}`}
        >
          <p className="text-[20px] font-bold font-mono tabular-nums leading-none">
            {formatNum(passedChecksCount)}/{formatNum(totalChecksCount)}
          </p>
          <p className="text-[10.5px] font-semibold mt-1 uppercase tracking-wider opacity-85">
            {passedChecksCount === totalChecksCount
              ? isBn
                ? 'সব উত্তীর্ণ'
                : 'PASS'
              : isBn
              ? 'যাচাইকৃত'
              : 'PASSED'}
          </p>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. 4 PREMIUM SERVICE HEALTH CARDS (PASS / WARN / FAIL)            */}
      {/* ================================================================= */}
      <div className="ss-kpi-grid-4 items-stretch">
        {/* Card 1: Auth */}
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 leading-tight">
                {isBn ? 'অ্যাকাউন্ট লগইন সেবা' : 'Login & Auth'}
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide shrink-0 ${badgeClasses(
                authLevel
              )}`}
            >
              {authLevel}
            </span>
          </div>
          <div className="space-y-1.5">
            <p className="text-[19px] sm:text-[21px] font-bold tracking-tight text-emerald-700 dark:text-emerald-400 leading-snug">
              {hasAuthSession
                ? isBn
                  ? 'লগইন সচল'
                  : 'Verified'
                : isDemoMode
                ? isBn
                  ? 'লোকাল সেশন'
                  : 'Local Demo'
                : isBn
                ? 'প্রস্তুত'
                : 'Ready'}
            </p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {isBn
                ? 'কর্মীদের অ্যাকাউন্টে নিরাপদ প্রবেশ যাচাই করে'
                : 'Manages secure worker account sign-in'}
            </p>
          </div>
        </div>

        {/* Card 2: Cloud Database */}
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isOnline
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                }`}
              >
                <Cloud className="w-4 h-4" />
              </span>
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 leading-tight">
                {isBn ? 'ক্লাউড ডেটাবেস' : 'Cloud Database'}
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide shrink-0 ${badgeClasses(
                dbLevel
              )}`}
            >
              {dbLevel}
            </span>
          </div>
          <div className="space-y-1.5">
            <p
              className={`text-[19px] sm:text-[21px] font-bold tracking-tight leading-snug ${
                isOnline
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {isOnline
                ? isBn
                  ? 'অনলাইনে যুক্ত'
                  : 'Connected'
                : isBn
                ? 'অফলাইন ক্যাশ'
                : 'Offline Cache'}
            </p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {isBn
                ? 'বেতন ও হাজিরার হিসাব নিরাপদে সংরক্ষণ করে'
                : 'Safely stores attendance and wage logs'}
            </p>
          </div>
        </div>

        {/* Card 3: Offline Sync Queue */}
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  queueLevel === 'PASS'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                    : queueLevel === 'WARN'
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                }`}
              >
                <Database className="w-4 h-4" />
              </span>
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 leading-tight">
                {isBn ? 'অফলাইন সিঙ্ক সারি' : 'Offline Sync Queue'}
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide shrink-0 ${badgeClasses(
                queueLevel
              )}`}
            >
              {queueLevel}
            </span>
          </div>
          <div className="space-y-2">
            <p className="text-[22px] sm:text-[26px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {formatNum(pendingWritesCount)}
              <span className="text-[12.5px] font-sans font-medium text-slate-500 dark:text-slate-400 ml-1.5">
                {isBn ? 'টি বাকি' : 'pending'}
              </span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pendingWritesCount === 0 ? 100 : Math.max(8, queueBarPct)}%`,
                  backgroundColor:
                    queueLevel === 'PASS'
                      ? '#10B981'
                      : queueLevel === 'WARN'
                      ? '#D97706'
                      : '#DC2626',
                }}
              />
            </div>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {pendingWritesCount === 0
                ? isBn
                  ? 'সব তথ্য আপ-টু-ডেট আছে'
                  : 'All writes synced'
                : isBn
                ? 'নেট সংযোগে স্বয়ংক্রিয়ভাবে আপলোড হবে'
                : 'Uploads automatically when online'}
            </p>
          </div>
        </div>

        {/* Card 4: Device Storage Usage */}
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  storageLevel === 'PASS'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                    : storageLevel === 'WARN'
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                }`}
              >
                <HardDrive className="w-4 h-4" />
              </span>
              <span className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 leading-tight">
                {isBn ? 'ব্রাউজার স্টোরেজ' : 'Device Storage'}
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide shrink-0 ${badgeClasses(
                storageLevel
              )}`}
            >
              {storageLevel}
            </span>
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[22px] sm:text-[26px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                {formatNum(storageUsedKB)}
                <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 ml-1">
                  KB
                </span>
              </p>
              <span className="text-[11.5px] font-mono font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                {formatNum(storagePercent)}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(storageUsedKB > 0 ? 3 : 0, storagePercent)}%`,
                  backgroundColor:
                    storageLevel === 'PASS'
                      ? '#059669'
                      : storageLevel === 'WARN'
                      ? '#D97706'
                      : '#DC2626',
                }}
              />
            </div>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              {isBn
                ? `আনুমানিক ${formatNum(LOCAL_STORAGE_SOFT_QUOTA_KB)} KB সীমার মধ্যে`
                : `Of ~${LOCAL_STORAGE_SOFT_QUOTA_KB} KB local quota`}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4. COMPACT ANNOTATED ANALYTICS ROW                                */}
      {/* ================================================================= */}
      {adminCharts && (
        <div
          data-testid="admin-monitoring-charts-row"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
        >
          {/* Alert Resolution Donut */}
          <div
            data-testid="admin-monitoring-error-pie"
            className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
          >
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'সতর্কতা সমাধান অনুপাত' : 'Alert resolution mix'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isBn
                  ? `মোট ${formatNum(store.errors.length)}টি লগকৃত সতর্কতার বর্তমান অবস্থা`
                  : `Status across ${store.errors.length} logged alerts`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={
                        store.errors.length > 0
                          ? adminCharts.monitoring.errorStatusPie
                          : [
                              {
                                key: 'clean',
                                nameBn: 'কোনো সতর্কতা নেই',
                                nameEn: 'No alerts',
                                value: 1,
                                color: '#10B981',
                              },
                            ]
                      }
                      dataKey="value"
                      nameKey={isBn ? 'nameBn' : 'nameEn'}
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={store.errors.length > 0 ? 2.5 : 0}
                      cornerRadius={store.errors.length > 0 ? 4 : 0}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {(store.errors.length > 0
                        ? adminCharts.monitoring.errorStatusPie
                        : [{ key: 'clean', color: 'rgba(16,185,129,0.28)' }]
                      ).map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    {store.errors.length > 0 && (
                      <Tooltip
                        formatter={(value, name) => [
                          isBn
                            ? `${toBengaliDigits(Number(value) || 0)}টি`
                            : `${Number(value) || 0} alerts`,
                          String(name || ''),
                        ]}
                        contentStyle={TOOLTIP_STYLE}
                        itemStyle={{ color: '#f8fafc' }}
                      />
                    )}
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                    {formatNum(store.errors.length)}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    {store.errors.length === 0
                      ? isBn
                        ? 'স্বাভাবিক'
                        : 'Clean'
                      : isBn
                      ? 'লগকৃত সতর্কতা'
                      : 'Alerts'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-3">
                {adminCharts.monitoring.errorStatusPie.map((slice) => (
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
                        {formatNum(slice.value)}{' '}
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                          {formatNum(slice.percent)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${slice.value > 0 ? Math.max(4, slice.percent) : 0}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
                <p className="text-[11.5px] text-slate-500 dark:text-slate-400 pt-1">
                  {unresolvedCount === 0
                    ? isBn
                      ? 'কোনো অমীমাংসিত ত্রুটি নেই।'
                      : 'Zero open alerts requiring review.'
                    : isBn
                    ? `${formatNum(unresolvedCount)}টি সতর্কতা পর্যালোচনার অপেক্ষায়।`
                    : `${unresolvedCount} alert(s) awaiting review.`}
                </p>
              </div>
            </div>
          </div>

          {/* System Health Metrics Bar Chart */}
          <div
            data-testid="admin-monitoring-module-bar"
            className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'সিস্টেম স্বাস্থ্য সূচক' : 'System health metrics'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isBn
                    ? `সমাধান ${formatNum(resolvedCount)} · খোলা ${formatNum(unresolvedCount)} · ব্যাকআপ ${formatNum(store.backups.length)}`
                    : `Resolved ${resolvedCount} · Open ${unresolvedCount} · Backups ${store.backups.length}`}
                </p>
              </div>
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {isBn ? 'রিয়েল ডেটা' : 'Live counts'}
              </span>
            </div>

            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleBars} margin={{ top: 20, right: 10, left: -18, bottom: 4 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148,163,184,0.22)"
                  />
                  <XAxis
                    dataKey="displayLabel"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, Math.ceil(maxModuleBarVal * 1.2)]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => formatNum(Number(v) || 0)}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val, _name, item) => {
                      const pt = item?.payload as { unitBn?: string; unitEn?: string } | undefined;
                      const num = Number(val) || 0;
                      const unit = isBn ? pt?.unitBn || '' : ` ${pt?.unitEn || ''}`;
                      return [
                        isBn ? `${toBengaliDigits(num)}${unit}` : `${num}${unit}`,
                        isBn ? 'সংখ্যা' : 'Count',
                      ];
                    }}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                    cursor={{ fill: 'rgba(16,185,129,0.08)' }}
                  />
                  <Bar
                    dataKey="primaryValue"
                    radius={[8, 8, 4, 4]}
                    maxBarSize={44}
                    isAnimationActive={false}
                  >
                    {moduleBars.map((bar) => (
                      <Cell key={bar.key} fill={bar.color} />
                    ))}
                    <LabelList
                      dataKey="primaryValue"
                      position="top"
                      formatter={(val: unknown) => formatNum(Number(val) || 0)}
                      className="fill-slate-700 dark:fill-slate-200 text-[11px] font-bold font-mono"
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 5. 5-POINT CHECKLIST + REAL STORAGE & DATA USAGE BARS             */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* 5-Point Diagnostic Checklist */}
        <div className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? '৫-দফা সিস্টেম স্বাস্থ্য যাচাই' : '5-Point System Health Check'}
                </h3>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  {isBn ? 'ব্রাউজার ও ক্লাউড সংযোগের তাৎক্ষণিক ফলাফল' : 'Live browser and cloud diagnostics'}
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold tabular-nums shrink-0 ${
                passedChecksCount === totalChecksCount
                  ? badgeClasses('PASS')
                  : badgeClasses('WARN')
              }`}
            >
              {formatNum(passedChecksCount)}/{formatNum(totalChecksCount)}
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[13px]">
            {healthSummary.checks.map((chk) => (
              <div
                key={chk.id}
                className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : chk.id === 'network' ? (
                    <Wifi className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-100 break-words leading-snug">
                      {isBn ? chk.labelBn : chk.labelEn}
                    </p>
                    <p className="sm:hidden text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {isBn ? chk.statusTextBn : chk.statusTextEn}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                  <span className="hidden sm:inline text-[12px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                    {isBn ? chk.statusTextBn : chk.statusTextEn}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold tracking-wide ${
                      chk.ok ? badgeClasses('PASS') : badgeClasses('FAIL')
                    }`}
                  >
                    {chk.ok ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Storage & Real Data Usage Bars */}
        <div className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <HardDrive className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'স্টোরেজ ও ডেটা ব্যবহার' : 'Storage & Data Usage'}
                </h3>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  {isBn ? 'শুধুমাত্র প্রকৃত পরিমাপকৃত তথ্য' : 'Real client & store measurements only'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Local Storage Meter */}
            <div className="space-y-1.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {isBn ? 'ব্রাউজার localStorage' : 'Browser localStorage'}
                </span>
                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatNum(storageUsedKB)} / {formatNum(LOCAL_STORAGE_SOFT_QUOTA_KB)} KB
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.max(storageUsedKB > 0 ? 3 : 0, storagePercent)}%`,
                    backgroundColor:
                      storageLevel === 'PASS'
                        ? '#059669'
                        : storageLevel === 'WARN'
                        ? '#D97706'
                        : '#DC2626',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {isBn
                    ? `সংরক্ষিত কী: ${formatNum(storageKeysCount)}টি`
                    : `Stored keys: ${storageKeysCount}`}
                </span>
                <span>{formatNum(storagePercent)}%</span>
              </div>
            </div>

            {/* Real Admin Store Footprint */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                <span>{isBn ? 'অ্যাডমিন রেকর্ড বিভাজন' : 'Store Record Distribution'}</span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {isBn
                    ? `মোট ${formatNum(recordFootprint.total)}টি`
                    : `${recordFootprint.total} total`}
                </span>
              </div>
              {recordFootprint.rows.map((row) => {
                const pct =
                  recordFootprint.total > 0
                    ? Math.round((row.count / recordFootprint.total) * 100)
                    : 0;
                return (
                  <div key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="text-slate-600 dark:text-slate-300 truncate">
                        {isBn ? row.labelBn : row.labelEn}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100 shrink-0">
                        {formatNum(row.count)}{' '}
                        <span className="text-[10.5px] text-slate-400">({formatNum(pct)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${row.count > 0 ? Math.max(4, pct) : 0}%`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <span>{isBn ? 'সর্বশেষ আপডেট' : 'Last checked'}</span>
            <span>
              {isBn
                ? `${toBengaliDigits(lastCheckDate)} · ${toBengaliDigits(lastCheckTime)}`
                : `${lastCheckDate} · ${lastCheckTime}`}
            </span>
          </p>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 6. APPLICATION ALERTS & SYNC DIAGNOSTICS LOG                      */}
      {/* ================================================================= */}
      <div className={`${cardSurface} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'অ্যাপের সমস্যা ও সতর্কতা তালিকা' : 'Application Alerts & Sync Log'}
            </h3>
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {isBn
                ? `মোট ${formatNum(store.errors.length)}টি লগ · অমীমাংসিত ${formatNum(unresolvedCount)} · সমাধানকৃত ${formatNum(resolvedCount)}`
                : `${store.errors.length} logged · ${unresolvedCount} open · ${resolvedCount} resolved`}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs self-start sm:self-auto w-full sm:w-auto">
            {(
              [
                { id: 'all', bn: 'সব', en: 'All', count: store.errors.length },
                { id: 'unresolved', bn: 'অমীমাংসিত', en: 'Open', count: unresolvedCount },
                { id: 'resolved', bn: 'সমাধানকৃত', en: 'Resolved', count: resolvedCount },
              ] as const
            ).map((f) => {
              const active = errorStatusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setErrorStatusFilter(f.id)}
                  className={`flex-1 sm:flex-none min-h-[44px] sm:min-h-[34px] px-3 rounded-lg font-semibold cursor-pointer transition-colors whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isBn ? f.bn : f.en} ({formatNum(f.count)})
                </button>
              );
            })}
          </div>
        </div>

        {filteredErrors.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <span className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <p className="text-[14px] font-semibold text-slate-800 dark:text-slate-200">
              {isBn
                ? 'এই তালিকায় কোনো সতর্কতা বা ত্রুটি নেই'
                : 'No alerts found in this filter'}
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'সব মডিউল স্বাভাবিকভাবে চলছে।'
                : 'All monitored modules are operating cleanly.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredErrors.map((err) => {
                const info = translateSystemError(err);
                const resolved = err.resolutionStatus === 'resolved';
                return (
                  <div key={err.id} className="p-4 space-y-2.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {err.timestamp}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold shrink-0 ${
                          resolved ? badgeClasses('PASS') : badgeClasses('WARN')
                        }`}
                      >
                        {resolved
                          ? isBn
                            ? 'সমাধানকৃত'
                            : 'Resolved'
                          : isBn
                          ? 'অমীমাংসিত'
                          : 'Open'}
                      </span>
                    </div>
                    <p className="text-[14.5px] font-bold text-slate-900 dark:text-white leading-snug">
                      {isBn ? info.titleBn : info.titleEn}
                    </p>
                    <p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">
                      {isBn ? info.moduleBn : info.moduleEn}
                    </p>
                    <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isBn ? info.detailBn : info.detailEn}
                    </p>
                    <p className="text-[12px] text-emerald-700 dark:text-emerald-400 leading-relaxed">
                      {isBn ? info.suggestionBn : info.suggestionEn}
                    </p>
                    {!resolved ? (
                      <button
                        type="button"
                        onClick={() => onResolveErrorLog(err.id)}
                        className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[13px] font-semibold cursor-pointer transition-colors"
                      >
                        {isBn ? 'সমাধান চিহ্নিত করুন' : 'Mark Resolved'}
                      </button>
                    ) : err.resolvedBy ? (
                      <p className="text-[11.5px] text-slate-400">
                        {isBn ? `সমাধানকারী: ${err.resolvedBy}` : `Resolved by ${err.resolvedBy}`}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 text-[12px] font-semibold">
                    <th className="py-3 px-5">{isBn ? 'সময় ও অংশ' : 'Time & Module'}</th>
                    <th className="py-3 px-5">
                      {isBn ? 'সহজ ভাষায় বিবরণ ও পরামর্শ' : 'Plain Explanation & Guidance'}
                    </th>
                    <th className="py-3 px-5">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-3 px-5 text-right">{isBn ? 'পদক্ষেপ' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredErrors.map((err) => {
                    const info = translateSystemError(err);
                    const resolved = err.resolutionStatus === 'resolved';
                    return (
                      <tr
                        key={err.id}
                        className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-3.5 px-5 align-top whitespace-nowrap">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {isBn ? info.moduleBn : info.moduleEn}
                          </p>
                          <p className="text-[11.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                            {err.timestamp}
                          </p>
                        </td>
                        <td className="py-3.5 px-5 max-w-lg space-y-1">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {isBn ? info.titleBn : info.titleEn}
                          </p>
                          <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            {isBn ? info.detailBn : info.detailEn}
                          </p>
                          <p className="text-[12px] text-emerald-700 dark:text-emerald-400">
                            {isBn ? info.suggestionBn : info.suggestionEn}
                          </p>
                        </td>
                        <td className="py-3.5 px-5 align-top whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${
                              resolved ? badgeClasses('PASS') : badgeClasses('WARN')
                            }`}
                          >
                            {resolved
                              ? isBn
                                ? 'সমাধানকৃত'
                                : 'Resolved'
                              : isBn
                              ? 'অমীমাংসিত'
                              : 'Open'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right align-top whitespace-nowrap">
                          {!resolved ? (
                            <button
                              type="button"
                              onClick={() => onResolveErrorLog(err.id)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
                            >
                              {isBn ? 'সমাধান চিহ্নিত করুন' : 'Mark Resolved'}
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-slate-400">{err.resolvedBy}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
