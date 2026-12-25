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
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  History,
  KeyRound,
  Lock,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { toBengaliDigits } from '../utils/calculations';
import type {
  AdminAuditLog,
  AuditActionType,
  PlatformBackupRecord,
} from '../utils/adminLogic';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';

export interface AdminAuditSectionProps {
  lang: 'bn' | 'en';
  auditLogs: AdminAuditLog[];
  backups: PlatformBackupRecord[];
  adminCharts: AdminDashboardChartsData;
  auditSearch: string;
  onChangeAuditSearch: (v: string) => void;
  auditPage: number;
  onChangeAuditPage: (page: number) => void;
  pageSize?: number;
  backupConfirmOpen: boolean;
  onSetBackupConfirmOpen: (open: boolean) => void;
  onRunBackupVerification: () => void;
  onExportSafeReport: () => void;
  showToast: (msg: string) => void;
}

type AuditCategoryFilter = 'all' | 'security' | 'users_roles' | 'support' | 'system';
type AuditOutcomeFilter = 'all' | 'success' | 'issues';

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

function getActionCategory(actionType: AuditActionType): Exclude<AuditCategoryFilter, 'all'> {
  switch (actionType) {
    case 'admin_login':
    case 'admin_login_failed':
    case 'admin_login_denied':
    case 'admin_session_timeout':
    case 'password_reset_blocked':
    case 'password_reset_alert':
    case 'reauth_verified':
    case 'account_security_updated':
      return 'security';
    case 'user_suspended':
    case 'user_reactivated':
    case 'account_recovery_triggered':
    case 'role_updated':
      return 'users_roles';
    case 'ticket_assigned':
    case 'ticket_status_updated':
      return 'support';
    default:
      return 'system';
  }
}

