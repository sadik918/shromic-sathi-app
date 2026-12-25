import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { GarmentWorkplace, Language, WorkerProfile } from '../types';
import {
  formatBDT,
  formatNumber,
  getSalaryStructure,
  toBengaliDigits,
} from '../utils/calculations';
import { formatDateReadable } from '../utils/i18n';
import { DateInputDMY } from './DateInputDMY';

interface JobHistoryAndComparisonSectionProps {
  isBn: boolean;
  lang: Language;
  todayISO: string;
  profile: WorkerProfile;
  workplaces: GarmentWorkplace[];
  isReadOnlyDemo: boolean;
  triggerReadOnlyBlock: () => void;
  saveWorkplace: (
    rec: Omit<GarmentWorkplace, 'id' | 'userId'>,
    existingId?: string
  ) => Promise<void>;
  deleteWorkplace: (id: string) => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface ComparisonRow {
  id: string;
  factoryName: string;
  designation: string;
  isCurrent: boolean;
  isFromProfile: boolean;
  grossSalary: number;
  basicSalary: number;
  sortDate: string;
}

function getDurationLabel(
  startISO: string | undefined,
  endISO: string | undefined,
  isCurrent: boolean,
  todayISO: string,
  isBn: boolean
): string {
  if (!startISO || !/^\d{4}-\d{2}-\d{2}$/.test(startISO)) return '';
  const effectiveEnd = isCurrent
    ? todayISO
    : endISO && /^\d{4}-\d{2}-\d{2}$/.test(endISO)
    ? endISO
    : '';
  if (!effectiveEnd) return '';
  const s = new Date(`${startISO}T00:00:00`);
  const e = new Date(`${effectiveEnd}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return '';
  const totalMonths =
    (e.getFullYear() - s.getFullYear()) * 12 +
    (e.getMonth() - s.getMonth()) +
    (e.getDate() >= s.getDate() ? 0 : -1);
  if (totalMonths < 1) {
    const days = Math.max(1, Math.round((e.getTime() - s.getTime()) / 86400000));
    return isBn ? `${toBengaliDigits(days)} দিন` : `${days}d`;
  }
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years > 0 && months > 0) {
    return isBn
      ? `${toBengaliDigits(years)} বছর ${toBengaliDigits(months)} মাস`
      : `${years}y ${months}m`;
  }
  if (years > 0) {
    return isBn ? `${toBengaliDigits(years)} বছর` : `${years}y`;
  }
  return isBn ? `${toBengaliDigits(months)} মাস` : `${months}m`;
}

export const JobHistoryAndComparisonSection: React.FC<
  JobHistoryAndComparisonSectionProps
> = ({
  isBn,
  lang,
  todayISO,
  profile,
  workplaces,
  isReadOnlyDemo,
  triggerReadOnlyBlock,
  saveWorkplace,
  deleteWorkplace,
  onNotify,
}) => {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form fields
  const [factoryName, setFactoryName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [factoryArea, setFactoryArea] = useState('');
  const [lineNumber, setLineNumber] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [leavingDate, setLeavingDate] = useState('');
  const [grossSalary, setGrossSalary] = useState('');
  const [basicSalary, setBasicSalary] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);
  const [leavingReason, setLeavingReason] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!editorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        setEditorOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen, saving]);

  const sortedWorkplaces = useMemo(() => {
    return [...workplaces].sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      const dateA = a.leavingDate || a.joiningDate || '';
      const dateB = b.leavingDate || b.joiningDate || '';
      return dateB.localeCompare(dateA);
    });
  }, [workplaces]);

  // Real salary growth calculation across recorded workplaces (earliest -> latest with gross > 0)
  const salaryGrowth = useMemo(() => {
    const withGross = sortedWorkplaces.filter(
      (w) => typeof w.grossSalary === 'number' && Number.isFinite(w.grossSalary) && w.grossSalary > 0
    );
    if (withGross.length < 2) return null;
    const chronological = [...withGross].sort((a, b) => {
      const da = a.joiningDate || a.leavingDate || '';
      const db = b.joiningDate || b.leavingDate || '';
      if (da !== db) return da.localeCompare(db);
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? 1 : -1;
      return 0;
    });
    const first = chronological[0];
    const latest =
      chronological.find((w) => w.isCurrent) || chronological[chronological.length - 1];
    const startGross = Number(first.grossSalary) || 0;
    const endGross = Number(latest.grossSalary) || 0;
    if (startGross <= 0 || endGross <= 0 || first.id === latest.id) return null;
    const diff = endGross - startGross;
    const pct = (diff / startGross) * 100;
    return {
      diff,
      pct,
      fromName: first.factoryName,
      toName: latest.factoryName,
    };
  }, [sortedWorkplaces]);

  // Real comparison dataset: recorded workplaces + current profile salary baseline (if not already represented)
  const comparisonRows = useMemo<ComparisonRow[]>(() => {
    const rows: ComparisonRow[] = [];
    for (const w of sortedWorkplaces) {
      const gross = Math.max(0, Number(w.grossSalary) || 0);
      const basic = Math.max(0, Number(w.basicSalary) || 0);
      if (gross <= 0 && basic <= 0) continue;
      rows.push({
        id: w.id,
        factoryName: w.factoryName.trim() || (isBn ? 'অনির্ধারিত কারখানা' : 'Factory'),
        designation: w.designation || '',
        isCurrent: Boolean(w.isCurrent),
        isFromProfile: false,
        grossSalary: gross > 0 ? gross : basic,
        basicSalary: basic,
        sortDate: w.leavingDate || w.joiningDate || '',
      });
    }

    const salary = getSalaryStructure(profile);
    const profGross = Math.max(0, Number(salary.grossSalary) || 0);
    const profBasic = Math.max(0, Number(salary.basicSalary) || 0);
    const profFactory = (profile.factoryName || '').trim();
    if (profGross > 0 || profBasic > 0) {
      const normProf = profFactory.toLowerCase();
      const alreadyListed = sortedWorkplaces.some((w) => {
        if (!w.isCurrent) return false;
        const wGross = Math.max(0, Number(w.grossSalary) || 0);
        const wBasic = Math.max(0, Number(w.basicSalary) || 0);
        if (wGross <= 0 && wBasic <= 0) return false;
        if (!normProf) return true;
        return w.factoryName.trim().toLowerCase() === normProf;
      });
      if (!alreadyListed) {
        rows.unshift({
          id: '__profile_current__',
          factoryName: profFactory || (isBn ? 'বর্তমান কারখানা' : 'Current Factory'),
          designation: profile.designation || '',
          isCurrent: true,
          isFromProfile: true,
          grossSalary: profGross > 0 ? profGross : profBasic,
          basicSalary: profBasic,
          sortDate: todayISO,
        });
      }
    }

    return rows;
  }, [sortedWorkplaces, profile, todayISO, isBn]);

  const comparisonStats = useMemo(() => {
    if (comparisonRows.length === 0) {
      return { maxGross: 0, minGross: 0, topRow: null as ComparisonRow | null, diff: 0, pctDiff: 0 };
    }
    let topRow = comparisonRows[0];
    let minGross = comparisonRows[0].grossSalary;
    for (const r of comparisonRows) {
      if (r.grossSalary > topRow.grossSalary) topRow = r;
      if (r.grossSalary < minGross) minGross = r.grossSalary;
    }
    const maxGross = topRow.grossSalary;
    const diff = maxGross - minGross;
    const pctDiff = minGross > 0 ? (diff / minGross) * 100 : 0;
    return { maxGross, minGross, topRow, diff, pctDiff };
  }, [comparisonRows]);

  const openAddModal = () => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingId(null);
    setFactoryName('');
    setDesignation('');
    setDepartment('');
    setFactoryArea('');
    setLineNumber('');
    setJoiningDate('');
    setLeavingDate('');
    setGrossSalary('');
    setBasicSalary('');
    setIsCurrent(workplaces.length === 0);
    setLeavingReason('');
    setNotes('');
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (wp: GarmentWorkplace) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setEditingId(wp.id);
    setFactoryName(wp.factoryName || '');
    setDesignation(wp.designation || '');
    setDepartment(wp.department || '');
    setFactoryArea(wp.factoryArea || '');
    setLineNumber(wp.lineNumber || '');
    setJoiningDate(wp.joiningDate || '');
    setLeavingDate(wp.leavingDate || '');
    setGrossSalary(wp.grossSalary ? String(wp.grossSalary) : '');
    setBasicSalary(wp.basicSalary ? String(wp.basicSalary) : '');
    setIsCurrent(Boolean(wp.isCurrent));
    setLeavingReason(wp.leavingReason || '');
    setNotes(wp.notes || '');
    setFormError('');
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    const cleanFactory = factoryName.trim();
    if (!cleanFactory) {
      setFormError(isBn ? 'কারখানার নাম লিখুন।' : 'Please enter the factory name.');
      return;
    }
    const parsedGross = grossSalary.trim() ? Number(grossSalary) : undefined;
    const parsedBasic = basicSalary.trim() ? Number(basicSalary) : undefined;
    if (parsedGross !== undefined && (!Number.isFinite(parsedGross) || parsedGross < 0)) {
      setFormError(isBn ? 'সঠিক মোট বেতন লিখুন।' : 'Enter a valid gross salary.');
      return;
    }
    if (parsedBasic !== undefined && (!Number.isFinite(parsedBasic) || parsedBasic < 0)) {
      setFormError(isBn ? 'সঠিক মূল বেতন লিখুন।' : 'Enter a valid basic salary.');
      return;
    }
    if (!isCurrent && joiningDate && leavingDate && leavingDate < joiningDate) {
      setFormError(
        isBn
          ? 'বিদায়ের তারিখ যোগদানের তারিখের আগে হতে পারবে না।'
          : 'Leaving date cannot be before joining date.'
      );
      return;
    }

    const existing = editingId ? workplaces.find((w) => w.id === editingId) : undefined;

    const payload: Omit<GarmentWorkplace, 'id' | 'userId'> = {
      factoryName: cleanFactory,
      factoryAddress: existing?.factoryAddress || '',
      factoryArea: factoryArea.trim(),
      department: department.trim(),
      floorNumber: existing?.floorNumber || '',
      lineNumber: lineNumber.trim(),
      designation: designation.trim(),
      isCurrent,
      ...(joiningDate ? { joiningDate } : {}),
      ...(!isCurrent && leavingDate ? { leavingDate } : {}),
      ...(leavingReason.trim() ? { leavingReason: leavingReason.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(parsedGross !== undefined && parsedGross > 0
        ? { grossSalary: Math.round(parsedGross) }
        : {}),
      ...(parsedBasic !== undefined && parsedBasic > 0
        ? { basicSalary: Math.round(parsedBasic) }
        : {}),
    };

    // Preserve any existing optional metadata when editing
    if (existing?.employeeId) payload.employeeId = existing.employeeId;
    if (existing?.supervisorName) payload.supervisorName = existing.supervisorName;
    if (existing?.factoryPhone) payload.factoryPhone = existing.factoryPhone;
    if (existing?.shiftPattern) payload.shiftPattern = existing.shiftPattern;

    setSaving(true);
    setFormError('');
    try {
      await saveWorkplace(payload, editingId || undefined);
      setEditorOpen(false);
      onNotify(
        editingId
          ? isBn
            ? 'জব হিস্ট্রি আপডেট হয়েছে।'
            : 'Job history updated.'
          : isBn
          ? 'নতুন জব হিস্ট্রি যোগ হয়েছে।'
          : 'Job history added.',
        'success'
      );
    } catch {
      setFormError(
        isBn ? 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' : 'Failed to save. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }
    setDeletingId(id);
    try {
      await deleteWorkplace(id);
      setConfirmDeleteId(null);
      onNotify(isBn ? 'জব হিস্ট্রি মুছে ফেলা হয়েছে।' : 'Job history deleted.', 'success');
    } catch {
      onNotify(
        isBn ? 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।' : 'Could not delete entry.',
        'error'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Job History & Promotion Timeline */}
      <section
        data-testid="job-history-card"
        className="rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_rgba(6,78,59,0.06)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#A7F3D0] dark:border-emerald-800/70 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] sm:text-[17px] font-bold text-[#064E3B] dark:text-white leading-snug">
                  {isBn ? 'জব হিস্ট্রি ও পদোন্নতির ইতিহাস' : 'Job & Promotion History'}
                </h3>
                {sortedWorkplaces.length > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-800 text-[11px] font-bold text-[#065F46] dark:text-emerald-300 tabular-nums">
                    {formatNumber(sortedWorkplaces.length, lang)}
                    {isBn ? ' টি' : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {isBn
                  ? 'আগের ও বর্তমান কারখানা, পদবি পরিবর্তন এবং বেতন বৃদ্ধির ধারাবাহিক রেকর্ড।'
                  : 'Track your past and current factories, promotions, and salary growth.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="add-job-history-btn"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold shadow-[0_4px_14px_rgba(5,150,105,0.22)] cursor-pointer active:scale-[0.98] transition shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'ইতিহাস যোগ করুন' : 'Add Entry'}</span>
          </button>
        </div>

        {/* Real salary growth summary badge */}
        {salaryGrowth && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border ${
              salaryGrowth.diff >= 0
                ? 'bg-[#ECFDF5]/90 dark:bg-emerald-950/40 border-[#A7F3D0] dark:border-emerald-800/70 text-[#065F46] dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {salaryGrowth.diff >= 0 ? (
                <TrendingUp className="w-4 h-4 shrink-0" />
              ) : (
                <TrendingDown className="w-4 h-4 shrink-0" />
              )}
              <span className="text-xs font-bold leading-snug">
                {isBn
                  ? salaryGrowth.diff >= 0
                    ? `বেতন বৃদ্ধি: ${formatBDT(salaryGrowth.diff, lang)}`
                    : `বেতন পরিবর্তন: ${formatBDT(salaryGrowth.diff, lang)}`
                  : salaryGrowth.diff >= 0
                  ? `Salary growth: +${formatBDT(salaryGrowth.diff, lang)}`
                  : `Salary change: ${formatBDT(salaryGrowth.diff, lang)}`}
              </span>
            </div>
            <span className="text-xs font-extrabold tabular-nums">
              {salaryGrowth.diff > 0 ? '+' : ''}
              {formatNumber(Math.round(salaryGrowth.pct), lang)}%
            </span>
          </div>
        )}

        {sortedWorkplaces.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#A7F3D0] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800/40 p-5 text-center space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 mx-auto flex items-center justify-center">
              <Building2 className="w-5 h-5 text-[#059669] dark:text-emerald-400" />
            </div>
            <p className="text-sm font-bold text-[#064E3B] dark:text-slate-100">
              {isBn
                ? 'এখনো কোনো জব হিস্ট্রি বা পদোন্নতি যোগ করা হয়নি'
                : 'No job or promotion history added yet'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              {isBn
                ? 'আপনার আগের কারখানা, পদোন্নতি ও বেতনের তথ্য যোগ করলে সময়রেখা এবং তুলনামূলক চার্ট স্বয়ংক্রিয়ভাবে তৈরি হবে।'
                : 'Add your past factories, promotions, and salaries to build your career timeline and comparison chart.'}
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-[#A7F3D0] dark:border-emerald-700/70 text-[#065F46] dark:text-emerald-300 text-sm font-bold hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/40 cursor-pointer transition"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'প্রথম ইতিহাস যোগ করুন' : 'Add First Entry'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative pl-6 space-y-3 before:content-[''] before:absolute before:left-[9px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[#D1FAE5] dark:before:bg-slate-700">
            {sortedWorkplaces.map((wp) => {
              const duration = getDurationLabel(
                wp.joiningDate,
                wp.leavingDate,
                wp.isCurrent,
                todayISO,
                isBn
              );
              const dateRange =
                wp.joiningDate || wp.leavingDate
                  ? `${
                      wp.joiningDate
                        ? formatDateReadable(wp.joiningDate, lang)
                        : isBn
                        ? 'শুরু অজানা'
                        : 'Start unknown'
                    } — ${
                      wp.isCurrent
                        ? isBn
                          ? 'বর্তমান'
                          : 'Present'
                        : wp.leavingDate
                        ? formatDateReadable(wp.leavingDate, lang)
                        : isBn
                        ? 'অনির্ধারিত'
                        : 'Unset'
                    }`
                  : '';

              return (
                <article
                  key={wp.id}
                  data-testid={`job-history-item-${wp.id}`}
                  className="relative rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700/80 p-3.5 sm:p-4 space-y-2.5"
                >
                  {/* Timeline node */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[22px] top-4 w-3.5 h-3.5 rounded-full border-2 ${
                      wp.isCurrent
                        ? 'bg-[#059669] border-white dark:border-slate-900 ring-4 ring-[#D1FAE5] dark:ring-emerald-900/60'
                        : 'bg-teal-500 border-white dark:border-slate-900'
                    }`}
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-[15px] font-bold text-[#064E3B] dark:text-white break-words">
                          {wp.factoryName}
                        </h4>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            wp.isCurrent
                              ? 'bg-[#059669] text-white'
                              : 'bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {wp.isCurrent
                            ? isBn
                              ? 'বর্তমান'
                              : 'Current'
                            : isBn
                            ? 'পূর্ববর্তী'
                            : 'Past'}
                        </span>
                      </div>

                      {wp.designation && (
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-[#065F46] dark:text-emerald-300">
                          <Award className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-words">{wp.designation}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(wp)}
                        aria-label={isBn ? 'সম্পাদনা করুন' : 'Edit'}
                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-[#065F46] dark:text-emerald-300 hover:bg-[#ECFDF5] dark:hover:bg-emerald-950/50 flex items-center justify-center cursor-pointer transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(confirmDeleteId === wp.id ? null : wp.id)
                        }
                        aria-label={isBn ? 'মুছে ফেলুন' : 'Delete'}
                        className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Meta details */}
                  {(wp.department || wp.factoryArea || wp.lineNumber) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {wp.department && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 font-medium">
                          {wp.department}
                        </span>
                      )}
                      {wp.lineNumber && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 font-medium">
                          {isBn ? `লাইন: ${wp.lineNumber}` : `Line: ${wp.lineNumber}`}
                        </span>
                      )}
                      {wp.factoryArea && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 font-medium">
                          <MapPin className="w-3 h-3 text-[#059669]" />
                          {wp.factoryArea}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Dates & Salary */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {dateRange && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                        <Calendar className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                        <span>{dateRange}</span>
                        {duration && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#065F46] dark:text-emerald-300 text-[11px] font-bold">
                            {duration}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {((wp.grossSalary || 0) > 0 || (wp.basicSalary || 0) > 0) && (
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      {(wp.grossSalary || 0) > 0 && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 px-3 py-2">
                          <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {isBn ? 'মোট বেতন (Gross)' : 'Gross Salary'}
                          </span>
                          <span className="block text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums mt-0.5">
                            {formatBDT(Number(wp.grossSalary) || 0, lang)}
                          </span>
                        </div>
                      )}
                      {(wp.basicSalary || 0) > 0 && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 px-3 py-2">
                          <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {isBn ? 'মূল বেতন (Basic)' : 'Basic Salary'}
                          </span>
                          <span className="block text-sm font-extrabold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                            {formatBDT(Number(wp.basicSalary) || 0, lang)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {(wp.leavingReason || wp.notes) && (
                    <div className="pt-1 border-t border-[#D1FAE5]/70 dark:border-slate-700/70 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {wp.leavingReason && (
                        <p className="leading-relaxed">
                          <span className="font-bold text-[#065F46] dark:text-emerald-300">
                            {isBn ? 'পদোন্নতি / পরিবর্তনের কারণ: ' : 'Promotion / Reason: '}
                          </span>
                          {wp.leavingReason}
                        </p>
                      )}
                      {wp.notes && (
                        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                          {wp.notes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Inline delete confirmation */}
                  {confirmDeleteId === wp.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 px-3 py-2.5">
                      <span className="text-xs font-bold text-rose-700 dark:text-rose-300">
                        {isBn
                          ? 'এই রেকর্ডটি স্থায়ীভাবে মুছে ফেলবেন?'
                          : 'Delete this entry permanently?'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deletingId === wp.id}
                          className="min-h-[38px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {isBn ? 'না' : 'Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(wp.id)}
                          disabled={deletingId === wp.id}
                          className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          {deletingId === wp.id
                            ? isBn
                              ? 'মুছছে...'
                              : 'Deleting...'
                            : isBn
                            ? 'হ্যাঁ, মুছুন'
                            : 'Delete'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Factory & Salary Comparison Chart */}
      <section
        data-testid="factory-comparison-card"
        className="rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 shadow-[0_6px_24px_rgba(6,78,59,0.06)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/70 flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5 text-[#0D9488] dark:text-teal-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[16px] sm:text-[17px] font-bold text-[#064E3B] dark:text-white leading-snug">
              {isBn ? 'কারখানা ও বেতন তুলনা' : 'Factory & Salary Comparison'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              {isBn
                ? 'আপনার জব হিস্ট্রি ও বর্তমান প্রোফাইলের বাস্তব বেতন অনুযায়ী তুলনামূলক চার্ট।'
                : 'Side-by-side comparison using your real workplace and profile salary data.'}
            </p>
          </div>
        </div>

        {comparisonRows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#A7F3D0] dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-800/40 p-5 text-center space-y-2">
            <p className="text-sm font-bold text-[#064E3B] dark:text-slate-100">
              {isBn
                ? 'তুলনার জন্য এখনো বেতনের তথ্য নেই'
                : 'No salary data available for comparison yet'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              {isBn
                ? 'উপরের জব হিস্ট্রিতে বেতনসহ কারখানা যোগ করুন অথবা প্রোফাইলে বেতন সেট করুন।'
                : 'Add factories with salary in Job History above or set your salary in Profile.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Highest-paying highlight when 2+ entries exist */}
            {comparisonRows.length >= 2 && comparisonStats.topRow && (
              <div className="rounded-2xl bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800/70 p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#059669] text-white flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-bold text-[#065F46] dark:text-emerald-300">
                      {isBn ? 'সর্বোচ্চ বেতনের কারখানা' : 'Highest-Paying Factory'}
                    </span>
                    <span className="block text-sm font-extrabold text-[#064E3B] dark:text-white truncate">
                      {comparisonStats.topRow.factoryName}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="block text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums">
                    {formatBDT(comparisonStats.maxGross, lang)}
                  </span>
                  {comparisonStats.diff > 0 && (
                    <span className="block text-[11px] font-bold text-[#059669] dark:text-emerald-400 tabular-nums">
                      {isBn
                        ? `সর্বনিম্ন থেকে +${formatBDT(comparisonStats.diff, lang)}`
                        : `+${formatBDT(comparisonStats.diff, lang)} vs lowest`}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#059669]" />
                {isBn ? 'মোট বেতন (Gross)' : 'Gross Salary'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-[#0D9488]" />
                {isBn ? 'মূল বেতন (Basic)' : 'Basic Salary'}
              </span>
            </div>

            {/* Horizontal Bar Chart */}
            <div className="space-y-3">
              {comparisonRows.map((row) => {
                const isTop =
                  comparisonRows.length >= 2 &&
                  comparisonStats.topRow?.id === row.id &&
                  comparisonStats.diff > 0;
                const grossPct =
                  comparisonStats.maxGross > 0
                    ? Math.max(4, Math.min(100, Math.round((row.grossSalary / comparisonStats.maxGross) * 100)))
                    : 0;
                const basicPct =
                  comparisonStats.maxGross > 0 && row.basicSalary > 0
                    ? Math.max(4, Math.min(100, Math.round((row.basicSalary / comparisonStats.maxGross) * 100)))
                    : 0;

                return (
                  <div
                    key={row.id}
                    className="rounded-2xl bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700/80 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-[#064E3B] dark:text-white break-words">
                            {row.factoryName}
                          </span>
                          {row.isCurrent && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#059669] text-white text-[10px] font-bold">
                              {isBn ? 'বর্তমান' : 'Current'}
                            </span>
                          )}
                          {isTop && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              {isBn ? 'সর্বোচ্চ' : 'Top'}
                            </span>
                          )}
                        </div>
                        {row.designation && (
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {row.designation}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums shrink-0">
                        {formatBDT(row.grossSalary, lang)}
                      </span>
                    </div>

                    {/* Gross Bar */}
                    <div className="space-y-1">
                      <div className="h-3.5 w-full rounded-full bg-white dark:bg-slate-900 border border-[#D1FAE5]/80 dark:border-slate-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#059669] transition-all duration-500"
                          style={{ width: `${grossPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>{isBn ? 'মোট বেতন' : 'Gross'}</span>
                        <span className="tabular-nums text-[#065F46] dark:text-emerald-300">
                          {formatBDT(row.grossSalary, lang)}
                        </span>
                      </div>
                    </div>

                    {/* Basic Bar (only when real basic > 0) */}
                    {row.basicSalary > 0 && (
                      <div className="space-y-1">
                        <div className="h-3 w-full rounded-full bg-white dark:bg-slate-900 border border-teal-100 dark:border-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0D9488] transition-all duration-500"
                            style={{ width: `${basicPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span>{isBn ? 'মূল বেতন' : 'Basic'}</span>
                          <span className="tabular-nums text-teal-700 dark:text-teal-300">
                            {formatBDT(row.basicSalary, lang)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {comparisonRows.length === 1 && (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed pt-1">
                {isBn
                  ? 'আরেকটি কারখানা বা পদোন্নতির বেতন উপরের জব হিস্ট্রিতে যোগ করলে পাশাপাশি তুলনা দেখতে পাবেন।'
                  : 'Add another factory or promotion salary in Job History above to compare side by side.'}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 3. Add / Edit Job History Modal Sheet */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4"
          onClick={() => {
            if (!saving) setEditorOpen(false);
          }}
        >
          <div
            data-testid="job-history-editor-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={isBn ? 'জব হিস্ট্রি ফর্ম' : 'Job history form'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#D1FAE5] dark:border-slate-800">
              <div>
                <h3 className="text-lg font-extrabold text-[#064E3B] dark:text-white">
                  {editingId
                    ? isBn
                      ? 'জব হিস্ট্রি সম্পাদনা করুন'
                      : 'Edit Job History'
                    : isBn
                    ? 'নতুন জব হিস্ট্রি / পদোন্নতি'
                    : 'Add Job / Promotion Entry'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {isBn
                    ? 'কারখানা, পদবি ও বেতনের বাস্তব তথ্য লিখুন।'
                    : 'Enter your actual factory, role, and salary details.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setEditorOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {formError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'কারখানার নাম *' : 'Factory Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={factoryName}
                  onChange={(e) => setFactoryName(e.target.value)}
                  placeholder={isBn ? 'যেমন: উদাহরণ গার্মেন্টস লি.' : 'Factory name'}
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'পদবি' : 'Designation'}
                  </label>
                  <input
                    type="text"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder={isBn ? 'যেমন: সিনিয়র অপারেটর' : 'e.g. Senior Operator'}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'বিভাগ' : 'Department'}
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder={isBn ? 'যেমন: সুইং / ফিনিশিং' : 'e.g. Sewing / Finishing'}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'এলাকা' : 'Area'}
                  </label>
                  <input
                    type="text"
                    value={factoryArea}
                    onChange={(e) => setFactoryArea(e.target.value)}
                    placeholder={isBn ? 'যেমন: গাজীপুর / সাভার' : 'e.g. Gazipur / Savar'}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'লাইন নম্বর' : 'Line Number'}
                  </label>
                  <input
                    type="text"
                    value={lineNumber}
                    onChange={(e) => setLineNumber(e.target.value)}
                    placeholder={isBn ? 'যেমন: লাইন-০৫' : 'e.g. Line-05'}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 px-3.5 py-3 min-h-[48px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCurrent}
                  onChange={(e) => setIsCurrent(e.target.checked)}
                  className="w-5 h-5 accent-[#059669] rounded cursor-pointer"
                />
                <span className="text-sm font-bold text-[#064E3B] dark:text-emerald-300">
                  {isBn
                    ? 'এটি আমার বর্তমান কারখানা / পদবি'
                    : 'This is my current factory / role'}
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'যোগদানের তারিখ' : 'Joining Date'}
                  </label>
                  <DateInputDMY
                    value={joiningDate}
                    onChange={setJoiningDate}
                    lang={lang}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'বিদায়ের তারিখ' : 'Leaving Date'}
                  </label>
                  <DateInputDMY
                    value={isCurrent ? '' : leavingDate}
                    onChange={setLeavingDate}
                    lang={lang}
                    disabled={isCurrent}
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'মোট বেতন / Gross (৳)' : 'Gross Salary (BDT)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={grossSalary}
                    onChange={(e) => setGrossSalary(e.target.value)}
                    placeholder="12500"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {isBn ? 'মূল বেতন / Basic (৳)' : 'Basic Salary (BDT)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    placeholder="6700"
                    className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn
                    ? 'পদোন্নতি বা পরিবর্তনের কারণ'
                    : 'Promotion or Leaving Reason'}
                </label>
                <input
                  type="text"
                  value={leavingReason}
                  onChange={(e) => setLeavingReason(e.target.value)}
                  placeholder={
                    isBn
                      ? 'যেমন: হেলপার থেকে অপারেটরে পদোন্নতি / ভালো বেতন'
                      : 'e.g. Promoted to Operator / Better salary'
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isBn ? 'নোট (ঐচ্ছিক)' : 'Notes (optional)'}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isBn
                      ? 'অতিরিক্ত কোনো তথ্য লিখতে পারেন...'
                      : 'Any additional details...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[48px] rounded-xl bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[48px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold shadow-[0_4px_14px_rgba(5,150,105,0.22)] cursor-pointer disabled:opacity-60"
                >
                  {saving
                    ? isBn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : editingId
                    ? isBn
                      ? 'আপডেট করুন'
                      : 'Update'
                    : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
