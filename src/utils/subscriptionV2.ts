import type { Language } from '../types';
import {
  APP_FEATURES_CATALOG,
  toBengaliDigits,
  type FeatureKey,
  type GlobalSubscriptionConfig,
  type SubscriptionPaymentRequest,
  type SubscriptionPlan,
  type SubscriptionPlanTier,
  type UserSubscriptionRecord,
} from './subscriptionLogic';

export type HonestHeroStatusKey = 'free_all' | 'free' | 'active' | 'trial' | 'expired' | 'pending_only';

export interface ConfiguredPaymentMethods {
  bkash: { enabled: boolean; number: string };
  nagad: { enabled: boolean; number: string };
  hasAnyRealMethod: boolean;
}

export interface HonestSubscriptionHero {
  statusKey: HonestHeroStatusKey;
  planName: string;
  planDescription: string;
  statusLabel: string;
  priceLabel: string;
  cycleLabel: string;
  showFreeForAllBanner: boolean;
  isPaidActiveDisplay: boolean;
  startDateISO: string | null;
  endDateISO: string | null;
  daysRemaining: number | null;
  isTrial: boolean;
  trialAfterNote: string;
  pendingRequest: SubscriptionPaymentRequest | null;
}

export type UnifiedFeatureCellStatus = 'included' | 'limited' | 'excluded';

export interface UnifiedFeatureCell {
  status: UnifiedFeatureCellStatus;
  symbol: '✓' | '—';
  labelBn: string;
  labelEn: string;
  quotaBn: string;
  quotaEn: string;
}

export interface UnifiedFeatureRow {
  featureKey: FeatureKey;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  cellsByPlanId: Record<string, UnifiedFeatureCell>;
}

export interface HonestPaymentRecord {
  id: string;
  dateISO: string;
  amountBdt: number;
  methodKey: 'bkash' | 'nagad' | 'bank' | 'manual';
  methodLabelBn: string;
  methodLabelEn: string;
  transactionId: string;
  senderPhone: string;
  planNameBn: string;
  planNameEn: string;
  billingCycle: 'monthly' | 'yearly';
  status: 'pending' | 'approved' | 'rejected';
  statusLabelBn: string;
  statusLabelEn: string;
  isRenewal: boolean;
}

/** Strict validator so placeholder numbers like 01XXXXXXXXX never appear to workers. */
export function isRealPaymentNumber(raw: string | undefined | null): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (/x/i.test(value)) return false;
  if (/1700[-\s]*000000/.test(value)) return false;
  if (/0{6,}/.test(value.replace(/\D/g, ''))) return false;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 11 || digits.length > 14) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return /^(?:88)?01[3-9]\d{8}$/.test(digits);
}

/** Returns only payment methods with genuine admin-configured numbers. */
export function getConfiguredPaymentMethods(
  config?: Partial<GlobalSubscriptionConfig> | null
): ConfiguredPaymentMethods {
  const bkashRaw = String(config?.paymentNumberBkash || '').trim();
  const nagadRaw = String(config?.paymentNumberNagad || '').trim();
  const bkashClean = bkashRaw.replace(/[^\d+]/g, '');
  const nagadClean = nagadRaw.replace(/[^\d+]/g, '');

  const bkashEnabled = isRealPaymentNumber(bkashRaw);
  const nagadEnabled = isRealPaymentNumber(nagadRaw);

  return {
    bkash: { enabled: bkashEnabled, number: bkashEnabled ? bkashClean : '' },
    nagad: { enabled: nagadEnabled, number: nagadEnabled ? nagadClean : '' },
    hasAnyRealMethod: bkashEnabled || nagadEnabled,
  };
}

/** True only when the subscription system is enabled AND at least one published paid plan exists. */
export function hasPaidPlansLive(
  isSystemEnabled: boolean,
  publishedPlans: SubscriptionPlan[]
): boolean {
  if (!isSystemEnabled) return false;
  return publishedPlans.some(
    (p) => !p.pricing?.isFree && Math.max(Number(p.pricing?.monthlyPriceBdt ?? p.priceBDT ?? 0), 0) > 0
  );
}