function getActionMeta(actionType: AuditActionType): {
  labelBn: string;
  labelEn: string;
  chipCls: string;
  dotCls: string;
  icon: React.ReactNode;
} {
  switch (actionType) {
    case 'admin_login':
    case 'reauth_verified':
    case 'account_security_updated':
      return {
        labelBn:
          actionType === 'admin_login'
            ? 'অ্যাডমিন লগইন'
            : actionType === 'reauth_verified'
            ? 'পুনঃযাচাই সফল'
            : 'নিরাপত্তা আপডেট',
        labelEn:
          actionType === 'admin_login'
            ? 'Admin Login'
            : actionType === 'reauth_verified'
            ? 'Re-auth Verified'
            : 'Security Updated',
        chipCls:
          'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
        dotCls:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-800',
        icon: <ShieldCheck className="w-4 h-4" />,
      };
    case 'admin_login_failed':
    case 'admin_login_denied':
    case 'password_reset_blocked':
    case 'password_reset_alert':
      return {
        labelBn:
          actionType === 'admin_login_denied'
            ? 'অননুমোদিত প্রবেশ রোধ'
            : actionType === 'admin_login_failed'
            ? 'লগইন ব্যর্থ'
            : actionType === 'password_reset_blocked'
            ? 'পাসওয়ার্ড রিসেট ব্লকড'
            : 'পাসওয়ার্ড রিসেট সতর্কতা',
        labelEn:
          actionType === 'admin_login_denied'
            ? 'Login Denied'
            : actionType === 'admin_login_failed'
            ? 'Login Failed'
            : actionType === 'password_reset_blocked'
            ? 'Reset Blocked'
            : 'Reset Alert',
        chipCls:
          'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
        dotCls:
          'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/70 dark:text-rose-400 dark:border-rose-800',
        icon: <ShieldAlert className="w-4 h-4" />,
      };
    case 'admin_session_timeout':
      return {
        labelBn: 'সেশন মেয়াদোত্তীর্ণ',
        labelEn: 'Session Timeout',
        chipCls:
          'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
        dotCls:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/70 dark:text-amber-400 dark:border-amber-800',
        icon: <Clock className="w-4 h-4" />,
      };
    case 'user_suspended':
      return {
        labelBn: 'ইউজার স্থগিত',
        labelEn: 'User Suspended',
        chipCls:
          'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
        dotCls:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/70 dark:text-amber-400 dark:border-amber-800',
        icon: <UserX className="w-4 h-4" />,
      };
    case 'user_reactivated':
    case 'account_recovery_triggered':
      return {
        labelBn:
          actionType === 'user_reactivated' ? 'ইউজার সচল' : 'রিকভারি চালু',
        labelEn:
          actionType === 'user_reactivated' ? 'User Reactivated' : 'Account Recovery',
        chipCls:
          'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
        dotCls:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-800',
        icon: <UserCheck className="w-4 h-4" />,
      };
    case 'role_updated':
      return {
        labelBn: 'রোল পরিবর্তন',
        labelEn: 'Role Updated',
        chipCls:
          'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
        dotCls:
          'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-400 dark:border-teal-800',
        icon: <KeyRound className="w-4 h-4" />,
      };
    case 'ticket_assigned':
    case 'ticket_status_updated':
      return {
        labelBn:
          actionType === 'ticket_assigned' ? 'টিকিট অর্পণ' : 'টিকিট স্ট্যাটাস আপডেট',
        labelEn:
          actionType === 'ticket_assigned' ? 'Ticket Assigned' : 'Ticket Updated',
        chipCls:
          'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
        dotCls:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-800',
        icon: <MessageSquare className="w-4 h-4" />,
      };
    case 'announcement_published':
    case 'announcement_archived':
      return {
        labelBn:
          actionType === 'announcement_published' ? 'নোটিশ প্রকাশ' : 'নোটিশ আর্কাইভ',
        labelEn:
          actionType === 'announcement_published' ? 'Notice Published' : 'Notice Archived',
        chipCls:
          'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
        dotCls:
          'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-400 dark:border-teal-800',
        icon: <Megaphone className="w-4 h-4" />,
      };
    case 'config_updated':
    case 'policy_updated':
      return {
        labelBn:
          actionType === 'config_updated' ? 'সেটিংস পরিবর্তন' : 'বেতন নীতি আপডেট',
        labelEn:
          actionType === 'config_updated' ? 'Config Updated' : 'Policy Updated',
        chipCls:
          'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
        dotCls:
          'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-400 dark:border-teal-800',
        icon: <Sliders className="w-4 h-4" />,
      };
    case 'error_resolved':
      return {
        labelBn: 'ত্রুটি সমাধান',
        labelEn: 'Alert Resolved',
        chipCls:
          'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
        dotCls:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-800',
        icon: <CheckCircle2 className="w-4 h-4" />,
      };
    case 'backup_verified':
      return {
        labelBn: 'ব্যাকআপ যাচাই',
        labelEn: 'Backup Verified',
        chipCls:
          'bg-emerald-100/80 text-emerald-900 border-emerald-300/70 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-700',
        dotCls:
          'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border-emerald-700',
        icon: <Database className="w-4 h-4" />,
      };
    default:
      return {
        labelBn: 'অ্যাডমিন অ্যাকশন',
        labelEn: 'Admin Action',
        chipCls:
          'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        dotCls:
          'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        icon: <History className="w-4 h-4" />,
      };
  }
}

