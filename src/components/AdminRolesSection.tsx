import React, { useMemo } from 'react';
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
  Check,
  Download,
  Lock,
  Minus,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Language } from '../types';
import type { AdminRole, AdminRoleAssignment } from '../utils/adminLogic';
import { maskEmailForAdmin } from '../utils/adminLogic';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';
import { toBengaliDigits } from '../utils/calculations';

export type RolesMatrixKey = 'super_admin' | 'admin' | 'support_moderator' | 'ordinary_worker';

export interface RolesMatrixFeatureItem {
  id: string;
  bn: string;
  en: string;
}

export interface RolesMatrixFeatureGroup {
  groupId: string;
  titleBn: string;
  titleEn: string;
  items: RolesMatrixFeatureItem[];
}

export interface AdminRolesSectionProps {
  lang: Language;
  roles: AdminRoleAssignment[];
  adminCharts: AdminDashboardChartsData;
  matrixRoles: Array<{ key: RolesMatrixKey; bn: string; en: string }>;
  featureGroups: RolesMatrixFeatureGroup[];
  allFeatureIds: string[];
  roleFeatureMatrix: Record<RolesMatrixKey, Record<string, boolean>>;
  selectedMatrixGroup: string;
  onSelectMatrixGroup: (groupId: string) => void;
  onToggleRoleFeature: (roleKey: RolesMatrixKey, featureId: string) => void;
  onChangeExistingRole: (targetEmail: string, nextRole: AdminRole, targetUid?: string) => void;
  onExportReport: () => void;

  // Add Admin form props
  newAdminName: string;
  newAdminEmail: string;
  newAdminRole: AdminRole;
  roleReason: string;
  onChangeNewAdminName: (v: string) => void;
  onChangeNewAdminEmail: (v: string) => void;
  onChangeNewAdminRole: (v: AdminRole) => void;
  onChangeRoleReason: (v: string) => void;
  onSubmitAssignAdmin: (e: React.FormEvent) => void;

  // Current actor / role lock info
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

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'A';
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

function getRoleAvatarTone(role: AdminRole): string {
  if (role === 'super_admin') {
    return 'bg-emerald-700 text-white';
  }
  if (role === 'admin') {
    return 'bg-teal-100 text-teal-800 dark:bg-teal-950/80 dark:text-teal-300';
  }
  return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
}

function getRoleChipClass(role: AdminRole): string {
  if (role === 'super_admin') {
    return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300';
  }
  if (role === 'admin') {
    return 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300';
  }
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
}

export const AdminRolesSection: React.FC<AdminRolesSectionProps> = ({
  lang,
  roles,
  adminCharts,
  matrixRoles,
  featureGroups,
  allFeatureIds,
  roleFeatureMatrix,
  selectedMatrixGroup,
  onSelectMatrixGroup,
  onToggleRoleFeature,
  onChangeExistingRole,
  onExportReport,
  newAdminName,
  newAdminEmail,
  newAdminRole,
  roleReason,
  onChangeNewAdminName,
  onChangeNewAdminEmail,
  onChangeNewAdminRole,
  onChangeRoleReason,
  onSubmitAssignAdmin,
  effectiveRole,
  actorUid,
  actorEmail,
}) => {
  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? toBengaliDigits(n) : String(n));
  const canManageRoles = effectiveRole === 'super_admin';

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const roleCounts = useMemo(() => {
    let superAdmins = 0;
    let admins = 0;
    let moderators = 0;
    for (const r of roles) {
      if (r.role === 'super_admin') superAdmins += 1;
      else if (r.role === 'admin') admins += 1;
      else if (r.role === 'support_moderator') moderators += 1;
    }
    return { total: roles.length, superAdmins, admins, moderators };
  }, [roles]);

  // Exact enabled counts strictly filtered against active allFeatureIds
  const enabledByRole = useMemo(() => {
    const out: Record<RolesMatrixKey, number> = {
      super_admin: 0,
      admin: 0,
      support_moderator: 0,
      ordinary_worker: 0,
    };
    for (const col of matrixRoles) {
      out[col.key] = allFeatureIds.filter((fid) => Boolean(roleFeatureMatrix[col.key]?.[fid])).length;
    }
    return out;
  }, [matrixRoles, allFeatureIds, roleFeatureMatrix]);

