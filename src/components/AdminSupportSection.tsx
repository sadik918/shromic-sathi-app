import React, { useMemo, useRef } from 'react';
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
  CheckCircle2,
  Clock,
  Download,
  Inbox,
  MessageSquare,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import type {
  AdminRoleAssignment,
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketStatus,
} from '../utils/adminLogic';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';
import {
  ADMIN_QUICK_REPLIES,
  computeSupportTicketCounts,
} from '../utils/supportHelpers';
import { toBengaliDigits } from '../utils/calculations';

export interface AdminSupportSectionProps {
  lang: Language;
  tickets: SupportTicketRecord[];
  filteredTickets: SupportTicketRecord[];
  activeTicket: SupportTicketRecord | null;
  roles: AdminRoleAssignment[];
  adminCharts: AdminDashboardChartsData;
  ticketSearch: string;
  ticketStatusFilter: SupportTicketStatus | 'all';
  ticketCategoryFilter: SupportTicketCategory | 'all';
  ticketReplyText: string;
  ticketInternalNoteText: string;
  pendingSupportTicketsCount: number;
  categoryLabels: Record<SupportTicketCategory, { bn: string; en: string }>;
  statusLabels: Record<SupportTicketStatus, { bn: string; en: string }>;
  onChangeSearch: (v: string) => void;
  onChangeStatusFilter: (v: SupportTicketStatus | 'all') => void;
  onChangeCategoryFilter: (v: SupportTicketCategory | 'all') => void;
  onSelectTicket: (ticketId: string) => void;
  onUpdateTicketStatus: (ticket: SupportTicketRecord, nextStatus: SupportTicketStatus) => void;
  onAssignTicket: (ticket: SupportTicketRecord, assignee: string) => void;
  onChangeReplyText: (v: string) => void;
  onSubmitReply: (e: React.FormEvent) => void;
  onChangeInternalNoteText: (v: string) => void;
  onSubmitInternalNote: (e: React.FormEvent) => void;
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

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'W';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase();
  }
  return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
}

