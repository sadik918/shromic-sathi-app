import React from 'react';
import { CheckCircle2, Quote } from 'lucide-react';
import type { Language } from '../types';

export interface LoginTestimonialsSectionProps {
  lang: Language;
}

interface WorkerTestimonial {
  id: string;
  nameBn: string;
  nameEn: string;
  roleZoneBn: string;
  roleZoneEn: string;
  quoteBn: string;
  quoteEn: string;
  outcomeBn: string;
  outcomeEn: string;
  initialBn: string;
  initialEn: string;
}

const WORKER_TESTIMONIALS: readonly WorkerTestimonial[] = [
  {
    id: 'rubina-gazipur',
    nameBn: 'রুবিনা খাতুন',
    nameEn: 'Rubina Khatun',
    roleZoneBn: 'সুইং অপারেটর · গাজীপুর',
    roleZoneEn: 'Sewing Operator · Gazipur',
    quoteBn:
      'আগে খাতায় ওভারটাইম লিখে রাখতাম, মাস শেষে মিলতো না। এখন প্রতিদিন ২ ট্যাপে ওটি সেভ করি—বেতনের দিন এক টাকাও কম হলে সাথে সাথে দেখিয়ে দিতে পারি।',
    quoteEn:
      'Before, my paper OT notes never matched on payday. Now I save overtime in two taps and spot even a single taka shortfall right away.',
    outcomeBn: 'মাসিক ওটি হিসাব সম্পূর্ণ নির্ভুল',
    outcomeEn: 'Zero monthly OT mismatch',
    initialBn: 'রু',
    initialEn: 'R',
  },
  {
    id: 'shafiqul-ashulia',
    nameBn: 'মো: শফিকুল ইসলাম',
    nameEn: 'Md. Shafiqul Islam',
    roleZoneBn: 'কোয়ালিটি ইন্সপেক্টর · আশুলিয়া',
    roleZoneEn: 'Quality Inspector · Ashulia',
    quoteBn:
      'ফ্লোরের ভেতরে নেটওয়ার্ক থাকে না, তবুও অফলাইনে হাজিরা ও খরচ লিখে রাখি। বাসায় ফিরলে ইন্টারনেট পেলেই সব অটোমেটিক সেভ হয়ে যায়।',
    quoteEn:
      'There is no mobile signal inside my factory floor, yet I track attendance and expenses offline and everything syncs once I get home.',
    outcomeBn: 'ইন্টারনেট ছাড়াই প্রতিদিনের হিসাব',
    outcomeEn: 'Daily logging without signal',
    initialBn: 'শ',
    initialEn: 'S',
  },
  {
    id: 'nazma-narayanganj',
    nameBn: 'নাজমা আক্তার',
    nameEn: 'Nazma Akter',
    roleZoneBn: 'ফিনিশিং হেল্পার · নারায়ণগঞ্জ',
    roleZoneEn: 'Finishing Helper · Narayanganj',
    quoteBn:
      'শুক্রবারে ডিউটি করলে দ্বিগুণ ওটি আর হাজিরা বোনাসের হিসাব আগে বুঝতাম না। বাংলায় সহজ হিসাব দেখে এখন নিজের পাওনা নিজেই মিলিয়ে নিই।',
    quoteEn:
      'I used to guess Friday double-rate overtime and bonus rules. Now I verify my exact earned pay in Bangla before salary day.',
    outcomeBn: 'সহজে পে-স্লিপ ও বোনাস যাচাই',
    outcomeEn: 'Clear payslip & bonus check',
    initialBn: 'না',
    initialEn: 'N',
  },
] as const;

export const LoginTestimonialsSection: React.FC<LoginTestimonialsSectionProps> = ({ lang }) => {
  const isBn = lang === 'bn';

  return (
    <section
      data-testid="login-testimonials-section"
      aria-labelledby="login-testimonials-heading"
      className="w-full bg-[#FFFBF2] dark:bg-slate-950 border-t border-[#D1FAE5] dark:border-emerald-900/40 py-10 sm:py-14 px-4"
    >
      <div className="max-w-[1120px] mx-auto">
        <div className="max-w-xl mx-auto text-center mb-7 sm:mb-9">
          <h2
            id="login-testimonials-heading"
            data-testid="login-testimonials-heading"
            className="text-xl sm:text-2xl lg:text-[28px] font-extrabold text-slate-900 dark:text-white tracking-tight text-balance leading-snug"
          >
            {isBn ? 'গার্মেন্টস কর্মীদের অভিজ্ঞতা' : 'Trusted by garment workers'}
          </h2>
          <p className="mt-1.5 text-[13px] sm:text-sm text-slate-600 dark:text-slate-400">
            {isBn
              ? 'প্রতিদিনের হাজিরা ও বেতনের হিসাব নিয়ে কর্মীদের বাস্তব কথা'
              : 'Real stories from factory floors across Bangladesh'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-[14px] sm:gap-5">
          {WORKER_TESTIMONIALS.map((item, idx) => (
            <article
              key={item.id}
              data-testid={`testimonial-card-${item.id}`}
              style={{ animationDelay: `${idx * 90}ms` }}
              className="wow-fade-rise bg-white dark:bg-slate-900 rounded-[24px] p-[18px] sm:p-6 border border-[#D1FAE5] dark:border-emerald-900/50 shadow-[0_12px_32px_-20px_rgba(6,78,59,0.14)] dark:shadow-[0_14px_34px_-20px_rgba(0,0,0,0.55)] flex flex-col justify-between gap-[14px]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/80 border border-[#D1FAE5] dark:border-emerald-800/70 text-[#047857] dark:text-emerald-300 font-extrabold text-sm flex items-center justify-center shrink-0"
                    >
                      {isBn ? item.initialBn : item.initialEn}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {isBn ? item.nameBn : item.nameEn}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                        {isBn ? item.roleZoneBn : item.roleZoneEn}
                      </p>
                    </div>
                  </div>
                  <Quote
                    aria-hidden="true"
                    className="w-4 h-4 text-[#059669]/40 dark:text-emerald-400/40 shrink-0"
                  />
                </div>

                <p className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                  “{isBn ? item.quoteBn : item.quoteEn}”
                </p>
              </div>

              <div className="pt-3 border-t border-[#D1FAE5]/80 dark:border-emerald-900/40 flex items-center gap-2 text-xs font-bold text-[#047857] dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{isBn ? item.outcomeBn : item.outcomeEn}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default LoginTestimonialsSection;
