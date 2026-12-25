import type { Language, WorkerProfile } from '../types';
import {
  formatBDT,
  formatNumber,
  roundCurrency,
  toBengaliDigits,
  toEnglishDigits,
} from './calculations';

export const LABOUR_LAW_DISCLAIMER_BN = 'এটা সাধারণ তথ্য, আইনি পরামর্শ নয়।';
export const LABOUR_LAW_DISCLAIMER_EN = 'This is general information, not legal advice.';

export interface LabourLawAnswerResult {
  computedHeadlineBn?: string;
  computedHeadlineEn?: string;
  computedTotalBDT?: number;
  hourlyRateBDT?: number;
  usedQuestionNumbers: boolean;
  isKnownAnswer?: boolean;
  disclaimerBn?: string;
  disclaimerEn?: string;
  answerBn: string;
  answerEn: string;
}

function parseNumericToken(raw: string): number {
  const cleaned = toEnglishDigits(raw).replace(/[,৳\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function extractMatchNumber(text: string, patterns: RegExp[]): number | null {
  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const val = parseNumericToken(m[1]);
      if (val > 0) return val;
    }
  }
  return null;
}

function resolveSavedProfileSalary(profile: Partial<WorkerProfile>): {
  basicSalary: number;
  grossSalary: number;
  hasSavedSalary: boolean;
} {
  const rawBasic = Math.max(0, Number(profile.basicSalary) || 0);
  const rawGross = Math.max(0, Number(profile.grossSalary) || 0);
  const allowances =
    Math.max(0, Number(profile.houseRentAllowance) || 0) +
    Math.max(0, Number(profile.medicalAllowance) || 0) +
    Math.max(0, Number(profile.transportAllowance) || 0) +
    Math.max(0, Number(profile.foodAllowance) || 0);

  if (rawBasic > 0) {
    return {
      basicSalary: rawBasic,
      grossSalary: rawGross > 0 ? rawGross : roundCurrency(rawBasic + allowances),
      hasSavedSalary: true,
    };
  }
  if (rawGross > 0) {
    const derivedBasic =
      rawGross > 2450 ? Math.round((rawGross - 2450) / 1.5) : Math.round(rawGross * 0.55);
    return {
      basicSalary: derivedBasic,
      grossSalary: rawGross,
      hasSavedSalary: true,
    };
  }
  return {
    basicSalary: 0,
    grossSalary: 0,
    hasSavedSalary: false,
  };
}

/**
 * Parses numeric inputs directly from a worker's Bengali or English Labour Act question
 * (e.g., "Basic 6,700 হলে 40 ঘণ্টা OT কত?" or "basic 8000 + 10 hours")
 * and answers strictly from verified Bangladesh Labour Act 2006 / RMG wage content.
 * Unknown queries return an honest fallback admitting no verified answer was found.
 */
export function answerLabourLawQuestion(
  rawQuery: string,
  profile: Partial<WorkerProfile>,
  _lang: Language = 'bn'
): LabourLawAnswerResult {
  const q = rawQuery.trim();
  const normalized = toEnglishDigits(q).toLowerCase();
  const savedProfileSalary = resolveSavedProfileSalary(profile);
  const safeDivisor = Number(profile.otDivisor) > 0 ? Number(profile.otDivisor) : 208;
  const safeMultiplier = Number(profile.otMultiplier) > 0 ? Number(profile.otMultiplier) : 2;

  // 1. Extract explicit numbers from the question
  const askedBasic = extractMatchNumber(normalized, [
    /(?:basic|বেসিক|মূল\s*বেতন|মুল\s*বেতন)[^\d]{0,16}(\d[\d,]*(?:\.\d+)?)/i,
    /(\d[\d,]*(?:\.\d+)?)\s*(?:টাকা|taka|bdt)?\s*(?:basic|বেসিক|মূল\s*বেতন|মুল\s*বেতন)/i,
  ]);
  const askedGross = extractMatchNumber(normalized, [
    /(?:gross|গ্রস|মোট\s*বেতন)[^\d]{0,16}(\d[\d,]*(?:\.\d+)?)/i,
    /(\d[\d,]*(?:\.\d+)?)\s*(?:টাকা|taka|bdt)?\s*(?:gross|গ্রস|মোট\s*বেতন)/i,
  ]);
  const askedHours = extractMatchNumber(normalized, [
    /(\d+(?:\.\d+)?)\s*(?:ঘণ্টা|ঘন্টা|hours?|hrs?|h\b)/i,
    /(?:ot|ওটি|ওভারটাইম|overtime)[^\d]{0,12}(\d+(?:\.\d+)?)\s*(?:ঘণ্টা|ঘন্টা|hours?|hrs?)?/i,
  ]);
  const askedYears = extractMatchNumber(normalized, [
    /(\d+(?:\.\d+)?)\s*(?:বছর|years?|yrs?)/i,
  ]);
  const askedDays = extractMatchNumber(normalized, [
    /(\d+(?:\.\d+)?)\s*(?:দিন|কার্যদিবস|days?)/i,
  ]);
  const askedPct = extractMatchNumber(normalized, [
    /(\d+(?:\.\d+)?)\s*(?:%|শতাংশ|পার্সেন্ট|percent)/i,
  ]);

  const effectiveBasic =
    askedBasic ??
    (askedGross && askedGross > 2450
      ? Math.round((askedGross - 2450) / 1.5)
      : savedProfileSalary.basicSalary);
  const effectiveGross = askedGross ?? savedProfileSalary.grossSalary;
  const usedQuestionNumbers = Boolean(
    askedBasic || askedGross || askedHours || askedYears || askedDays || askedPct
  );

  // A. Overtime Question (Sec 108)
  const isOvertimeIntent =
    /overtime|\bot\b|ওভারটাইম|ওটি|ঘণ্টা|ঘন্টা|208/.test(normalized) ||
    (Boolean(askedHours) && Boolean(askedBasic || savedProfileSalary.hasSavedSalary));

  if (isOvertimeIntent) {
    if (effectiveBasic <= 0) {
      return {
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn:
          `📌 ওভারটাইম হিসাবের জন্য মূল বেতন (Basic) প্রয়োজন।\n\n• প্রশ্নে মূল বেতন লিখুন যেমন: "basic 8000 + 10 hours"\n• অথবা প্রোফাইলে আপনার মূল বেতন সংরক্ষণ করুন।\n• আইনি সূত্র (ধারা ১০৮): প্রতি ঘণ্টার ওটি হার = (মূল বেতন ÷ ২০৮) × ২।`,
        answerEn:
          `📌 Basic salary is needed to calculate overtime.\n\n• Include basic in your question (e.g., "basic 8000 + 10 hours")\n• Or save your Basic Salary in Worker Profile.\n• Statutory formula (Sec 108): Hourly OT = (Basic ÷ 208) × 2.`,
      };
    }

    const isHolidayDouble = /শুক্রবার|ছুটির দিন|holiday|friday|সাপ্তাহিক ছুটি/.test(normalized);
    const hourlyRateRaw = (effectiveBasic / safeDivisor) * safeMultiplier;
    const hourlyRateRounded = roundCurrency(hourlyRateRaw);
    const effectiveRateRaw = isHolidayDouble ? hourlyRateRaw * 2 : hourlyRateRaw;
    const effectiveRateRounded = roundCurrency(effectiveRateRaw);
    const hours = askedHours ?? 0;

    if (hours > 0) {
      const exactTotal = roundCurrency(effectiveRateRaw * hours);
      const roundedDisplay = Math.round(exactTotal);
      const headlineBn = `প্রতি ঘণ্টা ${formatBDT(effectiveRateRounded, 'bn', true)} · মোট ওভারটাইম পাওনা: ${formatBDT(exactTotal, 'bn', true)} (প্রায় ${formatBDT(roundedDisplay, 'bn')})`;
      const headlineEn = `Hourly Rate ${formatBDT(effectiveRateRounded, 'en', true)} · Total Overtime Pay: ${formatBDT(exactTotal, 'en', true)} (approx. ${formatBDT(roundedDisplay, 'en')})`;

      const holidayNoteBn = isHolidayDouble
        ? `\n• সাপ্তাহিক/সরকারি ছুটির দিনে কাজ করলে সাধারণত দ্বিগুণ হার (৳${toBengaliDigits(effectiveRateRounded.toFixed(2))}/ঘণ্টা) বা বিকল্প ছুটি প্রযোজ্য।`
        : '';
      const holidayNoteEn = isHolidayDouble
        ? `\n• Weekly/public holiday work generally carries 2x holiday rate (৳${effectiveRateRounded.toFixed(2)}/hr) or compensatory leave.`
        : '';

      const answerBn = [
        `📌 ${headlineBn}`,
        ``,
        `হিসাবের ধাপ (বাংলাদেশ শ্রম আইন ২০০৬, ধারা ১০৮):`,
        `• ব্যবহৃত মূল বেতন (Basic): ${formatBDT(effectiveBasic, 'bn')}${askedBasic ? ' (আপনার প্রশ্ন থেকে নেওয়া)' : ' (আপনার প্রোফাইল থেকে নেওয়া)'}`,
        `• প্রতি ঘণ্টার ওটি হার: (${formatNumber(effectiveBasic, 'bn')} ÷ ${toBengaliDigits(safeDivisor)}) × ${toBengaliDigits(safeMultiplier)} = ${formatBDT(hourlyRateRounded, 'bn', true)}${isHolidayDouble ? ` × ২ = ${formatBDT(effectiveRateRounded, 'bn', true)}` : ''}`,
        `• ${toBengaliDigits(hours)} ঘণ্টার মোট ওটি: ${formatBDT(exactTotal, 'bn', true)}`,
        holidayNoteBn,
        ``,
        `আইনি নিয়ম: শ্রম আইন ধারা ১০৮ অনুযায়ী দৈনিক ৮ ঘণ্টা বা সাপ্তাহিক ৪৮ ঘণ্টার অতিরিক্ত কাজের জন্য শ্রমিক সাধারণ মূল মজুরি হারের দ্বিগুণ হারে ওভারটাইম ভাতা প্রাপ্য।`,
      ]
        .filter((line) => line !== undefined)
        .join('\n')
        .replace(/\n{3,}/g, '\n\n');

      const answerEn = [
        `📌 ${headlineEn}`,
        ``,
        `Calculation (Bangladesh Labor Act 2006, Section 108):`,
        `• Basic Salary used: ${formatBDT(effectiveBasic, 'en')}${askedBasic ? ' (from your question)' : ' (from your profile)'}`,
        `• Hourly OT Rate: (${effectiveBasic} ÷ ${safeDivisor}) × ${safeMultiplier} = ${formatBDT(hourlyRateRounded, 'en', true)}${isHolidayDouble ? ` × 2 = ${formatBDT(effectiveRateRounded, 'en', true)}` : ''}`,
        `• Total for ${hours} hrs: ${formatBDT(exactTotal, 'en', true)}`,
        holidayNoteEn,
        ``,
        `Statutory Rule: Under Section 108, work beyond 8 hours/day or 48 hours/week is paid at twice the ordinary basic hourly rate.`,
      ]
        .join('\n')
        .replace(/\n{3,}/g, '\n\n');

      return {
        computedHeadlineBn: headlineBn,
        computedHeadlineEn: headlineEn,
        computedTotalBDT: exactTotal,
        hourlyRateBDT: effectiveRateRounded,
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn,
        answerEn,
      };
    }

    const headlineBn = `প্রতি ঘণ্টার ওভারটাইম হার: ${formatBDT(hourlyRateRounded, 'bn', true)}`;
    const headlineEn = `Hourly Overtime Rate: ${formatBDT(hourlyRateRounded, 'en', true)}`;
    return {
      computedHeadlineBn: headlineBn,
      computedHeadlineEn: headlineEn,
      computedTotalBDT: hourlyRateRounded,
      hourlyRateBDT: hourlyRateRounded,
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 ${headlineBn}\n\n• ব্যবহৃত মূল বেতন (Basic): ${formatBDT(effectiveBasic, 'bn')}\n• সূত্র (ধারা ১০৮): (${formatNumber(effectiveBasic, 'bn')} ÷ ${toBengaliDigits(safeDivisor)}) × ${toBengaliDigits(safeMultiplier)} = ${formatBDT(hourlyRateRounded, 'bn', true)}/ঘণ্টা।\n• নির্দিষ্ট ঘণ্টার মোট জানতে লিখুন যেমন: "basic 8000 + 10 hours"`,
      answerEn: `📌 ${headlineEn}\n\n• Basic Salary used: ${formatBDT(effectiveBasic, 'en')}\n• Formula (Sec 108): (${effectiveBasic} ÷ ${safeDivisor}) × ${safeMultiplier} = ${formatBDT(hourlyRateRounded, 'en', true)}/hr.\n• To get a total, include hours (e.g., "basic 8000 + 10 hours").`,
    };
  }

  // B. Increment Question
  if (/increment|ইনক্রিমেন্ট|বেতন বাড়|বেতন বৃদ্ধি|raise/.test(normalized)) {
    const pct = askedPct ?? 5;
    if (effectiveBasic <= 0) {
      return {
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn: `📌 বাৎসরিক ইনক্রিমেন্টের নিয়ম:\n• গার্মেন্টস খাতে সাধারণত প্রতি বছর মূল বেতনের ওপর কমপক্ষে ${toBengaliDigits(pct)}% হারে ইনক্রিমেন্ট হিসাব হয়।\n• সঠিক টাকার হিসাব পেতে প্রশ্নে আপনার মূল বেতন উল্লেখ করুন (যেমন: "মূল বেতন ৬৭০০ তে ৫% ইনক্রিমেন্ট কত?")।`,
        answerEn: `📌 Annual Increment Rule:\n• In RMG, annual increment (typically ${pct}% minimum) is calculated on Basic Salary.\n• Include your Basic Salary (e.g., "basic 6700 increment 5%") for exact figures.`,
      };
    }

    const newBasic = roundCurrency(effectiveBasic * (1 + pct / 100));
    const raiseAmount = roundCurrency(newBasic - effectiveBasic);
    const newHouseRent = Math.round(newBasic * 0.5);
    const newGross = roundCurrency(newBasic + newHouseRent + 750 + 450 + 1250);
    const newOtRate = roundCurrency((newBasic / safeDivisor) * safeMultiplier);
    const headlineBn = `${toBengaliDigits(pct)}% ইনক্রিমেন্টে নতুন মূল বেতন ${formatBDT(newBasic, 'bn')} ও আনুমানিক গ্রস ${formatBDT(newGross, 'bn')}`;
    const headlineEn = `At ${pct}% increment: New Basic ${formatBDT(newBasic, 'en')}, Est. Gross ${formatBDT(newGross, 'en')}`;

    return {
      computedHeadlineBn: headlineBn,
      computedHeadlineEn: headlineEn,
      computedTotalBDT: newGross,
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 ${headlineBn}\n\n• বর্তমান মূল বেতন: ${formatBDT(effectiveBasic, 'bn')}\n• মূল বেতন বৃদ্ধি (${toBengaliDigits(pct)}%): +${formatBDT(raiseAmount, 'bn')}\n• নতুন বাড়ি ভাড়া (৫০%): ${formatBDT(newHouseRent, 'bn')}\n• নতুন ওটি হার: ${formatBDT(newOtRate, 'bn', true)}/ঘণ্টা\n\nনিয়ম: গার্মেন্টস খাতে প্রতি বছর ন্যূনতম ৫% বাৎসরিক ইনক্রিমেন্ট মূল বেতনের উপর হিসাব করা হয়।`,
      answerEn: `📌 ${headlineEn}\n\n• Current Basic: ${formatBDT(effectiveBasic, 'en')}\n• Basic Increase (${pct}%): +${formatBDT(raiseAmount, 'en')}\n• New House Rent (50%): ${formatBDT(newHouseRent, 'en')}\n• New Hourly OT Rate: ${formatBDT(newOtRate, 'en', true)}/hr\n\nRule: Annual RMG increment (typically 5% minimum) applies to Basic Salary.`,
    };
  }

  // C. Maternity Benefit Question (Sec 45-48) - check before generic 'ছুটি' leave matcher
  if (/মাতৃত্ব|maternity|সন্তান|ডেলিভারি/.test(normalized)) {
    if (effectiveGross <= 0) {
      return {
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn: `📌 মাতৃত্বকালীন ছুটি ও ভাতা (শ্রম আইন ২০০৬, ধারা ৪৫-৫০):\n• ন্যূনতম ৬ মাস চাকরি ও ২টির কম জীবিত সন্তান থাকলে প্রসবের আগে ৮ সপ্তাহ ও পরে ৮ সপ্তাহ মিলিয়ে মোট ১৬ সপ্তাহ (১১২ দিন) পূর্ণ বেতনে ছুটি প্রাপ্য।\n• টাকার পরিমাণ জানতে প্রশ্নে আপনার মোট বেতন লিখুন অথবা প্রোফাইলে বেতন সংরক্ষণ করুন।`,
        answerEn: `📌 Maternity Leave & Benefit (BLA 2006, Sec 45-50):\n• With 6+ months service and fewer than 2 living children, 16 weeks (112 days: 8 before + 8 after delivery) paid leave applies.\n• Include your Gross Salary to see the estimated Taka amount.`,
      };
    }

    const dailyGross = roundCurrency(effectiveGross / 30);
    const total112 = roundCurrency(dailyGross * 112);
    const headlineBn = `১৬ সপ্তাহ (১১২ দিন) মাতৃত্বকালীন আনুমানিক ভাতা: ${formatBDT(total112, 'bn')}`;
    const headlineEn = `16 weeks (112 days) est. maternity benefit: ${formatBDT(total112, 'en')}`;
    return {
      computedHeadlineBn: headlineBn,
      computedHeadlineEn: headlineEn,
      computedTotalBDT: total112,
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 ${headlineBn}\n\n• ব্যবহৃত মোট বেতন: ${formatBDT(effectiveGross, 'bn')}${askedGross ? ' (আপনার প্রশ্ন থেকে)' : ' (আপনার প্রোফাইল থেকে)'}\n• দৈনিক হার (মোট বেতন ÷ ৩০): ${formatBDT(dailyGross, 'bn', true)}\n• শ্রম আইন ধারা ৪৬: ন্যূনতম ৬ মাস চাকরি ও ২টির কম জীবিত সন্তান থাকলে প্রসবের আগে ৮ সপ্তাহ + পরে ৮ সপ্তাহ মোট ১৬ সপ্তাহ (১১২ দিন) পূর্ণ বেতনে ছুটি প্রাপ্য।`,
      answerEn: `📌 ${headlineEn}\n\n• Gross Salary used: ${formatBDT(effectiveGross, 'en')}${askedGross ? ' (from your question)' : ' (from your profile)'}\n• Daily Rate (Gross ÷ 30): ${formatBDT(dailyGross, 'en', true)}\n• BLA Sec 46: 16 weeks (8 before + 8 after delivery) paid leave (112 days) with 6+ months service and fewer than 2 surviving children.`,
    };
  }

  // D. Earned / Annual Leave Question (Sec 115-118)
  if (/ছুটি|leave|অর্জিত|earned|নৈমিত্তিক|casual|sick|অসুস্থ|উৎসব ছুটি/.test(normalized)) {
    if (askedDays && askedDays > 0 && effectiveGross > 0) {
      const dailyRate = roundCurrency(effectiveGross / 30);
      const earnedDays = roundCurrency(Math.floor((askedDays / 18) * 100) / 100);
      const encashValue = roundCurrency(earnedDays * dailyRate);
      const headlineBn = `${toBengaliDigits(askedDays)} কার্যদিবসে অর্জিত ছুটি ${toBengaliDigits(earnedDays)} দিন (আনুমানিক মূল্য ${formatBDT(encashValue, 'bn', true)})`;
      const headlineEn = `${askedDays} working days → ${earnedDays} earned leave days (est. ${formatBDT(encashValue, 'en', true)})`;
      return {
        computedHeadlineBn: headlineBn,
        computedHeadlineEn: headlineEn,
        computedTotalBDT: encashValue,
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn: `📌 ${headlineBn}\n\n• হিসাব (ধারা ১১৭): ${toBengaliDigits(askedDays)} ÷ ১৮ = ${toBengaliDigits(earnedDays)} দিন অর্জিত ছুটি।\n• দৈনিক হার (মোট বেতন ÷ ৩০): ${formatBDT(dailyRate, 'bn', true)}\n• অন্যান্য বাৎসরিক ছুটি: নৈমিত্তিক ১০ দিন (ধারা ১১৫), অসুস্থতা ১৪ দিন (ধারা ১১৬), উৎসব ছুটি কমপক্ষে ১১ দিন (ধারা ১১৮)।`,
        answerEn: `📌 ${headlineEn}\n\n• Formula (Sec 117): ${askedDays} ÷ 18 = ${earnedDays} earned leave days.\n• Daily Rate (Gross ÷ 30): ${formatBDT(dailyRate, 'en', true)}\n• Other statutory leave: 10 Casual days (Sec 115), 14 Sick days (Sec 116), 11+ Festival days (Sec 118).`,
      };
    }

    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 বাৎসরিক ছুটির আইনি নিয়ম (বাংলাদেশ শ্রম আইন ২০০৬):\n• নৈমিত্তিক ছুটি (ধারা ১১৫): বছরে ১০ দিন পূর্ণ বেতনে (বছর শেষে জমা থাকে না)।\n• অসুস্থতাজনিত ছুটি (ধারা ১১৬): বছরে ১৪ দিন পূর্ণ বেতনে (ডাক্তারি সনদ সাপেক্ষে)।\n• অর্জিত ছুটি (ধারা ১১৭): কারখানায় প্রতি ১৮ দিন কাজের জন্য ১ দিন (সর্বোচ্চ ৪০ দিন পর্যন্ত জমা ও নগদায়নযোগ্য)।\n• উৎসব ছুটি (ধারা ১১৮): বছরে কমপক্ষে ১১ দিন।`,
      answerEn: `📌 Annual Leave Entitlements (Bangladesh Labor Act 2006):\n• Casual Leave (Sec 115): 10 paid days/year (non-cumulative).\n• Sick Leave (Sec 116): 14 paid days/year (with medical certificate).\n• Earned Leave (Sec 117): 1 day per 18 working days (accumulates up to 40 days).\n• Festival Holidays (Sec 118): At least 11 paid days/year.`,
    };
  }

  // E. Service Benefit / Resignation / Gratuity / Termination / Retrenchment (Sec 20, 26, 27)
  if (/সার্ভিস|service|রিজাইন|resign|পদত্যাগ|গ্র্যাচুইটি|gratuity|ছাঁটাই|retrench|টার্মিনেশন|terminat/.test(normalized)) {
    const yrs = askedYears ?? 0;
    if (yrs > 0 && effectiveBasic > 0) {
      const dailyBasic = roundCurrency(effectiveBasic / 30);
      const daysPerYear = yrs >= 10 ? 30 : yrs >= 5 ? 14 : 0;
      const total = roundCurrency(yrs * daysPerYear * dailyBasic);
      const headlineBn =
        daysPerYear > 0
          ? `${toBengaliDigits(yrs)} বছর চাকরিতে সার্ভিস বেনিফিট: ${formatBDT(total, 'bn', true)}`
          : `${toBengaliDigits(yrs)} বছর চাকরিতে স্বেচ্ছায় পদত্যাগে সার্ভিস বেনিফিট প্রযোজ্য নয় (৫+ বছর প্রয়োজন)`;
      const headlineEn =
        daysPerYear > 0
          ? `Service Benefit for ${yrs} yrs: ${formatBDT(total, 'en', true)}`
          : `No resignation service benefit under 5 completed years (${yrs} yrs)`;
      return {
        computedHeadlineBn: headlineBn,
        computedHeadlineEn: headlineEn,
        computedTotalBDT: total,
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn: `📌 ${headlineBn}\n\n• মূল বেতন: ${formatBDT(effectiveBasic, 'bn')}${askedBasic ? ' (আপনার প্রশ্ন থেকে)' : ' (আপনার প্রোফাইল থেকে)'}\n• দৈনিক মূল বেতন: ${formatBDT(dailyBasic, 'bn', true)}\n• হার (ধারা ২৭(৪)): ৫–৯ বছরে প্রতি বছর ১৪ দিন, ১০+ বছরে প্রতি বছর ৩০ দিনের মূল বেতন।\n• ছাঁটাই (ধারা ২০) বা মালিক কর্তৃক অবসানে (ধারা ২৬) ১+ বছর চাকরিতে ৩০ দিনের মূল বেতন ও নোটিশ পে প্রযোজ্য হতে পারে।`,
        answerEn: `📌 ${headlineEn}\n\n• Basic Salary: ${formatBDT(effectiveBasic, 'en')}${askedBasic ? ' (from your question)' : ' (from your profile)'}\n• Daily Basic: ${formatBDT(dailyBasic, 'en', true)}\n• Resignation rate (Sec 27(4)): 14 days/yr for 5–9 yrs, 30 days/yr for 10+ yrs.\n• Retrenchment (Sec 20) / Termination (Sec 26) carries 30 days/yr basic plus notice pay after 1+ year.`,
      };
    }

    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 চাকরি অবসান, পদত্যাগ ও সার্ভিস বেনিফিট (বাংলাদেশ শ্রম আইন ২০০৬):\n• স্বেচ্ছায় পদত্যাগ (ধারা ২৭): ৬০ দিনের লিখিত নোটিশ (বা নোটিশ মেয়াদের মূল বেতন)। ৫–৯ বছর চাকরিতে প্রতি বছর ১৪ দিন, ১০+ বছরে প্রতি বছর ৩০ দিনের মূল বেতন।\n• ছাঁটাই (ধারা ২০): ১+ বছর চাকরিতে ১ মাসের নোটিশ ও প্রতি পূর্ণ বছরের জন্য ৩০ দিনের মূল বেতন।\n• মালিক কর্তৃক অবসান (ধারা ২৬): স্থায়ী শ্রমিককে ১২০ দিনের নোটিশ (বা নোটিশ পে) ও প্রতি বছরের জন্য ৩০ দিনের মূল বেতন।`,
      answerEn: `📌 Separation, Resignation & Service Benefits (BLA 2006):\n• Resignation (Sec 27): 60 days notice; 14 days basic/yr for 5–9 yrs, 30 days basic/yr for 10+ yrs.\n• Retrenchment (Sec 20): 1 month notice + 30 days basic per completed year (1+ yr service).\n• Employer Termination (Sec 26): 120 days notice/pay + 30 days basic per completed year.`,
    };
  }

  // F. Absence Deduction / Daily Wage Question (Sec 125 & Daily Rate)
  if (/অনুপস্থিত|absent|কাটা|কর্তন|দৈনিক|daily\s*wage|হাজিরা\s*কাট/.test(normalized)) {
    if (effectiveBasic <= 0 && effectiveGross <= 0) {
      return {
        usedQuestionNumbers,
        isKnownAnswer: true,
        disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
        disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
        answerBn: `📌 অনুপস্থিতি কর্তনের নিয়ম (ধারা ১২৫-১২৬):\n• বিনা অনুমতিতে অনুপস্থিত থাকলে সংশ্লিষ্ট দিনের মূল বেতন (Basic ÷ ৩০) হারে কর্তন করা যায় — মোট বেতন থেকে নয়।\n• সঠিক অঙ্ক জানতে আপনার মূল বেতন প্রশ্নে লিখুন বা প্রোফাইলে সংরক্ষণ করুন।`,
        answerEn: `📌 Absence Deduction Rule (BLA Sec 125-126):\n• Unauthorized absence may be deducted at Basic ÷ 30 per absent day (not Gross).\n• Include your Basic Salary or save it in Profile for exact Taka figures.`,
      };
    }

    const dailyGross = roundCurrency(effectiveGross / 30);
    const dailyBasic = roundCurrency(effectiveBasic / 30);
    const days = askedDays ?? 1;
    const deductionBasic = roundCurrency(dailyBasic * days);
    const headlineBn =
      /অনুপস্থিত|absent|কাটা|কর্তন/.test(normalized)
        ? `${toBengaliDigits(days)} দিন অনুপস্থিতির আনুমানিক কর্তন: ${formatBDT(deductionBasic, 'bn', true)}`
        : `দৈনিক বেতনের হার: ${formatBDT(dailyGross, 'bn', true)} (মূল বেতন অনুযায়ী ${formatBDT(dailyBasic, 'bn', true)})`;
    const headlineEn =
      /অনুপস্থিত|absent|কাটা|কর্তন/.test(normalized)
        ? `Est. deduction for ${days} absent day(s): ${formatBDT(deductionBasic, 'en', true)}`
        : `Daily Wage Rate: ${formatBDT(dailyGross, 'en', true)} (Basic daily: ${formatBDT(dailyBasic, 'en', true)})`;

    return {
      computedHeadlineBn: headlineBn,
      computedHeadlineEn: headlineEn,
      computedTotalBDT: /অনুপস্থিত|absent|কাটা|কর্তন/.test(normalized) ? deductionBasic : dailyGross,
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 ${headlineBn}\n\n• ব্যবহৃত মূল বেতন: ${formatBDT(effectiveBasic, 'bn')}${askedBasic ? ' (আপনার প্রশ্ন থেকে)' : ' (আপনার প্রোফাইল থেকে)'}\n• ব্যবহৃত মোট বেতন: ${formatBDT(effectiveGross, 'bn')}${askedGross ? ' (আপনার প্রশ্ন থেকে)' : ' (আপনার প্রোফাইল থেকে)'}\n• দৈনিক মূল বেতন (Basic ÷ ৩০): ${formatBDT(dailyBasic, 'bn', true)}\n• দৈনিক মোট বেতন (Gross ÷ ৩০): ${formatBDT(dailyGross, 'bn', true)}\n• শ্রম আইন ধারা ১২৫: বিনা অনুমতিতে অনুপস্থিত থাকলে সংশ্লিষ্ট দিনের মূল মজুরি (Basic ÷ ৩০) কর্তন করা যায়।`,
      answerEn: `📌 ${headlineEn}\n\n• Basic Salary used: ${formatBDT(effectiveBasic, 'en')}${askedBasic ? ' (from your question)' : ' (from your profile)'}\n• Gross Salary used: ${formatBDT(effectiveGross, 'en')}${askedGross ? ' (from your question)' : ' (from your profile)'}\n• Daily Basic (Basic ÷ 30): ${formatBDT(dailyBasic, 'en', true)}\n• Daily Gross (Gross ÷ 30): ${formatBDT(dailyGross, 'en', true)}\n• BLA Sec 125: Unauthorized absence deduction is based on Basic ÷ 30 per absent day.`,
    };
  }

  // G. Payday / Wage Payment Deadline (Sec 123)
  if (/কবে পাব|বেতন কবে|বেতনের তারিখ|৭ কর্মদিবস|payday|payment deadline|মজুরি পরিশোধ|ধারা ১২৩|বকেয়া বেতন/.test(normalized)) {
    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 বেতন ও চূড়ান্ত পাওনা পরিশোধের সময়সীমা (শ্রম আইন ২০০৬, ধারা ১২৩):\n• মাসিক বেতন: মাস বা মজুরিকাল শেষ হওয়ার পরবর্তী ৭ কর্মদিবসের মধ্যে অবশ্যই পরিশোধ করতে হবে।\n• চাকরি অবসান / চূড়ান্ত পাওনা: অবসানের ৩০ কর্মদিবসের মধ্যে সকল বকেয়া ও প্রাপ্য পরিশোধ বাধ্যতামূলক।`,
      answerEn: `📌 Wage & Settlement Payment Deadline (BLA 2006, Sec 123):\n• Monthly Wages: Must be paid within 7 working days after the wage month ends.\n• Final Settlement: All dues upon separation must be paid within 30 working days.`,
    };
  }

  // H. Festival / Eid Bonus Rules
  if (/উৎসব বোনাস|ঈদ বোনাস|বোনাস|festival bonus|eid bonus/.test(normalized)) {
    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 উৎসব / ঈদ বোনাসের নিয়ম (বাংলাদেশ শ্রম বিধিমালা বিধি ১১১):\n• ১ বছর নিরবচ্ছিন্ন চাকরি পূর্ণ হলে শ্রমিক বছরে ২টি উৎসব বোনাস প্রাপ্য।\n• প্রতিটি বোনাস কমপক্ষে ১ মাসের মূল বেতনের (Basic Salary) সমান হবে (১ বছরের কম চাকরিতে প্রো-রাটা/কারখানার নীতিমালা প্রযোজ্য হতে পারে)।`,
      answerEn: `📌 Festival / Eid Bonus Rule (Bangladesh Labour Rules, Rule 111):\n• After 1 year of continuous service, workers are entitled to 2 festival bonuses per year.\n• Each festival bonus must not be less than 1 full month's Basic Salary.`,
    };
  }

  // I. Weekly Holiday & Working Hours (Sec 100, 102, 103, 104)
  if (/সাপ্তাহিক ছুটি|শুক্রবার|কর্মঘণ্টা|কাজের সময়|weekly holiday|working hour|হাজিরা বোনাস/.test(normalized)) {
    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 দৈনিক কর্মঘণ্টা ও সাপ্তাহিক ছুটি (ধারা ১০০-১০৪):\n• স্বাভাবিক কর্মঘণ্টা: দৈনিক ৮ ঘণ্টা এবং সপ্তাহে ৪৮ ঘণ্টা (মাসে ২০৮ ঘণ্টা মানদণ্ড)।\n• সাপ্তাহিক ছুটি: কারখানার শ্রমিক সপ্তাহে ১ দিন পূর্ণ সাপ্তাহিক ছুটি প্রাপ্য (সাধারণত শুক্রবার)।\n• ছুটির দিনে কাজ: সাপ্তাহিক বা সরকারি ছুটির দিনে কাজ করলে বিকল্প ছুটি ও/অথবা দ্বিগুণ হারের মজুরি প্রযোজ্য।`,
      answerEn: `📌 Working Hours & Weekly Holiday (BLA Sec 100-104):\n• Standard Hours: 8 hours/day and 48 hours/week (208 hrs/month standard).\n• Weekly Holiday: 1 full paid weekly holiday per week (commonly Friday).\n• Holiday Duty: Working on a weekly/festival holiday qualifies for compensatory holiday and/or double pay.`,
    };
  }

  // J. RMG Minimum Wage Grades
  if (/ন্যূনতম মজুরি|minimum wage|গ্রেড|grade|১২৫০০|12500|৬৭০০|6700/.test(normalized)) {
    return {
      usedQuestionNumbers,
      isKnownAnswer: true,
      disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
      disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
      answerBn: `📌 গার্মেন্টস ন্যূনতম মজুরি কাঠামো (গেজেট অনুযায়ী):\n• গ্রেড ৪ (মেশিন অপারেটর — ন্যূনতম): মোট ৳ ১২,৫০০ (মূল ৳ ৬,৭০০ + বাড়ি ভাড়া ৳ ৩,৩৫০ + চিকিৎসা ৳ ৭৫০ + যাতায়াত ৳ ৪৫০ + খাদ্য ৳ ১,২৫০)।\n• গ্রেড ৩: মোট ৳ ১৩,০২৫ (মূল ৳ ৭,০৫০) | গ্রেড ২: মোট ৳ ১৪,১৫০ (মূল ৳ ৭,৮০০) | গ্রেড ১: মোট ৳ ১৪,৭৫০ (মূল ৳ ৮,২০০)।`,
      answerEn: `📌 RMG Minimum Wage Structure (Gazette):\n• Grade 4 (Machine Operator — Minimum): Gross ৳ 12,500 (Basic ৳ 6,700 + House Rent ৳ 3,350 + Medical ৳ 750 + Transport ৳ 450 + Food ৳ 1,250).\n• Grade 3: Gross ৳ 13,025 (Basic ৳ 7,050) | Grade 2: ৳ 14,150 (Basic ৳ 7,800) | Grade 1: ৳ 14,750 (Basic ৳ 8,200).`,
    };
  }

  // K. Strict Honest Unknown Fallback (never invent law, section, rate, or deadline!)
  return {
    usedQuestionNumbers,
    isKnownAnswer: false,
    disclaimerBn: LABOUR_LAW_DISCLAIMER_BN,
    disclaimerEn: LABOUR_LAW_DISCLAIMER_EN,
    answerBn:
      `দুঃখিত, এই বিষয়ে আমাদের যাচাইকৃত শ্রম আইন তথ্যে নির্দিষ্ট উত্তর পাওয়া যায়নি। ভুল বা অনুমাননির্ভর কোনো ধারা, হার বা সময়সীমা এখানে দেওয়া হয় না।\n\nঅনুগ্রহ করে নিচের সংরক্ষিত হেল্পলাইন বা সহায়তা কেন্দ্রে (আরও → সহায়তা) যোগাযোগ করুন অথবা ওভারটাইম, বেতন, ছুটি, বোনাস বা মাতৃত্বকালীন ছুটি নিয়ে প্রশ্ন করুন।`,
    answerEn:
      `Sorry, no verified answer was found for this question in our labour law knowledge base. We never guess or invent legal sections, rates, or deadlines.\n\nPlease contact your saved helpline below or visit Support (More → Support), or ask about overtime, wages, leave, bonus, or maternity rules.`,
  };
}

