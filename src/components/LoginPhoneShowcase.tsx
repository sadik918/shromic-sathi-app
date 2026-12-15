import React, { useEffect, useRef, useState } from 'react';
import type { Language } from '../types';
import { DemoFeatureScreen, type DemoFeatureId } from './LoginDemoScreens';

export interface LoginPhoneShowcaseProps {
  lang: Language;
}

interface HeroSlideSpec {
  id: DemoFeatureId;
  labelBn: string;
  labelEn: string;
  settledStep: number;
}

/**
 * Strictly 3 main slides for the hero phone slideshow (no step-by-step live demo here —
 * the step-driven live demos belong exclusively inside the feature cards below).
 */
const HERO_SLIDES: readonly HeroSlideSpec[] = [
  {
    id: 'home',
    labelBn: 'হোম ড্যাশবোর্ড',
    labelEn: 'Home Dashboard',
    settledStep: 0,
  },
  {
    id: 'salary',
    labelBn: 'বেতনের হিসাব',
    labelEn: 'Salary Breakdown',
    settledStep: 1,
  },
  {
    id: 'attendance',
    labelBn: 'হাজিরা ও বোনাস',
    labelEn: 'Attendance & Bonus',
    settledStep: 2,
  },
] as const;

const SLIDE_INTERVAL_MS = 3600;
const TOUCH_RESUME_DELAY_MS = 1200;