/** Pure UTC day difference (endDateISO - todayISO). Returns null when date is missing/invalid. */
export function getDaysRemainingReal(
  endDateISO: string | null | undefined,
  todayISO: string
): number | null {
  const endClean = String(endDateISO || '').trim().slice(0, 10);
  const todayClean = String(todayISO || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endClean) || !/^\d{4}-\d{2}-\d{2}$/.test(todayClean)) {
    return null;
  }
  const [ey, em, ed] = endClean.split('-').map(Number);
  const [ty, tm, td] = todayClean.split('-').map(Number);
  const endMs = Date.UTC(ey, em - 1, ed);
  const todayMs = Date.UTC(ty, tm - 1, td);
  if (Number.isNaN(endMs) || Number.isNaN(todayMs)) return null;
  return Math.round((endMs - todayMs) / (24 * 60 * 60 * 1000));
}

export function formatMoneyLocalized(amount: number, lang: Language): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return lang === 'bn' ? `৳${toBengaliDigits(safe)}` : `৳${safe}`;
}

export function formatNumLocalized(value: number | string, lang: Language): string {
  return lang === 'bn' ? toBengaliDigits(value) : String(value);
}

function getTierRankSafe(tier?: SubscriptionPlanTier | string): number {
  switch (tier) {
    case 'pro_vip':
      return 3;
    case 'pro':
      return 2;
    default:
      return 1;
  }
}

export function isTrialSubscriptionRecord(userSub?: UserSubscriptionRecord | null): boolean {
  if (!userSub) return false;
  if (userSub.status === 'complimentary') return true;
  const hay = `${userSub.grantedReason || ''} ${userSub.complimentaryReason || ''} ${userSub.notes || ''}`.toLowerCase();
  return hay.includes('trial') || hay.includes('ট্রায়াল') || hay.includes('ট্রায়াল');
}

/**
 * Single source of truth for the Current Plan hero card.
 * Guarantees:
 * - Free-for-all mode NEVER shows a paid plan (like VIP) as active.
 * - Fresh user with no real payment/trial record NEVER shows VIP as active.
 * - Pending TrxID submission NEVER shows "সক্রিয়" for the requested plan before verification.
 * - Dates and days remaining come ONLY from real saved records.
 */