function getStatusChipClass(status: SupportTicketStatus): string {
  switch (status) {
    case 'new':
      return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70';
    case 'in_progress':
      return 'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70';
    case 'waiting_for_user':
      return 'bg-emerald-50/80 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'resolved':
      return 'bg-emerald-100/80 text-emerald-800 border-emerald-300/70 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export const AdminSupportSection: React.FC<AdminSupportSectionProps> = ({
  lang,
  tickets,
  filteredTickets,
  activeTicket,
  roles,
  adminCharts,
  ticketSearch,
  ticketStatusFilter,
  ticketCategoryFilter,
  ticketReplyText,
  ticketInternalNoteText,
  pendingSupportTicketsCount,
  categoryLabels,
  statusLabels,
  onChangeSearch,
  onChangeStatusFilter,
  onChangeCategoryFilter,
  onSelectTicket,
  onUpdateTicketStatus,
  onAssignTicket,
  onChangeReplyText,
  onSubmitReply,
  onChangeInternalNoteText,
  onSubmitInternalNote,
  onExportReport,
}) => {
  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? toBengaliDigits(n) : String(n));
  const detailRef = useRef<HTMLDivElement | null>(null);

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const ticketCounts = useMemo(() => computeSupportTicketCounts(tickets), [tickets]);

  const exactStatusCounts = useMemo(() => {
    const counts: Record<SupportTicketStatus, number> = {
      new: 0,
      in_progress: 0,
      waiting_for_user: 0,
      resolved: 0,
      closed: 0,
    };
    for (const t of tickets) {
      if (counts[t.status] !== undefined) counts[t.status] += 1;
    }
    return counts;
  }, [tickets]);

  const statusPieSlices = adminCharts.support.ticketStatusPie;
  const categoryBars = useMemo(
    () =>
      adminCharts.support.ticketCategoryBar.map((b) => ({
        ...b,
        displayLabel: isBn ? b.labelBn : b.labelEn,
      })),
    [adminCharts.support.ticketCategoryBar, isBn]
  );

  const maxCategoryValue = useMemo(() => {
    const maxVal = categoryBars.reduce((m, b) => Math.max(m, Number(b.primaryValue) || 0), 0);
    return Math.max(4, maxVal);
  }, [categoryBars]);

  const hasActiveFilters =
    ticketSearch.trim().length > 0 ||
    ticketStatusFilter !== 'all' ||
    ticketCategoryFilter !== 'all';

  const resetFilters = () => {
    onChangeSearch('');
    onChangeStatusFilter('all');
    onChangeCategoryFilter('all');
  };

  const handleSelectTicket = (ticketId: string) => {
    onSelectTicket(ticketId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && detailRef.current) {
      detailRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div data-testid="admin-support-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Live Subtitle + Actions                   */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'সাপোর্ট ও ফিডব্যাক' : 'Support & Feedback'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span>
              {isBn
                ? `মোট ${fmt(ticketCounts.total)}টি টিকিট`
                : `${ticketCounts.total} total tickets`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                pendingSupportTicketsCount > 0
                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                  : 'text-emerald-700 dark:text-emerald-400 font-semibold'
              }
            >
              {isBn
                ? `${fmt(pendingSupportTicketsCount)}টি পেন্ডিং`
                : `${pendingSupportTicketsCount} pending`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${fmt(ticketCounts.resolved)}টি সমাধানকৃত`
                : `${ticketCounts.resolved} resolved`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isBn ? 'ফিল্টার রিসেট' : 'Reset'}</span>
            </button>
          )}
          {onExportReport && (
            <button
              type="button"
              onClick={onExportReport}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
            </button>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 CLICKABLE KPI CARDS (Exact Match to Dashboard & Sidebar)     */}
      {/* ================================================================= */}
      <div className="ss-kpi-grid-4">
        <button
          type="button"
          onClick={() => onChangeStatusFilter('all')}
          className={`${cardSurface} p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer ${
            ticketStatusFilter === 'all'
              ? 'ring-2 ring-emerald-600/35 border-emerald-500/70 dark:border-emerald-500/60'
              : 'hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট টিকিট' : 'Total Tickets'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Inbox className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(ticketCounts.total)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'সকল প্রকৃত অনুরোধ' : 'All real requests'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeStatusFilter('new')}
          className={`${cardSurface} p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer ${
            ticketStatusFilter === 'new'
              ? 'ring-2 ring-amber-500/35 border-amber-500/70 dark:border-amber-500/60'
              : 'hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'নতুন অনুরোধ' : 'New Requests'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-amber-600 dark:text-amber-400 leading-none">
              {fmt(ticketCounts.newCount)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'প্রথম উত্তরের অপেক্ষায়' : 'Awaiting first reply'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeStatusFilter('in_progress')}
          className={`${cardSurface} p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer ${
            ticketStatusFilter === 'in_progress'
              ? 'ring-2 ring-teal-500/35 border-teal-500/70 dark:border-teal-500/60'
              : 'hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'চলমান' : 'In Progress'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-teal-700 dark:text-teal-400 leading-none">
              {fmt(ticketCounts.inProgress)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `চলমান + অপেক্ষমাণ (${fmt(exactStatusCounts.waiting_for_user)})`
                : `Active + waiting (${exactStatusCounts.waiting_for_user})`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeStatusFilter('resolved')}
          className={`${cardSurface} p-4 sm:p-5 text-left flex flex-col justify-between gap-2.5 transition-all cursor-pointer ${
            ticketStatusFilter === 'resolved'
              ? 'ring-2 ring-emerald-600/35 border-emerald-500/70 dark:border-emerald-500/60'
              : 'hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সমাধানকৃত' : 'Resolved'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 leading-none">
              {fmt(ticketCounts.resolved)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `সমাধান + বন্ধ (${fmt(exactStatusCounts.closed)})`
                : `Resolved + closed (${exactStatusCounts.closed})`}
            </p>
          </div>
        </button>
      </div>

      {/* ================================================================= */}
      {/* 3. COMPACT DUAL ANALYTICS ROW (Emerald + Semantic Only)           */}
      {/* ================================================================= */}
      <div
        data-testid="admin-support-charts-row"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
      >
        {/* Status Donut */}
        <div
          data-testid="admin-support-status-pie"
          className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
        >
          <div>
            <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
              {isBn ? 'টিকিট স্ট্যাটাস বিভাজন' : 'Ticket status mix'}
            </h3>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {isBn
                ? `মোট ${fmt(ticketCounts.total)}টি টিকিটের বর্তমান অবস্থা`
                : `Current breakdown across ${ticketCounts.total} tickets`}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      ticketCounts.total > 0
                        ? statusPieSlices
                        : [{ key: 'empty', nameBn: 'কোনো টিকিট নেই', nameEn: 'No tickets', value: 1, color: '#e2e8f0' }]
                    }
                    dataKey="value"
                    nameKey={isBn ? 'nameBn' : 'nameEn'}
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={62}
                    paddingAngle={ticketCounts.total > 0 ? 2.5 : 0}
                    cornerRadius={ticketCounts.total > 0 ? 4 : 0}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {(ticketCounts.total > 0
                      ? statusPieSlices
                      : [{ key: 'empty', color: 'rgba(148, 163, 184, 0.25)' }]
                    ).map((s) => (
                      <Cell key={s.key} fill={s.color} />
                    ))}
                  </Pie>
                  {ticketCounts.total > 0 && (
                    <Tooltip
                      formatter={(value, name) => [
                        isBn
                          ? `${toBengaliDigits(Number(value) || 0)}টি`
                          : `${Number(value) || 0} tickets`,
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
                  {fmt(ticketCounts.total)}
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                  {isBn ? 'মোট টিকিট' : 'Tickets'}
                </span>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-2">
              {statusPieSlices.map((slice) => (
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

        {/* Category Bar Chart */}
        <div
          data-testid="admin-support-category-bar"
          className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'সমস্যার ধরন অনুযায়ী টিকিট' : 'Tickets by category'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'কোন বিষয়ে শ্রমিকরা সবচেয়ে বেশি সহায়তা চাইছেন'
                  : 'Real ticket volume grouped by issue category'}
              </p>
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
              {isBn
                ? `${fmt(categoryBars.length)}টি ক্যাটাগরি সক্রিয়`
                : `${categoryBars.length} active`}
            </span>
          </div>

          {categoryBars.length === 0 ? (
            <div className="h-[168px] flex flex-col items-center justify-center rounded-2xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 text-center px-4">
              <MessageSquare className="w-6 h-6 text-slate-300 dark:text-slate-600 mb-1.5" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'এখনো কোনো ক্যাটাগরি ডেটা নেই' : 'No category data yet'}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isBn
                  ? 'শ্রমিকরা নতুন টিকিট পাঠালে এখানে দেখা যাবে।'
                  : 'Appears automatically once real tickets arrive.'}
              </p>
            </div>
          ) : (
            <div className="h-[168px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBars}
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
                    tick={{ fontSize: 10.5, fill: '#64748b', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, maxCategoryValue]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => (isBn ? toBengaliDigits(Number(v) || 0) : String(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)}টি টিকিট`
                        : `${Number(value) || 0} tickets`,
                      isBn ? 'সংখ্যা' : 'Count',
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
                    {categoryBars.map((entry) => (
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
      </div>

      {/* ================================================================= */}
      {/* 4. SEARCH & FILTER TOOLBAR (With Scrollable Status Chips)         */}
      {/* ================================================================= */}
      <div className={`${cardSurface} p-3.5 sm:p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={ticketSearch}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'টিকিট নম্বর, কর্মীর নাম বা বিষয় দিয়ে খুঁজুন...'
                  : 'Search by ticket ID, worker name, or issue...'
              }
              className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {ticketSearch && (
              <button
                type="button"
                aria-label={isBn ? 'খোঁজা মুছুন' : 'Clear search'}
                onClick={() => onChangeSearch('')}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <select
              aria-label="Filter tickets by status"
              value={ticketStatusFilter}
              onChange={(e) => onChangeStatusFilter(e.target.value as SupportTicketStatus | 'all')}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            >
              <option value="all">{isBn ? 'সকল স্ট্যাটাস' : 'All Statuses'}</option>
              {Object.entries(statusLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {isBn ? v.bn : v.en}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter tickets by category"
              value={ticketCategoryFilter}
              onChange={(e) =>
                onChangeCategoryFilter(e.target.value as SupportTicketCategory | 'all')
              }
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            >
              <option value="all">{isBn ? 'সকল ক্যাটাগরি' : 'All Categories'}</option>
              {Object.entries(categoryLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {isBn ? v.bn : v.en}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Compact Status Chip Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-0.5">
          {(
            [
              { key: 'all', bn: 'সব', en: 'All', count: ticketCounts.total },
              { key: 'new', bn: 'নতুন', en: 'New', count: exactStatusCounts.new },
              {
                key: 'in_progress',
                bn: 'চলমান',
                en: 'In Progress',
                count: exactStatusCounts.in_progress,
              },
              {
                key: 'waiting_for_user',
                bn: 'অপেক্ষমাণ',
                en: 'Waiting',
                count: exactStatusCounts.waiting_for_user,
              },
              {
                key: 'resolved',
                bn: 'সমাধানকৃত',
                en: 'Resolved',
                count: exactStatusCounts.resolved,
              },
              { key: 'closed', bn: 'বন্ধ', en: 'Closed', count: exactStatusCounts.closed },
            ] as const
          ).map((chip) => {
            const active = ticketStatusFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onChangeStatusFilter(chip.key)}
                className={`min-h-[38px] sm:min-h-[32px] px-3 py-1 rounded-xl text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors cursor-pointer border ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                    : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-emerald-400'
                }`}
              >
                <span>{isBn ? chip.bn : chip.en}</span>
                <span
                  className={`font-mono tabular-nums text-[10.5px] px-1.5 py-0.2 rounded-md ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {fmt(chip.count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* 5. PREMIUM SPLIT INBOX: Ticket Queue + Detail & Reply Workspace   */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Left 5 Cols: Ticket Queue */}
        <div className={`xl:col-span-5 min-w-0 ${cardSurface} overflow-hidden`}>
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
              {isBn ? 'টিকিট ইনবক্স' : 'Ticket Queue'}
            </h3>
            <span className="text-[11px] font-mono font-bold tabular-nums text-slate-500 dark:text-slate-400">
              {isBn
                ? `${fmt(filteredTickets.length)}টি দেখা যাচ্ছে`
                : `${filteredTickets.length} shown`}
            </span>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Inbox className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'কোনো সাপোর্ট টিকিট পাওয়া যায়নি' : 'No support tickets found'}
              </p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                {hasActiveFilters
                  ? isBn
                    ? 'অন্য ফিল্টার বা সার্চ দিয়ে চেষ্টা করুন।'
                    : 'Try adjusting your search or filters.'
                  : isBn
                  ? 'শ্রমিকরা সহায়তার অনুরোধ পাঠালে এখানে রিয়েল-টাইমে দেখা যাবে।'
                  : 'Real worker support requests will appear here automatically.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 min-h-[40px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'সব টিকিট দেখুন' : 'Show all tickets'}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/90 max-h-[680px] overflow-y-auto">
              {filteredTickets.map((t) => {
                const isSelected = activeTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTicket(t.id)}
                    className={`w-full min-h-[48px] p-4 text-left transition-colors space-y-2 cursor-pointer relative ${
                      isSelected
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/40'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-bold shrink-0 ${
                            isSelected
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {getInitials(t.workerName)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {t.ticketNumber}
                          </div>
                          <div className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                            {t.workerName}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold shrink-0 whitespace-nowrap ${getStatusChipClass(
                          t.status
                        )}`}
                      >
                        {isBn ? statusLabels[t.status].bn : statusLabels[t.status].en}
                      </span>
                    </div>

                    <p className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 break-words">
                      {t.subject}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                        {isBn ? categoryLabels[t.category]?.bn : categoryLabels[t.category]?.en}
                      </span>
                      <div className="flex items-center gap-2.5 text-slate-400 font-mono tabular-nums">
                        {t.replies.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                            <MessageSquare className="w-3 h-3" />
                            {fmt(t.replies.length)}
                          </span>
                        )}
                        <span>{t.createdAt}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 7 Cols: Active Ticket Detail & Reply Workspace */}
        <div
          ref={detailRef}
          className={`xl:col-span-7 min-w-0 xl:sticky xl:top-20 ${cardSurface} p-4 sm:p-6 space-y-5 scroll-mt-24`}
        >
          {!activeTicket ? (
            <div className="py-16 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isBn
                  ? 'বিস্তারিত দেখতে একটি টিকিট নির্বাচন করুন'
                  : 'Select a ticket from the queue'}
              </p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                {isBn
                  ? 'এখান থেকে স্ট্যাটাস পরিবর্তন, মডারেটর অ্যাসাইন ও সরাসরি উত্তর পাঠাতে পারবেন।'
                  : 'Update status, assign moderators, and reply directly from this workspace.'}
              </p>
            </div>
          ) : (
            <>
              {/* Detail Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {activeTicket.ticketNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${getStatusChipClass(
                        activeTicket.status
                      )}`}
                    >
                      {isBn
                        ? statusLabels[activeTicket.status].bn
                        : statusLabels[activeTicket.status].en}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold">
                      {isBn
                        ? categoryLabels[activeTicket.category]?.bn
                        : categoryLabels[activeTicket.category]?.en}
                    </span>
                  </div>
                  <h3 className="text-[17px] sm:text-[18px] font-bold text-slate-900 dark:text-white leading-snug break-words">
                    {activeTicket.subject}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {activeTicket.workerName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{activeTicket.createdAt}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeTicket.status !== 'resolved' && activeTicket.status !== 'closed' && (
                    <button
                      type="button"
                      data-testid="ticket-mark-resolved-btn"
                      onClick={() => onUpdateTicketStatus(activeTicket, 'resolved')}
                      className="min-h-[48px] sm:min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সমাধানকৃত' : 'Mark Resolved'}</span>
                    </button>
                  )}
                  <select
                    aria-label="Update ticket status"
                    data-testid="ticket-status-select"
                    value={activeTicket.status}
                    onChange={(e) =>
                      onUpdateTicketStatus(activeTicket, e.target.value as SupportTicketStatus)
                    }
                    className="min-h-[48px] sm:min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  >
                    {Object.entries(statusLabels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {isBn ? v.bn : v.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Worker Message */}
              <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>{isBn ? 'কর্মীর মূল বার্তা' : 'Worker message'}</span>
                  <span className="font-mono tabular-nums">{activeTicket.createdAt}</span>
                </div>
                <p className="text-[13px] sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                  {activeTicket.message}
                </p>
              </div>

              {/* Moderator Assignment Row */}
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/35 border border-slate-200/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                  <UserCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span>
                    {isBn ? 'দায়িত্বপ্রাপ্ত:' : 'Assigned to:'}{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {activeTicket.assignedTo}
                    </strong>
                  </span>
                </span>
                <select
                  aria-label="Assign ticket moderator"
                  value={activeTicket.assignedTo}
                  onChange={(e) => onAssignTicket(activeTicket, e.target.value)}
                  className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                >
                  {roles.map((r) => (
                    <option key={r.uid} value={r.displayName}>
                      {r.displayName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Conversation Thread */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                    {isBn ? 'কথোপকথন ও উত্তরসমূহ' : 'Conversation & Replies'}
                  </h4>
                  <span className="text-[11px] font-mono font-semibold text-slate-400 tabular-nums">
                    {isBn
                      ? `${fmt(activeTicket.replies.length)}টি উত্তর`
                      : `${activeTicket.replies.length} replies`}
                  </span>
                </div>

                {activeTicket.replies.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 px-4 rounded-xl bg-slate-50/60 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800">
                    {isBn ? 'এখনো কোনো উত্তর পাঠানো হয়নি।' : 'No replies sent yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-0.5">
                    {activeTicket.replies.map((rep) => {
                      const isWorkerReply = rep.authorRole === 'user';
                      return (
                        <div
                          key={rep.id}
                          className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                            isWorkerReply
                              ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 mr-4 sm:mr-10'
                              : 'bg-emerald-50/75 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-800/60 ml-4 sm:ml-10'
                          }`}
                        >
                          <div
                            className={`flex items-center justify-between gap-2 text-[11px] font-bold ${
                              isWorkerReply
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-emerald-800 dark:text-emerald-300'
                            }`}
                          >
                            <span>
                              {rep.authorName}
                              {isWorkerReply
                                ? isBn
                                  ? ' (ব্যবহারকারী)'
                                  : ' (User)'
                                : isBn
                                ? ' (সাপোর্ট)'
                                : ' (Support)'}
                            </span>
                            <span className="font-mono font-medium opacity-80 tabular-nums">
                              {rep.createdAt}
                            </span>
                          </div>
                          <p className="text-[12.5px] sm:text-[13px] text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                            {rep.message}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Reply Chips + Designed Composer */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/35 p-3 sm:p-3.5 space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {ADMIN_QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr.id}
                        type="button"
                        onClick={() => onChangeReplyText(isBn ? qr.textBn : qr.textEn)}
                        className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                      >
                        {isBn ? qr.labelBn : qr.labelEn}
                      </button>
                    ))}
                  </div>

                  <form onSubmit={onSubmitReply} className="space-y-2.5">
                    <textarea
                      rows={2}
                      data-testid="ticket-reply-input"
                      value={ticketReplyText}
                      onChange={(e) => onChangeReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && ticketReplyText.trim()) {
                          e.preventDefault();
                          onSubmitReply(e as unknown as React.FormEvent);
                        }
                      }}
                      placeholder={
                        isBn
                          ? 'শ্রমিককে স্পষ্ট ও সহায়ক উত্তর লিখুন...'
                          : 'Write a clear, helpful response to the worker...'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                    />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        {isBn
                          ? 'Ctrl + Enter চাপলে দ্রুত পাঠানো যাবে'
                          : 'Press Ctrl + Enter to send quickly'}
                      </span>
                      <button
                        type="submit"
                        data-testid="ticket-reply-submit"
                        disabled={!ticketReplyText.trim()}
                        className="min-h-[48px] sm:min-h-[38px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isBn ? 'উত্তর পাঠান' : 'Send Reply'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Internal Team Notes */}
              <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <h4 className="text-[13px] font-bold text-slate-800 dark:text-slate-100">
                    {isBn ? 'অভ্যন্তরীণ অ্যাডমিন নোট' : 'Internal Team Notes'}
                  </h4>
                  <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
                    {isBn ? 'শুধু টিমের জন্য দৃশ্যমান' : 'Team-only'}
                  </span>
                </div>

                {activeTicket.internalNotes.length > 0 && (
                  <div className="space-y-1.5">
                    {activeTicket.internalNotes.map((n) => (
                      <div
                        key={n.id}
                        className="p-3 rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200/75 dark:border-amber-800/60 text-xs leading-relaxed"
                      >
                        <span className="font-bold text-amber-900 dark:text-amber-300">
                          {n.authorName}{' '}
                          <span className="font-mono font-medium opacity-80">({n.createdAt})</span>:
                        </span>{' '}
                        <span className="text-slate-800 dark:text-slate-200">{n.note}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={onSubmitInternalNote} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={ticketInternalNoteText}
                    onChange={(e) => onChangeInternalNoteText(e.target.value)}
                    placeholder={
                      isBn ? 'অভ্যন্তরীণ টিম নোট যুক্ত করুন...' : 'Add internal team note...'
                    }
                    className="flex-1 min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                  <button
                    type="submit"
                    disabled={!ticketInternalNoteText.trim()}
                    className="min-h-[48px] sm:min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-xs font-bold text-slate-800 dark:text-slate-100 shrink-0 cursor-pointer transition-colors"
                  >
                    {isBn ? 'নোট যোগ' : 'Add Note'}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