export const LoginPhoneShowcase: React.FC<LoginPhoneShowcaseProps> = ({ lang }) => {
  const isBn = lang === 'bn';
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMouseHovered, setIsMouseHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const touchResumeTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => setIsPageHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    return () => {
      if (touchResumeTimerRef.current !== null) {
        window.clearTimeout(touchResumeTimerRef.current);
      }
    };
  }, []);

  const isPlaybackPaused = isMouseHovered || isTouching || isPageHidden || prefersReducedMotion;

  useEffect(() => {
    if (typeof window === 'undefined' || isPlaybackPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaybackPaused]);

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') setIsMouseHovered(true);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') setIsMouseHovered(false);
  };

  const handleTouchStart = () => {
    if (touchResumeTimerRef.current !== null) {
      window.clearTimeout(touchResumeTimerRef.current);
      touchResumeTimerRef.current = null;
    }
    setIsTouching(true);
  };

  const handleTouchEnd = () => {
    if (touchResumeTimerRef.current !== null) {
      window.clearTimeout(touchResumeTimerRef.current);
    }
    touchResumeTimerRef.current = window.setTimeout(() => {
      setIsTouching(false);
      touchResumeTimerRef.current = null;
    }, TOUCH_RESUME_DELAY_MS);
  };

  const activeSlide = HERO_SLIDES[activeIndex];

  return (
    <div
      data-testid="login-phone-showcase"
      data-slide-count={String(HERO_SLIDES.length)}
      data-active-slide={activeSlide.id}
      className="flex flex-col items-center w-full"
    >
      {/* 3D Perspective Stage — Medium real-phone size across mobile (308px), tablet (320px), desktop (344-356px) */}
      <div
        className="relative flex flex-col items-center [perspective:1200px] py-1"
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* Realistic Tilted Phone Mockup */}
        <div
          data-testid="login-phone-frame"
          className="relative rounded-[2.5rem] lg:rounded-[2.7rem] bg-slate-900 dark:bg-slate-950 p-[9px] lg:p-[10px] ring-1 ring-white/25 shadow-[14px_26px_48px_-14px_rgba(2,28,22,0.74),0_10px_22px_-8px_rgba(2,44,34,0.45)] lg:shadow-[24px_34px_62px_-16px_rgba(2,24,18,0.78),0_14px_28px_-10px_rgba(2,44,34,0.5)] w-[308px] sm:w-[316px] md:w-[320px] lg:w-[344px] xl:w-[356px] [transform:rotateY(-2deg)_rotateX(1deg)] md:[transform:rotateY(-5deg)_rotateX(1.5deg)] lg:[transform:rotateY(-9deg)_rotateX(2.5deg)] lg:hover:[transform:rotateY(-4.5deg)_rotateX(1.2deg)] transition-transform duration-500 ease-out motion-reduce:[transform:none] motion-reduce:transition-none"
        >
          {/* Subtle hardware side keys */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[2.5px] top-24 w-[2.5px] h-9 rounded-l bg-slate-700/90"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -left-[2.5px] top-36 w-[2.5px] h-12 rounded-l bg-slate-700/90"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute -right-[2.5px] top-28 w-[2.5px] h-14 rounded-r bg-slate-700/90"
          />

          {/* Top Notch / Speaker Pill */}
          <div
            aria-hidden="true"
            className="absolute top-[14px] lg:top-[15px] left-1/2 -translate-x-1/2 z-20 w-20 h-4 rounded-full bg-slate-900 dark:bg-slate-950 flex items-center justify-center gap-1.5"
          >
            <span className="w-9 h-1 rounded-full bg-slate-700/80" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-700/90" />
          </div>

          {/* Inner Phone Screen — tall, realistic phone aspect ratio */}
          <div className="relative isolate w-full rounded-[1.95rem] lg:rounded-[2.1rem] overflow-hidden bg-[#f8fafc] dark:bg-slate-950 h-[466px] sm:h-[478px] md:h-[488px] lg:h-[502px] xl:h-[516px] demo-static-slide demo-paused">
            {/* Faint glass reflection overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 bg-[linear-gradient(125deg,rgba(255,255,255,0.11)_0%,transparent_36%,transparent_72%,rgba(255,255,255,0.03)_100%)]"
            />

            {/* Strictly 3 Main Slides Crossfading Smoothly */}
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === activeIndex;
              return (
                <div
                  key={slide.id}
                  data-testid={`phone-slide-${slide.id}`}
                  aria-hidden={!isActive}
                  className={`absolute inset-0 pt-5 bg-[#f8fafc] dark:bg-slate-950 transition-opacity duration-500 ease-out motion-reduce:transition-none ${
                    isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                >
                  <DemoFeatureScreen
                    featureId={slide.id}
                    isBn={isBn}
                    step={slide.settledStep}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Soft Ambient Glow & Surface Reflection Underneath Phone */}
        <div
          aria-hidden="true"
          className="pointer-events-none -mt-1.5 h-6 lg:h-7 w-[256px] sm:w-[270px] md:w-[276px] lg:w-[298px] xl:w-[310px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(167,243,208,0.34)_0%,rgba(16,185,129,0.12)_48%,transparent_74%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(52,211,153,0.22)_0%,rgba(16,185,129,0.07)_50%,transparent_75%)]"
        />
      </div>

      {/* Simple Slide Caption + Strictly 3 Clickable Indicator Dots */}
      <div className="mt-1.5 flex flex-col items-center gap-1.5 text-center">
        <p
          data-testid="phone-slide-caption"
          className="text-xs sm:text-[13px] font-bold text-emerald-50 tracking-wide"
        >
          {isBn ? activeSlide.labelBn : activeSlide.labelEn}
        </p>

        <div
          role="tablist"
          aria-label={isBn ? 'অ্যাপের মূল স্ক্রিন স্লাইডশো' : 'Main app screens slideshow'}
          className="flex items-center justify-center gap-1"
        >
          {HERO_SLIDES.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={isBn ? slide.labelBn : slide.labelEn}
                data-testid={`phone-slide-dot-${slide.id}`}
                onClick={() => setActiveIndex(idx)}
                className="p-2 flex items-center justify-center cursor-pointer focus-visible:outline-white rounded-full"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    isActive
                      ? 'w-7 bg-white shadow-xs'
                      : 'w-2 bg-white/40 hover:bg-white/75'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LoginPhoneShowcase;