export function resolveHonestSubscriptionHero(params: {
  isSystemEnabled: boolean;
  userSub?: UserSubscriptionRecord | null;
  publishedPlans: SubscriptionPlan[];
  todayISO: string;
  lang: Language;
}): HonestSubscriptionHero {
  const { isSystemEnabled, userSub, publishedPlans, todayISO, lang } = params;
  const starterFree =
    publishedPlans.find((p) => p.tier === 'starter_free' || p.pricing?.isFree) ||
    publishedPlans[0];

  const pendingRequest =
    userSub?.pendingRequest && userSub.pendingRequest.status === 'pending'
      ? userSub.pendingRequest
      : null;

  // Rule 1: App is completely free for all when subscription system is disabled
  if (!isSystemEnabled) {
    return {
      statusKey: 'free_all',
      planName: lang === 'bn' ? 'সম্পূর্ণ ফ্রি' : 'Completely Free',
      planDescription:
        lang === 'bn'
          ? 'বর্তমানে অ্যাপের সব ফিচার সবার জন্য বিনামূল্যে উন্মুক্ত আছে।'
          : 'All app features are currently free and open for everyone.',
      statusLabel: lang === 'bn' ? 'ফ্রি' : 'Free',
      priceLabel: formatMoneyLocalized(0, lang),
      cycleLabel: lang === 'bn' ? 'কোনো চার্জ নেই' : 'No charge',
      showFreeForAllBanner: true,
      isPaidActiveDisplay: false,
      startDateISO: null,
      endDateISO: null,
      daysRemaining: null,
      isTrial: false,
      trialAfterNote: '',
      pendingRequest: null,
    };
  }

  const freeName = starterFree
    ? lang === 'bn'
      ? starterFree.nameBn
      : starterFree.nameEn
    : lang === 'bn'
    ? 'ফ্রি প্ল্যান'
    : 'Free Plan';

  const freeDesc = starterFree
    ? lang === 'bn'
      ? starterFree.descriptionBn
      : starterFree.descriptionEn
    : lang === 'bn'
    ? 'দৈনন্দিন কাজের জন্য বিনামূল্যে ব্যবহার্য প্ল্যান।'
    : 'Free plan for everyday work tracking.';

  // No saved record -> honest Free state
  if (!userSub) {
    return {
      statusKey: 'free',
      planName: freeName,
      planDescription: freeDesc,
      statusLabel: lang === 'bn' ? 'ফ্রি' : 'Free',
      priceLabel: formatMoneyLocalized(0, lang),
      cycleLabel: lang === 'bn' ? 'ফ্রি প্ল্যান' : 'Free plan',
      showFreeForAllBanner: false,
      isPaidActiveDisplay: false,
      startDateISO: null,
      endDateISO: null,
      daysRemaining: null,
      isTrial: false,
      trialAfterNote: '',
      pendingRequest: null,
    };
  }

  const matchedPlan =
    publishedPlans.find((p) => p.id === userSub.planId) ||
    publishedPlans.find((p) => p.tier === userSub.tier) ||
    starterFree;

  const startDateISO =
    (userSub.startDate || (userSub.startedAt ? userSub.startedAt.slice(0, 10) : '')).slice(0, 10) ||
    null;
  const endDateISO =
    (userSub.endDate || (userSub.expiresAt ? userSub.expiresAt.slice(0, 10) : '')).slice(0, 10) ||
    null;
  const daysRemaining = getDaysRemainingReal(endDateISO, todayISO);
  const isTrial = isTrialSubscriptionRecord(userSub);
  const isPaidPlan = Boolean(matchedPlan && !matchedPlan.pricing?.isFree);

  const planPrice = matchedPlan
    ? userSub.billingCycle === 'yearly'
      ? matchedPlan.pricing?.yearlyPriceBdt ?? matchedPlan.priceBDT * 10
      : matchedPlan.pricing?.monthlyPriceBdt ?? matchedPlan.priceBDT
    : 0;

  // Expired real subscription
  if (
    userSub.status === 'expired' ||
    (isPaidPlan && daysRemaining !== null && daysRemaining < 0)
  ) {
    return {
      statusKey: 'expired',
      planName: matchedPlan ? (lang === 'bn' ? matchedPlan.nameBn : matchedPlan.nameEn) : freeName,
      planDescription:
        lang === 'bn'
          ? 'আপনার পূর্ববর্তী প্ল্যানের মেয়াদ শেষ হয়েছে। আপনার সব তথ্য নিরাপদ আছে।'
          : 'Your previous plan has expired. All of your saved data remains safe.',
      statusLabel: lang === 'bn' ? 'মেয়াদ শেষ' : 'Expired',
      priceLabel: formatMoneyLocalized(isTrial ? 0 : planPrice, lang),
      cycleLabel:
        userSub.billingCycle === 'yearly'
          ? lang === 'bn'
            ? 'বার্ষিক'
            : 'Yearly'
          : lang === 'bn'
          ? 'মাসিক'
          : 'Monthly',
      showFreeForAllBanner: false,
      isPaidActiveDisplay: false,
      startDateISO,
      endDateISO,
      daysRemaining: 0,
      isTrial,
      trialAfterNote: '',
      pendingRequest,
    };
  }

  // Real active trial / complimentary access
  if (isTrial && (userSub.status === 'active' || userSub.status === 'complimentary')) {
    return {
      statusKey: 'trial',
      planName: matchedPlan ? (lang === 'bn' ? matchedPlan.nameBn : matchedPlan.nameEn) : freeName,
      planDescription:
        lang === 'bn'
          ? 'আপনার অ্যাকাউন্টে পরীক্ষামূলক বা উপহার হিসেবে চালু করা হয়েছে।'
          : 'Active as a trial or complimentary period on your account.',
      statusLabel: lang === 'bn' ? 'ট্রায়াল সক্রিয়' : 'Trial active',
      priceLabel: formatMoneyLocalized(0, lang),
      cycleLabel: lang === 'bn' ? 'ট্রায়াল সময়কাল' : 'Trial period',
      showFreeForAllBanner: false,
      isPaidActiveDisplay: true,
      startDateISO,
      endDateISO,
      daysRemaining: daysRemaining !== null ? Math.max(0, daysRemaining) : null,
      isTrial: true,
      trialAfterNote:
        lang === 'bn'
          ? 'মেয়াদ শেষে স্বয়ংক্রিয়ভাবে ফ্রি প্ল্যানে ফিরে যাবে; আপনার কোনো তথ্য মুছে যাবে না।'
          : 'When the trial ends, your account returns to the Free plan with no data lost.',
      pendingRequest,
    };
  }

  // Real verified active paid subscription (never triggered by TrxID alone)
  if (userSub.status === 'active' && isPaidPlan) {
    return {
      statusKey: 'active',
      planName: lang === 'bn' ? matchedPlan.nameBn : matchedPlan.nameEn,
      planDescription: lang === 'bn' ? matchedPlan.descriptionBn : matchedPlan.descriptionEn,
      statusLabel: lang === 'bn' ? 'সক্রিয়' : 'Active',
      priceLabel: formatMoneyLocalized(planPrice, lang),
      cycleLabel:
        userSub.billingCycle === 'lifetime'
          ? lang === 'bn'
            ? 'এককালীন'
            : 'One-time'
          : userSub.billingCycle === 'yearly'
          ? lang === 'bn'
            ? 'প্রতি বছর'
            : 'per year'
          : lang === 'bn'
          ? 'প্রতি মাস'
          : 'per month',
      showFreeForAllBanner: false,
      isPaidActiveDisplay: true,
      startDateISO,
      endDateISO,
      daysRemaining: daysRemaining !== null ? Math.max(0, daysRemaining) : null,
      isTrial: false,
      trialAfterNote: '',
      pendingRequest,
    };
  }

  // Pending TrxID without active paid plan -> NEVER show paid plan as active
  if (pendingRequest) {
    return {
      statusKey: 'pending_only',
      planName: freeName,
      planDescription:
        lang === 'bn'
          ? 'পেমেন্ট যাচাই শেষ হলে নতুন প্ল্যান সক্রিয় হবে।'
          : 'Your new plan will activate once payment verification is completed.',
      statusLabel: lang === 'bn' ? 'ফ্রি' : 'Free',
      priceLabel: formatMoneyLocalized(0, lang),
      cycleLabel: lang === 'bn' ? 'যাচাই চলছে' : 'Verification pending',
      showFreeForAllBanner: false,
      isPaidActiveDisplay: false,
      startDateISO: null,
      endDateISO: null,
      daysRemaining: null,
      isTrial: false,
      trialAfterNote: '',
      pendingRequest,
    };
  }

  // Fallback: free/cancelled/suspended -> Free state
  return {
    statusKey: 'free',
    planName: freeName,
    planDescription: freeDesc,
    statusLabel: lang === 'bn' ? 'ফ্রি' : 'Free',
    priceLabel: formatMoneyLocalized(0, lang),
    cycleLabel: lang === 'bn' ? 'ফ্রি প্ল্যান' : 'Free plan',
    showFreeForAllBanner: false,
    isPaidActiveDisplay: false,
    startDateISO: null,
    endDateISO: null,
    daysRemaining: null,
    isTrial: false,
    trialAfterNote: '',
    pendingRequest: null,
  };
}

