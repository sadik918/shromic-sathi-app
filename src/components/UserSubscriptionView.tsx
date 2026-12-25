import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  Layers,
  Receipt,
  RefreshCw,
  Shield,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useData } from '../context/DataContext';
import { formatDateWithWeekday } from '../utils/i18n';
import {
  calculateSubscriptionCheckoutSummary,
  filterPublishedPlans,
  generateSubscriptionOrderNumber,
  getPaymentGatewayMeta,
  type CheckoutPaymentMethod,
  type SubscriptionPlan,
  type SubscriptionPlanTier,
} from '../utils/subscriptionLogic';
import {
  buildHonestPaymentHistory,
  buildUnifiedPlanFeatureRows,
  formatMoneyLocalized,
  formatNumLocalized,
  getConfiguredPaymentMethods,
  getPlanBadgeIfAdminSet,
  getRespectfulPlanAction,
  hasPaidPlansLive,
  resolveHonestSubscriptionHero,
} from '../utils/subscriptionV2';
import type {
  PayVerifyPaymentSession,
  PayVerifyPublicConfig,
  PayVerifyVerifiedSubscription,
} from '../utils/payverify';
import { PayVerifyPaymentPage } from './PayVerifyPaymentPage';

interface UserSubscriptionViewProps {
  onBack?: () => void;
  openRenewalTrigger?: number;
}

