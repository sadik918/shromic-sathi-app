import React, { useMemo, useState, useEffect } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Crown,
  Download,
  Edit2,
  Eye,
  Gift,
  Layers,
  Plus,
  Power,
  Save,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import type { AdminDashboardChartsData } from '../utils/adminSystemHelpers';
import {
  APP_FEATURE_CATALOG,
  DEFAULT_SUBSCRIPTION_PLANS,
  formatBdtPrice,
  getBengaliPlanName,
  normalizeGatewayPhoneNumber,
  toBengaliDigits,
  validatePlanInput,
  type CouponCode,
  type FeatureKey,
  type SubscriptionPlan,
  type SubscriptionPlanTier,
} from '../utils/subscriptionLogic';
import { isRealPaymentNumber } from '../utils/subscriptionV2';

interface AdminSubscriptionSectionProps {
  effectiveRole: string | null;
  actorUid: string;
  actorName: string;
  lang: 'bn' | 'en';
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  recordAudit: (params: {
    actionType: any;
    targetId: string;
    targetLabel: string;
    reason: string;
    metadata?: Record<string, any>;
  }) => any;
  directoryUsers?: Array<{ uid: string; displayName: string; email: string }>;
  requestSensitiveReauth?: (actionLabel: string, onAuthorized: () => void | Promise<void>) => void;
  totalUsersCount?: number;
  adminCharts?: AdminDashboardChartsData;
  onExportReport?: () => void;
}

const TOOLTIP_STYLE: React.CSSProperties = {
  borderRadius: '14px',
  border: '1px solid rgba(148, 163, 184, 0.25)',
  backgroundColor: 'rgba(15, 23, 42, 0.96)',
  color: '#f8fafc',
  fontSize: '12px',
  fontWeight: 600,
  padding: '8px 12px',
  boxShadow: '0 10px 25px -8px rgba(15, 23, 42, 0.4)',
};

const CORE_PLAN_IDS = ['starter_free', 'pro', 'pro_vip'];

