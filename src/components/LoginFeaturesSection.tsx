import React, { Suspense, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { Language } from '../types';
import { FeatureDemoCard, type FeatureCardSpec } from './FeatureDemoCard';

const LoginExtraFeatureCards = React.lazy(() => import('./LoginExtraFeatureCards'));

export interface LoginFeaturesSectionProps {
  lang: Language;
}

const CORE_FEATURES: FeatureCardSpec[] = [
  {
    id: 'home-dashboard',
    demoFeatureId: 'home',
    indexBn: '০১',
    indexEn: '01',
    titleBn: 'হোম ড্যাশবোর্ড',
    titleEn: 'Home Dashboard',
    descBn:
      'এক নজরে চলতি মাসের অর্জিত বেতন, মোট ওভারটাইম, উপস্থিতি ও হাজিরা বোনাসের লাইভ সারাংশ দেখুন।',
    descEn:
      'See your earned salary, total overtime hours, attendance days, and bonus status in one clear overview.',
    stepsBn: [
      'লগইন করে হোম স্ক্রিনে আপনার মাসিক কার্ড দেখুন।',
      'ভয়েস এন্ট্রি বা “+ ওটি যোগ” দিয়ে আজকের কাজ লিখুন।',
      'তাৎক্ষণিক আপডেট হওয়া মোট আয় ও খরচ মিলিয়ে নিন।',
    ],
    stepsEn: [
      'Sign in to view your live monthly summary card.',
      'Tap Voice Entry or Add OT to log today’s work.',
      'Check updated earnings and expenses immediately.',
    ],
  },
  {
    id: 'salary-calculation',
    demoFeatureId: 'salary',
    indexBn: '০২',
    indexEn: '02',
    titleBn: 'বেতনের হিসাব',
    titleEn: 'Salary Calculation',
    descBn:
      'মূল বেতন, বাড়ি ভাড়া, ভাতা, ওভারটাইম, বোনাস ও কর্তন মিলিয়ে পে-স্লিপের সাথে নিখুঁত হিসাব যাচাই করুন।',
    descEn:
      'Verify basic pay, allowances, overtime, attendance bonus, and deductions against your factory payslip.',
    stepsBn: [
      'প্রোফাইলে আপনার গ্রস ও মূল বেতন একবার সেট করুন।',
      'বেতন ট্যাবে মাসিক স্বয়ংক্রিয় হিসাব ও ওটি রেট দেখুন।',
      'প্রাপ্ত বেতন ও পে-স্লিপের সাথে প্রতিটি খাত যাচাই করুন।',
    ],
    stepsEn: [
      'Enter your gross and basic salary once in Profile.',
      'Open Salary to see automatic monthly breakdowns.',
      'Compare every line item with your factory payslip.',
    ],
  },
  {
    id: 'attendance-bonus',
    demoFeatureId: 'attendance',
    indexBn: '০৩',
    indexEn: '03',
    titleBn: 'হাজিরা ও হাজিরা বোনাস',
    titleEn: 'Attendance & Attendance Bonus',
    descBn:
      'মাসিক ক্যালেন্ডারে প্রতিদিনের উপস্থিতি, ছুটি ও অনুপস্থিতি লিখে হাজিরা বোনাস বহাল আছে কি না ট্র্যাক করুন।',
    descEn:
      'Mark daily presence, holidays, and leave on a monthly calendar while tracking attendance bonus rules.',
    stepsBn: [
      'হাজিরা ট্যাবে আজকের তারিখে ক্লিক করে উপস্থিতি দিন।',
      'ছুটি বা অনুপস্থিত হলে সঠিক কারণ নির্বাচন করুন।',
      'মাসিক হাজিরা বোনাস বহাল আছে কি না স্বয়ংক্রিয় দেখুন।',
    ],
    stepsEn: [
      'Tap any date in Attendance to mark Present or Leave.',
      'Log check-in or absence notes when needed.',
      'Track your monthly attendance bonus eligibility automatically.',
    ],
  },
];

export const LoginFeaturesSection: React.FC<LoginFeaturesSectionProps> = ({ lang }) => {
  const isBn = lang === 'bn';
  const [showAllFeatures, setShowAllFeatures] = useState(false);

  return (
    <section
      id="login-features"
      data-testid="login-features-section"
      aria-labelledby="login-features-heading"
      className="w-full bg-[#FFFBF2] dark:bg-slate-950 border-t border-[#D1FAE5] dark:border-emerald-900/40 py-10 sm:py-14 lg:py-16 px-4"
    >
      <div className="max-w-[1120px] mx-auto">
        {/* Section Heading */}
        <div className="max-w-2xl mx-auto text-center mb-8 sm:mb-10 px-1">
          <h2
            id="login-features-heading"
            data-testid="login-features-heading"
            className="text-2xl sm:text-3xl lg:text-[32px] font-extrabold text-slate-900 dark:text-white tracking-tight text-balance leading-tight"
          >
            {isBn ? 'শ্রমিক সাথীর সব ফিচার' : 'Everything Shromik Sathi does'}
          </h2>
          <p className="mt-2 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {isBn
              ? 'বেতন, ওভারটাইম, হাজিরা থেকে শুরু করে দৈনন্দিন খরচ ও শ্রম আইন—একই অ্যাপে সহজ বাংলায়।'
              : 'From salary, overtime, and attendance to daily expenses and labour-law guidance—all in one place.'}
          </p>
        </div>

        {/* Default 3 Feature Cards with Synced Live Phone Demos */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[14px] sm:gap-5">
          {CORE_FEATURES.map((feature) => (
            <FeatureDemoCard key={feature.id} feature={feature} lang={lang} />
          ))}
        </div>

        {/* Lazily Rendered Remaining 18 Cards (mounted only when expanded) */}
        {showAllFeatures && (
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="mt-[14px] sm:mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[14px] sm:gap-5"
              >
                {[0, 1, 2].map((n) => (
                  <div
                    key={n}
                    className="h-[640px] rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/40 animate-pulse"
                  />
                ))}
              </div>
            }
          >
            <LoginExtraFeatureCards lang={lang} />
          </Suspense>
        )}

        {/* Expand / Collapse Button */}
        <div className="mt-8 sm:mt-10 flex justify-center">
          <button
            type="button"
            data-testid="toggle-all-features-btn"
            aria-expanded={showAllFeatures}
            onClick={() => setShowAllFeatures((prev) => !prev)}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-white hover:bg-emerald-50/70 dark:bg-slate-900 dark:hover:bg-slate-800 border border-[#D1FAE5] hover:border-[#059669] dark:border-emerald-900/60 dark:hover:border-emerald-500/60 text-slate-800 dark:text-slate-100 font-bold text-sm inline-flex items-center gap-2 shadow-xs active:scale-[0.98] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>
              {showAllFeatures
                ? isBn
                  ? 'কম দেখুন'
                  : 'Show less'
                : isBn
                ? 'সব ফিচার দেখুন'
                : 'See all features'}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#059669] dark:text-emerald-400 transition-transform duration-300 ${
                showAllFeatures ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>
    </section>
  );
};

export default LoginFeaturesSection;