/**
 * Derives ONE unified feature matrix from config so Free plan cards and the
 * comparison table NEVER contradict each other.
 */
export function buildUnifiedPlanFeatureRows(
  plans: SubscriptionPlan[],
  isSystemEnabled: boolean
): UnifiedFeatureRow[] {
  return APP_FEATURES_CATALOG.map((feat) => {
    const cellsByPlanId: Record<string, UnifiedFeatureCell> = {};

    for (const plan of plans) {
      // When app is completely free for all, every feature is honestly included with no limit
      if (!isSystemEnabled) {
        cellsByPlanId[plan.id] = {
          status: 'included',
          symbol: '✓',
          labelBn: 'অন্তর্ভুক্ত',
          labelEn: 'Included',
          quotaBn: 'সীমাহীন',
          quotaEn: 'Unlimited',
        };
        continue;
      }

      const rule = plan.features?.[feat.key];
      const matrixRule = plan.featureMatrix?.[feat.key];
      const enabled =
        rule !== undefined
          ? Boolean(rule.enabled)
          : matrixRule !== undefined
          ? Boolean(matrixRule.enabled ?? matrixRule.allowed)
          : false;

      if (!enabled) {
        cellsByPlanId[plan.id] = {
          status: 'excluded',
          symbol: '—',
          labelBn: 'অন্তর্ভুক্ত নয়',
          labelEn: 'Not included',
          quotaBn: '—',
          quotaEn: '—',
        };
        continue;
      }

      const rawMax =
        rule?.maxRecords !== undefined
          ? rule.maxRecords
          : matrixRule?.maxRecords !== undefined
          ? matrixRule.maxRecords
          : null;
      const numericMax = typeof rawMax === 'number' && rawMax > 0 ? rawMax : null;
      const restrictedExportOrAdv =
        (feat.supportsExport && rule?.allowExport === false) ||
        (feat.supportsAdvanced && rule?.allowAdvanced === false);

      if (numericMax !== null) {
        cellsByPlanId[plan.id] = {
          status: 'limited',
          symbol: '✓',
          labelBn: `সর্বোচ্চ ${toBengaliDigits(numericMax)}টি`,
          labelEn: `Up to ${numericMax}`,
          quotaBn: `${toBengaliDigits(numericMax)}টি`,
          quotaEn: String(numericMax),
        };
      } else if (restrictedExportOrAdv) {
        cellsByPlanId[plan.id] = {
          status: 'limited',
          symbol: '✓',
          labelBn: 'মূল সুবিধা',
          labelEn: 'Core access',
          quotaBn: 'মূল',
          quotaEn: 'Core',
        };
      } else {
        cellsByPlanId[plan.id] = {
          status: 'included',
          symbol: '✓',
          labelBn: 'সীমাহীন',
          labelEn: 'Unlimited',
          quotaBn: 'সীমাহীন',
          quotaEn: 'Unlimited',
        };
      }
    }

    return {
      featureKey: feat.key,
      nameBn: feat.nameBn,
      nameEn: feat.nameEn,
      descriptionBn: feat.descriptionBn,
      descriptionEn: feat.descriptionEn,
      cellsByPlanId,
    };
  });
}