export const AdminSubscriptionSection: React.FC<AdminSubscriptionSectionProps> = ({
  effectiveRole,
  lang,
  showToast,
  showError,
  recordAudit,
  directoryUsers = [],
  requestSensitiveReauth,
  totalUsersCount,
  adminCharts,
  onExportReport,
}) => {
  const {
    subscriptionConfig,
    subscriptionPlans,
    updateGlobalSubscriptionConfig,
    saveSubscriptionPlan,
    deleteSubscriptionPlan,
    adminAssignUserPlan,
    adminProcessPaymentRequest,
    userSubscription,
    coupons,
    saveCoupon,
    deleteCoupon,
  } = useData();

  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? toBengaliDigits(n) : String(n));
  const isSuperAdmin = effectiveRole === 'super_admin';
  const isAdmin = effectiveRole === 'admin' || isSuperAdmin;

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/75 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  // Active sub-tab in Admin Subscriptions
  const [subTab, setSubTab] = useState<'plans' | 'matrix' | 'coupons' | 'requests' | 'assign'>('plans');

  // Coupon Edit / Create State
  const [editingCoupon, setEditingCoupon] = useState<CouponCode | null>(null);
  const [isSavingCoupon, setIsSavingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<
    { type: 'plan'; item: SubscriptionPlan } | { type: 'coupon'; item: CouponCode } | null
  >(null);
  const [isDeletingTarget, setIsDeletingTarget] = useState(false);

  // Plan Edit / Create Modal State
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [previewPlan, setPreviewPlan] = useState<SubscriptionPlan | null>(null);
  const [planFormError, setPlanFormError] = useState('');
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [newBenefitInput, setNewBenefitInput] = useState('');

  // User Assignment State
  const [assignTargetUid, setAssignTargetUid] = useState('current');
  const [assignPlanId, setAssignPlanId] = useState('pro');
  const [assignCycle, setAssignCycle] = useState<'monthly' | 'yearly' | 'lifetime'>('monthly');
  const [assignCustomDaysRemaining, setAssignCustomDaysRemaining] = useState<string>('30');
  const [assignIsComplimentary, setAssignIsComplimentary] = useState(false);
  const [assignReason, setAssignReason] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  // Renewal warning threshold days state
  const [warningDaysInput, setWarningDaysInput] = useState<number>(
    subscriptionConfig.renewalWarningDays ?? 5
  );

  // Admin-configurable bKash & Nagad payment numbers state (never prefill placeholder 01XXXXXXXXX)
  const [bkashNumberInput, setBkashNumberInput] = useState<string>(
    isRealPaymentNumber(subscriptionConfig.paymentNumberBkash)
      ? subscriptionConfig.paymentNumberBkash
      : ''
  );
  const [nagadNumberInput, setNagadNumberInput] = useState<string>(
    isRealPaymentNumber(subscriptionConfig.paymentNumberNagad)
      ? subscriptionConfig.paymentNumberNagad
      : ''
  );
  const [isSavingPaymentNumbers, setIsSavingPaymentNumbers] = useState(false);

  // Feature Matrix in-memory edits
  const [matrixPlans, setMatrixPlans] = useState<SubscriptionPlan[]>(subscriptionPlans);
  const [expandedMatrixModule, setExpandedMatrixModule] = useState<string | null>('salary');

  useEffect(() => {
    setWarningDaysInput(subscriptionConfig.renewalWarningDays ?? 5);
  }, [subscriptionConfig.renewalWarningDays]);

  useEffect(() => {
    setBkashNumberInput(
      isRealPaymentNumber(subscriptionConfig.paymentNumberBkash)
        ? subscriptionConfig.paymentNumberBkash
        : ''
    );
    setNagadNumberInput(
      isRealPaymentNumber(subscriptionConfig.paymentNumberNagad)
        ? subscriptionConfig.paymentNumberNagad
        : ''
    );
  }, [subscriptionConfig.paymentNumberBkash, subscriptionConfig.paymentNumberNagad]);

  useEffect(() => {
    setMatrixPlans(subscriptionPlans);
  }, [subscriptionPlans]);

  // Escape closes active modal cleanly
  useEffect(() => {
    if (!editingPlan && !previewPlan && !editingCoupon && !confirmDeleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDeleteTarget) setConfirmDeleteTarget(null);
        else if (editingCoupon) setEditingCoupon(null);
        else if (previewPlan) setPreviewPlan(null);
        else if (editingPlan) setEditingPlan(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingPlan, previewPlan, editingCoupon, confirmDeleteTarget]);

  // Derived honest metrics matching Dashboard
  const resolvedTotalUsers = totalUsersCount ?? directoryUsers.length;
  const publishedPlansCount = useMemo(
    () => subscriptionPlans.filter((p) => p.status === 'published').length,
    [subscriptionPlans]
  );
  const activeCouponsCount = useMemo(() => coupons.filter((c) => c.isActive).length, [coupons]);
  const pendingRequestsCount =
    userSubscription?.pendingRequest && userSubscription.pendingRequest.status === 'pending' ? 1 : 0;

  const paidSubscribersCount = useMemo(() => {
    if (!adminCharts) return 0;
    return adminCharts.subscriptions.planRevenueBar
      .filter((b) => b.key !== 'free_plan')
      .reduce((sum, b) => sum + (Number(b.primaryValue) || 0), 0);
  }, [adminCharts]);

  const planBars = useMemo(() => {
    if (!adminCharts) return [];
    return adminCharts.subscriptions.planRevenueBar.map((b) => ({
      ...b,
      displayLabel: isBn ? b.labelBn : b.labelEn,
    }));
  }, [adminCharts, isBn]);

  const maxPlanBarValue = useMemo(() => {
    const rawMax = planBars.reduce((m, b) => Math.max(m, Number(b.primaryValue) || 0), 0);
    return Math.max(4, rawMax);
  }, [planBars]);

  // Payment numbers handler
  const handleSavePaymentNumbers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showError(
        isBn
          ? 'অনুমতি নেই: শুধুমাত্র অ্যাডমিন নম্বর পরিবর্তন করতে পারেন।'
          : 'Permission denied.'
      );
      return;
    }
    const cleanBkash = normalizeGatewayPhoneNumber(bkashNumberInput);
    const cleanNagad = normalizeGatewayPhoneNumber(nagadNumberInput);
    if (!cleanBkash || cleanBkash.length < 11) {
      showError(
        isBn
          ? 'অনুগ্রহ করে সঠিক ১১ ডিজিটের বিকাশ নম্বর দিন।'
          : 'Please enter a valid 11-digit bKash number.'
      );
      return;
    }
    if (!cleanNagad || cleanNagad.length < 11) {
      showError(
        isBn
          ? 'অনুগ্রহ করে সঠিক ১১ ডিজিটের নগদ নম্বর দিন।'
          : 'Please enter a valid 11-digit Nagad number.'
      );
      return;
    }
    const executeSavePaymentNumbers = async () => {
      setIsSavingPaymentNumbers(true);
      try {
        await updateGlobalSubscriptionConfig({
          paymentNumberBkash: cleanBkash,
          paymentNumberNagad: cleanNagad,
        });
        setBkashNumberInput(cleanBkash);
        setNagadNumberInput(cleanNagad);
        recordAudit({
          actionType: 'settings_updated',
          targetId: 'subscription_payment_numbers',
          targetLabel: 'bKash & Nagad Payment Numbers',
          reason: `Updated gateway numbers (bKash: ${cleanBkash}, Nagad: ${cleanNagad})`,
          metadata: {
            paymentNumberBkash: cleanBkash,
            paymentNumberNagad: cleanNagad,
          },
        });
        showToast(
          isBn
            ? 'বিকাশ ও নগদ পেমেন্ট নম্বর সফলভাবে আপডেট করা হয়েছে।'
            : 'bKash & Nagad payment numbers updated.'
        );
      } catch (err) {
        showError(err instanceof Error ? err.message : 'পেমেন্ট নম্বর সংরক্ষণ ব্যর্থ হয়েছে');
      } finally {
        setIsSavingPaymentNumbers(false);
      }
    };

    if (requestSensitiveReauth) {
      requestSensitiveReauth(
        isBn ? 'পেমেন্ট সেটিংস পরিবর্তন' : 'Payment Settings Update',
        executeSavePaymentNumbers
      );
      return;
    }
    await executeSavePaymentNumbers();
  };

  const handleSaveWarningDays = async (daysVal: number) => {
    const cleanDays = Math.max(1, Math.min(365, Math.round(Number(daysVal) || 5)));
    setWarningDaysInput(cleanDays);
    try {
      await updateGlobalSubscriptionConfig({ renewalWarningDays: cleanDays });
      recordAudit({
        actionType: 'settings_updated',
        targetId: 'subscription_renewal_warning_days',
        targetLabel: 'Subscription Renewal Warning Threshold',
        reason: `Updated renewal warning threshold to ${cleanDays} days`,
        metadata: { renewalWarningDays: cleanDays },
      });
      showToast(
        isBn
          ? `রিনিউ নোটিশ সময়সীমা ${toBengaliDigits(cleanDays)} দিন সেট করা হয়েছে।`
          : `Renewal warning threshold set to ${cleanDays} days.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'সময়সীমা সংরক্ষণ ব্যর্থ হয়েছে');
    }
  };

  // Master Switch Toggle with Audit
  const handleToggleMasterSwitch = async () => {
    if (!isAdmin) {
      showError(
        isBn
          ? 'অনুমতি নেই: শুধুমাত্র অ্যাডমিনরা সিস্টেম স্ট্যাটাস পরিবর্তন করতে পারেন।'
          : 'Permission denied.'
      );
      return;
    }
    const nextState = !subscriptionConfig.enabled;
    try {
      await updateGlobalSubscriptionConfig({ enabled: nextState });
      recordAudit({
        actionType: 'settings_updated',
        targetId: 'subscription_master_switch',
        targetLabel: 'Subscription System Master Switch',
        reason: nextState
          ? 'Enabled subscription limits & plan gating'
          : 'Disabled subscription limits; full free access for all users',
        metadata: { newState: nextState },
      });
      showToast(
        nextState
          ? isBn
            ? 'সাবস্ক্রিপশন সিস্টেম সক্রিয় করা হয়েছে।'
            : 'Subscription system enabled.'
          : isBn
          ? 'সাবস্ক্রিপশন সিস্টেম বন্ধ করা হয়েছে — সকল ইউজার এখন আনলিমিটেড ফ্রি।'
          : 'Subscription system disabled; all users unrestricted.'
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'সিস্টেম স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে');
    }
  };

  // Plan Edit Handlers
  const handleOpenEditPlan = (plan: SubscriptionPlan) => {
    setEditingPlan(JSON.parse(JSON.stringify(plan)));
    setPlanFormError('');
    setNewBenefitInput('');
  };

  const handleAddNewPlan = () => {
    const newId = `custom_tier_${Date.now()}`;
    const basePro = DEFAULT_SUBSCRIPTION_PLANS[1];
    const newPlan: SubscriptionPlan = {
      id: newId,
      tier: 'pro',
      nameBn: 'নতুন কাস্টম প্ল্যান',
      nameEn: 'New Custom Tier',
      descriptionBn: 'এই প্ল্যানের বিবরণ লিখুন',
      descriptionEn: 'Description of the tier',
      priceBDT: 150,
      pricing: {
        isFree: false,
        monthlyPriceBdt: 150,
        yearlyPriceBdt: 1500,
        currency: 'BDT',
      },
      features: { ...basePro.features },
      featureMatrix: { ...(basePro.featureMatrix || {}) },
      billingDuration: 'monthly',
      durationDays: 30,
      billingCycle: 'monthly',
      status: 'draft',
      displayOrder: subscriptionPlans.length + 1,
      benefitsBn: ['সকল প্রিমিয়াম ফিচার আনলক'],
      benefitsEn: ['All premium features unlocked'],
      limitationsBn: [],
      limitationsEn: [],
    };
    setEditingPlan(newPlan);
    setPlanFormError('');
    setNewBenefitInput('');
  };

  const handleSavePlanForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;

    const val = validatePlanInput(editingPlan);
    if (!val.valid) {
      setPlanFormError(val.errorBn || 'প্ল্যান তথ্য সঠিক নয়');
      return;
    }

    setIsSavingPlan(true);
    setPlanFormError('');
    try {
      await saveSubscriptionPlan(editingPlan);
      recordAudit({
        actionType: 'settings_updated',
        targetId: editingPlan.id,
        targetLabel: `Subscription Plan: ${editingPlan.nameBn}`,
        reason: 'Updated plan pricing and parameters',
        metadata: {
          monthlyBdt: editingPlan.pricing?.monthlyPriceBdt ?? editingPlan.priceBDT,
          yearlyBdt: editingPlan.pricing?.yearlyPriceBdt ?? editingPlan.priceBDT * 10,
          status: editingPlan.status,
        },
      });
      showToast(isBn ? 'প্ল্যান সফলভাবে সংরক্ষিত হয়েছে।' : 'Plan saved successfully.');
      setEditingPlan(null);
    } catch (err) {
      setPlanFormError(err instanceof Error ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে');
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleDeletePlan = (plan: SubscriptionPlan) => {
    if (CORE_PLAN_IDS.includes(plan.id)) {
      showError(
        isBn
          ? 'মূল ডিফল্ট প্ল্যানগুলো মুছে ফেলা যাবে না, আপনি এগুলো সম্পাদনা বা ড্রাফট করতে পারেন।'
          : 'Default core plans cannot be deleted.'
      );
      return;
    }
    setConfirmDeleteTarget({ type: 'plan', item: plan });
  };

  // Feature Matrix handlers
  const handleMatrixCellChange = (
    planId: string,
    featureKey: FeatureKey,
    allowed: boolean,
    maxRecords: number
  ) => {
    setMatrixPlans((prev) =>
      prev.map((p) => {
        if (p.id !== planId) return p;
        const currentMatrix = p.featureMatrix || {};
        const currentRule = (currentMatrix as any)[featureKey] || {
          allowed: true,
          maxRecords: -1,
          subFeatures: {},
        };
        const updatedRule = {
          ...currentRule,
          allowed,
          enabled: allowed,
          maxRecords,
        };
        const updatedFeatures = {
          ...(p.features || {}),
          [featureKey]: {
            ...((p.features || {})[featureKey] || { enabled: true }),
            enabled: allowed,
            maxRecords: maxRecords === -1 ? null : maxRecords,
          },
        };
        return {
          ...p,
          features: updatedFeatures as any,
          featureMatrix: {
            ...currentMatrix,
            [featureKey]: updatedRule,
          },
        };
      })
    );
  };

  const handleSubFeatureToggle = (
    planId: string,
    featureKey: FeatureKey,
    subFeatureKey: string,
    enabled: boolean
  ) => {
    setMatrixPlans((prev) =>
      prev.map((p) => {
        if (p.id !== planId) return p;
        const currentMatrix = p.featureMatrix || {};
        const currentRule = (currentMatrix as any)[featureKey] || {
          allowed: true,
          maxRecords: -1,
          subFeatures: {},
        };
        const currentSubFeatures = currentRule.subFeatures || {};
        const updatedRule = {
          ...currentRule,
          subFeatures: {
            ...currentSubFeatures,
            [subFeatureKey]: enabled,
          },
        };
        return {
          ...p,
          featureMatrix: {
            ...currentMatrix,
            [featureKey]: updatedRule,
          },
        };
      })
    );
  };

  const handleSaveFeatureMatrix = async () => {
    try {
      for (const p of matrixPlans) {
        await saveSubscriptionPlan(p);
      }
      recordAudit({
        actionType: 'settings_updated',
        targetId: 'feature_matrix',
        targetLabel: 'Feature Matrix Update',
        reason: 'Updated feature matrix allowances and quotas across plans',
      });
      showToast(
        isBn ? 'ফিচার ম্যাট্রিক্স সফলভাবে সংরক্ষিত হয়েছে।' : 'Feature matrix saved successfully.'
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ম্যাট্রিক্স সংরক্ষণ ব্যর্থ হয়েছে');
    }
  };

  // User Assignment Handler
  const handleAssignUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = assignTargetUid.trim() || 'current';
    const reasonText = assignReason.trim() || 'অ্যাডমিন প্যানেল থেকে বরাদ্দ';

    setIsAssigning(true);
    try {
      const isFreeSelected = assignPlanId === 'starter_free';
      const parsedCustomDays =
        !isFreeSelected && assignCycle !== 'lifetime' && assignCustomDaysRemaining.trim() !== ''
          ? Math.max(0, parseInt(assignCustomDaysRemaining, 10))
          : null;

      await adminAssignUserPlan(target, {
        planId: assignPlanId,
        billingCycle: isFreeSelected ? 'lifetime' : assignCycle,
        reason: reasonText,
        customDaysRemaining:
          parsedCustomDays !== null && !Number.isNaN(parsedCustomDays) ? parsedCustomDays : null,
        isComplimentary: assignIsComplimentary,
      });

      recordAudit({
        actionType: 'user_updated',
        targetId: target,
        targetLabel: `Assigned Plan ${assignPlanId}`,
        reason: reasonText,
        metadata: {
          planId: assignPlanId,
          cycle: assignCycle,
          customDaysRemaining: parsedCustomDays,
          complimentary: assignIsComplimentary,
        },
      });

      showToast(
        isFreeSelected
          ? isBn
            ? 'ইউজারের পেইড সাবস্ক্রিপশন সরিয়ে ফ্রি মোডে নেওয়া হয়েছে।'
            : 'User reverted to free mode.'
          : isBn
          ? `ইউজারকে প্ল্যান সফলভাবে বরাদ্দ করা হয়েছে${
              parsedCustomDays !== null ? ` (${toBengaliDigits(parsedCustomDays)} দিন বাকি)` : ''
            }।`
          : `Plan assigned${parsedCustomDays !== null ? ` (${parsedCustomDays} days remaining)` : ''}.`
      );
      setAssignReason('');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'প্ল্যান বরাদ্দ ব্যর্থ হয়েছে');
    } finally {
      setIsAssigning(false);
    }
  };

  // Coupon Handlers
  const handleCreateNewCoupon = () => {
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    const defaultExpiry = nextYear.toISOString().slice(0, 10);
    setEditingCoupon({
      id: `coupon_${Date.now()}`,
      code: '',
      discountType: 'percentage',
      discountValue: 20,
      maxUses: 100,
      usedCount: 0,
      expiresAt: defaultExpiry,
      isActive: true,
      applicablePlanId: 'all',
      createdAt: new Date().toISOString(),
    });
    setCouponError('');
  };

  const handleSaveCouponForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoupon) return;
    if (!editingCoupon.code.trim()) {
      setCouponError(isBn ? 'কুপন কোড প্রদান করা আবশ্যক' : 'Coupon code is required');
      return;
    }
    if (editingCoupon.discountValue <= 0) {
      setCouponError(
        isBn ? 'ছাড়ের পরিমাণ অবশ্যই শূন্যের চেয়ে বেশি হতে হবে' : 'Discount must be greater than zero'
      );
      return;
    }
    setIsSavingCoupon(true);
    setCouponError('');
    try {
      await saveCoupon(editingCoupon);
      recordAudit({
        actionType: 'settings_updated',
        targetId: editingCoupon.id,
        targetLabel: `Coupon Code: ${editingCoupon.code}`,
        reason: 'Saved/Updated discount coupon code',
      });
      showToast(isBn ? 'কুপন কোড সফলভাবে সংরক্ষিত হয়েছে।' : 'Coupon code saved.');
      setEditingCoupon(null);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'কুপন সংরক্ষণ ব্যর্থ হয়েছে');
    } finally {
      setIsSavingCoupon(false);
    }
  };

  const handleDeleteCouponItem = (c: CouponCode) => {
    setConfirmDeleteTarget({ type: 'coupon', item: c });
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDeleteTarget) return;
    setIsDeletingTarget(true);
    try {
      if (confirmDeleteTarget.type === 'plan') {
        const plan = confirmDeleteTarget.item;
        await deleteSubscriptionPlan(plan.id);
        recordAudit({
          actionType: 'settings_updated',
          targetId: plan.id,
          targetLabel: `Deleted Plan: ${plan.nameBn}`,
          reason: 'Plan archived/deleted by administrator',
        });
        showToast(isBn ? 'প্ল্যান মুছে ফেলা হয়েছে।' : 'Plan deleted.');
      } else {
        const coupon = confirmDeleteTarget.item;
        await deleteCoupon(coupon.id);
        showToast(isBn ? 'কুপন মুছে ফেলা হয়েছে।' : 'Coupon deleted.');
      }
      setConfirmDeleteTarget(null);
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : confirmDeleteTarget.type === 'plan'
          ? 'প্ল্যান মোছা ব্যর্থ হয়েছে'
          : 'কুপন মোছা ব্যর্থ হয়েছে'
      );
    } finally {
      setIsDeletingTarget(false);
    }
  };

  const getTierIcon = (tier: SubscriptionPlanTier) => {
    switch (tier) {
      case 'pro_vip':
        return <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
      case 'pro':
        return <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
      default:
        return <Shield className="w-4 h-4 text-slate-500 dark:text-slate-400" />;
    }
  };

  const tabs: Array<{
    key: 'plans' | 'matrix' | 'coupons' | 'requests' | 'assign';
    labelBn: string;
    labelEn: string;
    count?: number;
  }> = [
    {
      key: 'plans',
      labelBn: 'প্ল্যানসমূহ',
      labelEn: 'Plans',
      count: subscriptionPlans.length,
    },
    {
      key: 'matrix',
      labelBn: 'ফিচার ম্যাট্রিক্স',
      labelEn: 'Feature Matrix',
      count: APP_FEATURE_CATALOG.length,
    },
    {
      key: 'coupons',
      labelBn: 'কুপন কোড',
      labelEn: 'Coupons',
      count: coupons.length,
    },
    {
      key: 'requests',
      labelBn: 'পেমেন্ট রিকোয়েস্ট',
      labelEn: 'Payments',
      count: pendingRequestsCount,
    },
    {
      key: 'assign',
      labelBn: 'প্ল্যান বরাদ্দ',
      labelEn: 'Grant Plan',
    },
  ];

  const getPlanStatusLabel = (status: SubscriptionPlan['status']) => {
    if (status === 'published') {
      if (!subscriptionConfig.enabled) {
        return isBn ? 'প্রকাশিত (প্রিভিউ)' : 'Published (Preview)';
      }
      return isBn ? 'প্রকাশিত' : 'Published';
    }
    if (status === 'draft') return isBn ? 'ড্রাফট' : 'Draft';
    return isBn ? 'আর্কাইভ' : 'Archived';
  };

  return (
    <div data-testid="admin-subscriptions-section" className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HERO HEADER: Title + Subtitle + Actions                        */}
      {/* ================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div className="min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {isBn ? 'সাবস্ক্রিপশন ও প্ল্যান' : 'Subscriptions & Plans'}
          </h2>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span
              className={
                subscriptionConfig.enabled
                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                  : 'text-amber-700 dark:text-amber-400 font-semibold'
              }
            >
              {subscriptionConfig.enabled
                ? isBn
                  ? 'মাস্টার সুইচ: চালু'
                  : 'Master switch: ON'
                : isBn
                ? 'মাস্টার সুইচ: বন্ধ (সব ফ্রি)'
                : 'Master switch: OFF (All Free)'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${fmt(subscriptionPlans.length)}টি প্ল্যান`
                : `${subscriptionPlans.length} plans`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isBn
                ? `${fmt(activeCouponsCount)}টি সক্রিয় কুপন`
                : `${activeCouponsCount} active coupons`}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {onExportReport && (
            <button
              type="button"
              onClick={onExportReport}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isBn ? 'রিপোর্ট এক্সপোর্ট' : 'Export'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSubTab('plans');
              handleAddNewPlan();
            }}
            className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isBn ? 'নতুন প্ল্যান' : 'New Plan'}</span>
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. 4 BALANCED KPI CARDS (Real Honest Counts, Matches Dashboard)   */}
      {/* ================================================================= */}
      <div className="ss-kpi-grid-4">
        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'মোট ইউজার' : 'Total Users'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(resolvedTotalUsers)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {isBn ? 'ড্যাশবোর্ডের সাথে মিলিত' : 'Matches dashboard'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'পেইড সাবস্ক্রাইবার' : 'Paid Subscribers'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Crown className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(paidSubscribersCount)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
              {paidSubscribersCount === 0
                ? isBn
                  ? 'বর্তমানে ১০০% ফ্রি বেস'
                  : 'Currently 100% free base'
                : isBn
                ? 'সক্রিয় পেইড সদস্য'
                : 'Active paid members'}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'প্রকাশিত প্ল্যান' : 'Published Plans'}
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(publishedPlansCount)}
            </p>
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              {isBn
                ? `মোট ${fmt(subscriptionPlans.length)}টি প্ল্যানের মধ্যে`
                : `Out of ${subscriptionPlans.length} total plans`}
            </p>
          </div>
        </div>

        <div className={`${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-2.5`}>
          <div className="flex items-start justify-between gap-2">
            <span className="text-[12px] sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
              {isBn ? 'সক্রিয় কুপন' : 'Active Coupons'}
            </span>
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                pendingRequestsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                  : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400'
              }`}
            >
              <Tag className="w-4 h-4" />
            </span>
          </div>
          <div>
            <p className="text-[28px] sm:text-[32px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
              {fmt(activeCouponsCount)}
            </p>
            <p
              className={`text-[11.5px] font-medium mt-1.5 tabular-nums ${
                pendingRequestsCount > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {isBn
                ? `${fmt(pendingRequestsCount)}টি পেন্ডিং পেমেন্ট রিকোয়েস্ট`
                : `${pendingRequestsCount} pending payment requests`}
            </p>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 3. ONE-TRUTH MASTER SWITCH + RENEWAL NOTICE RULE                  */}
      {/* ================================================================= */}
      <div
        className={`rounded-[20px] p-4 sm:p-5 border transition-colors space-y-4 ${
          subscriptionConfig.enabled
            ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/70'
            : 'bg-amber-50/75 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                subscriptionConfig.enabled
                  ? 'bg-emerald-700 text-white'
                  : 'bg-amber-600 text-white'
              }`}
            >
              <Power className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[15px] sm:text-[16px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'মাস্টার সাবস্ক্রিপশন কন্ট্রোল' : 'Master Subscription Switch'}
                </h3>
                <span
                  data-testid="admin-sub-master-status-badge"
                  className={`text-[11px] px-2.5 py-0.5 rounded-lg font-bold tracking-wide ${
                    subscriptionConfig.enabled
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200'
                  }`}
                >
                  {subscriptionConfig.enabled
                    ? isBn
                      ? 'সক্রিয় (ENABLED)'
                      : 'ENABLED'
                    : isBn
                    ? 'বন্ধ (DISABLED)'
                    : 'DISABLED'}
                </span>
              </div>
              <p className="text-[12.5px] text-slate-600 dark:text-slate-300 mt-0.5">
                {subscriptionConfig.enabled
                  ? isBn
                    ? 'প্ল্যান সীমা ও পেইড গেটিং এখন সকল কর্মীর জন্য কার্যকর আছে।'
                    : 'Plan limits and paid feature gating are actively enforced for all workers.'
                  : isBn
                  ? 'সীমা বন্ধ — সকল কর্মী কোনো চার্জ ছাড়াই সম্পূর্ণ ফিচার ব্যবহার করতে পারবেন।'
                  : 'Gating is off — every worker has unrestricted free access to all features.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-sub-master-toggle-btn"
            onClick={handleToggleMasterSwitch}
            className={`min-h-[48px] sm:min-h-[40px] px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 shadow-xs ${
              subscriptionConfig.enabled
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>
              {subscriptionConfig.enabled
                ? isBn
                  ? 'সিস্টেম বন্ধ করুন'
                  : 'Disable System'
                : isBn
                ? 'সিস্টেম চালু করুন'
                : 'Enable System'}
            </span>
          </button>
        </div>

        {!subscriptionConfig.enabled && (
          <p
            data-testid="admin-sub-disabled-honesty-note"
            className="text-xs font-medium text-amber-900 dark:text-amber-200 bg-white/75 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-xl px-3.5 py-2.5 leading-relaxed"
          >
            {isBn
              ? 'সিস্টেম বন্ধ থাকায় নিচের প্রকাশিত প্ল্যানগুলো শুধু প্রিভিউ/খসড়া হিসেবে সংরক্ষিত আছে — সাধারণ কর্মীদের জন্য সব সুবিধা সম্পূর্ণ ফ্রি থাকবে।'
              : 'While disabled, published plans remain stored for preview/draft only — all features stay free for workers.'}
          </p>
        )}

        {/* Renewal Warning Threshold Rule */}
        <div
          className={`pt-3.5 border-t flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
            subscriptionConfig.enabled
              ? 'border-emerald-200/80 dark:border-emerald-900/60'
              : 'border-amber-200/80 dark:border-amber-900/60'
          }`}
        >
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
            <Clock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              {isBn ? (
                <>
                  রিনিউ নোটিশ রুল: মেয়াদ শেষ হওয়ার{' '}
                  <strong className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {toBengaliDigits(subscriptionConfig.renewalWarningDays ?? 5)} দিন
                  </strong>{' '}
                  বাকি থাকতে ব্যানার দেখাবে
                </>
              ) : (
                <>
                  Renewal notice: show banner when{' '}
                  <strong className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {subscriptionConfig.renewalWarningDays ?? 5} days
                  </strong>{' '}
                  remain
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {[3, 5, 7, 10].map((d) => {
              const isSelected = (subscriptionConfig.renewalWarningDays ?? 5) === d;
              return (
                <button
                  key={d}
                  type="button"
                  data-testid={`admin-warning-days-preset-${d}`}
                  onClick={() => handleSaveWarningDays(d)}
                  className={`min-h-[38px] sm:min-h-[32px] px-3 py-1 rounded-lg font-bold tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-700 text-white shadow-2xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  {isBn ? `${toBengaliDigits(d)} দিন` : `${d}d`}
                </button>
              );
            })}
            <div className="flex items-center gap-1.5 ml-0.5">
              <input
                type="number"
                min={1}
                max={365}
                data-testid="admin-warning-days-input"
                aria-label={isBn ? 'কাস্টম রিনিউ নোটিশ দিন' : 'Custom renewal warning days'}
                value={warningDaysInput}
                onChange={(e) => setWarningDaysInput(parseInt(e.target.value, 10) || 1)}
                className="w-16 min-h-[38px] sm:min-h-[32px] px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
              />
              <button
                type="button"
                data-testid="admin-warning-days-save-btn"
                onClick={() => handleSaveWarningDays(warningDaysInput)}
                className="min-h-[38px] sm:min-h-[32px] px-3 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white font-bold cursor-pointer transition-colors"
              >
                {isBn ? 'সেট' : 'Set'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 4. DUAL COMPACT ANALYTICS ROW (Emerald Palette, Insight Titles)   */}
      {/* ================================================================= */}
      {adminCharts && (
        <div
          data-testid="admin-subscriptions-charts-row"
          className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch"
        >
          {/* Plan Share Donut */}
          <div
            data-testid="admin-subscriptions-pie"
            className={`xl:col-span-5 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-4`}
          >
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'প্ল্যানভিত্তিক ইউজার বিভাজন' : 'Plan tier distribution'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {isBn
                  ? `মোট ${fmt(resolvedTotalUsers)} জন নিবন্ধিত ইউজার বেস`
                  : `Share across ${resolvedTotalUsers} registered users`}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 relative h-[142px] w-full max-w-[156px] mx-auto">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={adminCharts.subscriptions.planSharePie}
                      dataKey="value"
                      nameKey={isBn ? 'nameBn' : 'nameEn'}
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={62}
                      paddingAngle={2.5}
                      cornerRadius={4}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {adminCharts.subscriptions.planSharePie.map((s) => (
                        <Cell key={s.key} fill={s.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        isBn
                          ? `${toBengaliDigits(Number(value) || 0)} জন`
                          : `${Number(value) || 0} users`,
                        String(name || ''),
                      ]}
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: '#f8fafc' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white leading-none">
                    {fmt(resolvedTotalUsers)}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    {isBn ? 'মোট ইউজার' : 'Total users'}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-7 space-y-2.5">
                {adminCharts.subscriptions.planSharePie.map((slice) => (
                  <div key={slice.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                          {isBn ? slice.nameBn : slice.nameEn}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                        {fmt(slice.value)}{' '}
                        <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                          {fmt(slice.percent)}%
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(slice.value > 0 ? 5 : 0, Math.min(100, slice.percent))}%`,
                          backgroundColor: slice.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Users by Tier Bar Chart */}
          <div
            data-testid="admin-subscriptions-bar"
            className={`xl:col-span-7 min-w-0 ${cardSurface} p-4 sm:p-5 flex flex-col justify-between gap-3`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn ? 'প্ল্যানভিত্তিক ব্যবহারকারী' : 'Users by plan tier'}
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isBn
                    ? 'বাস্তব সাবস্ক্রিপশন স্ট্যাটাস অনুযায়ী প্রতিটি টায়ারের সংখ্যা'
                    : 'Live count per tier based on verified user subscriptions'}
                </p>
              </div>
              <span className="text-xs font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                {isBn ? `${fmt(resolvedTotalUsers)} জন মোট` : `${resolvedTotalUsers} total`}
              </span>
            </div>

            <div className="h-[168px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={planBars}
                  margin={{ top: 22, right: 10, left: -18, bottom: 2 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.2)"
                  />
                  <XAxis
                    dataKey="displayLabel"
                    interval={0}
                    tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, maxPlanBarValue]}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickFormatter={(v) => (isBn ? toBengaliDigits(Number(v) || 0) : String(v))}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [
                      isBn
                        ? `${toBengaliDigits(Number(value) || 0)} জন`
                        : `${Number(value) || 0} users`,
                      isBn ? 'ব্যবহারকারী' : 'Users',
                    ]}
                    contentStyle={TOOLTIP_STYLE}
                    itemStyle={{ color: '#f8fafc' }}
                  />
                  <Bar
                    dataKey="primaryValue"
                    radius={[10, 10, 0, 0]}
                    barSize={52}
                    isAnimationActive={false}
                  >
                    {planBars.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                    <LabelList
                      dataKey="primaryValue"
                      position="top"
                      content={({ x, y, width, value }) => {
                        const nx = Number(x) || 0;
                        const ny = Number(y) || 0;
                        const nw = Number(width) || 0;
                        const label = isBn
                          ? toBengaliDigits(Number(value) || 0)
                          : String(Number(value) || 0);
                        return (
                          <text
                            x={nx + nw / 2}
                            y={ny - 6}
                            textAnchor="middle"
                            className="fill-slate-700 dark:fill-slate-200 text-[12px] font-bold tabular-nums"
                          >
                            {label}
                          </text>
                        );
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* 5. PAYMENT GATEWAY NUMBERS (Clean, Non-Garish Design)             */}
      {/* ================================================================= */}
      <form
        data-testid="admin-payment-numbers-card"
        onSubmit={handleSavePaymentNumbers}
        className={`${cardSurface} p-4 sm:p-5 space-y-4`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white leading-snug">
                {isBn ? 'পেমেন্ট নম্বর সেটিংস' : 'Payment gateway numbers'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'সাবস্ক্রিপশন কেনা ও রিনিউয়ের সময় কর্মীরা এই নম্বরগুলোতে Send Money করবেন'
                  : 'Workers send subscription payments to these verified bKash & Nagad numbers'}
              </p>
            </div>
          </div>
          <button
            type="submit"
            data-testid="admin-save-payment-numbers-btn"
            disabled={isSavingPaymentNumbers}
            className="min-h-[48px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {isSavingPaymentNumbers
                ? isBn
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBn
                ? 'নম্বর সংরক্ষণ করুন'
                : 'Save Numbers'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
            <label
              htmlFor="admin-bkash-number-input"
              className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D12053] shrink-0" />
                <span>{isBn ? 'বিকাশ পার্সোনাল নম্বর (bKash)' : 'bKash Personal Number'}</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">*247#</span>
            </label>
            <input
              id="admin-bkash-number-input"
              data-testid="admin-bkash-number-input"
              type="tel"
              placeholder={isBn ? '১১ সংখ্যার নম্বর (01XXXXXXXXX)' : '11-digit number (01XXXXXXXXX)'}
              value={bkashNumberInput}
              onChange={(e) => setBkashNumberInput(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
            <label
              htmlFor="admin-nagad-number-input"
              className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E52D27] shrink-0" />
                <span>{isBn ? 'নগদ পার্সোনাল নম্বর (Nagad)' : 'Nagad Personal Number'}</span>
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">*167#</span>
            </label>
            <input
              id="admin-nagad-number-input"
              data-testid="admin-nagad-number-input"
              type="tel"
              placeholder={isBn ? '১১ সংখ্যার নম্বর (01XXXXXXXXX)' : '11-digit number (01XXXXXXXXX)'}
              value={nagadNumberInput}
              onChange={(e) => setNagadNumberInput(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
        </div>

        <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
          {isBn
            ? 'নিরাপত্তার জন্য ১১ সংখ্যার প্রকৃত নম্বর সংরক্ষণ না করা পর্যন্ত পেমেন্ট নম্বর কর্মীদের পেজে লুকানো থাকবে।'
            : 'For safety, payment numbers remain hidden from workers until a valid 11-digit number is saved.'}
        </p>
      </form>

      {/* ================================================================= */}
      {/* 6. SEGMENTED SUB-TAB BAR (Single-Row Mobile Scroll)               */}
      {/* ================================================================= */}
      <div
        role="tablist"
        aria-label={isBn ? 'সাবস্ক্রিপশন বিভাগ' : 'Subscription sections'}
        className="flex items-center gap-1 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => {
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.key)}
              className={`min-h-[44px] sm:min-h-[38px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all shrink-0 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>{isBn ? tab.labelBn : tab.labelEn}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono tabular-nums ${
                    active
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200'
                      : tab.key === 'requests' && tab.count > 0
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      : 'bg-slate-300/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {fmt(tab.count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: EQUAL-HEIGHT PLAN CARDS (With Popular Highlight)       */}
      {/* ================================================================= */}
      {subTab === 'plans' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                {isBn ? 'কনফিগার করা প্ল্যানসমূহ' : 'Configured subscription plans'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'মূল্য, সুবিধা ও প্রকাশনা স্ট্যাটাস পরিবর্তন করে শ্রমিকদের জন্য প্রস্তুত করুন'
                  : 'Manage pricing, benefits, and publication status across all plan tiers'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddNewPlan}
              className="min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? 'নতুন প্ল্যান যোগ করুন' : 'Add Plan'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {subscriptionPlans.map((plan) => {
              const isPopular = plan.id === 'pro' || plan.tier === 'pro';
              const isVip = plan.tier === 'pro_vip';
              const yearlySaving =
                !plan.pricing.isFree &&
                plan.pricing.monthlyPriceBdt * 12 > plan.pricing.yearlyPriceBdt
                  ? plan.pricing.monthlyPriceBdt * 12 - plan.pricing.yearlyPriceBdt
                  : 0;

              return (
                <div
                  key={plan.id}
                  className={`h-full rounded-[20px] p-5 flex flex-col justify-between gap-5 border transition-shadow ${
                    isPopular
                      ? 'bg-white dark:bg-slate-900 border-emerald-500/80 dark:border-emerald-500/60 ring-1 ring-emerald-500/25 shadow-[0_8px_30px_-14px_rgba(5,150,105,0.28)] dark:shadow-none'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top row: Icon + Name + Popular/Status */}
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              isVip
                                ? 'bg-amber-50 dark:bg-amber-950/60'
                                : isPopular
                                ? 'bg-emerald-50 dark:bg-emerald-950/60'
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            {getTierIcon(plan.tier)}
                          </span>
                          <div className="min-w-0">
                            <h4 className="text-[16px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                              {isBn ? plan.nameBn : plan.nameEn}
                            </h4>
                            <span className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                              {isBn ? plan.nameEn : plan.nameBn}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 text-[10.5px] font-bold rounded-md whitespace-nowrap shrink-0 ${
                            plan.status === 'published'
                              ? subscriptionConfig.enabled
                                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : plan.status === 'draft'
                              ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {getPlanStatusLabel(plan.status)}
                        </span>
                      </div>

                      {(isPopular || plan.badgeTextBn) && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[10.5px] font-bold tracking-wide">
                          <Sparkles className="w-3 h-3" />
                          <span>
                            {plan.badgeTextBn || (isBn ? 'সবচেয়ে জনপ্রিয়' : 'Most Popular')}
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2 min-h-[38px]">
                      {isBn ? plan.descriptionBn : plan.descriptionEn || plan.descriptionBn}
                    </p>

                    {/* Price Block */}
                    <div className="py-3.5 px-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                      <div className="flex items-baseline gap-1">
                        <span className="text-[28px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                          {formatBdtPrice(plan.pricing.monthlyPriceBdt)}
                        </span>
                        {!plan.pricing.isFree && (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            / {isBn ? 'মাস' : 'mo'}
                          </span>
                        )}
                      </div>
                      {!plan.pricing.isFree ? (
                        <div className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1.5 flex items-center justify-between gap-2 tabular-nums">
                          <span>
                            {isBn
                              ? `বার্ষিক: ${formatBdtPrice(plan.pricing.yearlyPriceBdt)}`
                              : `Yearly: ${formatBdtPrice(plan.pricing.yearlyPriceBdt)}`}
                          </span>
                          {yearlySaving > 0 && (
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                              {isBn
                                ? `সাশ্রয় ${formatBdtPrice(yearlySaving)}`
                                : `Save ${formatBdtPrice(yearlySaving)}`}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11.5px] font-medium text-slate-500 dark:text-slate-400 mt-1.5">
                          {isBn ? 'চিরস্থায়ী ফ্রি মৌলিক অ্যাক্সেস' : 'Forever free core access'}
                        </p>
                      )}
                    </div>

                    {/* Benefits */}
                    <div className="space-y-2">
                      <span className="text-[11.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                        {isBn ? 'অন্তর্ভুক্ত সুবিধা' : 'Included benefits'}
                      </span>
                      <ul className="space-y-2 text-[12.5px] text-slate-700 dark:text-slate-300">
                        {(isBn ? plan.benefitsBn : plan.benefitsEn?.length ? plan.benefitsEn : plan.benefitsBn)
                          ?.slice(0, 4)
                          .map((b, i) => (
                            <li key={i} className="flex items-start gap-2 leading-snug">
                              <span className="w-4 h-4 mt-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5" strokeWidth={3} />
                              </span>
                              <span>{b}</span>
                            </li>
                          ))}
                      </ul>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewPlan(plan)}
                      className="min-h-[48px] sm:min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isBn ? 'প্রিভিউ' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditPlan(plan)}
                      className={`flex-1 min-h-[48px] sm:min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isPopular
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white'
                      }`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                    </button>
                    {!CORE_PLAN_IDS.includes(plan.id) && (
                      <button
                        type="button"
                        aria-label={isBn ? 'প্ল্যান মুছে ফেলুন' : 'Delete plan'}
                        onClick={() => handleDeletePlan(plan)}
                        className="min-h-[48px] min-w-[48px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: CLEAN 12-MODULE FEATURE MATRIX                         */}
      {/* ================================================================= */}
      {subTab === 'matrix' && (
        <div className="space-y-4">
          {/* Sticky Save Header */}
          <div
            className={`${cardSurface} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          >
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>
                  {isBn
                    ? `${fmt(APP_FEATURE_CATALOG.length)}টি মডিউলের ফিচার ম্যাট্রিক্স`
                    : `${APP_FEATURE_CATALOG.length}-module feature matrix`}
                </span>
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'প্রতিটি প্ল্যানের জন্য মডিউলের রেকর্ড সীমা (-1 = আনলিমিটেড) ও সাব-ফিচার নির্ধারণ করুন'
                  : 'Configure per-tier record limits (-1 = unlimited) and sub-feature access'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveFeatureMatrix}
              className="min-h-[48px] sm:min-h-[40px] px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isBn ? 'ম্যাট্রিক্স সংরক্ষণ করুন' : 'Save Matrix'}</span>
            </button>
          </div>

          <div className="space-y-3">
            {APP_FEATURE_CATALOG.map((feat) => {
              const isExpanded = expandedMatrixModule === feat.key;
              return (
                <div
                  key={feat.key}
                  className={`${cardSurface} overflow-hidden transition-colors ${
                    isExpanded ? 'border-emerald-500/50 dark:border-emerald-600/50' : ''
                  }`}
                >
                  <div className="p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-2.5 bg-slate-50/60 dark:bg-slate-800/30">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {isBn ? feat.nameBn : feat.nameEn || feat.nameBn}
                          </h4>
                          <span className="px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                            {isBn
                              ? `${fmt(feat.subFeatures.length)}টি সাব-ফিচার`
                              : `${feat.subFeatures.length} sub-features`}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {feat.descriptionBn}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMatrixModule((prev) => (prev === feat.key ? null : feat.key))
                      }
                      className={`min-h-[42px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 border ${
                        isExpanded
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      <span>
                        {isExpanded
                          ? isBn
                            ? 'সাব-ফিচার বন্ধ করুন'
                            : 'Hide Rules'
                          : isBn
                          ? 'সাব-ফিচার এডিট'
                          : 'Edit Rules'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* 3 Tier Controls */}
                  <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 border-t border-slate-100 dark:border-slate-800">
                    {(
                      [
                        {
                          key: 'starter_free',
                          title: 'Starter Free',
                          boxClass:
                            'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30',
                        },
                        {
                          key: 'pro',
                          title: 'Pro Plan',
                          boxClass:
                            'border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/35 dark:bg-emerald-950/20',
                        },
                        {
                          key: 'pro_vip',
                          title: 'Pro VIP',
                          boxClass:
                            'border-amber-200/80 dark:border-amber-900/70 bg-amber-50/35 dark:bg-amber-950/20',
                        },
                      ] as const
                    ).map((tierItem) => {
                      const targetPlan =
                        matrixPlans.find((p) => p.tier === tierItem.key) || matrixPlans[0];
                      const rule = (targetPlan?.featureMatrix as any)?.[feat.key] || {
                        allowed: true,
                        enabled: true,
                        maxRecords: -1,
                        subFeatures: {},
                      };
                      const isAllowed = Boolean(rule.allowed ?? rule.enabled ?? true);

                      return (
                        <div
                          key={tierItem.key}
                          className={`p-3 rounded-xl border space-y-2.5 ${tierItem.boxClass}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {tierItem.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                                isAllowed
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              }`}
                            >
                              {isAllowed ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                            <label className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2 cursor-pointer min-h-[32px]">
                              <input
                                type="checkbox"
                                checked={isAllowed}
                                onChange={(e) =>
                                  handleMatrixCellChange(
                                    targetPlan.id,
                                    feat.key,
                                    e.target.checked,
                                    rule.maxRecords ?? -1
                                  )
                                }
                                className="w-4 h-4 accent-emerald-700 rounded cursor-pointer"
                              />
                              <span>{isBn ? 'সক্রিয়' : 'Enabled'}</span>
                            </label>

                            {isAllowed && (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10.5px] text-slate-500">
                                  {isBn ? 'সীমা:' : 'Limit:'}
                                </span>
                                <input
                                  type="number"
                                  aria-label={`${feat.nameBn} limit for ${tierItem.title}`}
                                  value={rule.maxRecords ?? -1}
                                  onChange={(e) =>
                                    handleMatrixCellChange(
                                      targetPlan.id,
                                      feat.key,
                                      true,
                                      parseInt(e.target.value, 10) || 0
                                    )
                                  }
                                  className="w-16 min-h-[32px] px-2 py-0.5 text-center font-mono font-bold tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                                  title="-1 = আনলিমিটেড"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Expanded Sub-Features */}
                  {isExpanded && feat.subFeatures && feat.subFeatures.length > 0 && (
                    <div className="p-3.5 sm:p-4 border-t border-emerald-100 dark:border-slate-800 bg-emerald-50/25 dark:bg-emerald-950/15 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-emerald-200/60 dark:border-slate-800 text-xs">
                        <span className="font-bold text-emerald-900 dark:text-emerald-300">
                          {isBn
                            ? `“${feat.nameBn}” সাব-ফিচার রুলস`
                            : `${feat.nameEn || feat.nameBn} sub-feature rules`}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isBn
                            ? 'প্রতিটি টায়ারের জন্য টগল করে অন/অফ করুন'
                            : 'Click chips to toggle per tier'}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {feat.subFeatures.map((sub) => (
                          <div
                            key={sub.key}
                            className="p-2.5 sm:p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-slate-800 dark:text-slate-200 min-w-0 sm:w-1/2 truncate">
                              {isBn ? sub.nameBn : sub.nameEn || sub.nameBn}
                            </span>
                            <div className="grid grid-cols-3 gap-1.5 sm:w-1/2 shrink-0">
                              {(['starter_free', 'pro', 'pro_vip'] as const).map((tierKey) => {
                                const targetPlan =
                                  matrixPlans.find((p) => p.tier === tierKey) || matrixPlans[0];
                                const rule = (targetPlan?.featureMatrix as any)?.[feat.key] || {};
                                const subState = Boolean(
                                  rule?.subFeatures?.[sub.key] ?? tierKey !== 'starter_free'
                                );
                                return (
                                  <button
                                    key={tierKey}
                                    type="button"
                                    onClick={() =>
                                      handleSubFeatureToggle(
                                        targetPlan.id,
                                        feat.key,
                                        sub.key,
                                        !subState
                                      )
                                    }
                                    className={`min-h-[38px] sm:min-h-[30px] px-2 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer border ${
                                      subState
                                        ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                                    }`}
                                  >
                                    <span>
                                      {tierKey === 'starter_free'
                                        ? 'Free'
                                        : tierKey === 'pro'
                                        ? 'Pro'
                                        : 'VIP'}
                                    </span>
                                    <span>{subState ? '✓' : '✕'}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: COUPON CODES CARDS                                     */}
      {/* ================================================================= */}
      {subTab === 'coupons' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>{isBn ? 'কুপন কোড ও ডিসকাউন্ট' : 'Coupon codes & discounts'}</span>
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'শুধুমাত্র অনুমোদিত পেইড পেমেন্টের পর কুপন ব্যবহারের সংখ্যা যুক্ত হয়।'
                  : 'Coupon usage increments only after approved paid transactions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateNewCoupon}
              className="min-h-[48px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? 'নতুন কুপন তৈরি' : 'New Coupon'}</span>
            </button>
          </div>

          {coupons.length === 0 ? (
            <div className={`${cardSurface} p-10 text-center space-y-2`}>
              <Tag className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'এখনো কোনো কুপন কোড তৈরি করা হয়নি' : 'No coupon codes created yet'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {coupons.map((c) => {
                const usagePct =
                  c.maxUses && c.maxUses > 0
                    ? Math.min(100, Math.round((c.usedCount / c.maxUses) * 100))
                    : 0;
                return (
                  <div
                    key={c.id}
                    className={`${cardSurface} h-full p-5 flex flex-col justify-between gap-4`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 tracking-wider">
                          {c.code}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[10.5px] font-bold rounded-md ${
                            c.isActive
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {c.isActive
                            ? isBn
                              ? 'সক্রিয়'
                              : 'Active'
                            : isBn
                            ? 'নিষ্ক্রিয়'
                            : 'Inactive'}
                        </span>
                      </div>

                      <div className="text-[26px] font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white leading-none">
                        {c.discountType === 'percentage'
                          ? isBn
                            ? `${toBengaliDigits(c.discountValue)}% ছাড়`
                            : `${c.discountValue}% OFF`
                          : isBn
                          ? `৳${toBengaliDigits(c.discountValue)} ছাড়`
                          : `৳${c.discountValue} OFF`}
                      </div>

                      <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                        <div className="flex items-center justify-between gap-2">
                          <span>{isBn ? 'প্রযোজ্য প্ল্যান' : 'Applies to'}</span>
                          <strong className="text-slate-900 dark:text-slate-200">
                            {c.applicablePlanId === 'all'
                              ? isBn
                                ? 'সকল প্ল্যান'
                                : 'All plans'
                              : getBengaliPlanName(c.applicablePlanId as any)}
                          </strong>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span>{isBn ? 'ব্যবহার' : 'Usage'}</span>
                            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                              {fmt(c.usedCount)} / {c.maxUses ? fmt(c.maxUses) : isBn ? 'সীমাহীন' : '∞'}
                            </strong>
                          </div>
                          {c.maxUses ? (
                            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-600"
                                style={{ width: `${usagePct}%` }}
                              />
                            </div>
                          ) : null}
                        </div>
                        {c.expiresAt && (
                          <div className="flex items-center justify-between gap-2">
                            <span>{isBn ? 'মেয়াদ শেষ' : 'Expires'}</span>
                            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                              {c.expiresAt}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCoupon({ ...c });
                          setCouponError('');
                        }}
                        className="flex-1 min-h-[48px] sm:min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={isBn ? 'কুপন মুছে ফেলুন' : 'Delete coupon'}
                        onClick={() => handleDeleteCouponItem(c)}
                        className="min-h-[48px] min-w-[48px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 4: PAYMENT & RENEWAL VERIFICATION QUEUE (Zero Indigo!)    */}
      {/* ================================================================= */}
      {subTab === 'requests' && (
        <div className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {isBn
                    ? 'পেমেন্ট ও রিনিউয়াল ভেরিফিকেশন কিউ'
                    : 'Payment & renewal verification queue'}
                </span>
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'TrxID যাচাই করে অনুমোদন বা প্রত্যাখ্যান করুন'
                  : 'Verify TrxID submissions before activating or renewing worker plans'}
              </p>
            </div>
          </div>

          {userSubscription?.pendingRequest && userSubscription.pendingRequest.status === 'pending' ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {isBn ? 'ইউজার:' : 'User:'}{' '}
                      {userSubscription.userDisplayName || userSubscription.userId}
                    </span>
                    {userSubscription.pendingRequest.isRenewal ? (
                      <span className="px-2 py-0.5 text-[10.5px] font-bold rounded-md bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                        {isBn ? 'রিনিউয়াল অনুরোধ' : 'Renewal'}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-[10.5px] font-bold rounded-md bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70">
                        {isBn ? 'নতুন সাবস্ক্রিপশন' : 'New Subscription'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <div>
                      {isBn ? 'প্ল্যান:' : 'Plan:'}{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {getBengaliPlanName(userSubscription.pendingRequest.planId as any)}
                      </strong>{' '}
                      (
                      {userSubscription.pendingRequest.billingCycle === 'yearly'
                        ? isBn
                          ? 'বার্ষিক'
                          : 'Yearly'
                        : isBn
                        ? 'মাসিক'
                        : 'Monthly'}
                      )
                    </div>
                    <div className="flex items-center gap-2 flex-wrap tabular-nums">
                      <span>
                        {isBn ? 'মূল্য:' : 'Amount:'} ৳
                        {fmt(userSubscription.pendingRequest.amountBdt)}
                      </span>
                      {userSubscription.pendingRequest.discountAmountBdt ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          ({isBn ? 'ছাড়' : 'Discount'} ৳
                          {fmt(userSubscription.pendingRequest.discountAmountBdt)} →{' '}
                          {isBn ? 'পরিশোধনীয়:' : 'Payable:'} ৳
                          {fmt(userSubscription.pendingRequest.finalAmountBdt ?? 0)})
                        </span>
                      ) : null}
                    </div>
                    {userSubscription.pendingRequest.couponCode && (
                      <div className="text-[11.5px] font-mono font-semibold text-teal-700 dark:text-teal-300">
                        {isBn ? 'ব্যবহৃত কুপন:' : 'Coupon:'}{' '}
                        {userSubscription.pendingRequest.couponCode}
                      </div>
                    )}
                  </div>
                </div>

                <div className="sm:text-right space-y-1">
                  <span className="inline-block font-mono text-xs px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 font-bold">
                    TrxID: {userSubscription.pendingRequest.transactionId}
                  </span>
                  <div className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono">
                    {isBn ? 'প্রেরক:' : 'Sender:'} {userSubscription.pendingRequest.senderPhone} (
                    {userSubscription.pendingRequest.paymentMethod.toUpperCase()})
                  </div>
                </div>
              </div>

              {userSubscription.pendingRequest.notes && (
                <div className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  {isBn ? 'নোট:' : 'Note:'} {userSubscription.pendingRequest.notes}
                </div>
              )}

              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() =>
                    adminProcessPaymentRequest(userSubscription.userId, false, 'TrxID অমিল')
                  }
                  className="min-h-[48px] sm:min-h-[38px] px-4 py-2 text-xs font-bold rounded-xl text-rose-700 dark:text-rose-300 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-900 cursor-pointer transition-colors"
                >
                  {isBn ? 'প্রত্যাখ্যান করুন' : 'Reject'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    adminProcessPaymentRequest(userSubscription.userId, true, 'পেমেন্ট ভেরিফাইড')
                  }
                  className="min-h-[48px] sm:min-h-[38px] px-5 py-2 text-xs font-bold rounded-xl text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer transition-colors"
                >
                  {isBn ? 'অনুমোদন ও প্ল্যান চালু করুন' : 'Approve & Activate'}
                </button>
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-2xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-1.5">
              <CreditCard className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                {isBn ? 'কোনো পেন্ডিং পেমেন্ট রিকোয়েস্ট নেই' : 'No pending payment requests'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'নতুন TrxID জমা হলে এখানে যাচাইয়ের জন্য দেখা যাবে।'
                  : 'New TrxID submissions will appear here for review.'}
              </p>
            </div>
          )}

          {userSubscription?.paymentHistory && userSubscription.paymentHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                {isBn
                  ? `পূর্ববর্তী পেমেন্ট ইতিহাস (${fmt(userSubscription.paymentHistory.length)})`
                  : `Payment history (${userSubscription.paymentHistory.length})`}
              </h4>
              <div className="space-y-2">
                {userSubscription.paymentHistory.map((historyItem) => (
                  <div
                    key={historyItem.id}
                    className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {getBengaliPlanName(historyItem.planId as any)} (
                        {historyItem.billingCycle === 'yearly'
                          ? isBn
                            ? 'বার্ষিক'
                            : 'Yearly'
                          : isBn
                          ? 'মাসিক'
                          : 'Monthly'}
                        )
                      </div>
                      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 truncate">
                        ৳{fmt(historyItem.finalAmountBdt ?? historyItem.amountBdt)} · TrxID:{' '}
                        {historyItem.transactionId}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-bold shrink-0 ${
                        historyItem.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                      }`}
                    >
                      {historyItem.status === 'approved'
                        ? isBn
                          ? 'অনুমোদিত'
                          : 'Approved'
                        : isBn
                        ? 'বাতিল'
                        : 'Rejected'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 5: FULL-WIDTH PLAN GRANT & ASSIGNMENT FORM                */}
      {/* ================================================================= */}
      {subTab === 'assign' && (
        <div className={`${cardSurface} p-4 sm:p-6 space-y-5 w-full`}>
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-[16px] sm:text-[17px] font-bold text-slate-900 dark:text-white">
                {isBn ? 'ব্যবহারকারীকে প্ল্যান বরাদ্দ' : 'Grant or assign user plan'}
              </h3>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn
                  ? 'সরাসরি যেকোনো নিবন্ধিত কর্মীর প্ল্যান ও মেয়াদ নির্ধারণ করুন (অডিট লগে সংরক্ষিত হবে)'
                  : 'Assign or extend a plan for any registered user (recorded in audit logs)'}
              </p>
            </div>
          </div>

          {/* Quick 1-Tap Presets */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isBn
                ? 'বর্তমান ইউজারের মেয়াদ কুইক সেট করুন:'
                : 'Quick presets for current user:'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              <button
                type="button"
                data-testid="quick-assign-no-sub"
                onClick={() =>
                  adminAssignUserPlan('current', {
                    planId: 'starter_free',
                    billingCycle: 'lifetime',
                    reason: 'সাবস্ক্রিপশন নেই (ফ্রি মোড)',
                  }).then(() =>
                    showToast(
                      isBn
                        ? 'ইউজার এখন সাবস্ক্রিপশন ছাড়া (ফ্রি) অবস্থায় আছেন।'
                        : 'User switched to free mode.'
                    )
                  )
                }
                className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 hover:border-slate-400 cursor-pointer transition-colors"
              >
                {isBn ? 'ফ্রি মোড (সাবস্ক্রিপশন নেই)' : 'Free Mode (None)'}
              </button>
              <button
                type="button"
                data-testid="quick-assign-20d"
                onClick={() =>
                  adminAssignUserPlan('current', {
                    planId: 'pro',
                    billingCycle: 'monthly',
                    customDaysRemaining: 20,
                    reason: '৩০ দিনের প্ল্যানে ১০ দিন ব্যবহৃত (২০ দিন বাকি)',
                  }).then(() =>
                    showToast(
                      isBn
                        ? 'ইউজারকে ২০ দিন বাকি থাকা সাবস্ক্রিপশন দেওয়া হয়েছে (ব্যানার হাইড থাকবে)।'
                        : 'Assigned 20 days remaining (banner hidden).'
                    )
                  )
                }
                className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 cursor-pointer transition-colors"
              >
                {isBn ? '২০ দিন বাকি (ব্যানার হাইড)' : '20 Days Left'}
              </button>
              <button
                type="button"
                data-testid="quick-assign-5d"
                onClick={() =>
                  adminAssignUserPlan('current', {
                    planId: 'pro',
                    billingCycle: 'monthly',
                    customDaysRemaining: 5,
                    reason: '৩০ দিনের প্ল্যানে ২৫ দিন ব্যবহৃত (৫ দিন বাকি)',
                  }).then(() =>
                    showToast(
                      isBn
                        ? 'ইউজারকে ৫ দিন বাকি থাকা সাবস্ক্রিপশন দেওয়া হয়েছে (রিনিউ ব্যানার শো করবে)।'
                        : 'Assigned 5 days remaining (renewal banner shown).'
                    )
                  )
                }
                className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 cursor-pointer transition-colors"
              >
                {isBn ? '৫ দিন বাকি (রিনিউ নোটিশ)' : '5 Days Left (Notice)'}
              </button>
              <button
                type="button"
                data-testid="quick-assign-30d"
                onClick={() =>
                  adminAssignUserPlan('current', {
                    planId: 'pro',
                    billingCycle: 'monthly',
                    customDaysRemaining: 30,
                    reason: 'নতুন ১ মাসের (৩০ দিন) সাবস্ক্রিপশন',
                  }).then(() =>
                    showToast(
                      isBn
                        ? 'ইউজারকে নতুন ৩০ দিনের সাবস্ক্রিপশন দেওয়া হয়েছে।'
                        : 'Assigned fresh 30-day subscription.'
                    )
                  )
                }
                className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-100 cursor-pointer transition-colors"
              >
                {isBn ? 'নতুন ১ মাস (৩০ দিন)' : 'Fresh 30 Days'}
              </button>
            </div>
          </div>

          <form onSubmit={handleAssignUser} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {directoryUsers.length > 0 && (
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                    {isBn
                      ? 'নিবন্ধিত ইউজার তালিকা থেকে বাছাই (ঐচ্ছিক)'
                      : 'Pick registered user (optional)'}
                  </label>
                  <select
                    aria-label={isBn ? 'নিবন্ধিত ইউজার নির্বাচন করুন' : 'Select registered user'}
                    data-testid="admin-sub-user-picker"
                    value={
                      directoryUsers.some((u) => u.uid === assignTargetUid) ? assignTargetUid : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) setAssignTargetUid(e.target.value);
                    }}
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  >
                    <option value="">
                      {isBn
                        ? '-- ইউজার নির্বাচন করুন (অথবা ডানে UID/ইমেইল লিখুন) --'
                        : '-- Select user (or enter UID/email) --'}
                    </option>
                    {directoryUsers.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} {u.email ? `(${u.email})` : ''} — {u.uid.slice(0, 10)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={directoryUsers.length > 0 ? '' : 'md:col-span-2'}>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isBn
                    ? "টার্গেট ইউজারের UID অথবা ইমেইল ('current' বর্তমান ইউজারের জন্য) *"
                    : "Target user UID or email ('current' for self) *"}
                </label>
                <input
                  type="text"
                  required
                  placeholder="current অথবা worker@gmail.com"
                  value={assignTargetUid}
                  onChange={(e) => setAssignTargetUid(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isBn ? 'প্ল্যান নির্বাচন করুন' : 'Plan tier'}
                </label>
                <select
                  value={assignPlanId}
                  onChange={(e) => setAssignPlanId(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                >
                  {subscriptionPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isBn ? p.nameBn : p.nameEn} ({formatBdtPrice(p.pricing.monthlyPriceBdt)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isBn ? 'মেয়াদকাল' : 'Billing cycle'}
                </label>
                <select
                  value={assignCycle}
                  onChange={(e) => {
                    const nextCycle = e.target.value as 'monthly' | 'yearly' | 'lifetime';
                    setAssignCycle(nextCycle);
                    if (nextCycle === 'monthly') setAssignCustomDaysRemaining('30');
                    if (nextCycle === 'yearly') setAssignCustomDaysRemaining('365');
                  }}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                >
                  <option value="monthly">{isBn ? '১ মাস (Monthly)' : 'Monthly'}</option>
                  <option value="yearly">{isBn ? '১ বছর (Yearly)' : 'Yearly'}</option>
                  <option value="lifetime">{isBn ? 'আজীবন (Lifetime)' : 'Lifetime'}</option>
                </select>
              </div>

              {assignPlanId !== 'starter_free' && assignCycle !== 'lifetime' && (
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                    {isBn ? 'বাকি মেয়াদ (দিন)' : 'Days remaining'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="3650"
                    value={assignCustomDaysRemaining}
                    onChange={(e) => setAssignCustomDaysRemaining(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={assignIsComplimentary}
                    onChange={(e) => setAssignIsComplimentary(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-700 cursor-pointer"
                  />
                  <span>
                    {isBn
                      ? 'কমপ্লিমেন্টারি গ্রান্ট / উপহার (৳০ ধার্য)'
                      : 'Complimentary gift grant (৳0 billed)'}
                  </span>
                </label>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  {isBn ? 'বরাদ্দের কারণ (Audit Reason)' : 'Audit reason'}
                </label>
                <input
                  type="text"
                  placeholder={
                    isBn
                      ? 'যেমন: পোশাক কর্মী প্রতিনিধি বা বিশেষ উপহার'
                      : 'e.g. Community leader or support grant'
                  }
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                  className="w-full min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isAssigning}
              className="w-full min-h-[48px] sm:min-h-[42px] py-2.5 px-5 rounded-xl text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <Gift className="w-4 h-4" />
              <span>
                {isAssigning
                  ? isBn
                    ? 'বরাদ্দ করা হচ্ছে...'
                    : 'Assigning...'
                  : isBn
                  ? 'প্ল্যান নিশ্চিত করুন'
                  : 'Confirm Assignment'}
              </span>
            </button>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: EDIT / CREATE PLAN                                         */}
      {/* ================================================================= */}
      {editingPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] w-full max-w-lg p-5 sm:p-6 shadow-2xl space-y-4 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {isBn
                  ? `প্ল্যান সম্পাদনা: ${editingPlan.nameBn}`
                  : `Edit Plan: ${editingPlan.nameEn}`}
              </h4>
              <button
                type="button"
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                onClick={() => setEditingPlan(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlanForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'প্ল্যানের নাম (বাংলা) *' : 'Plan Name (Bangla) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={editingPlan.nameBn}
                    onChange={(e) => setEditingPlan({ ...editingPlan, nameBn: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Plan Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingPlan.nameEn}
                    onChange={(e) => setEditingPlan({ ...editingPlan, nameEn: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {isBn ? 'প্ল্যানের বিবরণ (বাংলা) *' : 'Description (Bangla) *'}
                </label>
                <textarea
                  required
                  rows={2}
                  value={editingPlan.descriptionBn}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, descriptionBn: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={editingPlan.pricing.isFree}
                    onChange={(e) => {
                      const curPricing = editingPlan.pricing || {
                        isFree: false,
                        monthlyPriceBdt: 50,
                        yearlyPriceBdt: 500,
                        currency: 'BDT',
                      };
                      setEditingPlan({
                        ...editingPlan,
                        pricing: {
                          currency: 'BDT',
                          isFree: e.target.checked,
                          monthlyPriceBdt: e.target.checked ? 0 : curPricing.monthlyPriceBdt || 50,
                          yearlyPriceBdt: e.target.checked ? 0 : curPricing.yearlyPriceBdt || 500,
                        },
                      });
                    }}
                    className="w-4 h-4 rounded accent-emerald-700"
                  />
                  <span>{isBn ? 'সম্পূর্ণ ফ্রি প্ল্যান (৳০)' : 'Free plan (৳0)'}</span>
                </label>

                {!editingPlan.pricing?.isFree && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        {isBn ? 'মাসিক মূল্য (৳) *' : 'Monthly price (৳) *'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={editingPlan.pricing?.monthlyPriceBdt ?? 0}
                        onChange={(e) => {
                          const curPricing = editingPlan.pricing || {
                            isFree: false,
                            monthlyPriceBdt: 0,
                            yearlyPriceBdt: 0,
                            currency: 'BDT',
                          };
                          setEditingPlan({
                            ...editingPlan,
                            pricing: {
                              ...curPricing,
                              monthlyPriceBdt: parseInt(e.target.value, 10) || 0,
                            },
                          });
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        {isBn ? 'বার্ষিক মূল্য (৳) *' : 'Yearly price (৳) *'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={editingPlan.pricing?.yearlyPriceBdt ?? 0}
                        onChange={(e) => {
                          const curPricing = editingPlan.pricing || {
                            isFree: false,
                            monthlyPriceBdt: 0,
                            yearlyPriceBdt: 0,
                            currency: 'BDT',
                          };
                          setEditingPlan({
                            ...editingPlan,
                            pricing: {
                              ...curPricing,
                              yearlyPriceBdt: parseInt(e.target.value, 10) || 0,
                            },
                          });
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'স্ট্যাটাস' : 'Status'}
                  </label>
                  <select
                    value={editingPlan.status}
                    onChange={(e) =>
                      setEditingPlan({
                        ...editingPlan,
                        status: e.target.value as SubscriptionPlan['status'],
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
                  >
                    <option value="published">{isBn ? 'প্রকাশিত (Published)' : 'Published'}</option>
                    <option value="draft">{isBn ? 'ড্রাফট (Draft)' : 'Draft'}</option>
                    <option value="archived">{isBn ? 'আর্কাইভড (Archived)' : 'Archived'}</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'ব্যাজ টেক্সট (ঐচ্ছিক)' : 'Badge text (optional)'}
                  </label>
                  <input
                    type="text"
                    placeholder={isBn ? 'যেমন: জনপ্রিয় / সেরা চয়েস' : 'e.g. Popular'}
                    value={editingPlan.badgeTextBn || ''}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, badgeTextBn: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>

              {/* Benefits Editor */}
              <div className="space-y-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                  {isBn ? 'সুবিধাসমূহ (Benefits)' : 'Benefits'}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={isBn ? 'নতুন সুবিধা লিখুন...' : 'Add a benefit...'}
                    value={newBenefitInput}
                    onChange={(e) => setNewBenefitInput(e.target.value)}
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBenefitInput.trim()) return;
                      setEditingPlan({
                        ...editingPlan,
                        benefitsBn: [...(editingPlan.benefitsBn || []), newBenefitInput.trim()],
                      });
                      setNewBenefitInput('');
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold rounded-xl hover:bg-emerald-100 cursor-pointer"
                  >
                    {isBn ? 'যোগ' : 'Add'}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-28 overflow-y-auto">
                  {editingPlan.benefitsBn?.map((b, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-[11.5px]"
                    >
                      <span className="text-slate-800 dark:text-slate-200">{b}</span>
                      <button
                        type="button"
                        aria-label="Remove benefit"
                        onClick={() =>
                          setEditingPlan({
                            ...editingPlan,
                            benefitsBn: editingPlan.benefitsBn.filter((_, idx) => idx !== i),
                          })
                        }
                        className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {planFormError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {planFormError}
                </div>
              )}

              <div className="flex gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="flex-1 min-h-[44px] sm:min-h-[40px] py-2 px-4 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingPlan}
                  className="flex-1 min-h-[44px] sm:min-h-[40px] py-2 px-4 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingPlan
                    ? isBn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: LIVE PLAN PREVIEW                                          */}
      {/* ================================================================= */}
      {previewPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] w-full max-w-sm p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                {isBn ? 'শ্রমিক প্রিভিউ ভিউ' : 'Worker preview'}
              </span>
              <button
                type="button"
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                onClick={() => setPreviewPlan(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-400/70 dark:border-emerald-600/60 space-y-3">
              <div className="flex items-center gap-2">
                {getTierIcon(previewPlan.tier)}
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {isBn ? previewPlan.nameBn : previewPlan.nameEn}
                </h4>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBn ? previewPlan.descriptionBn : previewPlan.descriptionEn}
              </p>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatBdtPrice(previewPlan.pricing.monthlyPriceBdt)}
                {!previewPlan.pricing.isFree && (
                  <span className="text-xs font-sans font-normal text-slate-500">
                    {' '}
                    / {isBn ? 'মাস' : 'mo'}
                  </span>
                )}
              </div>
              <div className="space-y-1.5 text-xs pt-1">
                {previewPlan.benefitsBn?.map((b, i) => (
                  <div key={i} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                    <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{b}</span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPreviewPlan(null)}
              className="w-full min-h-[44px] sm:min-h-[40px] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold cursor-pointer"
            >
              {isBn ? 'বন্ধ করুন' : 'Close'}
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: EDIT / CREATE COUPON                                       */}
      {/* ================================================================= */}
      {editingCoupon && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h4 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>{isBn ? 'কুপন কোড সম্পাদনা / তৈরি' : 'Edit / Create Coupon'}</span>
              </h4>
              <button
                type="button"
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                onClick={() => setEditingCoupon(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCouponForm} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {isBn ? 'কুপন কোড (ইংরেজি বড় হাতের অক্ষর) *' : 'Coupon Code (UPPERCASE) *'}
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. SHROMIK50, EID2026"
                  value={editingCoupon.code}
                  onChange={(e) =>
                    setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'ছাড়ের ধরন' : 'Discount type'}
                  </label>
                  <select
                    value={editingCoupon.discountType}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        discountType: e.target.value as CouponCode['discountType'],
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100"
                  >
                    <option value="percentage">{isBn ? 'শতকরা (%)' : 'Percentage (%)'}</option>
                    <option value="fixed_bdt">{isBn ? 'নির্দিষ্ট BDT (৳)' : 'Fixed BDT (৳)'}</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'ছাড়ের পরিমাণ *' : 'Value *'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingCoupon.discountValue}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        discountValue: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono font-bold tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'প্রযোজ্য প্ল্যান' : 'Applicable plan'}
                  </label>
                  <select
                    value={editingCoupon.applicablePlanId || 'all'}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, applicablePlanId: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium text-slate-900 dark:text-slate-100"
                  >
                    <option value="all">{isBn ? 'সকল প্ল্যান' : 'All plans'}</option>
                    {subscriptionPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {isBn ? p.nameBn : p.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'সর্বোচ্চ ব্যবহারের সীমা' : 'Max uses'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder={isBn ? 'যেমন: 100' : 'e.g. 100'}
                    value={editingCoupon.maxUses ?? ''}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        maxUses: e.target.value ? parseInt(e.target.value, 10) : null,
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'মেয়াদ শেষের তারিখ' : 'Expiry date'}
                  </label>
                  <input
                    type="date"
                    value={editingCoupon.expiresAt || ''}
                    onChange={(e) =>
                      setEditingCoupon({ ...editingCoupon, expiresAt: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    {isBn ? 'স্ট্যাটাস' : 'Status'}
                  </label>
                  <select
                    value={editingCoupon.isActive ? 'active' : 'inactive'}
                    onChange={(e) =>
                      setEditingCoupon({
                        ...editingCoupon,
                        isActive: e.target.value === 'active',
                      })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
                  >
                    <option value="active">{isBn ? 'সক্রিয় (Active)' : 'Active'}</option>
                    <option value="inactive">{isBn ? 'নিষ্ক্রিয় (Inactive)' : 'Inactive'}</option>
                  </select>
                </div>
              </div>

              {couponError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {couponError}
                </div>
              )}

              <div className="flex gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingCoupon(null)}
                  className="flex-1 min-h-[44px] sm:min-h-[40px] py-2 px-4 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSavingCoupon}
                  className="flex-1 min-h-[44px] sm:min-h-[40px] py-2 px-4 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingCoupon
                    ? isBn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : isBn
                    ? 'সংরক্ষণ করুন'
                    : 'Save Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CONFIRM DELETE                                             */}
      {/* ================================================================= */}
      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-sub-delete-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3
                  id="admin-sub-delete-confirm-title"
                  className="text-sm font-bold text-slate-900 dark:text-white"
                >
                  {confirmDeleteTarget.type === 'plan'
                    ? isBn
                      ? 'প্ল্যান মুছে ফেলুন'
                      : 'Delete Subscription Plan'
                    : isBn
                    ? 'কুপন মুছে ফেলুন'
                    : 'Delete Coupon Code'}
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {confirmDeleteTarget.type === 'plan'
                    ? isBn
                      ? `আপনি কি সত্যিই "${confirmDeleteTarget.item.nameBn}" প্ল্যানটি মুছে ফেলতে চান?`
                      : `Delete "${confirmDeleteTarget.item.nameEn}" plan?`
                    : isBn
                    ? `আপনি কি সত্যিই "${confirmDeleteTarget.item.code}" কুপনটি মুছে ফেলতে চান?`
                    : `Delete "${confirmDeleteTarget.item.code}" coupon?`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isDeletingTarget}
                onClick={() => setConfirmDeleteTarget(null)}
                className="flex-1 min-h-[44px] sm:min-h-[40px] py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeletingTarget}
                onClick={() => {
                  void executeConfirmedDelete();
                }}
                className="flex-1 min-h-[44px] sm:min-h-[40px] py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {isDeletingTarget
                  ? isBn
                    ? 'মুছে ফেলা হচ্ছে...'
                    : 'Deleting...'
                  : isBn
                  ? 'হ্যাঁ, মুছে ফেলুন'
                  : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
