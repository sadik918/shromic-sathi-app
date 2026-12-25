import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Layers } from 'lucide-react';
import type { Language } from '../types';
import { toBengaliDigits } from '../utils/calculations';
import { resolveXonaDemoTour } from '../utils/xonaDemoTour';

interface XonaChatDemoCardProps {
  tabId: string;
  lang: Language;
  onStartLiveTour: (tabId: string) => void;
}

/**
 * Interactive mini mock demo card rendered right inside the chat bubble
 * for users who prefer stepping through highlights without leaving chat.
 */
export const XonaChatDemoCard: React.FC<XonaChatDemoCardProps> = ({
  tabId,
  lang,
  onStartLiveTour,
}) => {
  const isBn = lang === 'bn';
  const tour = resolveXonaDemoTour(tabId);
  const [stepIdx, setStepIdx] = useState(0);

  const safeIdx = Math.max(0, Math.min(tour.steps.length - 1, stepIdx));
  const step = tour.steps[safeIdx];
  const counterLabel = isBn
    ? `${toBengaliDigits(safeIdx + 1)}/${toBengaliDigits(tour.steps.length)}`
    : `${safeIdx + 1}/${tour.steps.length}`;

  return (
    <div
      data-testid="xona-chat-demo-card"
      className="mt-2.5 rounded-2xl border border-[#A7F3D0] dark:border-emerald-800/80 bg-[#FFFBF2] dark:bg-slate-900/80 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#064E3B] dark:text-emerald-300 min-w-0">
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{isBn ? tour.titleBn : tour.titleEn}</span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-200 text-[11.5px] font-extrabold tabular-nums shrink-0">
          {counterLabel}
        </span>
      </div>

      {/* Mini mock screen wireframe highlighting the active step */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2 space-y-1.5">
        {tour.steps.map((s, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIdx(idx)}
              className={`w-full text-left px-2.5 py-2 rounded-lg text-[12.5px] font-bold flex items-center justify-between gap-2 cursor-pointer transition-all ${
                isActive
                  ? 'bg-[#ECFDF5] dark:bg-emerald-950/70 text-[#064E3B] dark:text-emerald-200 ring-2 ring-[#059669]'
                  : 'bg-slate-50 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50'
              }`}
            >
              <span className="truncate">
                {isBn ? `${toBengaliDigits(idx + 1)}. ${s.mockLabelBn}` : `${idx + 1}. ${s.mockLabelEn}`}
              </span>
              {isActive && (
                <span className="w-2 h-2 rounded-full bg-[#059669] shrink-0" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* Active step note */}
      <div className="space-y-0.5">
        <p className="text-[13.5px] font-extrabold text-slate-900 dark:text-white leading-snug">
          {isBn ? step.titleBn : step.titleEn}
        </p>
        <p className="text-[13px] leading-[1.52] text-slate-600 dark:text-slate-300">
          {isBn ? step.textBn : step.textEn}
        </p>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[12px] font-bold inline-flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{isBn ? 'আগের' : 'Prev'}</span>
          </button>
          <button
            type="button"
            disabled={safeIdx >= tour.steps.length - 1}
            onClick={() => setStepIdx((i) => Math.min(tour.steps.length - 1, i + 1))}
            className="min-h-[38px] px-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-[12px] font-bold inline-flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
          >
            <span>{isBn ? 'পরের' : 'Next'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onStartLiveTour(tabId)}
          className="min-h-[38px] px-2.5 rounded-xl bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-700 text-[#064E3B] dark:text-emerald-200 text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{isBn ? 'স্ক্রিনে দেখুন' : 'Live Tour'}</span>
        </button>
      </div>
    </div>
  );
};