export const UserSubscriptionView: React.FC<UserSubscriptionViewProps> = ({
  onBack,
  openRenewalTrigger = 0,
}) => {
  const {
    lang,
    todayISO,
    subscriptionConfig,
    subscriptionPlans,
    userSubscription,
    activePlan,
    isSubscriptionSystemEnabled,
    requestPlanUpgrade,
    coupons,
    validateCoupon,
    salaryRecords,
    overtime,
    documents,
    contacts,
    isReadOnlyDemo,
    triggerReadOnlyBlock,
  } = useData();

  const isBn = lang === 'bn';

  const [compareMode, setCompareMode] = useState<'cards' | 'table'>('cards');
  const [selectedPlanForUpgrade, setSelectedPlanForUpgrade] = useState<SubscriptionPlan | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<'order' | 'payment' | 'thank_you'>('order');
  const [isRenewalMode, setIsRenewalMode] = useState(false);
  const [selectedBillingCycle, setSelectedBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [copiedField, setCopiedField] = useState<'amount' | 'number' | null>(null);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [couponMsg, setCouponMsg] = useState('');

  // PayVerify state (server-authoritative sessions & verified webhook status)
  const [payverifyConfig, setPayverifyConfig] = useState<PayVerifyPublicConfig | null>(null);
  const [payverifySessions, setPayverifySessions] = useState<PayVerifyPaymentSession[]>([]);
  const [verifiedPayVerifySub, setVerifiedPayVerifySub] =
    useState<PayVerifyVerifiedSubscription | null>(null);
  const [activePayVerifySession, setActivePayVerifySession] =
    useState<PayVerifyPaymentSession | null>(null);
  const [payverifyJustCreated, setPayverifyJustCreated] = useState(false);
  const [isCreatingPayVerifySession, setIsCreatingPayVerifySession] = useState(false);
  const [lastPayVerifyParams, setLastPayVerifyParams] = useState<{
    plan: SubscriptionPlan;
    billingCycle: 'monthly' | 'yearly';
    originalAmountBdt: number;
    discountAmountBdt: number;
    amountBdt: number;
    couponCode: string | null;
    isRenewal: boolean;
  } | null>(null);

  const loadPayVerifyState = React.useCallback(async () => {
    try {
      const cfgResp = await fetch('/api/payverify/public-config', { cache: 'no-store' });
      const cfgData = await cfgResp.json().catch(() => ({}));
      if (cfgResp.ok && cfgData.ok && cfgData.config) {
        setPayverifyConfig(cfgData.config);
      }
    } catch {
      // silent fallback
    }
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const histResp = await fetch('/api/payverify/my-payments', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const histData = await histResp.json().catch(() => ({}));
      if (histResp.ok && histData.ok) {
        setPayverifySessions(Array.isArray(histData.sessions) ? histData.sessions : []);
        setVerifiedPayVerifySub(histData.verifiedSubscription || null);
      }
    } catch {
      // silent fallback
    }
  }, []);

  React.useEffect(() => {
    loadPayVerifyState();
  }, [loadPayVerifyState]);

  const publishedPlans = useMemo(
    () => filterPublishedPlans(subscriptionPlans),
    [subscriptionPlans]
  );

  const configuredMethods = useMemo(
    () => getConfiguredPaymentMethods(subscriptionConfig),
    [subscriptionConfig]
  );

  const isPayVerifyReady = Boolean(payverifyConfig?.enabled && payverifyConfig.hasAnyRealMethod);
  const hasAnyRealPaymentMethod = isPayVerifyReady || configuredMethods.hasAnyRealMethod;

  const paidPlansAreLive = useMemo(
    () => hasPaidPlansLive(isSubscriptionSystemEnabled, publishedPlans),
    [isSubscriptionSystemEnabled, publishedPlans]
  );

  const canPurchaseOrRenew = paidPlansAreLive && hasAnyRealPaymentMethod;

  // Merge server-verified PayVerify webhook subscription into hero evaluation
  const effectiveUserSubscription = useMemo(() => {
    if (verifiedPayVerifySub && verifiedPayVerifySub.status === 'active') {
      return {
        ...(userSubscription || { userId: verifiedPayVerifySub.userId }),
        userId: verifiedPayVerifySub.userId,
        planId: verifiedPayVerifySub.planId,
        status: 'active' as const,
        billingCycle: verifiedPayVerifySub.billingCycle,
        startDate: verifiedPayVerifySub.startDate,
        endDate: verifiedPayVerifySub.endDate,
      };
    }
    return userSubscription;
  }, [userSubscription, verifiedPayVerifySub]);

  const hero = useMemo(
    () =>
      resolveHonestSubscriptionHero({
        isSystemEnabled: isSubscriptionSystemEnabled,
        userSub: effectiveUserSubscription,
        publishedPlans,
        todayISO,
        lang,
      }),
    [isSubscriptionSystemEnabled, effectiveUserSubscription, publishedPlans, todayISO, lang]
  );

  const featureRows = useMemo(
    () => buildUnifiedPlanFeatureRows(publishedPlans, isSubscriptionSystemEnabled),
    [publishedPlans, isSubscriptionSystemEnabled]
  );

  const paymentHistory = useMemo(
    () => buildHonestPaymentHistory(userSubscription, subscriptionPlans),
    [userSubscription, subscriptionPlans]
  );

  // Current real active plan ID for highlighting card (never highlight VIP when app is free-for-all or fresh user)
  const effectiveCurrentPlanId = useMemo(() => {
    if (!isSubscriptionSystemEnabled) return '';
    if (hero.isPaidActiveDisplay || hero.statusKey === 'expired') {
      return effectiveUserSubscription?.planId || activePlan?.id || '';
    }
    const freePlan = publishedPlans.find((p) => p.tier === 'starter_free' || p.pricing?.isFree);
    return freePlan?.id || '';
  }, [isSubscriptionSystemEnabled, hero.isPaidActiveDisplay, hero.statusKey, effectiveUserSubscription?.planId, activePlan?.id, publishedPlans]);

  const effectiveCurrentTier = useMemo(() => {
    if (!isSubscriptionSystemEnabled) return 'starter_free';
    if (hero.isPaidActiveDisplay) {
      return (
        publishedPlans.find((p) => p.id === effectiveCurrentPlanId)?.tier ||
        effectiveUserSubscription?.tier ||
        'starter_free'
      );
    }
    return 'starter_free';
  }, [isSubscriptionSystemEnabled, hero.isPaidActiveDisplay, publishedPlans, effectiveCurrentPlanId, effectiveUserSubscription?.tier]);

  // Usage counts from real user records
  const salaryCount = salaryRecords?.length || 0;
  const overtimeCount = overtime?.length || 0;
  const vaultCount = documents?.length || 0;
  const contactCount = contacts?.length || 0;

  const getQuotaLabel = (featureKey: 'salary' | 'overtime' | 'vault' | 'contacts'): string => {
    if (!isSubscriptionSystemEnabled) {
      return isBn ? 'সীমাহীন' : 'Unlimited';
    }
    const row = featureRows.find((r) => r.featureKey === featureKey);
    const cell = effectiveCurrentPlanId ? row?.cellsByPlanId[effectiveCurrentPlanId] : undefined;
    if (!cell) return isBn ? 'সীমাহীন' : 'Unlimited';
    return isBn ? cell.quotaBn : cell.quotaEn;
  };

  const handleOpenUpgradeModal = (plan: SubscriptionPlan, isRenewal = false) => {
    if (!canPurchaseOrRenew) return;
    const defaultMethod: CheckoutPaymentMethod = configuredMethods.bkash.enabled
      ? 'bkash'
      : 'nagad';
    setSelectedPlanForUpgrade(plan);
    setCheckoutStep('order');
    setIsRenewalMode(isRenewal);
    setSelectedBillingCycle('monthly');
    setPaymentMethod(defaultMethod);
    setTrxId('');
    setSenderPhone('');
    setNotes('');
    setFormError('');
    setCopiedField(null);
    setCouponInput('');
    setAppliedCouponCode('');
    setCouponMsg('');
  };

  React.useEffect(() => {
    if (
      openRenewalTrigger > 0 &&
      canPurchaseOrRenew &&
      hero.isPaidActiveDisplay &&
      activePlan &&
      !activePlan.pricing?.isFree
    ) {
      handleOpenUpgradeModal(activePlan, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openRenewalTrigger]);

  const handleCloseUpgradeModal = () => {
    setSelectedPlanForUpgrade(null);
    setCheckoutStep('order');
    setFormError('');
    setCopiedField(null);
    setCouponInput('');
    setAppliedCouponCode('');
    setCouponMsg('');
  };

  const checkoutSummary = useMemo(() => {
    if (!selectedPlanForUpgrade) {
      return {
        originalAmountBdt: 0,
        discountAmountBdt: 0,
        finalAmountBdt: 0,
        appliedCouponCode: null,
      };
    }
    return calculateSubscriptionCheckoutSummary({
      plan: selectedPlanForUpgrade,
      billingCycle: selectedBillingCycle,
      couponCode: appliedCouponCode,
      coupons,
    });
  }, [selectedPlanForUpgrade, selectedBillingCycle, appliedCouponCode, coupons]);

  const activeGateway = useMemo(
    () =>
      getPaymentGatewayMeta({
        method: paymentMethod,
        config: subscriptionConfig,
      }),
    [paymentMethod, subscriptionConfig]
  );

  const activeGatewayRealNumber =
    paymentMethod === 'nagad' ? configuredMethods.nagad.number : configuredMethods.bkash.number;

  const handleCreatePayVerifySession = async (params: {
    plan: SubscriptionPlan;
    billingCycle: 'monthly' | 'yearly';
    originalAmountBdt: number;
    discountAmountBdt: number;
    amountBdt: number;
    couponCode: string | null;
    isRenewal: boolean;
  }) => {
    setFormError('');
    setIsCreatingPayVerifySession(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setFormError(
          isBn
            ? 'পেমেন্ট শুরু করতে অনুগ্রহ করে লগইন করুন।'
            : 'Please sign in to start payment.'
        );
        return;
      }
      const resp = await fetch('/api/payverify/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: params.plan.id,
          planNameBn: params.plan.nameBn,
          planNameEn: params.plan.nameEn,
          billingCycle: params.billingCycle,
          originalAmountBdt: params.originalAmountBdt,
          discountAmountBdt: params.discountAmountBdt,
          amountBdt: params.amountBdt,
          couponCode: params.couponCode,
          isRenewal: params.isRenewal,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || !data.session) {
        setFormError(
          data.messageBn ||
            data.messageEn ||
            (isBn ? 'পেমেন্ট সেশন তৈরি করা যায়নি। আবার চেষ্টা করুন।' : 'Could not create payment session.')
        );
        return;
      }
      // Close modal & open dedicated payment page cleanly (NO error flash!)
      setFormError('');
      setSelectedPlanForUpgrade(null);
      setLastPayVerifyParams(params);
      setPayverifyJustCreated(true);
      setActivePayVerifySession(data.session);
      setPayverifySessions((prev) => [
        data.session,
        ...prev.filter((s) => s.sessionId !== data.session.sessionId),
      ]);
    } catch {
      setFormError(
        isBn
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।'
          : 'Unable to reach payment server.'
      );
    } finally {
      setIsCreatingPayVerifySession(false);
    }
  };

  const handleDownloadPayVerifyReceipt = async (session: PayVerifyPaymentSession) => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const resp = await fetch(
        `/api/payverify/receipt/${encodeURIComponent(session.sessionId)}?lang=${lang}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${session.receiptNumber || session.orderId}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  };

  const handleCopyText = async (value: string, field: 'amount' | 'number') => {
    if (!value) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
    } catch {
      // clipboard blocked fallback
    }
    setCopiedField(field);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 1800);
  };

  const handleApplyCoupon = () => {
    if (!selectedPlanForUpgrade) return;
    const basePrice =
      selectedBillingCycle === 'yearly'
        ? selectedPlanForUpgrade.pricing.yearlyPriceBdt
        : selectedPlanForUpgrade.pricing.monthlyPriceBdt;
    const cleanCode = couponInput.trim().toUpperCase();
    const res = validateCoupon(cleanCode, selectedPlanForUpgrade.id, basePrice);
    if (!res.valid) {
      setCouponMsg(
        res.errorBn || (isBn ? 'অবৈধ কুপন কোড' : 'Invalid coupon code')
      );
      setAppliedCouponCode('');
    } else {
      setAppliedCouponCode(cleanCode);
      setCouponMsg(
        isBn
          ? `কুপন প্রয়োগ সফল! ${formatMoneyLocalized(res.discountAmountBdt, 'bn')} ছাড় পেয়েছেন।`
          : `Coupon applied! You saved ${formatMoneyLocalized(res.discountAmountBdt, 'en')}.`
      );
    }
  };

  const handleSubmitUpgradeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanForUpgrade) return;

    if (isReadOnlyDemo) {
      triggerReadOnlyBlock();
      return;
    }

    if (!activeGatewayRealNumber) {
      setFormError(
        isBn
          ? 'এই পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নেই।'
          : 'This payment method is currently unavailable.'
      );
      return;
    }

    if (!senderPhone.trim()) {
      setFormError(
        isBn
          ? `অনুগ্রহ করে আপনার ${activeGateway.labelBn} নম্বর লিখুন।`
          : `Please enter your ${paymentMethod === 'nagad' ? 'Nagad' : 'bKash'} number.`
      );
      return;
    }

    if (!trxId.trim()) {
      setFormError(
        isBn
          ? 'লেনদেনের ট্রানজেকশন আইডি (TrxID) লিখুন।'
          : 'Please enter the transaction ID (TrxID).'
      );
      return;
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      await requestPlanUpgrade({
        planId: selectedPlanForUpgrade.id,
        billingCycle: selectedBillingCycle,
        paymentMethod,
        transactionId: trxId.trim(),
        senderPhone: senderPhone.trim(),
        couponCode: checkoutSummary.appliedCouponCode || undefined,
        discountAmountBdt: checkoutSummary.discountAmountBdt,
        finalAmountBdt: checkoutSummary.finalAmountBdt,
        isRenewal: isRenewalMode,
        notes: notes.trim(),
      });
      setCheckoutStep('thank_you');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'অনুরোধ পাঠাতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
          : 'Could not submit request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const getTierIcon = (tier: SubscriptionPlanTier) => {
    switch (tier) {
      case 'pro_vip':
        return <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" />;
      case 'pro':
        return <Sparkles className="w-5 h-5 text-[#059669]" aria-hidden="true" />;
      default:
        return <Shield className="w-5 h-5 text-[#374151] dark:text-slate-300" aria-hidden="true" />;
    }
  };

  const getStatusBadgeClasses = () => {
    switch (hero.statusKey) {
      case 'expired':
        return 'bg-red-500/20 text-white border border-red-200/40';
      case 'trial':
      case 'pending_only':
        return 'bg-amber-400/25 text-white border border-amber-200/40';
      default:
        return 'bg-white/20 text-white border border-white/30';
    }
  };

  return (
    <div
      data-testid="subscription-view"
      className="space-y-[14px] pb-24 motion-reduce:transition-none"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={isBn ? 'ফিরে যান' : 'Go back'}
              className="w-11 h-11 rounded-[14px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer hover:bg-[#ECFDF5] dark:hover:bg-slate-800 transition-colors motion-reduce:transition-none"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-[20px] sm:text-[22px] font-bold text-[#064E3B] dark:text-emerald-300 leading-tight flex items-center gap-2">
              <Layers className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{isBn ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscription & Plans'}</span>
            </h2>
          </div>
        </div>
      </div>

      {/* 1. CURRENT PLAN HERO CARD */}
      <section
        data-testid="subscription-hero-card"
        className="rounded-[24px] p-[18px] text-white shadow-md space-y-[14px]"
        style={{
          background:
            hero.statusKey === 'expired'
              ? 'linear-gradient(135deg, #7F1D1D 0%, #B91C1C 100%)'
              : 'linear-gradient(135deg, #064E3B 0%, #059669 100%)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-[14px] font-medium text-emerald-100">
              {isBn ? 'বর্তমান প্ল্যান' : 'Current plan'}
            </p>
            <h3
              data-testid="subscription-hero-plan-name"
              className="text-[22px] sm:text-[24px] font-extrabold leading-tight break-words"
            >
              {hero.planName}
            </h3>
            <span
              data-testid="subscription-hero-status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[14px] font-bold mt-1 ${getStatusBadgeClasses()}`}
            >
              {hero.statusKey === 'expired' ? (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : hero.statusKey === 'trial' || hero.statusKey === 'pending_only' ? (
                <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{hero.statusLabel}</span>
            </span>
          </div>

          <div className="text-right shrink-0">
            <div
              data-testid="subscription-hero-price"
              className="text-[24px] font-black leading-none"
            >
              {hero.priceLabel}
            </div>
            <p className="text-[14px] text-emerald-100 mt-1">{hero.cycleLabel}</p>
          </div>
        </div>

        <p className="text-[14px] text-white/95 leading-relaxed">
          {hero.planDescription}
        </p>

        {/* Real expiry / start dates & real days left (never fake countdowns) */}
        {(hero.startDateISO || hero.endDateISO) && (
          <div
            data-testid="subscription-hero-dates"
            className="rounded-[16px] bg-white/12 border border-white/20 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[14px]"
          >
            <div className="space-y-1">
              {hero.startDateISO && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 shrink-0 opacity-90" aria-hidden="true" />
                  <span>
                    {isBn ? 'শুরু: ' : 'Started: '}
                    <strong>{formatDateWithWeekday(hero.startDateISO, lang)}</strong>
                  </span>
                </div>
              )}
              {hero.endDateISO && (
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 shrink-0 opacity-90" aria-hidden="true" />
                  <span>
                    {isBn ? 'মেয়াদ: ' : 'Expires: '}
                    <strong>{formatDateWithWeekday(hero.endDateISO, lang)}</strong>
                  </span>
                </div>
              )}
            </div>

            {hero.daysRemaining !== null && (
              <div className="px-3 py-1.5 rounded-[12px] bg-white/20 font-bold whitespace-nowrap self-start sm:self-center">
                {hero.daysRemaining === 0 && hero.statusKey === 'expired'
                  ? isBn
                    ? 'মেয়াদ শেষ'
                    : 'Expired'
                  : isBn
                  ? `বাকি ${formatNumLocalized(hero.daysRemaining, 'bn')} দিন`
                  : `${hero.daysRemaining} ${hero.daysRemaining === 1 ? 'day' : 'days'} left`}
              </div>
            )}
          </div>
        )}

        {/* Usage Summary Grid (real saved counts) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {[
            { label: isBn ? 'বেতন' : 'Salary', count: salaryCount, quota: getQuotaLabel('salary') },
            { label: isBn ? 'ওভারটাইম' : 'Overtime', count: overtimeCount, quota: getQuotaLabel('overtime') },
            { label: isBn ? 'ভল্ট' : 'Vault', count: vaultCount, quota: getQuotaLabel('vault') },
            { label: isBn ? 'যোগাযোগ' : 'Contacts', count: contactCount, quota: getQuotaLabel('contacts') },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-[16px] bg-white/12 border border-white/15 px-3 py-2.5"
            >
              <div className="text-[14px] text-emerald-100 leading-snug">{item.label}</div>
              <div className="text-[15px] font-bold text-white mt-0.5 leading-snug">
                {formatNumLocalized(item.count, lang)}{' '}
                <span className="font-normal text-white/80">/ {item.quota}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Free-for-all honesty banner (ONLY when app is completely free for everyone) */}
      {hero.showFreeForAllBanner && (
        <div
          data-testid="subscription-free-all-banner"
          className="rounded-[24px] p-[18px] bg-[#ECFDF5] dark:bg-emerald-950/30 border border-[#D1FAE5] dark:border-emerald-800/60 flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[14px] text-[#064E3B] dark:text-emerald-200 leading-relaxed">
            <strong>{isBn ? 'সম্পূর্ণ ফ্রি:' : 'Completely free:'}</strong>{' '}
            {isBn
              ? 'বর্তমানে কোনো পেইড প্ল্যান চালু নেই। আপনি সব সুবিধা বিনামূল্যে ব্যবহার করতে পারবেন।'
              : 'No paid plan is currently active. Every feature is free to use.'}
          </p>
        </div>
      )}

      {/* 5. TRIAL STATE CARD (only if a real trial/complimentary record exists) */}
      {hero.isTrial && (
        <section
          data-testid="subscription-trial-card"
          className="rounded-[24px] p-[18px] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2"
        >
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold text-[16px]">
            <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span>{isBn ? 'ট্রায়াল সময়কাল চলছে' : 'Trial period active'}</span>
          </div>
          <p className="text-[14px] text-amber-900 dark:text-amber-100 leading-relaxed">
            {hero.trialAfterNote}
          </p>
        </section>
      )}

      {/* Pending TrxID Verification Card (NEVER shows active before verification) */}
      {hero.pendingRequest && (
        <section
          data-testid="subscription-pending-card"
          className="rounded-[24px] p-[18px] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold text-[16px]">
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>{isBn ? 'পেমেন্ট যাচাই চলছে' : 'Payment verification pending'}</span>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-200/80 dark:bg-amber-900/70 text-amber-900 dark:text-amber-100 text-[14px] font-bold">
              {isBn ? 'যাচাই চলছে' : 'Pending'}
            </span>
          </div>
          <p className="text-[14px] text-amber-900 dark:text-amber-100 leading-relaxed">
            {isBn
              ? 'আপনার জমা দেওয়া TrxID অ্যাডমিন যাচাই করার পর প্ল্যানটি সক্রিয় হবে।'
              : 'Your submitted TrxID is being reviewed. The plan activates only after verification.'}
          </p>
          <div className="text-[14px] text-amber-900/90 dark:text-amber-200 space-y-0.5 break-all">
            <div>
              {isBn ? 'মাধ্যম: ' : 'Method: '}
              <strong>
                {hero.pendingRequest.paymentMethod === 'bkash'
                  ? isBn
                    ? 'বিকাশ'
                    : 'bKash'
                  : hero.pendingRequest.paymentMethod === 'nagad'
                  ? isBn
                    ? 'নগদ'
                    : 'Nagad'
                  : hero.pendingRequest.paymentMethod}
              </strong>
              {' • '}
              <strong>
                {formatMoneyLocalized(
                  hero.pendingRequest.finalAmountBdt ?? hero.pendingRequest.amountBdt,
                  lang
                )}
              </strong>
            </div>
            <div>
              TrxID: <strong className="font-mono">{hero.pendingRequest.transactionId}</strong>
            </div>
          </div>
        </section>
      )}

      {/* 3. BUY/RENEW CONFIGURATION HONESTY NOTE (when paid plans are live but payment isn't configured) */}
      {paidPlansAreLive && !hasAnyRealPaymentMethod && (
        <div
          data-testid="subscription-payment-unconfigured-note"
          className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[14px] text-[#374151] dark:text-slate-200 leading-relaxed">
            {isBn
              ? 'অনলাইন পেমেন্ট মাধ্যম এখনো সেট করা হয়নি। পেমেন্ট মাধ্যম চালু হলে এখান থেকেই প্ল্যান নেওয়া বা রিনিউ করা যাবে।'
              : 'Payment methods are not configured yet. Upgrading and renewal will appear here once payment setup is complete.'}
          </p>
        </div>
      )}

      {/* 2. FREE-MODE INCLUDED FEATURES (avoids 3 identical ৳0 cards when paid plans are OFF) */}
      {!paidPlansAreLive && featureRows.length > 0 && (
        <section
          data-testid="subscription-free-features-card"
          className="rounded-[24px] p-[18px] sm:p-5 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-[18px] font-bold text-[#064E3B] dark:text-emerald-300">
              {isBn ? 'বিনামূল্যে অন্তর্ভুক্ত সুবিধাসমূহ' : 'Features included for free'}
            </h3>
            <span className="px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 border border-[#D1FAE5] dark:border-emerald-800/60 text-[#064E3B] dark:text-emerald-300 text-[13px] font-bold">
              {isBn ? 'সব চালু • ৳০' : 'All unlocked • ৳0'}
            </span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {featureRows.map((row) => (
              <li
                key={row.featureKey}
                className="rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800/55 border border-[#D1FAE5]/70 dark:border-slate-700/70 px-3 py-2.5 flex items-center gap-2 text-[14px] font-medium text-[#1F2937] dark:text-slate-100"
              >
                <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{isBn ? row.nameBn : row.nameEn}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 2. PLAN COMPARE (Cards / Table Toggle — only when paid plans are live) */}
      {paidPlansAreLive && (
      <section className="space-y-[14px]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-[18px] font-bold text-[#064E3B] dark:text-emerald-300">
            {isBn ? 'প্ল্যান তুলনা' : 'Compare plans'}
          </h3>

          <div
            role="tablist"
            aria-label={isBn ? 'প্ল্যান দেখার ধরন' : 'Plan comparison view'}
            className="inline-grid grid-cols-2 p-1 rounded-[16px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 self-start sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={compareMode === 'cards'}
              data-testid="sub-view-cards"
              onClick={() => setCompareMode('cards')}
              className={`min-h-[44px] px-4 rounded-[12px] text-[14px] font-bold transition-colors motion-reduce:transition-none cursor-pointer ${
                compareMode === 'cards'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800'
              }`}
            >
              {isBn ? 'কার্ড ভিউ' : 'Cards'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={compareMode === 'table'}
              data-testid="sub-view-table"
              onClick={() => setCompareMode('table')}
              className={`min-h-[44px] px-4 rounded-[12px] text-[14px] font-bold transition-colors motion-reduce:transition-none cursor-pointer ${
                compareMode === 'table'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800'
              }`}
            >
              {isBn ? 'তুলনা টেবিল' : 'Table'}
            </button>
          </div>
        </div>

        {/* Cards View (stacked on 375px, 3-col on desktop) */}
        {compareMode === 'cards' && (
          <div
            data-testid="sub-plan-cards"
            className="grid grid-cols-1 lg:grid-cols-3 gap-[14px]"
          >
            {publishedPlans.map((plan) => {
              const isCurrent = effectiveCurrentPlanId === plan.id && isSubscriptionSystemEnabled;
              const adminBadge = isSubscriptionSystemEnabled
                ? getPlanBadgeIfAdminSet(plan, lang)
                : '';
              const action = getRespectfulPlanAction({
                isCurrent,
                plan,
                currentPlanTier: effectiveCurrentTier,
                isSystemEnabled: isSubscriptionSystemEnabled,
                hasRealPaymentMethod: hasAnyRealPaymentMethod,
                lang,
              });

              const displayMonthly = isSubscriptionSystemEnabled
                ? plan.pricing?.monthlyPriceBdt ?? plan.priceBDT
                : 0;
              const displayYearly = isSubscriptionSystemEnabled
                ? plan.pricing?.yearlyPriceBdt ?? 0
                : 0;

              return (
                <article
                  key={plan.id}
                  data-testid={`plan-card-${plan.id}`}
                  className={`rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border flex flex-col justify-between gap-[14px] ${
                    isCurrent
                      ? 'border-[#059669] ring-1 ring-[#059669]/30'
                      : 'border-[#D1FAE5] dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {getTierIcon(plan.tier)}
                        <h4 className="text-[17px] font-bold text-[#064E3B] dark:text-slate-100 leading-snug">
                          {isBn ? plan.nameBn : plan.nameEn}
                        </h4>
                      </div>
                      {adminBadge && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[14px] font-bold shrink-0">
                          {adminBadge}
                        </span>
                      )}
                    </div>

                    <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                      {isBn ? plan.descriptionBn : plan.descriptionEn}
                    </p>

                    <div className="py-3 border-y border-[#D1FAE5] dark:border-slate-800">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[24px] font-black text-[#064E3B] dark:text-white">
                          {displayMonthly === 0
                            ? isBn
                              ? 'ফ্রি (৳০)'
                              : 'Free (৳0)'
                            : formatMoneyLocalized(displayMonthly, lang)}
                        </span>
                        {displayMonthly > 0 && (
                          <span className="text-[14px] text-[#374151] dark:text-slate-300">
                            {isBn ? '/ মাস' : '/ month'}
                          </span>
                        )}
                      </div>
                      {displayMonthly > 0 && displayYearly > 0 && (
                        <p className="text-[14px] text-[#059669] dark:text-emerald-400 font-medium mt-1">
                          {isBn
                            ? `বার্ষিক: ${formatMoneyLocalized(displayYearly, 'bn')} / বছর`
                            : `Yearly: ${formatMoneyLocalized(displayYearly, 'en')} / year`}
                        </p>
                      )}
                    </div>

                    {/* Unified Feature List (exact same source as Compare Table!) */}
                    <ul className="space-y-2">
                      {featureRows.map((row) => {
                        const cell = row.cellsByPlanId[plan.id];
                        const isIncluded = cell && cell.status !== 'excluded';
                        return (
                          <li
                            key={row.featureKey}
                            className="flex items-start justify-between gap-2 text-[14px] leading-snug"
                          >
                            <span
                              className={
                                isIncluded
                                  ? 'flex items-start gap-2 text-[#1F2937] dark:text-slate-200'
                                  : 'flex items-start gap-2 text-[#6B7280] dark:text-slate-400'
                              }
                            >
                              <span
                                aria-hidden="true"
                                className={`font-bold shrink-0 w-4 text-center ${
                                  isIncluded
                                    ? 'text-[#059669] dark:text-emerald-400'
                                    : 'text-[#6B7280] dark:text-slate-500'
                                }`}
                              >
                                {cell?.symbol || '—'}
                              </span>
                              <span>{isBn ? row.nameBn : row.nameEn}</span>
                            </span>
                            <span className="text-[#374151] dark:text-slate-300 font-semibold shrink-0 text-right">
                              {isBn ? cell?.quotaBn : cell?.quotaEn}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Action button (no dead buttons, respectful copy) */}
                  <div className="pt-2">
                    {action.disabled ? (
                      <div
                        data-testid={`plan-action-${plan.id}`}
                        className={`w-full min-h-[48px] px-4 rounded-[14px] text-[14px] font-bold flex items-center justify-center gap-1.5 text-center ${
                          action.mode === 'current_free' || action.mode === 'free_mode'
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-300 border border-[#D1FAE5] dark:border-emerald-800/60'
                            : 'bg-slate-100 dark:bg-slate-800 text-[#374151] dark:text-slate-300'
                        }`}
                      >
                        {(action.mode === 'current_free' || action.mode === 'free_mode') && (
                          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>{action.label}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid={`plan-action-${plan.id}`}
                        onClick={() => handleOpenUpgradeModal(plan, action.mode === 'renew')}
                        className="w-full min-h-[48px] px-4 rounded-[14px] text-[14px] font-bold text-white bg-[#059669] hover:bg-[#064E3B] transition-colors motion-reduce:transition-none flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {action.mode === 'renew' ? (
                          <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : null}
                        <span>{action.label}</span>
                        {action.mode === 'upgrade' ? (
                          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : null}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Table View (scrolls horizontally INSIDE its card only) */}
        {compareMode === 'table' && (
          <div
            data-testid="sub-plan-table-card"
            className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700"
          >
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[540px] border-collapse text-[14px]">
                <thead>
                  <tr className="border-b border-[#D1FAE5] dark:border-slate-700">
                    <th className="text-left py-3 pr-3 font-bold text-[#064E3B] dark:text-emerald-300">
                      {isBn ? 'ফিচার' : 'Feature'}
                    </th>
                    {publishedPlans.map((plan) => (
                      <th
                        key={plan.id}
                        className="text-center py-3 px-2 font-bold text-[#064E3B] dark:text-emerald-300 whitespace-nowrap"
                      >
                        <div>{isBn ? plan.nameBn : plan.nameEn}</div>
                        <div className="text-[14px] font-semibold text-[#374151] dark:text-slate-300 mt-0.5">
                          {!isSubscriptionSystemEnabled || plan.pricing?.isFree
                            ? isBn
                              ? '৳০'
                              : '৳0'
                            : `${formatMoneyLocalized(plan.pricing.monthlyPriceBdt, lang)}/${isBn ? 'মাস' : 'mo'}`}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D1FAE5]/70 dark:divide-slate-800">
                  {featureRows.map((row) => (
                    <tr key={row.featureKey}>
                      <td className="py-3 pr-3 font-medium text-[#1F2937] dark:text-slate-200">
                        {isBn ? row.nameBn : row.nameEn}
                      </td>
                      {publishedPlans.map((plan) => {
                        const cell = row.cellsByPlanId[plan.id];
                        const included = cell && cell.status !== 'excluded';
                        return (
                          <td
                            key={plan.id}
                            data-testid={`table-cell-${row.featureKey}-${plan.id}`}
                            className="py-3 px-2 text-center whitespace-nowrap"
                          >
                            <span
                              className={
                                included
                                  ? 'inline-flex items-center gap-1 font-semibold text-[#064E3B] dark:text-emerald-300'
                                  : 'inline-flex items-center gap-1 font-medium text-[#6B7280] dark:text-slate-400'
                              }
                            >
                              <span aria-hidden="true">{cell?.symbol || '—'}</span>
                              <span>{isBn ? cell?.quotaBn : cell?.quotaEn}</span>
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      )}

      {/* 4. PAYMENT HISTORY (real PayVerify & saved records only; clean empty state) */}
      <section
        data-testid="subscription-payment-history"
        className="rounded-[24px] p-[18px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-bold text-[#064E3B] dark:text-emerald-300 flex items-center gap-2">
            <Receipt className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{isBn ? 'পেমেন্ট ইতিহাস' : 'Payment history'}</span>
          </h3>
          {paymentHistory.length + payverifySessions.length > 0 && (
            <span className="text-[14px] font-semibold text-[#374151] dark:text-slate-300">
              {formatNumLocalized(paymentHistory.length + payverifySessions.length, lang)}{' '}
              {isBn ? 'টি রেকর্ড' : 'records'}
            </span>
          )}
        </div>

        {payverifySessions.length > 0 && (
          <ul className="divide-y divide-[#D1FAE5]/80 dark:divide-slate-800">
            {payverifySessions.map((s) => {
              const badgeCls =
                s.status === 'verified'
                  ? 'bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300'
                  : s.status === 'pending_verification'
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                  : s.status === 'rejected' || s.status === 'cancelled' || s.status === 'expired'
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
              const statusText =
                s.status === 'verified'
                  ? isBn
                    ? 'যাচাইকৃত ও সক্রিয়'
                    : 'Verified'
                  : s.status === 'pending_verification'
                  ? isBn
                    ? 'যাচাই চলছে'
                    : 'Pending'
                  : s.status === 'cancelled'
                  ? isBn
                    ? 'বাতিল'
                    : 'Cancelled'
                  : s.status === 'expired'
                  ? isBn
                    ? 'মেয়াদ শেষ'
                    : 'Expired'
                  : s.status === 'rejected'
                  ? isBn
                    ? 'প্রত্যাখ্যাত'
                    : 'Rejected'
                  : isBn
                  ? 'অপেক্ষমাণ'
                  : 'Created';
              return (
                <li
                  key={s.sessionId}
                  data-testid={`payverify-history-row-${s.sessionId}`}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[15px] font-bold text-[#1F2937] dark:text-slate-100">
                      {isBn ? s.planNameBn : s.planNameEn} · {formatMoneyLocalized(s.amountBdt, lang)}
                    </div>
                    <div className="text-[13px] text-[#374151] dark:text-slate-300 font-mono break-all">
                      {s.createdAt.slice(0, 10)} · {s.orderId}
                      {s.transactionId ? ` · TrxID: ${s.transactionId}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-bold ${badgeCls}`}>
                      {statusText}
                    </span>
                    {s.status === 'verified' && (
                      <button
                        type="button"
                        onClick={() => handleDownloadPayVerifyReceipt(s)}
                        className="min-h-[38px] px-3 rounded-xl bg-[#059669] hover:bg-[#064E3B] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isBn ? 'রসিদ' : 'Receipt'}</span>
                      </button>
                    )}
                    {s.status === 'created' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayverifyJustCreated(false);
                          setActivePayVerifySession(s);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[#059669] text-[#059669] dark:text-emerald-400 text-[13px] font-bold cursor-pointer"
                      >
                        {isBn ? 'খুলুন' : 'Resume'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {paymentHistory.length === 0 && payverifySessions.length === 0 ? (
          <div
            data-testid="payment-history-empty"
            className="rounded-[16px] bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 px-4 py-6 text-center space-y-1.5"
          >
            <CreditCard className="w-7 h-7 mx-auto text-[#059669] dark:text-emerald-400" aria-hidden="true" />
            <p className="text-[15px] font-bold text-[#064E3B] dark:text-slate-100">
              {isBn ? 'এখনো কোনো পেমেন্ট রেকর্ড নেই' : 'No payment records yet'}
            </p>
            <p className="text-[14px] text-[#374151] dark:text-slate-300">
              {isBn
                ? 'পেমেন্ট জমা দিলে তারিখ, পরিমাণ ও যাচাই অবস্থা এখানে দেখা যাবে।'
                : 'Submitted payments and their verification status will appear here.'}
            </p>
          </div>
        ) : paymentHistory.length > 0 ? (
          <ul className="divide-y divide-[#D1FAE5]/80 dark:divide-slate-800">
            {paymentHistory.map((item) => (
              <li
                key={item.id}
                data-testid={`payment-row-${item.id}`}
                className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[15px] font-bold text-[#1F2937] dark:text-slate-100">
                    {isBn ? item.planNameBn : item.planNameEn}
                    {' • '}
                    {formatMoneyLocalized(item.amountBdt, lang)}
                  </div>
                  <div className="text-[14px] text-[#374151] dark:text-slate-300">
                    {item.dateISO ? formatDateWithWeekday(item.dateISO, lang) : '—'}
                    {' • '}
                    {isBn ? item.methodLabelBn : item.methodLabelEn}
                    {item.transactionId ? ` • TrxID: ${item.transactionId}` : ''}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-[14px] font-bold shrink-0 self-start sm:self-center ${
                    item.status === 'approved'
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300'
                      : item.status === 'rejected'
                      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {isBn ? item.statusLabelBn : item.statusLabelEn}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* 3-Step Checkout Modal (only opened when paid plans are live & real payment number configured) */}
      {selectedPlanForUpgrade && canPurchaseOrRenew && (
        <div
          data-testid="subscription-checkout-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto"
        >
          <div className="bg-[#FFFBF2] dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-700 rounded-[24px] w-full max-w-md p-[18px] shadow-2xl space-y-4 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {getTierIcon(selectedPlanForUpgrade.tier)}
                <h4 className="text-[18px] font-bold text-[#064E3B] dark:text-slate-100 truncate">
                  {checkoutStep === 'payment'
                    ? isBn
                      ? 'পেমেন্ট তথ্য'
                      : 'Payment details'
                    : checkoutStep === 'thank_you'
                    ? isBn
                      ? 'অনুরোধ গৃহীত'
                      : 'Request received'
                    : isRenewalMode
                    ? isBn
                      ? `${selectedPlanForUpgrade.nameBn} রিনিউ`
                      : `Renew ${selectedPlanForUpgrade.nameEn}`
                    : isBn
                    ? `${selectedPlanForUpgrade.nameBn} অর্ডার`
                    : `Order ${selectedPlanForUpgrade.nameEn}`}
                </h4>
              </div>
              <button
                type="button"
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                onClick={handleCloseUpgradeModal}
                className="w-11 h-11 rounded-[12px] text-[#374151] dark:text-slate-300 hover:bg-[#ECFDF5] dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {checkoutStep === 'order' && (
              <div data-testid="checkout-step-order" className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="checkout-cycle-monthly"
                    onClick={() => setSelectedBillingCycle('monthly')}
                    className={`min-h-[56px] p-3 rounded-[16px] border-2 text-[14px] text-center cursor-pointer transition-colors motion-reduce:transition-none ${
                      selectedBillingCycle === 'monthly'
                        ? 'border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-200 font-bold'
                        : 'border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-300 font-semibold'
                    }`}
                  >
                    <div>{isBn ? 'মাসিক' : 'Monthly'}</div>
                    <div className="text-[16px] font-black mt-0.5">
                      {formatMoneyLocalized(selectedPlanForUpgrade.pricing.monthlyPriceBdt, lang)}
                    </div>
                  </button>
                  <button
                    type="button"
                    data-testid="checkout-cycle-yearly"
                    onClick={() => setSelectedBillingCycle('yearly')}
                    className={`min-h-[56px] p-3 rounded-[16px] border-2 text-[14px] text-center cursor-pointer transition-colors motion-reduce:transition-none ${
                      selectedBillingCycle === 'yearly'
                        ? 'border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-200 font-bold'
                        : 'border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-300 font-semibold'
                    }`}
                  >
                    <div>{isBn ? 'বার্ষিক' : 'Yearly'}</div>
                    <div className="text-[16px] font-black mt-0.5">
                      {formatMoneyLocalized(selectedPlanForUpgrade.pricing.yearlyPriceBdt, lang)}
                    </div>
                  </button>
                </div>

                {/* Coupon */}
                <div className="rounded-[16px] p-3 bg-white dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-2">
                  <label className="text-[14px] font-bold text-[#064E3B] dark:text-slate-200 flex items-center gap-1.5">
                    <Tag className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                    <span>{isBn ? 'কুপন কোড (ঐচ্ছিক)' : 'Coupon code (optional)'}</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      data-testid="checkout-coupon-input"
                      placeholder={isBn ? 'কুপন লিখুন' : 'Enter code'}
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponMsg('');
                        if (!e.target.value.trim()) setAppliedCouponCode('');
                      }}
                      className="flex-1 min-w-0 min-h-[44px] px-3 rounded-[12px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-900 font-mono font-bold text-[14px] text-[#1F2937] dark:text-slate-100 uppercase"
                    />
                    <button
                      type="button"
                      data-testid="checkout-apply-coupon-btn"
                      onClick={handleApplyCoupon}
                      className="min-h-[44px] px-4 rounded-[12px] bg-[#059669] hover:bg-[#064E3B] text-white font-bold text-[14px] shrink-0 cursor-pointer"
                    >
                      {isBn ? 'প্রয়োগ' : 'Apply'}
                    </button>
                  </div>
                  {couponMsg && (
                    <p
                      data-testid="checkout-coupon-message"
                      className={`text-[14px] font-medium ${
                        checkoutSummary.appliedCouponCode
                          ? 'text-[#059669] dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {couponMsg}
                    </p>
                  )}
                </div>

                {/* Summary */}
                <div className="rounded-[16px] p-3 bg-white dark:bg-slate-800/70 border border-[#D1FAE5] dark:border-slate-700 space-y-1.5 text-[14px]">
                  <div className="flex justify-between text-[#374151] dark:text-slate-300">
                    <span>{isBn ? 'মূল ফি' : 'Base fee'}</span>
                    <span className={checkoutSummary.discountAmountBdt > 0 ? 'line-through' : 'font-bold'}>
                      {formatMoneyLocalized(checkoutSummary.originalAmountBdt, lang)}
                    </span>
                  </div>
                  {checkoutSummary.appliedCouponCode && checkoutSummary.discountAmountBdt > 0 && (
                    <div className="flex justify-between text-[#059669] dark:text-emerald-400 font-bold">
                      <span>{isBn ? `ছাড় (${checkoutSummary.appliedCouponCode})` : `Discount (${checkoutSummary.appliedCouponCode})`}</span>
                      <span>-{formatMoneyLocalized(checkoutSummary.discountAmountBdt, lang)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-2 border-t border-[#D1FAE5] dark:border-slate-700 text-[16px] font-black text-[#064E3B] dark:text-white">
                    <span>{isBn ? 'মোট' : 'Total'}</span>
                    <span data-testid="checkout-order-total">
                      {formatMoneyLocalized(checkoutSummary.finalAmountBdt, lang)}
                    </span>
                  </div>
                </div>

                {formError && checkoutStep === 'order' && (
                  <div className="p-3 rounded-[14px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-[14px] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="checkout-proceed-payment-btn"
                  disabled={isCreatingPayVerifySession}
                  onClick={() => {
                    setFormError('');
                    if (isPayVerifyReady && selectedPlanForUpgrade) {
                      handleCreatePayVerifySession({
                        plan: selectedPlanForUpgrade,
                        billingCycle: selectedBillingCycle,
                        originalAmountBdt: checkoutSummary.originalAmountBdt,
                        discountAmountBdt: checkoutSummary.discountAmountBdt,
                        amountBdt: checkoutSummary.finalAmountBdt,
                        couponCode: checkoutSummary.appliedCouponCode || null,
                        isRenewal: isRenewalMode,
                      });
                      return;
                    }
                    setCheckoutStep('payment');
                  }}
                  className="w-full min-h-[48px] px-4 rounded-[14px] text-[15px] font-bold text-white bg-[#059669] hover:bg-[#064E3B] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {isCreatingPayVerifySession
                      ? isBn
                        ? 'পেমেন্ট সেশন তৈরি হচ্ছে...'
                        : 'Creating session...'
                      : isBn
                      ? 'পরবর্তী ধাপ: পেমেন্ট'
                      : 'Continue to payment'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {checkoutStep === 'payment' && (
              <form
                data-testid="checkout-step-payment"
                onSubmit={handleSubmitUpgradeRequest}
                className="space-y-4"
              >
                <div className="rounded-[18px] p-4 bg-[#064E3B] text-white flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[14px] text-emerald-100">
                      {isBn ? 'পরিশোধযোগ্য পরিমাণ' : 'Amount to send'} ({generateSubscriptionOrderNumber(selectedPlanForUpgrade.id, selectedBillingCycle)})
                    </div>
                    <div data-testid="payment-payable-amount" className="text-[26px] font-black mt-0.5">
                      {formatMoneyLocalized(checkoutSummary.finalAmountBdt, lang)}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="payment-copy-amount-btn"
                    onClick={() => handleCopyText(String(checkoutSummary.finalAmountBdt), 'amount')}
                    className="min-h-[44px] px-3 rounded-[12px] bg-white/20 hover:bg-white/30 text-white text-[14px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedField === 'amount' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedField === 'amount' ? (isBn ? 'কপি' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>

                {/* Only render methods with real admin-configured numbers */}
                <div className={`grid gap-2.5 ${configuredMethods.bkash.enabled && configuredMethods.nagad.enabled ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {configuredMethods.bkash.enabled && (
                    <button
                      type="button"
                      data-testid="payment-method-bkash"
                      onClick={() => setPaymentMethod('bkash')}
                      className={`min-h-[48px] px-3 rounded-[14px] border-2 text-[15px] font-bold cursor-pointer ${
                        paymentMethod === 'bkash'
                          ? 'border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-200'
                          : 'border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-300'
                      }`}
                    >
                      {isBn ? 'বিকাশ' : 'bKash'}
                    </button>
                  )}
                  {configuredMethods.nagad.enabled && (
                    <button
                      type="button"
                      data-testid="payment-method-nagad"
                      onClick={() => setPaymentMethod('nagad')}
                      className={`min-h-[48px] px-3 rounded-[14px] border-2 text-[15px] font-bold cursor-pointer ${
                        paymentMethod === 'nagad'
                          ? 'border-[#059669] bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-200'
                          : 'border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#374151] dark:text-slate-300'
                      }`}
                    >
                      {isBn ? 'নগদ' : 'Nagad'}
                    </button>
                  )}
                </div>

                {/* Configured Real Number Box */}
                <div className="rounded-[16px] p-3 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[14px] text-[#374151] dark:text-slate-300">
                      {isBn ? 'এই নম্বরে Send Money করুন' : 'Send Money to this number'}
                    </div>
                    <div
                      data-testid="payment-merchant-number"
                      className="text-[17px] font-mono font-black text-[#064E3B] dark:text-white select-all"
                    >
                      {activeGatewayRealNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="payment-copy-number-btn"
                    onClick={() => handleCopyText(activeGatewayRealNumber, 'number')}
                    className="min-h-[44px] px-3 rounded-[12px] bg-[#059669] text-white text-[14px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedField === 'number' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedField === 'number' ? (isBn ? 'কপি' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <label htmlFor="checkout-sender-phone" className="text-[14px] font-bold text-[#064E3B] dark:text-slate-200 block">
                    {isBn
                      ? `আপনার ${activeGateway.labelBn} নম্বর`
                      : `Your ${paymentMethod === 'nagad' ? 'Nagad' : 'bKash'} number`}
                  </label>
                  <input
                    id="checkout-sender-phone"
                    data-testid="payment-sender-phone-input"
                    type="tel"
                    inputMode="numeric"
                    required
                    placeholder={isBn ? 'আপনার ১১ ডিজিটের নম্বর' : 'Your 11-digit number'}
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-mono font-bold text-[#1F2937] dark:text-white"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="checkout-trx-id" className="text-[14px] font-bold text-[#064E3B] dark:text-slate-200 block">
                    {isBn ? 'ট্রানজেকশন আইডি (TrxID)' : 'Transaction ID (TrxID)'}
                  </label>
                  <input
                    id="checkout-trx-id"
                    data-testid="payment-trxid-input"
                    type="text"
                    required
                    placeholder={isBn ? 'পেমেন্টের পর প্রাপ্ত TrxID' : 'TrxID from receipt'}
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-600 bg-white dark:bg-slate-800 text-[15px] font-mono font-bold text-[#1F2937] dark:text-white uppercase"
                  />
                </div>

                <input
                  type="text"
                  aria-label={isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Note (optional)'}
                  placeholder={isBn ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Note (optional)'}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[14px] text-[#1F2937] dark:text-slate-200"
                />

                {formError && (
                  <div className="p-3 rounded-[14px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-[14px] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="submit"
                    data-testid="payment-confirm-submit-btn"
                    disabled={isSubmitting}
                    className="w-full min-h-[48px] px-4 rounded-[14px] text-[15px] font-bold text-white bg-[#059669] hover:bg-[#064E3B] disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting
                      ? isBn
                        ? 'জমা দেওয়া হচ্ছে...'
                        : 'Submitting...'
                      : isBn
                      ? 'যাচাইয়ের জন্য জমা দিন'
                      : 'Submit for verification'}
                  </button>
                  <button
                    type="button"
                    data-testid="payment-back-to-order-btn"
                    onClick={() => {
                      setFormError('');
                      setCheckoutStep('order');
                    }}
                    className="w-full min-h-[44px] text-[14px] font-semibold text-[#374151] dark:text-slate-300 cursor-pointer"
                  >
                    {isBn ? 'আগের ধাপে ফিরে যান' : 'Back to order summary'}
                  </button>
                </div>
              </form>
            )}

            {checkoutStep === 'thank_you' && (
              <div data-testid="checkout-step-thank-you" className="py-4 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                  <Clock className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="space-y-2">
                  <h5 className="text-[19px] font-bold text-[#064E3B] dark:text-slate-100">
                    {isBn ? 'যাচাই চলছে' : 'Verification pending'}
                  </h5>
                  <p className="text-[14px] text-[#374151] dark:text-slate-300 leading-relaxed">
                    {isBn
                      ? `আপনার পেমেন্ট তথ্য (TrxID: ${trxId}) জমা হয়েছে। অ্যাডমিন যাচাই করে নিশ্চিত করলে ${selectedPlanForUpgrade.nameBn} সক্রিয় হবে।`
                      : `Your payment info (TrxID: ${trxId}) has been received. ${selectedPlanForUpgrade.nameEn} activates only after verification.`}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="checkout-thank-you-done-btn"
                  onClick={handleCloseUpgradeModal}
                  className="w-full min-h-[48px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[15px] font-bold cursor-pointer"
                >
                  {isBn ? 'ঠিক আছে' : 'Done'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Dedicated full-screen mobile-first PayVerify Payment Page (NO footer credit) */}
      {activePayVerifySession && (
        <PayVerifyPaymentPage
          session={activePayVerifySession}
          lang={lang}
          justCreated={payverifyJustCreated}
          isCreatingFresh={isCreatingPayVerifySession}
          onSessionUpdated={(updated) => {
            setActivePayVerifySession(updated);
            setPayverifySessions((prev) => [
              updated,
              ...prev.filter((s) => s.sessionId !== updated.sessionId),
            ]);
            if (updated.status === 'verified') {
              loadPayVerifyState();
            }
          }}
          onBack={() => {
            setActivePayVerifySession(null);
            setPayverifyJustCreated(false);
            loadPayVerifyState();
          }}
          onBuyAgain={async () => {
            if (lastPayVerifyParams) {
              await handleCreatePayVerifySession(lastPayVerifyParams);
            } else {
              setActivePayVerifySession(null);
            }
          }}
        />
      )}
    </div>
  );
};