  const rolePieSlices = adminCharts.roles.adminRolePie;
  const roleBars = useMemo(
    () =>
      adminCharts.roles.rolePermissionsBar.map((b) => ({
        ...b,
        displayLabel: isBn ? b.labelBn : b.labelEn,
      })),
    [adminCharts.roles.rolePermissionsBar, isBn]
  );

  const visibleGroups = useMemo(
    () =>
      featureGroups.filter(
        (grp) => selectedMatrixGroup === 'all' || grp.groupId === selectedMatrixGroup
      ),
    [featureGroups, selectedMatrixGroup]
  );

  const scrollToAddForm = () => {
    const el = document.getElementById('add-admin-role-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div data-testid="admin-roles-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Subtitle + Actions                        */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'রোল ও পারমিশন' : 'Roles & Permissions'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>
              {isBn
                ? `মোট ${fmt(roleCounts.total)} জন টিম সদস্য`
                : `${roleCounts.total} team members`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${fmt(allFeatureIds.length)}টি নিয়ন্ত্রিত ফিচার`
                : `${allFeatureIds.length} controlled features`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
              {isBn
                ? `আপনার রোল: ${getRoleLabel(effectiveRole, true)}`
                : `Your role: ${getRoleLabel(effectiveRole, false)}`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportReport}
            className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="hidden sm:inline">{isBn ? 'এক্সপোর্ট' : 'Export'}</span>
          </button>

          <button
            type="button"
            onClick={scrollToAddForm}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'নতুন অ্যাডমিন' : 'Add Admin'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 BALANCED KPI CARDS (Exact Team Role Counts)                  */}
      {/* ================================================================= */}
      <div
        data-testid="admin-roles-kpi-row"
        className="ss-kpi-grid-4"
      >
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট টিম সদস্য' : 'Total Team'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(roleCounts.total)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'অ্যাডমিন ও মডারেটর' : 'Active role assignments'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সুপার অ্যাডমিন' : 'Super Admins'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-100/80 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(roleCounts.superAdmins)}
            </p>
            <p className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
              {isBn
                ? `${fmt(enabledByRole.super_admin)}/${fmt(allFeatureIds.length)} ফিচার সক্রিয়`
                : `${enabledByRole.super_admin}/${allFeatureIds.length} features`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'অ্যাডমিন' : 'Admins'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(roleCounts.admins)}
            </p>
            <p className="text-[11.5px] font-semibold text-teal-700 dark:text-teal-400 mt-1.5 tabular-nums">
              {isBn
                ? `${fmt(enabledByRole.admin)}/${fmt(allFeatureIds.length)} ফিচার সক্রিয়`
                : `${enabledByRole.admin}/${allFeatureIds.length} features`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মডারেটর' : 'Moderators'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(roleCounts.moderators)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `${fmt(enabledByRole.support_moderator)}/${fmt(allFeatureIds.length)} ফিচার সক্রিয়`
                : `${enabledByRole.support_moderator}/${allFeatureIds.length} features`}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. COMPACT DUAL ANALYTICS ROW (Emerald Palette, Exact Counts)     */}
      {/* ================================================================= */}
      <div
        data-testid="admin-roles-charts-row"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Role Ratio Donut */}
        <div
          data-testid="admin-roles-pie"
          className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
        >
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'টিম রোল বিভাজন' : 'Team role mix'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? `মোট ${fmt(roleCounts.total)} জন দায়িত্বপ্রাপ্ত সদস্য`
                : `Distribution across ${roleCounts.total} staff roles`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={rolePieSlices}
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
                    {rolePieSlices.map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value, name) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)} জন`
                        : `${Number(value) || 0} members`,
                      String(name || ''),
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                  {fmt(roleCounts.total)}
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  {isBn ? 'টিম সদস্য' : 'Members'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-2.5">
              {rolePieSlices.map((slice) => (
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
        </div>

        {/* Enabled Features Bar Chart */}
        <div
          data-testid="admin-roles-bar"
          className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'রোলভিত্তিক অনুমোদিত ফিচার' : 'Enabled features by role'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? `সর্বমোট ${fmt(allFeatureIds.length)}টি ফিচারের মধ্যে প্রতিটি রোলের প্রবেশাধিকার`
                  : `Live enabled count out of ${allFeatureIds.length} total features`}
              </p>
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
              {isBn ? `মোট ${fmt(allFeatureIds.length)}টি` : `${allFeatureIds.length} total`}
            </span>
          </div>

          <div className="h-[168px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={roleBars}
                margin={{ top: 22, right: 10, left: -18, bottom: 2 }}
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
                  domain={[0, allFeatureIds.length]}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => (isBn ? toBengaliDigits(Number(v) || 0) : String(v))}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [
                    isBn
                      ? `${toBengaliDigits(Number(value) || 0)}টি ফিচার`
                      : `${Number(value) || 0} features`,
                    isBn ? 'অনুমোদিত' : 'Enabled',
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
                  {roleBars.map((entry) => (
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
      {/* 4. PREMIUM TEAM CARDS                                             */}
      {/* ================================================================= */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'প্রশাসনিক টিম' : 'Admin team'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'সক্রিয় অ্যাডমিন ও সাপোর্ট মডারেটরদের দায়িত্ব ও লক অবস্থা'
                : 'Assigned administrators, moderators, and role-lock status'}
            </p>
          </div>
          {!canManageRoles && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isBn
                  ? 'শুধু সুপার অ্যাডমিন পরিবর্তন করতে পারবেন'
                  : 'Read-only (Super Admin required)'}
              </span>
            </span>
          )}
        </div>

        <div
          data-testid="admin-team-cards-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4"
        >
          {roles.map((r) => {
            const isSelfRoleRow =
              Boolean(actorUid && r.uid === actorUid) ||
              (Boolean(actorEmail) && r.email.toLowerCase() === actorEmail.toLowerCase());
            const isRoleLocked = Boolean(r.isPrimarySuperAdmin) || isSelfRoleRow;
            const isDemoSeeded =
              !r.isPrimarySuperAdmin && (r.uid === 'admin_ops_02' || r.uid === 'admin_mod_03');

            return (
              <div
                key={r.uid}
                className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-11 h-11 rounded-2xl text-sm font-bold flex items-center justify-center shrink-0 ${getRoleAvatarTone(
                        r.role
                      )}`}
                    >
                      {getInitials(r.displayName)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-[14px] text-slate-900 dark:text-white truncate">
                          {r.displayName}
                        </p>
                        {isDemoSeeded && (
                          <span
                            data-testid={`role-seeded-badge-desktop-${r.uid}`}
                            className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 text-[10px] font-bold shrink-0"
                          >
                            {isBn ? 'নমুনা স্টাফ' : 'Demo Staff'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {maskEmailForAdmin(r.email)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`px-2.5 py-1 rounded-lg font-bold ${getRoleChipClass(r.role)}`}>
                    {getRoleLabel(r.role, isBn)}
                  </span>
                  <span className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {isBn ? `নিয়োগ: ${formatShortDate(r.assignedAt, lang)}` : `Since ${formatShortDate(r.assignedAt, lang)}`}
                  </span>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  {isRoleLocked ? (
                    <span
                      data-testid={`role-locked-desktop-${r.uid}`}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span>
                        {isSelfRoleRow
                          ? isBn
                            ? 'নিজের রোল লক করা'
                            : 'Your role (locked)'
                          : isBn
                          ? 'প্রাথমিক রোল অপরিবর্তনীয়'
                          : 'Primary role locked'}
                      </span>
                    </span>
                  ) : (
                    <>
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {isBn ? 'রোল পরিবর্তন:' : 'Role:'}
                      </span>
                      <select
                        aria-label={`Change role for ${r.displayName}`}
                        value={r.role}
                        disabled={!canManageRoles}
                        onChange={(e) =>
                          onChangeExistingRole(r.email, e.target.value as AdminRole, r.uid)
                        }
                        className="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 disabled:opacity-50 cursor-pointer"
                      >
                        <option value="super_admin">{isBn ? 'সুপার অ্যাডমিন' : 'Super Admin'}</option>
                        <option value="admin">{isBn ? 'অ্যাডমিন' : 'Admin'}</option>
                        <option value="support_moderator">{isBn ? 'মডারেটর' : 'Moderator'}</option>
                      </select>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. COMPACT PERMISSION MATRIX (Sticky Header + Toggle Chips)       */}
      {/* ================================================================= */}
      <div
        data-testid="admin-role-feature-matrix-card"
        className={`${cardSurface} overflow-hidden`}
      >
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'ফিচার পারমিশন ম্যাট্রিক্স' : 'Permission matrix'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'প্রতিটি টোগল চিপে ট্যাপ করে রোলভিত্তিক ফিচার চালু বা বন্ধ করুন'
                  : 'Toggle feature access chips across roles in real time'}
              </p>
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
              {isBn
                ? `${fmt(allFeatureIds.length)}টি ফিচার · ${fmt(featureGroups.length)}টি বিভাগ`
                : `${allFeatureIds.length} features · ${featureGroups.length} categories`}
            </span>
          </div>

          {/* Horizontal Scroll Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => onSelectMatrixGroup('all')}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedMatrixGroup === 'all'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#F4F7F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
              }`}
            >
              {isBn ? `সব (${fmt(allFeatureIds.length)})` : `All (${allFeatureIds.length})`}
            </button>
            {featureGroups.map((grp) => {
              const active = selectedMatrixGroup === grp.groupId;
              return (
                <button
                  key={grp.groupId}
                  type="button"
                  data-testid={`matrix-group-tab-${grp.groupId}`}
                  onClick={() => onSelectMatrixGroup(grp.groupId)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#F4F7F5] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {isBn ? grp.titleBn : grp.titleEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Card Matrix (< md) with 48px Touch-Target Toggle Chips */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {visibleGroups.map((grp) => (
            <div key={grp.groupId}>
              <div className="py-2.5 px-4 bg-[#F1F7F4] dark:bg-emerald-950/30 flex items-center justify-between gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-300">
                <span>{isBn ? grp.titleBn : grp.titleEn}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {fmt(grp.items.length)}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {grp.items.map((feat) => (
                  <div key={feat.id} className="p-4 space-y-2.5">
                    <p className="text-[12.5px] font-bold text-slate-900 dark:text-white leading-snug">
                      {isBn ? feat.bn : feat.en}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {matrixRoles.map((roleCol) => {
                        const isChecked = Boolean(roleFeatureMatrix[roleCol.key]?.[feat.id]);
                        return (
                          <label
                            key={roleCol.key}
                            className={`min-h-[48px] px-3 rounded-xl border flex items-center justify-between gap-2 text-[11.5px] font-bold cursor-pointer transition-colors ${
                              isChecked
                                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800/80 dark:text-emerald-300'
                                : 'bg-[#F8FAF9] border-slate-200/80 text-slate-500 dark:bg-slate-800/50 dark:border-slate-700 dark:text-slate-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              data-testid={`mobile-matrix-check-${roleCol.key}-${feat.id}`}
                              checked={isChecked}
                              onChange={() => onToggleRoleFeature(roleCol.key, feat.id)}
                              className="sr-only"
                            />
                            <span className="truncate">{isBn ? roleCol.bn : roleCol.en}</span>
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                                isChecked
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-slate-200/80 dark:bg-slate-700 text-slate-400'
                              }`}
                            >
                              {isChecked ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Minus className="w-3 h-3" />
                              )}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Compact Sticky-Header Matrix Table (>= md) */}
        <div className="hidden md:block max-h-[560px] overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#F8FAF9] dark:bg-slate-900/95 backdrop-blur-xs shadow-[0_1px_0_rgba(226,232,240,0.9)] dark:shadow-[0_1px_0_rgba(30,41,59,1)]">
              <tr className="text-slate-600 dark:text-slate-300 font-bold">
                <th className="py-3 pl-5 pr-3 w-[40%]">
                  {isBn ? 'ফিচার ও বিভাগ' : 'Feature'}
                </th>
                {matrixRoles.map((roleCol) => (
                  <th key={roleCol.key} className="py-3 px-2 text-center whitespace-nowrap">
                    <span className="block text-slate-900 dark:text-white">
                      {isBn ? roleCol.bn : roleCol.en}
                    </span>
                    <span className="text-[10.5px] font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {fmt(enabledByRole[roleCol.key])}/{fmt(allFeatureIds.length)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {visibleGroups.map((grp) => (
                <React.Fragment key={grp.groupId}>
                  <tr className="bg-[#F1F7F4] dark:bg-emerald-950/30">
                    <td
                      colSpan={matrixRoles.length + 1}
                      className="py-2 pl-5 pr-4 font-bold text-emerald-900 dark:text-emerald-300 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span>{isBn ? grp.titleBn : grp.titleEn}</span>
                        <span className="font-mono text-[11px] tabular-nums opacity-75">
                          {isBn ? `${fmt(grp.items.length)}টি` : `${grp.items.length}`}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {grp.items.map((feat) => (
                    <tr
                      key={feat.id}
                      className="hover:bg-[#F7FAF8] dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-2 pl-5 pr-3 font-medium text-[12.5px] text-slate-800 dark:text-slate-100">
                        {isBn ? feat.bn : feat.en}
                      </td>
                      {matrixRoles.map((roleCol) => {
                        const isChecked = Boolean(roleFeatureMatrix[roleCol.key]?.[feat.id]);
                        return (
                          <td key={roleCol.key} className="py-2 px-2 text-center">
                            <label
                              className={`inline-flex items-center justify-center gap-1 min-w-[68px] h-7 px-2 rounded-lg text-[11px] font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-emerald-600 ${
                                isChecked
                                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60'
                                  : 'bg-slate-100/80 text-slate-400 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                data-testid={`matrix-check-${roleCol.key}-${feat.id}`}
                                aria-label={`${isBn ? feat.bn : feat.en} - ${
                                  isBn ? roleCol.bn : roleCol.en
                                }`}
                                checked={isChecked}
                                onChange={() => onToggleRoleFeature(roleCol.key, feat.id)}
                                className="sr-only"
                              />
                              {isChecked ? (
                                <>
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isBn ? 'চালু' : 'On'}</span>
                                </>
                              ) : (
                                <>
                                  <Minus className="w-3.5 h-3.5 shrink-0" />
                                  <span>{isBn ? 'বন্ধ' : 'Off'}</span>
                                </>
                              )}
                            </label>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 6. DESIGNED ADD / PROVISION NEW ADMIN FORM                        */}
      {/* ================================================================= */}
      <div
        id="add-admin-role-form"
        data-testid="admin-add-role-card"
        className={`${cardSurface} p-5 sm:p-6 space-y-4`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'নতুন অ্যাডমিন বা মডারেটর যুক্ত করুন' : 'Add administrator or moderator'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'প্রতিটি নিয়োগ পুনঃযাচাইকরণ ও অডিট লগের মাধ্যমে সংরক্ষিত হয়'
                  : 'Every assignment is re-authenticated and recorded in the audit log'}
              </p>
            </div>
          </div>
          {!canManageRoles && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'সুপার অ্যাডমিন প্রয়োজন' : 'Super Admin only'}</span>
            </span>
          )}
        </div>

        <form onSubmit={onSubmitAssignAdmin} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isBn ? 'পূর্ণ নাম' : 'Full name'}
            </label>
            <input
              type="text"
              value={newAdminName}
              onChange={(e) => onChangeNewAdminName(e.target.value)}
              placeholder={isBn ? 'যেমন: মাহবুব আলম' : 'e.g. Mahbub Alam'}
              className="w-full min-h-[44px] sm:min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isBn ? 'ইমেইল ঠিকানা' : 'Email address'}
            </label>
            <input
              type="email"
              value={newAdminEmail}
              onChange={(e) => onChangeNewAdminEmail(e.target.value)}
              placeholder="moderator@shromiksathi.org"
              className="w-full min-h-[44px] sm:min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isBn ? 'নির্ধারিত রোল' : 'Assigned role'}
            </label>
            <select
              value={newAdminRole}
              onChange={(e) => onChangeNewAdminRole(e.target.value as AdminRole)}
              className="w-full min-h-[44px] sm:min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800/80 text-sm font-semibold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            >
              <option value="support_moderator">{isBn ? 'সাপোর্ট মডারেটর' : 'Support Moderator'}</option>
              <option value="admin">{isBn ? 'অ্যাডমিন' : 'Admin'}</option>
              <option value="super_admin">{isBn ? 'সুপার অ্যাডমিন' : 'Super Admin'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {isBn ? 'নিয়োগের কারণ' : 'Authorization reason'}
            </label>
            <input
              type="text"
              value={roleReason}
              onChange={(e) => onChangeRoleReason(e.target.value)}
              placeholder={isBn ? 'যেমন: গাজীপুর জোন সাপোর্ট' : 'e.g. Support desk coverage'}
              className="w-full min-h-[44px] sm:min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800/80 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white dark:focus:bg-slate-900 transition-colors"
            />
          </div>

          <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {isBn
                ? 'নোট: ক্লাউড অ্যাডমিন প্রবেশের জন্য Firebase অনুমোদিত তালিকায় একই ইমেইল/UID থাকা বাধ্যতামূলক।'
                : 'Note: Cloud admin access requires the matching email/UID on the Firestore allowlist.'}
            </p>
            <button
              type="submit"
              disabled={!canManageRoles}
              className="w-full sm:w-auto min-h-[48px] sm:min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0 transition-colors shadow-xs"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'রোল সংরক্ষণ করুন' : 'Save role'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminRolesSection;