export const AdminAuditSection: React.FC<AdminAuditSectionProps> = ({
  lang,
  auditLogs,
  backups,
  adminCharts,
  auditSearch,
  onChangeAuditSearch,
  auditPage,
  onChangeAuditPage,
  pageSize = 10,
  backupConfirmOpen,
  onSetBackupConfirmOpen,
  onRunBackupVerification,
  onExportSafeReport,
  showToast,
}) => {
  const isBn = lang === 'bn';
  const formatNum = (n: number) => (isBn ? toBengaliDigits(n) : String(n));

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const [categoryFilter, setCategoryFilter] = useState<AuditCategoryFilter>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcomeFilter>('all');
  const [copiedBackupId, setCopiedBackupId] = useState<string | null>(null);

  const successCount = useMemo(
    () => auditLogs.filter((l) => l.outcome === 'success').length,
    [auditLogs]
  );
  const issueCount = useMemo(
    () => auditLogs.filter((l) => l.outcome !== 'success').length,
    [auditLogs]
  );
  const latestBackup = backups[0] || null;
  const protectedCollections = latestBackup?.collectionsCovered ?? 0;

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (categoryFilter !== 'all' && getActionCategory(log.actionType) !== categoryFilter) {
        return false;
      }
      if (outcomeFilter === 'success' && log.outcome !== 'success') return false;
      if (outcomeFilter === 'issues' && log.outcome === 'success') return false;
      if (!q) return true;
      return (
        log.actionType.toLowerCase().includes(q) ||
        log.targetLabel.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.reason.toLowerCase().includes(q) ||
        log.id.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, categoryFilter, outcomeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(Math.max(1, auditPage), totalPages);
  const paginatedLogs = useMemo(
    () => filteredLogs.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredLogs, safePage, pageSize]
  );

  const auditBars = useMemo(
    () =>
      adminCharts.audit.backupAndAuditBar.map((b) => ({
        ...b,
        displayLabel: isBn ? b.labelBn : b.labelEn,
      })),
    [adminCharts.audit.backupAndAuditBar, isBn]
  );

  const maxBarVal = useMemo(() => {
    const m = auditBars.reduce((acc, b) => Math.max(acc, Number(b.primaryValue) || 0), 0);
    return Math.max(5, m);
  }, [auditBars]);

  const categoryCounts = useMemo(() => {
    const counts: Record<AuditCategoryFilter, number> = {
      all: auditLogs.length,
      security: 0,
      users_roles: 0,
      support: 0,
      system: 0,
    };
    for (const l of auditLogs) {
      counts[getActionCategory(l.actionType)] += 1;
    }
    return counts;
  }, [auditLogs]);

  const handleCopyHash = async (bkp: PlatformBackupRecord) => {
    try {
      await navigator.clipboard.writeText(bkp.integrityHash);
      setCopiedBackupId(bkp.id);
      setTimeout(() => setCopiedBackupId(null), 1800);
      showToast(isBn ? 'ইন্টিগ্রিটি হ্যাশ কপি করা হয়েছে।' : 'Integrity hash copied.');
    } catch {
      showToast(isBn ? 'কপি করা যায়নি।' : 'Could not copy hash.');
    }
  };

  const categoryTabs: Array<{ id: AuditCategoryFilter; bn: string; en: string }> = [
    { id: 'all', bn: 'সব', en: 'All' },
    { id: 'security', bn: 'নিরাপত্তা', en: 'Security' },
    { id: 'users_roles', bn: 'ইউজার ও রোল', en: 'Users & Roles' },
    { id: 'support', bn: 'সাপোর্ট', en: 'Support' },
    { id: 'system', bn: 'পলিসি ও ব্যাকআপ', en: 'Policy & Backup' },
  ];

  return (
    <div data-testid="admin-audit-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Live Subtitle + Actions                   */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'অডিট লগ ও ব্যাকআপ' : 'Audit Logs & Backup'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>
              {isBn
                ? `${formatNum(auditLogs.length)}টি অডিট ইভেন্ট`
                : `${auditLogs.length} audit events`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${formatNum(backups.length)}টি ব্যাকআপ স্ন্যাপশট`
                : `${backups.length} backup snapshots`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {isBn
                ? `${formatNum(protectedCollections)}টি কালেকশন সুরক্ষিত`
                : `${protectedCollections} collections protected`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onExportSafeReport}
            className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'রিপোর্ট এক্সপোর্ট (JSON)' : 'Export JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSetBackupConfirmOpen(true)}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'ব্যাকআপ যাচাই করুন' : 'Verify Backup'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 BALANCED KPI CARDS                                           */}
      {/* ================================================================= */}
      <div className="ss-kpi-grid-4 items-stretch">
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট অডিট ইভেন্ট' : 'Total Audit Events'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {formatNum(auditLogs.length)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `সফল ${formatNum(successCount)} · ব্যর্থ/ব্লক ${formatNum(issueCount)}`
                : `${successCount} success · ${issueCount} blocked/failed`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'ব্যাকআপ স্ন্যাপশট' : 'Backup Snapshots'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 leading-none">
              {formatNum(backups.length)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {backups.length > 0
                ? isBn
                  ? 'সব যাচাইকৃত ও অপরিবর্তিত'
                  : 'Verified non-destructive'
                : isBn
                ? 'প্রথম যাচাইয়ের জন্য প্রস্তুত'
                : 'Ready for first check'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সুরক্ষিত কালেকশন' : 'Protected Collections'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {formatNum(protectedCollections)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'স্কিমা ও সিকিউরিটি রুল কভারেজ' : 'Schema & rules coverage'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সর্বশেষ যাচাই' : 'Latest Check'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[18px] sm:text-[21px] font-bold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 leading-tight">
              {latestBackup ? latestBackup.timestamp.slice(0, 10) : isBn ? 'বাকি আছে' : 'Pending'}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 font-mono tabular-nums">
              {latestBackup
                ? latestBackup.timestamp.slice(11, 19) || '—'
                : isBn
                ? 'এখনো রান করা হয়নি'
                : 'Not yet executed'}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. COMPACT ANALYTICS ROW (Emerald + Semantic Palette)             */}
      {/* ================================================================= */}
      <div
        data-testid="admin-audit-charts-row"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Audit Action Breakdown Donut */}
        <div
          data-testid="admin-audit-action-pie"
          className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
        >
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'অ্যাডমিন অ্যাকশন বিভাজন' : 'Audit action mix'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {isBn
                ? `মোট ${formatNum(auditLogs.length)}টি অপরিবর্তনীয় ইভেন্টের ধরন`
                : `Distribution across ${auditLogs.length} immutable events`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      auditLogs.length > 0
                        ? adminCharts.audit.auditActionPie
                        : [
                            {
                              key: 'empty',
                              nameBn: 'রেকর্ড নেই',
                              nameEn: 'No events',
                              value: 1,
                              color: 'rgba(148,163,184,0.25)',
                            },
                          ]
                    }
                    dataKey="value"
                    nameKey={isBn ? 'nameBn' : 'nameEn'}
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={62}
                    paddingAngle={auditLogs.length > 0 ? 2.5 : 0}
                    cornerRadius={auditLogs.length > 0 ? 4 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {(auditLogs.length > 0
                      ? adminCharts.audit.auditActionPie
                      : [{ key: 'empty', color: 'rgba(148,163,184,0.25)' }]
                    ).map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  {auditLogs.length > 0 && (
                    <Tooltip
                      formatter={(value, name) => [
                        isBn
                          ? `${toBengaliDigits(Number(value) || 0)}টি`
                          : `${Number(value) || 0} events`,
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
                  {formatNum(auditLogs.length)}
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  {isBn ? 'মোট লগ' : 'Events'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-2.5">
              {adminCharts.audit.auditActionPie.map((slice) => (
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
            </div>
          </div>
        </div>

        {/* Audit & Backup Bar Chart */}
        <div
          data-testid="admin-audit-backup-bar"
          className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'অডিট ও ব্যাকআপ সারসংক্ষেপ' : 'Audit & backup overview'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isBn
                  ? `ইভেন্ট ${formatNum(auditLogs.length)} · স্ন্যাপশট ${formatNum(backups.length)} · কালেকশন ${formatNum(protectedCollections)}`
                  : `Events ${auditLogs.length} · Snapshots ${backups.length} · Collections ${protectedCollections}`}
              </p>
            </div>
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'রিয়েল ডেটা' : 'Live counts'}
            </span>
          </div>

          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={auditBars} margin={{ top: 20, right: 12, left: -18, bottom: 4 }}>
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
                  domain={[0, Math.ceil(maxBarVal * 1.2)]}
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
                  maxBarSize={54}
                  isAnimationActive={false}
                >
                  {auditBars.map((bar) => (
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

      {/* ================================================================= */}
      {/* 4. BACKUP VERIFICATION & RECOVERY CARDS (With Safe Confirm)       */}
      {/* ================================================================= */}
      <div className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn
                  ? 'ডেটা ব্যাকআপ যাচাই ও নিরাপদ পুনরুদ্ধার'
                  : 'Backup Verification & Safe Recovery'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {isBn
                  ? 'এই যাচাই ও JSON এক্সপোর্ট সম্পূর্ণ নিরাপদ (Read-only) — কোনো ব্যবহারকারীর লাইভ ডেটা পরিবর্তন বা মুছে ফেলা হয় না।'
                  : 'Verification and JSON export are strictly read-only — live worker records are never overwritten.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-backup-verify-trigger"
            onClick={() => onSetBackupConfirmOpen(true)}
            className="min-h-[48px] sm:min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isBn ? 'ব্যাকআপ ইন্টিগ্রিটি যাচাই করুন' : 'Verify Backup Integrity'}
            </span>
          </button>
        </div>

        {backupConfirmOpen && (
          <div
            data-testid="admin-backup-confirm-panel"
            className="p-4 rounded-2xl bg-amber-50/85 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4.5 h-4.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-[13px] text-amber-900 dark:text-amber-200 font-semibold leading-relaxed">
                {isBn
                  ? 'নতুন ব্যাকআপ ইন্টিগ্রিটি যাচাই শুরু করবেন? এতে অডিট লগে একটি নতুন ভেরিফিকেশন রেকর্ড স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                  : 'Start a new backup integrity check? This logs a new verification entry in the immutable audit trail.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSetBackupConfirmOpen(false)}
                className="flex-1 sm:flex-none min-h-[48px] sm:min-h-[38px] px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/80 dark:bg-slate-900/60 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-white cursor-pointer transition-colors"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                data-testid="admin-backup-confirm-btn"
                onClick={() => {
                  onSetBackupConfirmOpen(false);
                  onRunBackupVerification();
                }}
                className="flex-1 sm:flex-none min-h-[48px] sm:min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
              >
                {isBn ? 'নিশ্চিত করুন' : 'Confirm'}
              </button>
            </div>
          </div>
        )}

        {backups.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 space-y-2">
            <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
              <Database className="w-5 h-5" />
            </span>
            <p className="text-[13.5px] font-semibold text-slate-700 dark:text-slate-200">
              {isBn
                ? 'এখনো কোনো ব্যাকআপ যাচাই রেকর্ড নেই'
                : 'No backup verification records yet'}
            </p>
            <p className="text-[12px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'উপরের বাটনে ক্লিক করে প্রথম স্কিমা ও সিকিউরিটি রুলস যাচাই সম্পন্ন করুন।'
                : 'Click Verify Backup Integrity above to record your first snapshot check.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
            {backups.map((bkp) => {
              const isCopied = copiedBackupId === bkp.id;
              return (
                <div
                  key={bkp.id}
                  className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-800/45 border border-slate-200/75 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md border text-[10.5px] font-bold uppercase tracking-wide bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70">
                        {bkp.status} · {formatNum(bkp.collectionsCovered)}{' '}
                        {isBn ? 'কালেকশন' : 'collections'}
                      </span>
                      <span className="text-[11.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {bkp.timestamp}
                      </span>
                    </div>

                    <p className="text-[13px] font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                      {bkp.notes}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="font-mono text-slate-500 dark:text-slate-400 truncate min-w-0">
                      {bkp.integrityHash}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyHash(bkp)}
                      className="min-h-[36px] sm:min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                      aria-label={isBn ? 'হ্যাশ কপি করুন' : 'Copy hash'}
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span className="font-semibold">
                        {isCopied ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {isBn ? `পরিচালক: ${bkp.initiatedBy}` : `By: ${bkp.initiatedBy}`}
                    </span>
                    <span className="font-mono shrink-0">
                      {bkp.type === 'manual_verification'
                        ? isBn
                          ? 'ম্যানুয়াল চেক'
                          : 'Manual'
                        : isBn
                        ? 'স্বয়ংক্রিয়'
                        : 'Automated'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 5. IMMUTABLE AUDIT TIMELINE WITH FILTERS & PAGINATION             */}
      {/* ================================================================= */}
      <div className={`${cardSurface} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn
                  ? 'অপরিবর্তনীয় প্রশাসনিক অডিট টাইমলাইন'
                  : 'Immutable Administrative Audit Timeline'}
              </h3>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isBn
                  ? `মোট ${formatNum(filteredLogs.length)}টি মিল পাওয়া গেছে`
                  : `Showing ${filteredLogs.length} matching events`}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs self-start sm:self-auto">
              {(
                [
                  { id: 'all', bn: 'সব ফলাফল', en: 'All' },
                  { id: 'success', bn: 'সফল', en: 'Success' },
                  { id: 'issues', bn: 'ব্যর্থ/ব্লক', en: 'Issues' },
                ] as const
              ).map((o) => {
                const active = outcomeFilter === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setOutcomeFilter(o.id);
                      onChangeAuditPage(1);
                    }}
                    className={`min-h-[38px] sm:min-h-[32px] px-2.5 rounded-lg font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isBn ? o.bn : o.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Bar + Category Filter Chips */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  onChangeAuditSearch(e.target.value);
                  onChangeAuditPage(1);
                }}
                placeholder={
                  isBn
                    ? 'অ্যাকশন, অ্যাডমিন নাম বা টার্গেট আইডি দিয়ে অডিট লগ খুঁজুন...'
                    : 'Search audit history by action, actor, or target...'
                }
                className="w-full min-h-[48px] sm:min-h-[42px] pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/35 focus:border-emerald-600 transition-colors"
              />
              {auditSearch && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeAuditSearch('');
                    onChangeAuditPage(1);
                  }}
                  aria-label={isBn ? 'অনুসন্ধান মুছুন' : 'Clear search'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0 no-scrollbar">
              {categoryTabs.map((tab) => {
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(tab.id);
                      onChangeAuditPage(1);
                    }}
                    className={`min-h-[40px] sm:min-h-[36px] px-3 rounded-xl border text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                      active
                        ? 'bg-emerald-700 border-emerald-700 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400/70 hover:text-emerald-800 dark:hover:text-emerald-300'
                    }`}
                  >
                    {isBn ? tab.bn : tab.en} ({formatNum(categoryCounts[tab.id])})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Timeline Stream */}
        {paginatedLogs.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <span className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <History className="w-5 h-5" />
            </span>
            <p className="text-[14px] font-semibold text-slate-700 dark:text-slate-200">
              {isBn ? 'কোনো অডিট লগ পাওয়া যায়নি' : 'No matching audit logs found'}
            </p>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'অন্য শব্দ বা ফিল্টার নির্বাচন করে আবার চেষ্টা করুন।'
                : 'Try adjusting your search query or filters.'}
            </p>
          </div>
        ) : (
          <div className="p-4 sm:p-5">
            <ol className="relative space-y-0">
              {paginatedLogs.map((log, idx) => {
                const meta = getActionMeta(log.actionType);
                const isSampleLog = log.id.startsWith('aud_900');
                const isLast = idx === paginatedLogs.length - 1;
                const isSuccess = log.outcome === 'success';
                return (
                  <li key={log.id} className="relative flex gap-3.5 sm:gap-4 pb-4 last:pb-0">
                    {/* Vertical timeline connector */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[17px] top-9 bottom-0 w-px bg-slate-200 dark:bg-slate-800"
                      />
                    )}

                    {/* Action Icon Node */}
                    <div
                      className={`relative z-10 w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${meta.dotCls}`}
                    >
                      {meta.icon}
                    </div>

                    {/* Timeline Entry Content */}
                    <div className="flex-1 min-w-0 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/45 dark:bg-slate-800/30 hover:bg-emerald-50/25 dark:hover:bg-slate-800/50 transition-colors p-3.5 sm:p-4 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${meta.chipCls}`}
                          >
                            {isBn ? meta.labelBn : meta.labelEn}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold uppercase tracking-wide whitespace-nowrap ${
                              isSuccess
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70'
                                : 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70'
                            }`}
                          >
                            {log.outcome}
                          </span>
                          {isSampleLog && (
                            <span className="px-2 py-0.5 rounded-md border border-amber-200/80 bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70 text-[10.5px] font-bold whitespace-nowrap">
                              {isBn ? 'নমুনা' : 'Sample'}
                            </span>
                          )}
                        </div>
                        <span className="text-[11.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          {log.timestamp}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[14px] font-bold text-slate-900 dark:text-white break-words leading-snug">
                          {log.targetLabel}
                        </p>
                        <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                          {log.reason}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11.5px] text-slate-500 dark:text-slate-400">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {log.actorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-emerald-700 dark:text-emerald-400">
                            {log.actorRole}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 truncate max-w-full">
                          {log.actionType} · {log.id}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Audit Log Pagination Controls */}
        <div
          data-testid="admin-audit-pagination"
          className="px-4 sm:px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/55 dark:bg-slate-800/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <span className="text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
            {isBn
              ? `পৃষ্ঠা ${formatNum(safePage)} / ${formatNum(totalPages)} · মোট ${formatNum(filteredLogs.length)}টি`
              : `Page ${safePage} / ${totalPages} · ${filteredLogs.length} total`}
          </span>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => onChangeAuditPage(Math.max(1, safePage - 1))}
              className="flex-1 sm:flex-none min-h-[48px] sm:min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {isBn ? 'পূর্ববর্তী' : 'Prev'}
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => onChangeAuditPage(Math.min(totalPages, safePage + 1))}
              className="flex-1 sm:flex-none min-h-[48px] sm:min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {isBn ? 'পরবর্তী' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