/** Shows recommended/badge label ONLY when admin explicitly configured it. */
export function getPlanBadgeIfAdminSet(
  plan: SubscriptionPlan,
  lang: Language
): string {
  if (!plan.isPopular && !plan.badgeTextBn && !plan.badgeTextEn) return '';
  if (lang === 'bn') return (plan.badgeTextBn || (plan.isPopular ? 'প্রস্তাবিত' : '')).trim();
  return (plan.badgeTextEn || (plan.isPopular ? 'Recommended' : '')).trim();
}

/** Neutral, respectful action labels (no demeaning wording anywhere). */
export function getRespectfulPlanAction(params: {
  isCurrent: boolean;
  plan: SubscriptionPlan;
  currentPlanTier?: SubscriptionPlanTier | string;
  isSystemEnabled: boolean;
  hasRealPaymentMethod: boolean;
  lang: Language;
}): {
  label: string;
  mode: 'current_free' | 'renew' | 'upgrade' | 'included_in_current' | 'free_mode' | 'unavailable';
  disabled: boolean;
} {
  const { isCurrent, plan, currentPlanTier, isSystemEnabled, hasRealPaymentMethod, lang } = params;

  if (!isSystemEnabled) {
    return {
      label: lang === 'bn' ? 'সবার জন্য ফ্রি' : 'Free for all',
      mode: 'free_mode',
      disabled: true,
    };
  }

  if (isCurrent) {
    if (plan.pricing?.isFree) {
      return {
        label: lang === 'bn' ? 'বর্তমান প্ল্যান (ফ্রি)' : 'Current plan (Free)',
        mode: 'current_free',
        disabled: true,
      };
    }
    if (!hasRealPaymentMethod) {
      return {
        label: lang === 'bn' ? 'পেমেন্ট মাধ্যম সেট হয়নি' : 'Payment not configured',
        mode: 'unavailable',
        disabled: true,
      };
    }
    return {
      label: lang === 'bn' ? 'রিনিউ করুন' : 'Renew plan',
      mode: 'renew',
      disabled: false,
    };
  }

  const activeRank = getTierRankSafe(currentPlanTier);
  const targetRank = getTierRankSafe(plan.tier);

  if (plan.pricing?.isFree || activeRank > targetRank) {
    return {
      label: lang === 'bn' ? 'বর্তমান প্ল্যানে অন্তর্ভুক্ত' : 'Included in current plan',
      mode: 'included_in_current',
      disabled: true,
    };
  }

  if (!hasRealPaymentMethod) {
    return {
      label: lang === 'bn' ? 'পেমেন্ট মাধ্যম সেট হয়নি' : 'Payment not configured',
      mode: 'unavailable',
      disabled: true,
    };
  }

  return {
    label: lang === 'bn' ? 'আপগ্রেড করুন' : 'Upgrade',
    mode: 'upgrade',
    disabled: false,
  };
}

