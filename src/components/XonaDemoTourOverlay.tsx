import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Play,
  Volume2,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { toBengaliDigits } from '../utils/calculations';
import {
  computeSpotlightPlacement,
  type XonaTourDefinition,
  type XonaTourRect,
} from '../utils/xonaDemoTour';

interface XonaDemoTourOverlayProps {
  tour: XonaTourDefinition;
  stepIndex: number;
  lang: Language;
  isSpeaking?: boolean;
  onStepChange: (nextIndex: number) => void;
  onSpeakStep: (text: string) => void;
  onReturnToChat: () => void;
  onClose: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  for (const sel of selectors) {
    try {
      const nodes = document.querySelectorAll<HTMLElement>(sel);
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        if (rect.width >= 8 && rect.height >= 8) {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
            return el;
          }
        }
      }
    } catch {
      // ignore invalid selector safely
    }
  }
  return null;
}

function measureRect(el: HTMLElement | null): XonaTourRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return null;
  const pad = 6;
  const top = Math.max(4, r.top - pad);
  const left = Math.max(4, r.left - pad);
  const right = Math.min(window.innerWidth - 4, r.right + pad);
  const bottom = Math.min(window.innerHeight - 4, r.bottom + pad);
  return {
    top,
    left,
    width: Math.max(16, right - left),
    height: Math.max(16, bottom - top),
  };
}

