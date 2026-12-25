import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Lock,
  MessageSquareText,
  Mic,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Language } from '../types';
import {
  toBnDigitsCompact,
  type XonaAnalyticsFilter,
  type XonaAnalyticsSummary,
} from '../utils/xonaAnalytics';
import { fetchXonaAnalyticsAdminClient } from '../utils/xonaAnalyticsClient';

interface AdminXonaUsageAnalyticsProps {
  lang: Language;
  /** Strictly true ONLY for verified Admin or Super Admin (never moderators / normal users). */
  canViewAnalytics: boolean;
}

const FILTER_OPTIONS: Array<{ id: XonaAnalyticsFilter; labelBn: string; labelEn: string }> = [
  { id: 'today', labelBn: 'আজ', labelEn: 'Today' },
  { id: '7d', labelBn: '৭ দিন', labelEn: '7 Days' },
  { id: '30d', labelBn: '৩০ দিন', labelEn: '30 Days' },
  { id: 'month', labelBn: 'মাস', labelEn: 'Month' },
];

export const AdminXonaUsageAnalytics: React.FC<AdminXonaUsageAnalyticsProps> = ({
  lang,
  canViewAnalytics,
}) => {
  const isBn = lang === 'bn';
  const [filter, setFilter] = useState<XonaAnalyticsFilter>('30d');
  const [summary, setSummary] = useState<XonaAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fmt = useCallback(
    (num: number | string) => (isBn ? toBnDigitsCompact(num) : String(num)),
    [isBn]
  );

  const loadAnalytics = useCallback(
    async (activeFilter: XonaAnalyticsFilter) => {
      if (!canViewAnalytics) {
        setLoading(false);
        setSummary(null);
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await fetchXonaAnalyticsAdminClient({ filter: activeFilter, lang });
        setSummary(res.summary);
      } catch (err) {
        setSummary(null);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isBn
            ? 'ব্যবহারের তথ্য লোড করা যায়নি।'
            : 'Could not load usage analytics.'
        );
      } finally {
        setLoading(false);
      }
    },
    [canViewAnalytics, isBn, lang]
  );

  useEffect(() => {
    void loadAnalytics(filter);
  }, [filter, loadAnalytics]);

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_10px_28px_-16px_rgba(6,78,59,0.12)] dark:shadow-none';

  if (!canViewAnalytics) {
    return (
      <div
        data-testid="xona-analytics-denied"
        className={`${cardSurface} p-6 sm:p-8 text-center space-y-2.5`}
      >
        <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h4 className="text-[17px] font-bold text-slate-900 dark:text-white">
          {isBn ? 'অনুমতি নেই' : 'Access Restricted'}
        </h4>
        <p className="text-[13px] text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          {isBn
            ? 'শুধুমাত্র যাচাইকৃত অ্যাডমিন ও সুপার অ্যাডমিন জোনা ব্যবহারের অ্যানালিটিক্স দেখতে পারবেন।'
            : 'Only verified Admins and Super Admins can view Xona usage analytics.'}
        </p>
      </div>
    );
  }

  const total30dSum = summary
    ? summary.dailySeries.reduce((acc, pt) => acc + pt.total, 0)
    : 0;

  return (
    <div data-testid="admin-xona-usage-analytics" className="space-y-5 min-w-0">
      {/* Header + Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[18px] font-bold text-slate-900 dark:text-white leading-snug">
            {isBn ? 'জোনা ব্যবহারের সারাংশ' : 'Xona Usage Analytics'}
          </h3>
          <p className="text-[12.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              {isBn
                ? 'মাস্কড ও সামষ্টিক তথ্য · ব্যক্তিগত বেতন, খরচ বা চ্যাট সংরক্ষিত হয় না'
                : 'Aggregate & masked only · No private amounts or conversations stored'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          <div
            role="group"
            aria-label={isBn ? 'সময় ফিল্টার' : 'Time range filter'}
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/80"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`xona-analytics-filter-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => setFilter(opt.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isBn ? opt.labelBn : opt.labelEn}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="xona-analytics-refresh-btn"
            aria-label={isBn ? 'রিফ্রেশ' : 'Refresh'}
            onClick={() => void loadAnalytics(filter)}
            className="min-h-[42px] w-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="xona-analytics-error"
          className="rounded-[20px] bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 p-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(filter)}
            className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-xs font-bold cursor-pointer"
          >
            {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && !summary ? (
        <div className="space-y-4 animate-pulse" aria-busy="true">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className={`${cardSurface} p-4 sm:p-5 h-[108px] flex flex-col justify-between`}>
                <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-7 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className={`${cardSurface} xl:col-span-7 h-[290px]`} />
            <div className={`${cardSurface} xl:col-span-5 h-[290px]`} />
          </div>
        </div>
      ) : summary ? (
        <>
          {/* KPI Summary Grid (6 -> 3 -> 2 fluid reflow) */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {/* 1. মোট সেশন */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                {isBn ? 'মোট সেশন' : 'Total Sessions'}
              </p>
              <p
                data-testid="xona-kpi-total"
                className="text-[28px] leading-tight font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums"
              >
                {fmt(summary.totalSessions)}
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1">
                {filter === 'today'
                  ? isBn
                    ? 'আজকের নির্বাচিত সময়'
                    : 'Selected: Today'
                  : filter === '7d'
                  ? isBn
                    ? 'গত ৭ দিন'
                    : 'Last 7 days'
                  : filter === '30d'
                  ? isBn
                    ? 'গত ৩০ দিন'
                    : 'Last 30 days'
                  : isBn
                  ? 'চলতি মাস'
                  : 'Current month'}
              </p>
            </div>

            {/* 2. আজকের সেশন */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                {isBn ? 'আজকের সেশন' : "Today's Sessions"}
              </p>
              <p
                data-testid="xona-kpi-today"
                className="text-[28px] leading-tight font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums"
              >
                {fmt(summary.todaySessions)}
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {isBn ? `তারিখ: ${fmt(summary.todayISO)}` : `Date: ${summary.todayISO}`}
              </p>
            </div>

            {/* 3. সক্রিয় ইউজার (7 / 30 দিন) */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  {isBn ? 'সক্রিয় ইউজার' : 'Active Users'}
                </p>
                <Users className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              </div>
              <div className="flex items-baseline gap-3 mt-1.5 tabular-nums flex-wrap">
                <div>
                  <span
                    data-testid="xona-kpi-users-7d"
                    className="text-[26px] leading-tight font-bold text-slate-900 dark:text-white"
                  >
                    {fmt(summary.activeUsers7d)}
                  </span>
                  <span className="text-[12px] text-slate-500 dark:text-slate-400 ml-1">
                    {isBn ? '৭ দিন' : '7d'}
                  </span>
                </div>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  /
                </span>
                <div>
                  <span
                    data-testid="xona-kpi-users-30d"
                    className="text-[20px] leading-tight font-bold text-slate-700 dark:text-slate-300"
                  >
                    {fmt(summary.activeUsers30d)}
                  </span>
                  <span className="text-[12px] text-slate-500 dark:text-slate-400 ml-1">
                    {isBn ? '৩০ দিন' : '30d'}
                  </span>
                </div>
              </div>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1">
                {isBn ? 'স্বতন্ত্র (মাস্কড) ব্যবহারকারী' : 'Unique masked users'}
              </p>
            </div>

            {/* 4. ভয়েস বনাম চ্যাট % */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                {isBn ? 'ভয়েস বনাম চ্যাট' : 'Voice vs Chat'}
              </p>
              <div
                data-testid="xona-kpi-voice-chat"
                className="flex items-baseline justify-between gap-2 mt-1.5 tabular-nums flex-wrap"
              >
                <span className="text-[18px] sm:text-[22px] font-bold text-emerald-700 dark:text-emerald-400">
                  {isBn ? `ভয়েস ${fmt(summary.voicePct)}%` : `Voice ${summary.voicePct}%`}
                </span>
                <span className="text-[15px] sm:text-[18px] font-bold text-teal-700 dark:text-teal-400">
                  {isBn ? `চ্যাট ${fmt(summary.chatPct)}%` : `Chat ${summary.chatPct}%`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2.5 flex">
                <div
                  className="bg-emerald-600 transition-all duration-300"
                  style={{ width: `${summary.voicePct}%` }}
                />
                <div
                  className="bg-teal-500 transition-all duration-300"
                  style={{ width: `${summary.chatPct}%` }}
                />
              </div>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {isBn
                  ? `ভয়েস ${fmt(summary.voiceCount)} · চ্যাট ${fmt(summary.chatCount)}`
                  : `Voice ${summary.voiceCount} · Chat ${summary.chatCount}`}
              </p>
            </div>

            {/* 5. সফল অ্যাকশন */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  {isBn ? 'সফল অ্যাকশন' : 'Successful Actions'}
                </p>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              </div>
              <p
                data-testid="xona-kpi-success"
                className="text-[28px] leading-tight font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums"
              >
                {fmt(summary.successCount)}
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {summary.totalSessions > 0
                  ? isBn
                    ? `সাফল্যের হার ${fmt(Math.round((summary.successCount / summary.totalSessions) * 100))}%`
                    : `${Math.round((summary.successCount / summary.totalSessions) * 100)}% success rate`
                  : isBn
                  ? 'তথ্য নেই'
                  : 'No data'}
              </p>
            </div>

            {/* 6. ব্যর্থ / অজানা */}
            <div className={`${cardSurface} p-4 sm:p-5 min-w-0`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  {isBn ? 'ব্যর্থ / অজানা' : 'Failed / Unknown'}
                </p>
                <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              </div>
              <p
                data-testid="xona-kpi-failed-unknown"
                className="text-[28px] leading-tight font-bold text-amber-700 dark:text-amber-400 mt-1.5 tabular-nums"
              >
                {fmt(summary.failedCount + summary.unknownCount)}
              </p>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {isBn
                  ? `ব্যর্থ ${fmt(summary.failedCount)} · অজানা ${fmt(summary.unknownCount)}`
                  : `Failed ${summary.failedCount} · Unknown ${summary.unknownCount}`}
              </p>
            </div>
          </div>

          {/* Charts Row: Daily Sessions 30d Bar + Action Type Donut */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Daily Sessions 30d */}
            <section className={`${cardSurface} xl:col-span-7 p-4 sm:p-5 flex flex-col min-w-0`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
                    {isBn ? 'দৈনিক সেশন (গত ৩০ দিন)' : 'Daily Sessions (30 Days)'}
                  </h4>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {isBn
                      ? `৩০ দিনে মোট ${fmt(total30dSum)} টি সেশন`
                      : `${total30dSum} total sessions in 30 days`}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[12px] text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" aria-hidden="true" />
                    {isBn ? 'ভয়েস' : 'Voice'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-500 inline-block" aria-hidden="true" />
                    {isBn ? 'চ্যাট' : 'Chat'}
                  </span>
                </div>
              </div>

              {total30dSum === 0 ? (
                <div
                  data-testid="xona-daily-chart-empty"
                  className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center gap-2 text-slate-500 dark:text-slate-400"
                >
                  <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                  <p className="text-[14px] font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'তথ্য নেই' : 'No data yet'}
                  </p>
                  <p className="text-[12.5px] max-w-xs">
                    {isBn
                      ? 'জোনা সংযুক্ত হওয়ার পর ব্যবহারকারীরা ভয়েস বা চ্যাট করলেই এখানে দৈনিক গ্রাফ তৈরি হবে।'
                      : 'Once users interact via voice or chat, daily totals will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="w-full h-[240px] min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={summary.dailySeries}
                      margin={{ top: 8, right: 6, left: -18, bottom: 2 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.6} />
                      <XAxis
                        dataKey={isBn ? 'labelBn' : 'labelEn'}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        tickLine={false}
                        axisLine={false}
                        interval="preserveStartEnd"
                        minTickGap={22}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => fmt(v)}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(5, 150, 105, 0.08)' }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #D1FAE5',
                          boxShadow: '0 10px 24px -12px rgba(6,78,59,0.2)',
                          fontSize: '12.5px',
                        }}
                        formatter={(value, name) => [
                          fmt(Number(value ?? 0)),
                          name === 'voice'
                            ? isBn
                              ? 'ভয়েস'
                              : 'Voice'
                            : isBn
                            ? 'চ্যাট'
                            : 'Chat',
                        ]}
                      />
                      <Bar dataKey="voice" stackId="a" fill="#059669" radius={[0, 0, 0, 0]} maxBarSize={18} />
                      <Bar dataKey="chat" stackId="a" fill="#14B8A6" radius={[4, 4, 0, 0]} maxBarSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Action Type Donut */}
            <section className={`${cardSurface} xl:col-span-5 p-4 sm:p-5 flex flex-col min-w-0`}>
              <div className="mb-3">
                <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'অ্যাকশন ধরন' : 'Action Breakdown'}
                </h4>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isBn
                    ? 'ওভারটাইম, হাজিরা, খরচ, বাজার লিস্ট, রিপোর্ট ও গাইড'
                    : 'Overtime, attendance, expense, bazar list, report & guide'}
                </p>
              </div>

              {summary.actionBreakdown.length === 0 ? (
                <div
                  data-testid="xona-donut-chart-empty"
                  className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center gap-1.5 text-slate-500 dark:text-slate-400"
                >
                  <p className="text-[14px] font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'তথ্য নেই' : 'No data yet'}
                  </p>
                  <p className="text-[12.5px]">
                    {isBn ? 'এই সময়সীমায় কোনো অ্যাকশন রেকর্ড হয়নি।' : 'No actions recorded in this range.'}
                  </p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-4 min-w-0">
                  <div className="w-full sm:w-[190px] xl:w-full 2xl:w-[180px] h-[190px] shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary.actionBreakdown}
                          dataKey="count"
                          nameKey={isBn ? 'labelBn' : 'labelEn'}
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={78}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {summary.actionBreakdown.map((entry) => (
                            <Cell key={entry.category} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #D1FAE5',
                            fontSize: '12.5px',
                          }}
                          formatter={(val) => [fmt(Number(val ?? 0)), isBn ? 'সেশন' : 'Sessions']}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <ul className="w-full flex-1 space-y-2 text-[13px] min-w-0">
                    {summary.actionBreakdown.slice(0, 6).map((item) => (
                      <li key={item.category} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="text-slate-700 dark:text-slate-200 truncate">
                            {isBn ? item.labelBn : item.labelEn}
                          </span>
                        </span>
                        <span className="tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                          {fmt(item.count)} · {fmt(item.pct)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* Top Tab Questions + Recent Sessions */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Top Tab Questions */}
            <section className={`${cardSurface} xl:col-span-5 p-4 sm:p-5 min-w-0`}>
              <h4 className="text-[16px] font-bold text-slate-900 dark:text-white mb-1">
                {isBn ? 'শীর্ষ ট্যাব প্রশ্ন' : 'Top Tab Topics'}
              </h4>
              <p className="text-[12px] text-slate-500 dark:text-slate-400 mb-4">
                {isBn
                  ? 'কোন ট্যাবে কোন বিষয়ে সবচেয়ে বেশি জিজ্ঞাসা হয়েছে'
                  : 'Most requested topics grouped by screen tab'}
              </p>

              {summary.topTabQuestions.length === 0 ? (
                <div className="py-10 text-center text-[14px] font-semibold text-slate-500 dark:text-slate-400">
                  {isBn ? 'তথ্য নেই' : 'No data yet'}
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {summary.topTabQuestions.map((row) => (
                    <li key={row.key} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="text-slate-800 dark:text-slate-100 font-semibold truncate">
                          {isBn
                            ? `${row.tabLabelBn} · ${row.topicLabelBn}`
                            : `${row.tabLabelEn} · ${row.topicLabelEn}`}
                        </span>
                        <span className="tabular-nums text-slate-600 dark:text-slate-300 font-semibold shrink-0">
                          {fmt(row.count)} ({fmt(row.pct)}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{ width: `${Math.max(4, row.pct)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Recent Sessions Table (desktop full table / mobile stacked cards) */}
            <section className={`${cardSurface} xl:col-span-7 p-4 sm:p-5 min-w-0`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
                    {isBn ? 'সাম্প্রতিক সেশনসমূহ' : 'Recent Sessions'}
                  </h4>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isBn
                      ? 'সর্বশেষ ৩০টি সেশন · ব্যক্তিগত তথ্য গোপন রাখা হয়েছে'
                      : 'Latest 30 sessions · Private data excluded'}
                  </p>
                </div>
              </div>

              {summary.recentSessions.length === 0 ? (
                <div
                  data-testid="xona-recent-sessions-empty"
                  className="py-10 text-center space-y-1"
                >
                  <p className="text-[14px] font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'তথ্য নেই' : 'No data yet'}
                  </p>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'নির্বাচিত সময়সীমায় কোনো জোনা সেশন পাওয়া যায়নি।'
                      : 'No Xona sessions recorded for the selected period.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table
                      data-testid="xona-sessions-table"
                      className="w-full text-left border-collapse text-[13px]"
                    >
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[12px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pr-3 whitespace-nowrap">
                            {isBn ? 'তারিখ ও বার' : 'Date & Day'}
                          </th>
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {isBn ? 'ইউজার' : 'User'}
                          </th>
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {isBn ? 'ধরন' : 'Type'}
                          </th>
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {isBn ? 'অ্যাকশন' : 'Action'}
                          </th>
                          <th className="py-2.5 pl-3 text-right whitespace-nowrap">
                            {isBn ? 'ফলাফল' : 'Result'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {summary.recentSessions.map((row) => (
                          <tr
                            key={row.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {isBn ? fmt(row.dateISO) : row.dateISO}
                              </div>
                              <div className="text-[12px] text-slate-500 dark:text-slate-400">
                                {isBn
                                  ? `${row.weekdayBn} · ${row.timeBn}`
                                  : `${row.weekdayEn} · ${row.timeEn}`}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[12px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {row.userMasked}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                                {row.inputType === 'voice' ? (
                                  <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                ) : (
                                  <MessageSquareText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                                )}
                                {row.inputType === 'voice'
                                  ? isBn
                                    ? 'ভয়েস'
                                    : 'Voice'
                                  : isBn
                                  ? 'চ্যাট'
                                  : 'Chat'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {isBn ? row.actionLabelBn : row.actionLabelEn}
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap font-semibold">
                              {row.result === 'success' ? (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  {isBn ? 'সফল' : 'Success'}
                                </span>
                              ) : row.result === 'failed' ? (
                                <span className="text-rose-700 dark:text-rose-400">
                                  {isBn ? 'ব্যর্থ' : 'Failed'}
                                </span>
                              ) : (
                                <span className="text-amber-700 dark:text-amber-400">
                                  {isBn ? 'অজানা' : 'Unknown'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card Rows */}
                  <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                    {summary.recentSessions.map((row) => (
                      <div key={row.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                            {isBn
                              ? `${fmt(row.dateISO)} · ${row.weekdayBn}`
                              : `${row.dateISO} · ${row.weekdayEn}`}
                          </span>
                          <span
                            className={`text-[12px] font-semibold shrink-0 ${
                              row.result === 'success'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : row.result === 'failed'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {row.result === 'success'
                              ? isBn
                                ? 'সফল'
                                : 'Success'
                              : row.result === 'failed'
                              ? isBn
                                ? 'ব্যর্থ'
                                : 'Failed'
                              : isBn
                              ? 'অজানা'
                              : 'Unknown'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-slate-600 dark:text-slate-400">
                          <span className="font-mono">{row.userMasked}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {row.inputType === 'voice'
                              ? isBn
                                ? 'ভয়েস'
                                : 'Voice'
                              : isBn
                              ? 'চ্যাট'
                              : 'Chat'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 dark:text-slate-200 font-medium">
                            {isBn ? row.actionLabelBn : row.actionLabelEn}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{isBn ? row.timeBn : row.timeEn}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
};