function resolvePaymentMethodLabels(method: HonestPaymentRecord['methodKey']): {
  bn: string;
  en: string;
} {
  switch (method) {
    case 'bkash':
      return { bn: 'বিকাশ', en: 'bKash' };
    case 'nagad':
      return { bn: 'নগদ', en: 'Nagad' };
    case 'bank':
      return { bn: 'ব্যাংক', en: 'Bank' };
    default:
      return { bn: 'ম্যানুয়াল', en: 'Manual' };
  }
}

/** Real payment records only (never injects demo payments), deduped and newest first. */
export function buildHonestPaymentHistory(
  userSub: UserSubscriptionRecord | null | undefined,
  plans: SubscriptionPlan[]
): HonestPaymentRecord[] {
  const combined: SubscriptionPaymentRequest[] = [];
  if (Array.isArray(userSub?.paymentHistory)) {
    combined.push(...userSub.paymentHistory);
  }
  if (userSub?.pendingRequest) {
    combined.push(userSub.pendingRequest);
  }

  const seen = new Set<string>();
  const rows: HonestPaymentRecord[] = [];

  for (const req of combined) {
    if (!req) continue;
    const dedupeKey = req.id || `${req.paymentMethod}:${req.transactionId}:${req.requestedAt}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const plan = plans.find((p) => p.id === req.planId || p.tier === req.planId);
    const methodLabels = resolvePaymentMethodLabels(req.paymentMethod || 'manual');
    const amountBdt = Math.max(0, Math.round(Number(req.finalAmountBdt ?? req.amountBdt ?? 0)));
    const status = req.status || 'pending';

    rows.push({
      id: dedupeKey,
      dateISO: String(req.requestedAt || req.verifiedAt || '').slice(0, 10),
      amountBdt,
      methodKey: req.paymentMethod || 'manual',
      methodLabelBn: methodLabels.bn,
      methodLabelEn: methodLabels.en,
      transactionId: String(req.transactionId || '').trim(),
      senderPhone: String(req.senderPhone || '').trim(),
      planNameBn: plan?.nameBn || String(req.planId || ''),
      planNameEn: plan?.nameEn || String(req.planId || ''),
      billingCycle: req.billingCycle === 'yearly' ? 'yearly' : 'monthly',
      status,
      statusLabelBn:
        status === 'approved' ? 'অনুমোদিত' : status === 'rejected' ? 'প্রত্যাখ্যাত' : 'যাচাই চলছে',
      statusLabelEn:
        status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Pending',
      isRenewal: Boolean(req.isRenewal),
    });
  }

  return rows.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
}