export const XonaDemoTourOverlay: React.FC<XonaDemoTourOverlayProps> = ({
  tour,
  stepIndex,
  lang,
  isSpeaking = false,
  onStepChange,
  onSpeakStep,
  onReturnToChat,
  onClose,
}) => {
  const isBn = lang === 'bn';
  const maskId = useId().replace(/:/g, '');
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = Math.max(0, Math.min(tour.steps.length - 1, stepIndex));
  const step = tour.steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === tour.steps.length - 1;

  const [targetRect, setTargetRect] = useState<XonaTourRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 375,
    h: typeof window !== 'undefined' ? window.innerHeight : 812,
  }));
  const [tooltipHeight, setTooltipHeight] = useState(196);

  const isMobile = viewport.w < 640;

  const refreshRect = useCallback(
    (shouldScroll = false) => {
      if (typeof window === 'undefined') return null;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = findVisibleTarget(step.selectors);
      if (el && shouldScroll) {
        try {
          el.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'center',
            inline: 'nearest',
          });
        } catch {
          // ignore
        }
      }
      const next = measureRect(el);
      setTargetRect(next);
      return el;
    },
    [step.selectors]
  );

  // Locate target element & retry briefly while lazy-loaded tab finishes mounting
  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let retryTimer: number | null = null;

    const locate = () => {
      if (cancelled) return;
      const el = refreshRect(attempts === 0);
      if (!el && attempts < 14) {
        attempts += 1;
        retryTimer = window.setTimeout(locate, 120);
      } else if (el && attempts === 0) {
        // Re-measure right after smooth scroll settles
        retryTimer = window.setTimeout(() => {
          if (!cancelled) refreshRect(false);
        }, prefersReducedMotion() ? 60 : 380);
      }
    };

    locate();
    const onResizeOrScroll = () => refreshRect(false);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [safeIndex, tour.tabId, refreshRect]);

  // Measure actual rendered tooltip height so placement never overlaps bottom nav
  useLayoutEffect(() => {
    if (!tooltipRef.current) return;
    const h = Math.ceil(tooltipRef.current.getBoundingClientRect().height);
    if (h > 60 && Math.abs(h - tooltipHeight) > 6) {
      setTooltipHeight(h);
    }
  }, [safeIndex, isBn, tooltipHeight]);

  // Keyboard Escape / Arrow support
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && !isLast) onStepChange(safeIndex + 1);
      else if (e.key === 'ArrowLeft' && !isFirst) onStepChange(safeIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFirst, isLast, onClose, onStepChange, safeIndex]);

  // Reserve room for mobile bottom nav (68px) + minimized chat bar (~68px) + gap
  const bottomReservedPx = isMobile ? 154 : 88;
  const placement = computeSpotlightPlacement({
    target: targetRect,
    viewportWidth: viewport.w,
    viewportHeight: viewport.h,
    isMobile,
    bottomReservedPx,
    tooltipHeight,
  });

  const stepNumLabel = isBn
    ? `${toBengaliDigits(safeIndex + 1)}/${toBengaliDigits(tour.steps.length)}`
    : `${safeIndex + 1}/${tour.steps.length}`;
  const stepTitle = isBn ? step.titleBn : step.titleEn;
  const stepText = isBn ? step.textBn : step.textEn;
  const stepVoice = isBn ? step.voiceBn : step.voiceEn;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? `${tour.titleBn} — ${stepTitle}` : `${tour.titleEn} — ${stepTitle}`}
      data-testid="xona-demo-tour-overlay"
      className="fixed inset-0 z-[70] no-print"
    >
      {/* Dimmed backdrop with crisp SVG cutout around the real highlighted element */}
      <svg
        width={viewport.w}
        height={viewport.h}
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={(e) => {
          // Clicking dimmed background keeps tour safe and never triggers underlying saves
          e.stopPropagation();
        }}
      >
        <defs>
          <mask id={`xona-mask-${maskId}`}>
            <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="16"
                ry="16"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.w}
          height={viewport.h}
          fill="rgba(2, 6, 23, 0.58)"
          mask={`url(#xona-mask-${maskId})`}
        />
      </svg>

      {/* Highlight ring around the exact DOM element (never mutates or clicks it!) */}
      {targetRect && (
        <div
          aria-hidden="true"
          data-testid="xona-tour-spotlight-ring"
          className="fixed rounded-[16px] pointer-events-none xona-tour-ring border-2 border-emerald-400 transition-all duration-300"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      )}

      {/* Floating Bangla Tooltip Card + Directional Arrow */}
      <div
        ref={tooltipRef}
        data-testid="xona-tour-tooltip"
        className="fixed z-[72] rounded-[22px] bg-[#FFFBF2] dark:bg-slate-900 border border-[#6EE7B7] dark:border-emerald-700 shadow-[0_24px_56px_-18px_rgba(2,6,23,0.65)] p-4 space-y-3"
        style={{
          top: placement.top,
          left: placement.left,
          width: placement.width,
          maxWidth: 'calc(100vw - 24px)',
        }}
      >
        {/* Directional pointer triangle toward highlighted element */}
        {placement.side === 'bottom' && (
          <span
            aria-hidden="true"
            className="absolute -top-2 w-4 h-4 rotate-45 bg-[#FFFBF2] dark:bg-slate-900 border-t border-l border-[#6EE7B7] dark:border-emerald-700"
            style={{ left: Math.max(20, (placement.arrowX ?? 40) - 8) }}
          />
        )}
        {placement.side === 'top' && (
          <span
            aria-hidden="true"
            className="absolute -bottom-2 w-4 h-4 rotate-45 bg-[#FFFBF2] dark:bg-slate-900 border-b border-r border-[#6EE7B7] dark:border-emerald-700"
            style={{ left: Math.max(20, (placement.arrowX ?? 40) - 8) }}
          />
        )}
        {placement.side === 'right' && (
          <span
            aria-hidden="true"
            className="absolute -left-2 w-4 h-4 rotate-45 bg-[#FFFBF2] dark:bg-slate-900 border-b border-l border-[#6EE7B7] dark:border-emerald-700"
            style={{ top: Math.max(20, (placement.arrowY ?? 40) - 8) }}
          />
        )}
        {placement.side === 'left' && (
          <span
            aria-hidden="true"
            className="absolute -right-2 w-4 h-4 rotate-45 bg-[#FFFBF2] dark:bg-slate-900 border-t border-r border-[#6EE7B7] dark:border-emerald-700"
            style={{ top: Math.max(20, (placement.arrowY ?? 40) - 8) }}
          />
        )}

        {/* Header: Step Counter + Tour Badge + Close */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] font-extrabold text-[#047857] dark:text-emerald-300">
              <span
                data-testid="xona-tour-step-counter"
                className="px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/70 border border-[#A7F3D0] dark:border-emerald-800 tabular-nums"
              >
                {stepNumLabel}
              </span>
              <span className="truncate">{isBn ? tour.titleBn : tour.titleEn}</span>
            </div>
            <h3 className="text-[16px] font-extrabold text-slate-900 dark:text-white leading-snug mt-1">
              {stepTitle}
            </h3>
          </div>

          <button
            type="button"
            data-testid="xona-tour-close-btn"
            aria-label={isBn ? 'ডেমো বন্ধ করুন' : 'Close demo'}
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Explanation */}
        <p className="text-[14.5px] leading-[1.6] text-slate-700 dark:text-slate-200 select-text">
          {stepText}
        </p>

        {/* Honest safety line */}
        <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
          {isBn
            ? 'এটি শুধু দেখানোর ডেমো — কোনো তথ্য পরিবর্তন বা সেভ হবে না।'
            : 'Demo preview only — nothing will be modified or saved.'}
        </p>

        {/* Controls: আগের / পরের / বন্ধ (44-48px ergonomic targets) */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            data-testid="xona-tour-prev-btn"
            disabled={isFirst}
            onClick={() => onStepChange(safeIndex - 1)}
            className="min-h-[44px] px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold text-[13.5px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'আগের' : 'Prev'}</span>
          </button>

          <button
            type="button"
            aria-label={isBn ? 'ভয়েসে শুনুন' : 'Play voice'}
            onClick={() => onSpeakStep(stepVoice)}
            className={`min-h-[44px] px-3 rounded-xl border font-bold text-[13px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              isSpeaking
                ? 'bg-emerald-100 dark:bg-emerald-900/60 border-emerald-400 text-[#064E3B] dark:text-emerald-200'
                : 'bg-[#ECFDF5] dark:bg-emerald-950/60 border-[#A7F3D0] dark:border-emerald-800 text-[#064E3B] dark:text-emerald-200'
            }`}
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span className="hidden xs:inline">{isBn ? 'শুনুন' : 'Hear'}</span>
          </button>

          <button
            type="button"
            data-testid="xona-tour-next-btn"
            onClick={() => (isLast ? onClose() : onStepChange(safeIndex + 1))}
            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] hover:from-[#064E3B] hover:to-[#047857] text-white font-extrabold text-[13.5px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{isLast ? (isBn ? 'শেষ করুন' : 'Done') : isBn ? 'পরের' : 'Next'}</span>
            {isLast ? <Play className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
          </button>
        </div>
      </div>

      {/* Minimized Bottom Chat Strip (sits cleanly ABOVE mobile bottom nav!) */}
      <div
        data-testid="xona-tour-mini-bar"
        className="fixed left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md bottom-[calc(74px+env(safe-area-inset-bottom,0px))] sm:bottom-5 z-[72] rounded-2xl bg-[#064E3B] dark:bg-slate-800 border border-emerald-400/50 text-white shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5"
      >
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold text-emerald-200 leading-tight">
            {isBn ? `জোনা · ধাপ ${stepNumLabel}` : `Xona · Step ${stepNumLabel}`}
          </div>
          <div className="text-[13px] font-semibold truncate mt-0.5">{stepTitle}</div>
        </div>

        <button
          type="button"
          data-testid="xona-tour-chat-btn"
          onClick={onReturnToChat}
          className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>{isBn ? 'চ্যাট' : 'Chat'}</span>
        </button>

        <button
          type="button"
          aria-label={isBn ? 'বন্ধ' : 'Exit'}
          onClick={onClose}
          className="min-h-[40px] px-2.5 rounded-xl bg-rose-500/85 hover:bg-rose-600 text-white text-[12.5px] font-bold shrink-0 cursor-pointer whitespace-nowrap"
        >
          {isBn ? 'বন্ধ' : 'Exit'}
        </button>
      </div>
    </div>
  );
};
