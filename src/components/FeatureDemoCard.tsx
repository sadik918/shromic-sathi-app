import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types';
import { DemoFeatureScreen, type DemoFeatureId } from './LoginDemoScreens';

export interface FeatureCardSpec {
  id: string;
  demoFeatureId: DemoFeatureId;
  indexBn: string;
  indexEn: string;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  stepsBn: [string, string, string];
  stepsEn: [string, string, string];
}

export interface FeatureDemoCardProps {
  feature: FeatureCardSpec;
  lang: Language;
}

const STEP_INTERVAL_MS = 2200;
const TOTAL_STEPS = 3;
const BN_STEP_NUMS = ['১', '২', '৩'] as const;

export const FeatureDemoCard: React.FC<FeatureDemoCardProps> = ({ feature, lang }) => {
  const isBn = lang === 'bn';
  const cardRef = useRef<HTMLElement | null>(null);

  const [activeStep, setActiveStep] = useState(0);
  const [isInView, setIsInView] = useState(false);
  const [isMouseHovered, setIsMouseHovered] = useState(false);
  const [isTapPaused, setIsTapPaused] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Observe card visibility so off-screen feature cards stay paused
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    if (typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function') {
      setIsInView(true);
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInView(entry.isIntersecting);
        }
      },
      { threshold: 0.18 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pause all demos when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Respect prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    return undefined;
  }, []);

  const isPausedByUser = isMouseHovered || isTapPaused;
  const isDemoActive = isInView && !isPausedByUser && !isPageHidden && !prefersReducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || !isDemoActive) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % TOTAL_STEPS);
    }, STEP_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isDemoActive]);

  const handlePhonePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      setIsMouseHovered(true);
    }
  };

  const handlePhonePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      setIsMouseHovered(false);
    }
  };

  const handlePhoneClick = () => {
    setIsTapPaused((prev) => !prev);
  };

  const steps = isBn ? feature.stepsBn : feature.stepsEn;

  return (
    <article
      ref={cardRef}
      data-testid={`feature-card-${feature.id}`}
      data-active-step={String(activeStep)}
      data-demo-paused={isDemoActive ? 'false' : 'true'}
      className="wow-fade-rise bg-white dark:bg-slate-900 rounded-[24px] border border-[#D1FAE5] dark:border-emerald-900/50 shadow-[0_14px_34px_-20px_rgba(6,78,59,0.14)] dark:shadow-[0_14px_36px_-20px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col"
    >
      {/* 1. Feature Name Header (Logical Stack Order: Name -> Phone -> Description -> Steps) */}
      <div className="px-[18px] pt-[18px] pb-3.5 text-center sm:text-left border-b border-[#D1FAE5]/70 dark:border-slate-800/80">
        <div className="flex items-baseline justify-center sm:justify-start gap-2">
          <span className="text-xs font-extrabold text-[#047857] dark:text-emerald-400 tabular-nums shrink-0">
            {isBn ? feature.indexBn : feature.indexEn}.
          </span>
          <h3 className="text-base sm:text-[17px] font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug">
            {isBn ? feature.titleBn : feature.titleEn}
          </h3>
        </div>
      </div>

      {/* 2. Medium Real-Phone Live Demo Stage */}
      <div className="bg-emerald-50/60 dark:bg-slate-800/50 border-b border-[#D1FAE5]/70 dark:border-slate-800/90 py-5 px-4 flex flex-col items-center">
        <div
          role="button"
          tabIndex={0}
          data-testid={`feature-phone-${feature.id}`}
          aria-pressed={isTapPaused}
          aria-label={
            isBn
              ? `${feature.titleBn} লাইভ ডেমো — বিরতি বা চালু করতে ট্যাপ করুন`
              : `${feature.titleEn} live demo — tap to pause or resume`
          }
          onPointerEnter={handlePhonePointerEnter}
          onPointerLeave={handlePhonePointerLeave}
          onClick={handlePhoneClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handlePhoneClick();
            }
          }}
          className={`relative rounded-[2.2rem] bg-slate-900 dark:bg-slate-950 p-[8px] ring-1 ring-slate-900/15 dark:ring-white/20 shadow-[0_20px_38px_-16px_rgba(15,23,42,0.48),0_6px_16px_-8px_rgba(4,120,87,0.22)] w-[278px] sm:w-[288px] md:w-[248px] lg:w-[240px] xl:w-[254px] cursor-pointer select-none transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
            !isDemoActive ? 'demo-paused' : ''
          }`}
        >
          {/* Consistent Hardware Side Keys */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[2px] top-20 w-[2px] h-7 rounded-l bg-slate-700/90"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[2px] top-30 w-[2px] h-10 rounded-l bg-slate-700/90"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[2px] top-24 w-[2px] h-12 rounded-r bg-slate-700/90"
          />

          {/* Top Speaker / Camera Pill */}
          <div
            aria-hidden="true"
            className="absolute top-[12px] left-1/2 -translate-x-1/2 z-20 w-16 h-3.5 rounded-full bg-slate-900 dark:bg-slate-950 flex items-center justify-center gap-1"
          >
            <span className="w-7 h-1 rounded-full bg-slate-700/80" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-700/90" />
          </div>

          {/* Inner Phone Viewport */}
          <div className="relative isolate w-full rounded-[1.72rem] overflow-hidden bg-[#f8fafc] dark:bg-slate-950 h-[402px] sm:h-[412px] md:h-[396px] lg:h-[396px] xl:h-[408px]">
            {/* Faint glass sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 bg-[linear-gradient(125deg,rgba(255,255,255,0.1)_0%,transparent_38%,transparent_75%,rgba(255,255,255,0.03)_100%)]"
            />

            <div className="absolute inset-0 pt-4 bg-[#f8fafc] dark:bg-slate-950">
              <DemoFeatureScreen
                featureId={feature.demoFeatureId}
                isBn={isBn}
                step={activeStep}
              />
            </div>
          </div>
        </div>

        {/* Quiet Step Progress Bar under Phone */}
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((s) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                s === activeStep
                  ? 'w-6 bg-[#047857] dark:bg-emerald-400'
                  : 'w-2 bg-slate-300/90 dark:bg-slate-700'
              }`}
            />
          ))}
          {isPausedByUser && (
            <span className="ml-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {isBn ? 'বিরতি' : 'Paused'}
            </span>
          )}
        </div>
      </div>

      {/* 3. Description + 4. Synced "How to Use" Steps */}
      <div className="p-[18px] sm:p-5 flex-1 flex flex-col gap-[14px]">
        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed text-center sm:text-left">
          {isBn ? feature.descBn : feature.descEn}
        </p>

        <div className="mt-auto pt-3.5 border-t border-[#D1FAE5]/70 dark:border-slate-800">
          <p className="text-xs font-bold text-[#047857] dark:text-emerald-400 mb-2">
            {isBn ? 'কীভাবে ব্যবহার করবেন' : 'How to use'}
          </p>
          <ol className="space-y-1.5 text-xs leading-snug">
            {steps.map((stepText, i) => {
              const isStepActive = i === activeStep;
              return (
                <li
                  key={i}
                  data-testid={`feature-step-${feature.id}-${i}`}
                  data-step-active={isStepActive ? 'true' : 'false'}
                  aria-current={isStepActive ? 'step' : undefined}
                >
                  <button
                    type="button"
                    onClick={() => setActiveStep(i)}
                    className={`w-full min-h-[48px] text-left flex items-center gap-2.5 rounded-2xl px-3 py-2 transition-all duration-200 active:scale-[0.98] cursor-pointer ${
                      isStepActive
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/55 ring-1 ring-[#059669]/30 dark:ring-emerald-400/30 text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-50/40 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-[11px] font-extrabold flex items-center justify-center tabular-nums shrink-0 transition-colors duration-200 ${
                        isStepActive
                          ? 'bg-[#059669] dark:bg-emerald-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {isBn ? BN_STEP_NUMS[i] : i + 1}
                    </span>
                    <span className="flex-1 leading-snug">{stepText}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </article>
  );
};

export default FeatureDemoCard;
