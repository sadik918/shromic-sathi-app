import React, { useEffect, useMemo, useState } from 'react';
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
  Archive,
  Check,
  CheckCircle2,
  Download,
  Megaphone,
  Monitor,
  PhoneCall,
  Save,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { toBengaliDigits } from '../utils/calculations';
import {
  type AdminAuditLog,
  type AdminRole,
  type AdminStoreState,
  type AnnouncementCategory,
  type AuditActionType,
  type PlatformAnnouncement,
  type PlatformConfig,
} from '../utils/adminLogic';
import {
  ADMIN_NOTICE_TEMPLATES,
  computeAnnouncementCounts,
  filterAnnouncements,
  type AdminDashboardChartsData,
  type AdminSettingsSubTab,
  type AnnouncementStatus,
} from '../utils/adminSystemHelpers';
import { AdminCalculatorGovernanceSection } from './AdminCalculatorGovernanceSection';
import { AdminSocialLinksCard } from './AdminSocialLinksCard';
import { LoginSecurityCard } from './LoginSecurityCard';

interface AdminSettingsSectionProps {
  store: AdminStoreState;
  lang: 'bn' | 'en';
  effectiveRole: AdminRole | null;
  actorEmail: string;
  todayISO: string;
  announcementCategoryLabels: Record<AnnouncementCategory, { bn: string; en: string }>;
  annTitleBn: string;
  setAnnTitleBn: (v: string) => void;
  annMessageBn: string;
  setAnnMessageBn: (v: string) => void;
  annCategory: AnnouncementCategory;
  setAnnCategory: (v: AnnouncementCategory) => void;
  annStartDate: string;
  setAnnStartDate: (v: string) => void;
  annEndDate: string;
  setAnnEndDate: (v: string) => void;
  annPreviewDevice: 'mobile' | 'desktop';
  setAnnPreviewDevice: (v: 'mobile' | 'desktop') => void;
  handlePublishAnnouncement: (e: React.FormEvent, asDraft: boolean) => void;
  handleToggleAnnouncementStatus: (
    ann: PlatformAnnouncement,
    nextStatus: 'published' | 'archived'
  ) => void;
  handleDeleteAnnouncement: (ann: PlatformAnnouncement) => void;
  handleToggleFeatureFlag: (key: keyof PlatformConfig['featureFlags']) => void;
  handleToggleMaintenanceMode: () => void;
  handleSavePlatformPreferences: (patch: {
    maintenanceMessageBn: string;
    supportEmail: string;
    supportPhone: string;
    supportHoursBn: string;
  }) => void;
  policyConfirmOpen: boolean;
  setPolicyConfirmOpen: React.Dispatch<React.SetStateAction<boolean>>;
  policyHoursInput: string;
  setPolicyHoursInput: (v: string) => void;
  policyMultiplierInput: string;
  setPolicyMultiplierInput: (v: string) => void;
  policyMinGrossInput: string;
  setPolicyMinGrossInput: (v: string) => void;
  policyReasonInput: string;
  setPolicyReasonInput: (v: string) => void;
  handleConfirmPolicyChange: (e: React.FormEvent) => void;
  publicDemoConfig: {
    enabled: boolean;
    demoEmail: string;
    totalDemoSessions: number;
    blockedWriteAttempts: number;
    lastResetAt: string;
    maintenanceMessageBn: string;
  };
  updatePublicDemoConfig: (patch: { enabled?: boolean; maintenanceMessageBn?: string }) => void;
  resetDemoData: () => void;
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  recordAudit: (params: {
    actionType: AuditActionType;
    targetId: string;
    targetLabel: string;
    outcome?: 'success' | 'denied' | 'failed';
    reason: string;
    metadata?: Record<string, string | number | boolean>;
  }) => AdminAuditLog;
  requestedSubTab?: { tab: AdminSettingsSubTab; token: number } | null;
  adminCharts?: AdminDashboardChartsData;
  onExportReport?: () => void;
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

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  store,
  lang,
  effectiveRole,
  actorEmail,
  todayISO,
  announcementCategoryLabels,
  annTitleBn,
  setAnnTitleBn,
  annMessageBn,
  setAnnMessageBn,
  annCategory,
  setAnnCategory,
  annStartDate,
  setAnnStartDate,
  annEndDate,
  setAnnEndDate,
  annPreviewDevice,
  setAnnPreviewDevice,
  handlePublishAnnouncement,
  handleToggleAnnouncementStatus,
  handleDeleteAnnouncement,
  handleToggleFeatureFlag,
  handleToggleMaintenanceMode,
  handleSavePlatformPreferences,
  policyConfirmOpen,
  setPolicyConfirmOpen,
  policyHoursInput,
  setPolicyHoursInput,
  policyMultiplierInput,
  setPolicyMultiplierInput,
  policyMinGrossInput,
  setPolicyMinGrossInput,
  policyReasonInput,
  setPolicyReasonInput,
  handleConfirmPolicyChange,
  publicDemoConfig,
  updatePublicDemoConfig,
  showToast,
  showError,
  recordAudit,
  requestedSubTab,
  adminCharts,
  onExportReport,
}) => {
  const isBn = lang === 'bn';
  const formatNum = (val: number) => (isBn ? toBengaliDigits(val) : String(val));

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const [subTab, setSubTab] = useState<AdminSettingsSubTab>('notices');
  const [annStatusFilter, setAnnStatusFilter] = useState<AnnouncementStatus | 'all'>('all');
  const [annSearch, setAnnSearch] = useState('');
  const [featureSearch, setFeatureSearch] = useState('');

  useEffect(() => {
    if (requestedSubTab?.tab) {
      setSubTab(requestedSubTab.tab);
    }
  }, [requestedSubTab]);

  const [maintenanceMsgDraft, setMaintenanceMsgDraft] = useState(
    store.config.maintenanceMessageBn
  );
  const [supportEmailDraft, setSupportEmailDraft] = useState(store.config.supportEmail);
  const [supportPhoneDraft, setSupportPhoneDraft] = useState(store.config.supportPhone);
  const [supportHoursDraft, setSupportHoursDraft] = useState(store.config.supportHoursBn);

  const annCounts = useMemo(
    () => computeAnnouncementCounts(store.announcements),
    [store.announcements]
  );

  const filteredAnnouncements = useMemo(
    () => filterAnnouncements(store.announcements, annStatusFilter, annSearch),
    [store.announcements, annStatusFilter, annSearch]
  );

  const enabledFlagsCount = useMemo(
    () => Object.values(store.config.featureFlags).filter(Boolean).length,
    [store.config.featureFlags]
  );
  const totalFlagsCount = useMemo(
    () => Object.keys(store.config.featureFlags).length,
    [store.config.featureFlags]
  );

  const settingsBars = useMemo(() => {
    if (!adminCharts) return [];
    return adminCharts.settings.featureAndCategoryBar.map((b) => ({
      ...b,
      displayLabel: isBn ? b.labelBn : b.labelEn,
    }));
  }, [adminCharts, isBn]);

  const maxSettingsBarVal = useMemo(() => {
    const m = settingsBars.reduce((acc, b) => Math.max(acc, Number(b.primaryValue) || 0), 0);
    return Math.max(5, m);
  }, [settingsBars]);

  const subTabs: Array<{
    id: AdminSettingsSubTab;
    labelBn: string;
    labelEn: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: 'notices',
      labelBn: 'ঘোষণা ও নোটিশ',
      labelEn: 'Notices',
      icon: <Megaphone className="w-4 h-4 shrink-0" />,
      count: annCounts.total,
    },
    {
      id: 'features',
      labelBn: 'ফিচার ও রক্ষণাবেক্ষণ',
      labelEn: 'Features',
      icon: <Sliders className="w-4 h-4 shrink-0" />,
      count: enabledFlagsCount,
    },
    {
      id: 'policy',
      labelBn: 'বেতন ও ক্যালকুলেটর নীতি',
      labelEn: 'Wage Policy',
      icon: <Settings className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'social',
      labelBn: 'সোশ্যাল লিংক',
      labelEn: 'Social Links',
      icon: <Share2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'security',
      labelBn: 'লগইন ও নিরাপত্তা',
      labelEn: 'Login & Security',
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
    },
  ];

  const featureItems: Array<{
    key: keyof PlatformConfig['featureFlags'];
    group: 'entry' | 'finance';
    labelBn: string;
    labelEn: string;
    descBn: string;
    descEn: string;
  }> = [
    {
      key: 'voiceEntry',
      group: 'entry',
      labelBn: 'বাংলা ভয়েস এন্ট্রি',
      labelEn: 'Bengali Voice Entry',
      descBn: 'মুখে বলে ওভারটাইম ও হাজিরা এন্ট্রি',
      descEn: 'Voice-based attendance and overtime input',
    },
    {
      key: 'googleContactsSync',
      group: 'entry',
      labelBn: 'গুগল কন্টাক্ট সিঙ্ক',
      labelEn: 'Google Contacts Sync',
      descBn: 'সহকর্মী ও কারখানার নম্বর সংরক্ষণ',
      descEn: 'Sync supervisor and factory contacts',
    },
    {
      key: 'offlineSyncBanner',
      group: 'entry',
      labelBn: 'অফলাইন সিঙ্ক সূচক',
      labelEn: 'Offline Sync Indicator',
      descBn: 'অফলাইন ও সিঙ্ক সম্পন্ন অবস্থা প্রদর্শন',
      descEn: 'Display offline and sync state badges',
    },
    {
      key: 'pdfPayslipExport',
      group: 'finance',
      labelBn: 'পে-স্লিপ ও রিপোর্ট ডাউনলোড',
      labelEn: 'Payslip & Report Export',
      descBn: 'মাসিক বেতন ও হাজিরা রিপোর্ট প্রিন্ট সুবিধা',
      descEn: 'Monthly printable payslip and attendance report',
    },
    {
      key: 'personalLoanTracker',
      group: 'finance',
      labelBn: 'ধার-দেনা ও কিস্তি হিসাব',
      labelEn: 'Personal Loan Tracker',
      descBn: 'ব্যক্তিগত লেনদেন ও কিস্তি রিমাইন্ডার',
      descEn: 'Track personal loans and installments',
    },
  ];

  const statusBadgeMap: Record<AnnouncementStatus, { bn: string; en: string; cls: string }> = {
    published: {
      bn: 'প্রকাশিত',
      en: 'Published',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/70',
    },
    draft: {
      bn: 'খসড়া',
      en: 'Draft',
      cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    },
    archived: {
      bn: 'আর্কাইভ',
      en: 'Archived',
      cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    },
  };

  return (
    <div data-testid="admin-settings-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Live Subtitle + Actions                   */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'নোটিশ ও অ্যাপ সেটিংস' : 'Notices & App Settings'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>
              {isBn
                ? `${formatNum(annCounts.published)}টি প্রকাশিত নোটিশ`
                : `${annCounts.published} live notices`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${formatNum(enabledFlagsCount)}/${formatNum(totalFlagsCount)} ফিচার চালু`
                : `${enabledFlagsCount}/${totalFlagsCount} features on`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                store.config.maintenanceMode
                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold'
              }
            >
              {store.config.maintenanceMode
                ? isBn
                  ? 'রক্ষণাবেক্ষণ মোড চালু'
                  : 'Maintenance ON'
                : isBn
                ? 'অ্যাপ স্বাভাবিক চালু'
                : 'System Operational'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onExportReport && (
            <button
              type="button"
              onClick={onExportReport}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('security')}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{isBn ? 'লগইন ও নিরাপত্তা' : 'Security'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 BALANCED KPI CARDS (Matches Dashboard Counts)                */}
      {/* ================================================================= */}
      <div className="ss-kpi-grid-4">
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট নোটিশ' : 'Total Notices'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {formatNum(annCounts.total)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `খসড়া ${formatNum(annCounts.draft)} · আর্কাইভ ${formatNum(annCounts.archived)}`
                : `${annCounts.draft} drafts · ${annCounts.archived} archived`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'প্রকাশিত নোটিশ' : 'Published'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 leading-none">
              {formatNum(annCounts.published)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'শ্রমিকদের অ্যাপে দৃশ্যমান' : 'Visible in worker app'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সচল ফিচার' : 'Active Features'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {formatNum(enabledFlagsCount)}
              <span className="text-base font-medium text-slate-400">
                /{formatNum(totalFlagsCount)}
              </span>
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'অ্যাপ ফিচার সুইচ অবস্থা' : 'Enabled feature flags'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'অ্যাপ স্ট্যাটাস' : 'System Mode'}
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                store.config.maintenanceMode
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <Wrench className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p
              className={`text-[22px] sm:text-[26px] font-bold tracking-tight leading-none ${
                store.config.maintenanceMode
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {store.config.maintenanceMode
                ? isBn
                  ? 'রক্ষণাবেক্ষণ'
                  : 'Maintenance'
                : isBn
                ? 'স্বাভাবিক'
                : 'Normal'}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `বেতন নীতি: ${store.config.currentCalculationPolicy.version}`
                : `Policy: ${store.config.currentCalculationPolicy.version}`}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. DUAL COMPACT ANALYTICS ROW (Emerald + Semantic Palette)        */}
      {/* ================================================================= */}
      {adminCharts && (
        <div
          data-testid="admin-settings-charts-row"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
        >
          {/* Notice Status Donut */}
          <div
            data-testid="admin-settings-notice-pie"
            className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
          >
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'নোটিশ স্ট্যাটাস বিভাজন' : 'Notice status mix'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isBn
                  ? `মোট ${formatNum(annCounts.total)}টি নোটিশের প্রকাশনা অবস্থা`
                  : `Publication status across ${annCounts.total} notices`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={
                        annCounts.total > 0
                          ? adminCharts.settings.noticeStatusPie
                          : [
                              {
                                key: 'empty',
                                nameBn: 'নোটিশ নেই',
                                nameEn: 'No notices',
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
                      paddingAngle={annCounts.total > 0 ? 2.5 : 0}
                      cornerRadius={annCounts.total > 0 ? 4 : 0}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {(annCounts.total > 0
                        ? adminCharts.settings.noticeStatusPie
                        : [{ key: 'empty', color: 'rgba(148,163,184,0.25)' }]
                      ).map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    {annCounts.total > 0 && (
                      <Tooltip
                        formatter={(value, name) => [
                          isBn
                            ? `${toBengaliDigits(Number(value) || 0)}টি`
                            : `${Number(value) || 0} notices`,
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
                    {formatNum(annCounts.total)}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    {isBn ? 'মোট নোটিশ' : 'Notices'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                {adminCharts.settings.noticeStatusPie.map((slice) => (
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
                          width: `${Math.max(slice.value > 0 ? 5 : 0, Math.min(100, slice.percent))}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active Features & Notices Bar Chart */}
          <div
            data-testid="admin-settings-feature-bar"
            className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'সচল ফিচার ও নোটিশ চিত্র' : 'Active features & notices'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isBn
                    ? 'চালু অ্যাপ ফিচার, প্রকাশিত নোটিশ ও সংরক্ষিত টেমপ্লেটের তুলনা'
                    : 'Live counts across enabled feature flags, notices, and templates'}
                </p>
              </div>
              <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                {isBn
                  ? `${formatNum(enabledFlagsCount)}/${formatNum(totalFlagsCount)} সচল`
                  : `${enabledFlagsCount}/${totalFlagsCount} active`}
              </span>
            </div>

            <div className="h-[168px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={settingsBars}
                  margin={{ top: 22, right: 10, left: -18, bottom: 2 }}
                  barCategoryGap="28%"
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
                    domain={[0, maxSettingsBarVal]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => (isBn ? toBengaliDigits(Number(v) || 0) : String(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)}টি`
                        : `${Number(value) || 0} items`,
                      isBn ? 'সংখ্যা' : 'Count',
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Bar
                    dataKey="primaryValue"
                    radius={[10, 10, 0, 0]}
                    barSize={52}
                    isAnimationActive={false}
                  >
                    {settingsBars.map((entry) => (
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
      )}

      {/* ================================================================= */}
      {/* 4. SEGMENTED SUB-TAB BAR (Single-Row Scroll on Mobile)            */}
      {/* ================================================================= */}
      <div
        role="tablist"
        aria-label={isBn ? 'সেটিংস বিভাগ' : 'Settings sections'}
        className="flex items-center gap-1 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {subTabs.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`settings-subtab-${tab.id}`}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                active
                  ? 'bg-white dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums ${
                    active
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200'
                      : 'bg-slate-300/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {formatNum(tab.count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: ঘোষণা ও নোটিশ (ANNOUNCEMENTS & NOTICES)                    */}
      {/* ================================================================= */}
      {subTab === 'notices' && (
        <div className="space-y-5">
          {/* Composer & Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
            <div className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                    {isBn ? 'নতুন নোটিশ তৈরি করুন' : 'Create new notice'}
                  </h3>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isBn ? 'এক ট্যাপে টেমপ্লেট বেছে নিয়ে দ্রুত প্রকাশ করুন' : 'Pick a template or draft your announcement'}
                  </p>
                </div>
              </div>

              {/* 1-Tap Templates */}
              <div className="flex flex-wrap gap-2">
                {ADMIN_NOTICE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`notice-template-${tpl.id}`}
                    onClick={() => {
                      setAnnCategory(tpl.category);
                      setAnnTitleBn(tpl.titleBn);
                      setAnnMessageBn(tpl.messageBn);
                    }}
                    className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    <span>{isBn ? tpl.labelBn : tpl.labelEn}</span>
                  </button>
                ))}
              </div>

              <form onSubmit={(e) => handlePublishAnnouncement(e, false)} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isBn ? 'নোটিশের শিরোনাম' : 'Announcement title'}
                  </label>
                  <input
                    type="text"
                    data-testid="ann-title-input"
                    value={annTitleBn}
                    onChange={(e) => setAnnTitleBn(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: ঈদুল ফিতরের সরকারি ছুটির তালিকা যুক্ত হয়েছে'
                        : 'Enter announcement headline...'
                    }
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {isBn ? 'বিষয়ের ধরন' : 'Category'}
                    </label>
                    <select
                      value={annCategory}
                      onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    >
                      {Object.entries(announcementCategoryLabels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {isBn ? v.bn : v.en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {isBn ? 'শুরুর তারিখ' : 'Start date'}
                    </label>
                    <input
                      type="date"
                      value={annStartDate}
                      onChange={(e) => setAnnStartDate(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      {isBn ? 'শেষ তারিখ' : 'End date'}
                    </label>
                    <input
                      type="date"
                      value={annEndDate}
                      onChange={(e) => setAnnEndDate(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isBn ? 'বিস্তারিত বার্তা' : 'Announcement message'}
                  </label>
                  <textarea
                    rows={3}
                    data-testid="ann-message-input"
                    value={annMessageBn}
                    onChange={(e) => setAnnMessageBn(e.target.value)}
                    placeholder={
                      isBn
                        ? 'শ্রমিকদের জন্য সহজ ও স্পষ্ট বাংলায় বার্তাটি লিখুন...'
                        : 'Write clear announcement details...'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 p-3.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={(e) => handlePublishAnnouncement(e, true)}
                    className="min-h-[48px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                  >
                    {isBn ? 'খসড়া সংরক্ষণ' : 'Save Draft'}
                  </button>
                  <button
                    type="submit"
                    data-testid="publish-ann-submit"
                    className="min-h-[48px] sm:min-h-[40px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer transition-colors shadow-xs"
                  >
                    {isBn ? 'এখনই প্রকাশ করুন' : 'Publish Notice'}
                  </button>
                </div>
              </form>
            </div>

            {/* Live Preview */}
            <div className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-6 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                    {isBn ? 'লাইভ প্রিভিউ' : 'Live preview'}
                  </h3>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {isBn ? 'কর্মীদের স্ক্রিনে যেমন দেখাবে' : 'How it looks to workers'}
                  </p>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setAnnPreviewDevice('mobile')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      annPreviewDevice === 'mobile'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{isBn ? 'মোবাইল' : 'Mobile'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnPreviewDevice('desktop')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      annPreviewDevice === 'desktop'
                        ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>{isBn ? 'ডেস্কটপ' : 'Desktop'}</span>
                  </button>
                </div>
              </div>

              <div
                className={`mx-auto rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/75 dark:bg-emerald-950/35 p-4 space-y-2.5 ${
                  annPreviewDevice === 'mobile' ? 'max-w-[320px]' : 'w-full'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-800 dark:text-emerald-300">
                    {isBn
                      ? announcementCategoryLabels[annCategory].bn
                      : announcementCategoryLabels[annCategory].en}
                  </span>
                  <span className="font-mono text-[11px] text-emerald-700/80 dark:text-emerald-400">
                    {annStartDate}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug break-words">
                  {annTitleBn.trim() ||
                    (isBn ? 'নোটিশের শিরোনাম এখানে দেখাবে' : 'Announcement headline preview')}
                </p>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                  {annMessageBn.trim() ||
                    (isBn
                      ? 'আপনার লেখা বার্তা শ্রমিকদের ফোনে এভাবে প্রদর্শিত হবে।'
                      : 'Your announcement body will appear here.')}
                </p>
              </div>
            </div>
          </div>

          {/* Filterable Premium Notice Cards */}
          <div className={`${cardSurface} p-4 sm:p-6 space-y-4`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'সকল নোটিশের তালিকা' : 'Announcements'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isBn
                    ? `${formatNum(filteredAnnouncements.length)}টি নোটিশ প্রদর্শিত হচ্ছে`
                    : `${filteredAnnouncements.length} notices shown`}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {(
                    [
                      { id: 'all', bn: 'সব', en: 'All', count: annCounts.total },
                      { id: 'published', bn: 'প্রকাশিত', en: 'Live', count: annCounts.published },
                      { id: 'draft', bn: 'খসড়া', en: 'Draft', count: annCounts.draft },
                      { id: 'archived', bn: 'আর্কাইভ', en: 'Archived', count: annCounts.archived },
                    ] as const
                  ).map((chip) => {
                    const selected = annStatusFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setAnnStatusFilter(chip.id)}
                        className={`min-h-[38px] sm:min-h-[34px] px-3 py-1 rounded-xl text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer border ${
                          selected
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                        }`}
                      >
                        <span>{isBn ? chip.bn : chip.en}</span>
                        <span
                          className={`font-mono tabular-nums text-[10.5px] px-1.5 rounded ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {formatNum(chip.count)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={annSearch}
                    onChange={(e) => setAnnSearch(e.target.value)}
                    placeholder={isBn ? 'শিরোনাম খুঁজুন...' : 'Search notices...'}
                    className="w-full min-h-[42px] sm:min-h-[36px] pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                  {annSearch && (
                    <button
                      type="button"
                      aria-label={isBn ? 'খোঁজা মুছুন' : 'Clear search'}
                      onClick={() => setAnnSearch('')}
                      className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {filteredAnnouncements.length === 0 ? (
              <div className="py-10 rounded-2xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-1">
                <Megaphone className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  {isBn ? 'কোনো নোটিশ পাওয়া যায়নি' : 'No notices found'}
                </p>
                <p className="text-xs text-slate-400">
                  {isBn ? 'অন্য স্ট্যাটাস বা সার্চ দিয়ে চেষ্টা করুন।' : 'Try another filter or create a new notice above.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                {filteredAnnouncements.map((ann) => {
                  const st = statusBadgeMap[ann.status];
                  return (
                    <div
                      key={ann.id}
                      className="h-full rounded-2xl bg-slate-50/60 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between gap-4 hover:border-emerald-300/80 dark:hover:border-emerald-800/80 transition-colors"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                            {isBn
                              ? announcementCategoryLabels[ann.category].bn
                              : announcementCategoryLabels[ann.category].en}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold shrink-0 ${st.cls}`}
                          >
                            {isBn ? st.bn : st.en}
                          </span>
                        </div>

                        <p className="font-bold text-slate-900 dark:text-white text-[14.5px] leading-snug break-words">
                          {ann.titleBn}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 break-words">
                          {ann.messageBn}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {ann.startDate} → {ann.endDate}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {ann.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => handleToggleAnnouncementStatus(ann, 'published')}
                              className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{isBn ? 'প্রকাশ' : 'Publish'}</span>
                            </button>
                          )}
                          {ann.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => handleToggleAnnouncementStatus(ann, 'archived')}
                              className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={isBn ? 'নোটিশ মুছুন' : 'Delete notice'}
                            onClick={() => handleDeleteAnnouncement(ann)}
                            className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ফিচার ও রক্ষণাবেক্ষণ (GROUPED + SEARCHABLE TOGGLES)         */}
      {/* ================================================================= */}
      {subTab === 'features' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* Grouped Feature Toggles */}
          <div className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-6 space-y-5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'অ্যাপের মূল সুবিধাসমূহ' : 'App feature controls'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isBn
                    ? `${formatNum(enabledFlagsCount)}/${formatNum(totalFlagsCount)}টি ফিচার সক্রিয় আছে`
                    : `${enabledFlagsCount} of ${totalFlagsCount} features enabled`}
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="feature-toggle-search"
                  value={featureSearch}
                  onChange={(e) => setFeatureSearch(e.target.value)}
                  placeholder={isBn ? 'ফিচার খুঁজুন...' : 'Search features...'}
                  className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
                {featureSearch && (
                  <button
                    type="button"
                    aria-label={isBn ? 'খোঁজা মুছুন' : 'Clear search'}
                    onClick={() => setFeatureSearch('')}
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {(() => {
              const q = featureSearch.trim().toLowerCase();
              const groups: Array<{
                id: 'entry' | 'finance';
                titleBn: string;
                titleEn: string;
              }> = [
                { id: 'entry', titleBn: 'এন্ট্রি ও সিঙ্ক', titleEn: 'Entry & Sync' },
                { id: 'finance', titleBn: 'রিপোর্ট ও অর্থ', titleEn: 'Reports & Finance' },
              ];
              const matchQuery = (bn: string, en: string, descBn: string, descEn: string) =>
                !q ||
                bn.toLowerCase().includes(q) ||
                en.toLowerCase().includes(q) ||
                descBn.toLowerCase().includes(q) ||
                descEn.toLowerCase().includes(q);
              const showMaintenance = matchQuery(
                'রক্ষণাবেক্ষণ নোটিশ মোড ডেমো বাটন',
                'Maintenance Banner Mode Login Demo Button',
                'চালু করলে অ্যাপের ওপর জরুরি সতর্কবার্তা দেখাবে',
                'Displays maintenance notice banner across app'
              );
              const anyFeatureMatched =
                showMaintenance ||
                featureItems.some((item) =>
                  matchQuery(item.labelBn, item.labelEn, item.descBn, item.descEn)
                );

              if (!anyFeatureMatched) {
                return (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {isBn ? 'কোনো মিল পাওয়া যায়নি।' : 'No matching features found.'}
                  </p>
                );
              }

              return (
                <div className="space-y-5">
                  {groups.map((grp) => {
                    const grpItems = featureItems.filter(
                      (item) =>
                        item.group === grp.id &&
                        matchQuery(item.labelBn, item.labelEn, item.descBn, item.descEn)
                    );
                    if (grpItems.length === 0) return null;
                    return (
                      <div key={grp.id} className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                          {isBn ? grp.titleBn : grp.titleEn}
                        </p>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/75 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/25 px-4">
                          {grpItems.map((item) => {
                            const enabled = store.config.featureFlags[item.key];
                            return (
                              <div
                                key={item.key}
                                className="py-3.5 flex items-center justify-between gap-4"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                      {isBn ? item.labelBn : item.labelEn}
                                    </p>
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                        enabled
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                          : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                      }`}
                                    >
                                      {enabled ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {isBn ? item.descBn : item.descEn}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={enabled}
                                  aria-label={isBn ? item.labelBn : item.labelEn}
                                  data-testid={`feature-switch-${item.key}`}
                                  onClick={() => handleToggleFeatureFlag(item.key)}
                                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                    enabled ? 'bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                                      enabled ? 'translate-x-6' : 'translate-x-1'
                                    }`}
                                  />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {showMaintenance && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                        {isBn ? 'সিস্টেম ও রক্ষণাবেক্ষণ' : 'System & Maintenance'}
                      </p>
                      <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/45 dark:bg-amber-950/20 px-4 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {isBn ? 'রক্ষণাবেক্ষণ নোটিশ মোড' : 'Maintenance Banner Mode'}
                            </p>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                store.config.maintenanceMode
                                  ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200'
                                  : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {store.config.maintenanceMode
                                ? isBn
                                  ? 'চালু'
                                  : 'ON'
                                : isBn
                                ? 'বন্ধ'
                                : 'OFF'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {isBn
                              ? 'চালু করলে অ্যাপের ওপর জরুরি সতর্কবার্তা দেখাবে'
                              : 'Displays maintenance notice banner across app'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={store.config.maintenanceMode}
                          aria-label={isBn ? 'রক্ষণাবেক্ষণ নোটিশ মোড' : 'Maintenance Banner Mode'}
                          data-testid="feature-switch-maintenance"
                          onClick={handleToggleMaintenanceMode}
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            store.config.maintenanceMode
                              ? 'bg-amber-600'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                              store.config.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Login Page Demo Button Toggle (moved from Dashboard in Prompt 33) */}
                      <div
                        data-testid="settings-demo-toggle-card"
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {isBn ? 'লগইন ডেমো মোড বাটন' : 'Login Page Demo Button'}
                            </p>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                publicDemoConfig.enabled
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {publicDemoConfig.enabled
                                ? isBn
                                  ? 'চালু'
                                  : 'ON'
                                : isBn
                                ? 'বন্ধ'
                                : 'OFF'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {publicDemoConfig.enabled
                              ? isBn
                                ? 'লগইন পেজে "ডেমো দেখুন" বাটন দৃশ্যমান আছে'
                                : 'Try Demo button is visible on login'
                              : isBn
                              ? 'লগইন পেজে ডেমো বাটন লুকানো আছে'
                              : 'Try Demo button is hidden on login'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={publicDemoConfig.enabled}
                          aria-label={isBn ? 'লগইন ডেমো মোড বাটন' : 'Login Page Demo Button'}
                          data-testid="settings-toggle-demo-btn"
                          onClick={() => {
                            const nextEnabled = !publicDemoConfig.enabled;
                            updatePublicDemoConfig({ enabled: nextEnabled });
                            showToast(
                              nextEnabled
                                ? isBn
                                  ? 'লগইন পেজে ডেমো মোড বাটন চালু করা হয়েছে'
                                  : 'Login page Try Demo button enabled'
                                : isBn
                                ? 'লগইন পেজ থেকে ডেমো মোড বাটন বন্ধ করা হয়েছে'
                                : 'Login page Try Demo button disabled'
                            );
                          }}
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            publicDemoConfig.enabled
                              ? 'bg-emerald-700'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                              publicDemoConfig.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Right Column: Support Contact & Banner Message */}
          <div className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-6 space-y-4`}>
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <PhoneCall className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'সাপোর্ট তথ্য ও সতর্কবার্তা' : 'Support & banner settings'}
                </h3>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isBn ? 'হেল্পলাইন যোগাযোগ ও রক্ষণাবেক্ষণ বার্তা' : 'Helpline details and alert copy'}
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSavePlatformPreferences({
                  maintenanceMessageBn: maintenanceMsgDraft,
                  supportEmail: supportEmailDraft,
                  supportPhone: supportPhoneDraft,
                  supportHoursBn: supportHoursDraft,
                });
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isBn ? 'রক্ষণাবেক্ষণ সতর্কবার্তা' : 'Maintenance message'}
                </label>
                <textarea
                  rows={2}
                  value={maintenanceMsgDraft}
                  onChange={(e) => setMaintenanceMsgDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 p-3 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isBn ? 'সাপোর্ট ইমেইল' : 'Support email'}
                </label>
                <input
                  type="email"
                  value={supportEmailDraft}
                  onChange={(e) => setSupportEmailDraft(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isBn ? 'হেল্পলাইন নম্বর' : 'Helpline phone'}
                </label>
                <input
                  type="text"
                  value={supportPhoneDraft}
                  onChange={(e) => setSupportPhoneDraft(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isBn ? 'সহায়তা প্রদানের সময়' : 'Support hours'}
                </label>
                <input
                  type="text"
                  value={supportHoursDraft}
                  onChange={(e) => setSupportHoursDraft(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <button
                type="submit"
                data-testid="save-platform-prefs-btn"
                className="w-full min-h-[48px] sm:min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>{isBn ? 'সেটিংস সংরক্ষণ করুন' : 'Save Settings'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: বেতন ও ক্যালকুলেটর নীতি (COMPACT POLICY GRID)              */}
      {/* ================================================================= */}
      {subTab === 'policy' && (
        <div className="space-y-5">
          <div className={`${cardSurface} p-4 sm:p-6 space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'বেতন ও ওভারটাইম হিসাব নীতিমালা' : 'Wage & overtime policy'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {isBn
                    ? `সক্রিয় সংস্করণ: ${store.config.currentCalculationPolicy.version} · কার্যকর: ${store.config.currentCalculationPolicy.effectiveFrom}`
                    : `Active: ${store.config.currentCalculationPolicy.version} · Since ${store.config.currentCalculationPolicy.effectiveFrom}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPolicyConfirmOpen((p) => !p)}
                className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer transition-colors"
              >
                {policyConfirmOpen
                  ? isBn
                    ? 'ফর্ম বন্ধ করুন'
                    : 'Close Form'
                  : isBn
                  ? 'নতুন সংস্করণ যুক্ত করুন'
                  : 'Update Policy'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 font-medium block">
                  {isBn ? 'মাসিক কর্মঘণ্টা (ডিভাইজর)' : 'Standard monthly hours'}
                </span>
                <span className="text-[26px] font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none block">
                  {formatNum(store.config.currentCalculationPolicy.standardMonthlyHours)}
                  <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
                    {isBn ? 'ঘণ্টা' : 'hrs'}
                  </span>
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 space-y-1">
                <span className="text-emerald-800 dark:text-emerald-300 font-medium block">
                  {isBn ? 'ওভারটাইম গুণক' : 'Overtime multiplier'}
                </span>
                <span className="text-[26px] font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 leading-none block">
                  {store.config.currentCalculationPolicy.overtimeMultiplier}x
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-1">
                <span className="text-slate-500 dark:text-slate-400 font-medium block">
                  {isBn ? 'গ্রেড-৪ ন্যূনতম মজুরি' : 'Grade-4 minimum wage'}
                </span>
                <span className="text-[26px] font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none block">
                  ৳{formatNum(store.config.currentCalculationPolicy.minimumGrossWageGrade4)}
                </span>
              </div>
            </div>

            {policyConfirmOpen && (
              <form
                onSubmit={handleConfirmPolicyChange}
                className="p-4 sm:p-5 rounded-2xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 space-y-3.5 text-xs"
              >
                <p className="font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
                  {isBn
                    ? 'সূত্র পরিবর্তনের আগে গেজেট বা প্রজ্ঞাপনের কারণ লিখুন; পূর্ববর্তী মাসের হিসাব অপরিবর্তিত থাকবে।'
                    : 'Provide gazette reason before changing formula; past month snapshots remain unchanged.'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                      {isBn ? 'মাসিক কর্মঘণ্টা' : 'Divisor hours'}
                    </label>
                    <input
                      type="number"
                      value={policyHoursInput}
                      onChange={(e) => setPolicyHoursInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                      {isBn ? 'ওভারটাইম গুণক' : 'Multiplier'}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={policyMultiplierInput}
                      onChange={(e) => setPolicyMultiplierInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-800 dark:text-slate-200">
                      {isBn ? 'গ্রেড-৪ মজুরি' : 'Grade-4 gross'}
                    </label>
                    <input
                      type="number"
                      value={policyMinGrossInput}
                      onChange={(e) => setPolicyMinGrossInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold tabular-nums"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  required
                  value={policyReasonInput}
                  onChange={(e) => setPolicyReasonInput(e.target.value)}
                  placeholder={
                    isBn
                      ? 'সরকারি গেজেট বা প্রজ্ঞাপনের বিবরণ লিখুন...'
                      : 'Enter official gazette reference...'
                  }
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <div className="flex flex-col sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPolicyConfirmOpen(false)}
                    className="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer bg-white dark:bg-slate-900"
                  >
                    {isBn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] sm:min-h-[38px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                  >
                    {isBn ? 'নিশ্চিত ও প্রকাশ করুন' : 'Confirm & Publish'}
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">
                {isBn ? 'পূর্ববর্তী সংস্করণ ইতিহাস' : 'Policy version history'}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {store.config.calculationPolicyHistory.map((pol) => (
                  <div
                    key={pol.version}
                    className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono font-bold">
                      <span className="text-emerald-700 dark:text-emerald-400">{pol.version}</span>
                      <span className="text-slate-500 tabular-nums">{pol.effectiveFrom}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {pol.changeReason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <AdminCalculatorGovernanceSection
            effectiveRole={effectiveRole}
            actorEmail={actorEmail}
            todayISO={todayISO}
            lang={lang}
            showToast={showToast}
            showError={showError}
            recordAudit={recordAudit}
          />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: সোশ্যাল লিংক (FULL-WIDTH SOCIAL LINKS CARD)                */}
      {/* ================================================================= */}
      {subTab === 'social' && (
        <div className="w-full">
          <AdminSocialLinksCard lang={lang} />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: লগইন ও নিরাপত্তা (ONE SINGLE PLACE — PROMPT 31 & 32)       */}
      {/* ================================================================= */}
      {subTab === 'security' && (
        <div className="w-full">
          <LoginSecurityCard
            fullWidth
            disableForgotPasswordLink
            roleLabel={
              effectiveRole === 'super_admin'
                ? isBn
                  ? 'সুপার অ্যাডমিন'
                  : 'Super Admin'
                : effectiveRole === 'admin'
                ? isBn
                  ? 'অ্যাডমিন'
                  : 'Admin'
                : isBn
                ? 'মডারেটর'
                : 'Moderator'
            }
            onSecurityEvent={(evt) => {
              recordAudit({
                actionType: 'account_security_updated',
                targetId: evt.action,
                targetLabel: `Admin Security: ${evt.action}`,
                outcome: evt.outcome,
                reason: evt.reason,
                metadata: { action: evt.action, outcome: evt.outcome },
              });
            }}
          />
        </div>
      )}
    </div>
  );
};
