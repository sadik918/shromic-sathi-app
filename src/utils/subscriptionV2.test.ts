import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GLOBAL_SUBSCRIPTION_CONFIG,
  DEFAULT_SUBSCRIPTION_PLANS,
  type UserSubscriptionRecord,
} from './subscriptionLogic';
import {
  buildHonestPaymentHistory,
  buildUnifiedPlanFeatureRows,
  getConfiguredPaymentMethods,
  getDaysRemainingReal,
  getRespectfulPlanAction,
  hasPaidPlansLive,
  isRealPaymentNumber,
  resolveHonestSubscriptionHero,
} from './subscriptionV2';

test('fresh user and free-for-all mode never display paid VIP plan as active', () => {
  // App free for all (master switch OFF)
  const freeAllHero = resolveHonestSubscriptionHero({
    isSystemEnabled: false,
    userSub: null,
    publishedPlans: DEFAULT_SUBSCRIPTION_PLANS,
    todayISO: '2026-12-21',
    lang: 'bn',
  });
  assert.equal(freeAllHero.statusKey, 'free_all');
  assert.equal(freeAllHero.planName, 'সম্পূর্ণ ফ্রি');
  assert.equal(freeAllHero.isPaidActiveDisplay, false);
  assert.equal(freeAllHero.showFreeForAllBanner, true);
  assert.equal(freeAllHero.endDateISO, null);
  assert.equal(freeAllHero.daysRemaining, null);

  // Paid system ON, fresh user with NO record
  const freshUserHero = resolveHonestSubscriptionHero({
    isSystemEnabled: true,
    userSub: null,
    publishedPlans: DEFAULT_SUBSCRIPTION_PLANS,
    todayISO: '2026-12-21',
    lang: 'bn',
  });
  assert.equal(freshUserHero.statusKey, 'free');
  assert.equal(freshUserHero.planName, 'স্টার্টার ফ্রি');
  assert.equal(freshUserHero.isPaidActiveDisplay, false);
  assert.equal(freshUserHero.showFreeForAllBanner, false);
  assert.equal(freshUserHero.daysRemaining, null);
});

test('TrxID submission pending never displays paid plan as active', () => {
  const pendingSub: UserSubscriptionRecord = {
    userId: 'u1',
    planId: 'starter_free',
    status: 'free',
    pendingRequest: {
      id: 'req_1',
      userId: 'u1',
      planId: 'pro',
      billingCycle: 'monthly',
      amountBdt: 49,
      paymentMethod: 'bkash',
      transactionId: 'TRX999',
      senderPhone: '01711223344',
      requestedAt: '2026-12-21T08:00:00Z',
      status: 'pending',
    },
  };

  const hero = resolveHonestSubscriptionHero({
    isSystemEnabled: true,
    userSub: pendingSub,
    publishedPlans: DEFAULT_SUBSCRIPTION_PLANS,
    todayISO: '2026-12-21',
    lang: 'bn',
  });
  assert.equal(hero.statusKey, 'pending_only');
  assert.equal(hero.isPaidActiveDisplay, false);
  assert.equal(hero.statusLabel, 'ফ্রি');
  assert.equal(hero.cycleLabel, 'যাচাই চলছে');
  assert.equal(hero.pendingRequest?.transactionId, 'TRX999');
});

test('placeholder payment numbers (01XXXXXXXXX) are strictly suppressed', () => {
  assert.equal(isRealPaymentNumber('01XXXXXXXXX'), false);
  assert.equal(isRealPaymentNumber('01700000000'), false);
  assert.equal(isRealPaymentNumber(''), false);
  assert.equal(isRealPaymentNumber('01711223344'), true);

  const defaultCfg = getConfiguredPaymentMethods(DEFAULT_GLOBAL_SUBSCRIPTION_CONFIG);
  assert.equal(defaultCfg.hasAnyRealMethod, false);
  assert.equal(defaultCfg.bkash.enabled, false);
  assert.equal(defaultCfg.nagad.enabled, false);

  const realCfg = getConfiguredPaymentMethods({
    paymentNumberBkash: '01711-223344',
    paymentNumberNagad: '01XXXXXXXXX',
  });
  assert.equal(realCfg.hasAnyRealMethod, true);
  assert.equal(realCfg.bkash.enabled, true);
  assert.equal(realCfg.bkash.number, '01711223344');
  assert.equal(realCfg.nagad.enabled, false);

  assert.equal(hasPaidPlansLive(false, DEFAULT_SUBSCRIPTION_PLANS), false);
  assert.equal(hasPaidPlansLive(true, DEFAULT_SUBSCRIPTION_PLANS), true);
});

test('unified feature matrix matches Free plan config without all-X contradiction', () => {
  const rows = buildUnifiedPlanFeatureRows(DEFAULT_SUBSCRIPTION_PLANS, true);
  assert.equal(rows.length, 12);

  const freeSalary = rows.find((r) => r.featureKey === 'salary')?.cellsByPlanId['starter_free'];
  assert.equal(freeSalary?.symbol, '✓');
  assert.equal(freeSalary?.status, 'limited');

  const freeOt = rows.find((r) => r.featureKey === 'overtime')?.cellsByPlanId['starter_free'];
  assert.equal(freeOt?.symbol, '✓');
  assert.equal(freeOt?.labelBn, 'সর্বোচ্চ ৬০টি');

  const proOt = rows.find((r) => r.featureKey === 'overtime')?.cellsByPlanId['pro'];
  assert.equal(proOt?.symbol, '✓');
  assert.equal(proOt?.labelBn, 'সীমাহীন');

  // When system is free for all, every plan shows included unlimited
  const freeAllRows = buildUnifiedPlanFeatureRows(DEFAULT_SUBSCRIPTION_PLANS, false);
  const allIncluded = freeAllRows.every((r) => r.cellsByPlanId['starter_free']?.status === 'included');
  assert.equal(allIncluded, true);
});

test('respectful plan actions never contain demeaning words like নিম্নমানের', () => {
  const lower = getRespectfulPlanAction({
    isCurrent: false,
    plan: DEFAULT_SUBSCRIPTION_PLANS[0],
    currentPlanTier: 'pro',
    isSystemEnabled: true,
    hasRealPaymentMethod: true,
    lang: 'bn',
  });
  assert.equal(lower.disabled, true);
  assert.equal(/নিম্নমানের/.test(lower.label), false);
  assert.equal(lower.label, 'বর্তমান প্ল্যানে অন্তর্ভুক্ত');

  const noGateway = getRespectfulPlanAction({
    isCurrent: false,
    plan: DEFAULT_SUBSCRIPTION_PLANS[1],
    currentPlanTier: 'starter_free',
    isSystemEnabled: true,
    hasRealPaymentMethod: false,
    lang: 'bn',
  });
  assert.equal(noGateway.disabled, true);
  assert.equal(noGateway.mode, 'unavailable');
});

test('trial, expiry days remaining, and real payment history are exact and deduped', () => {
  assert.equal(getDaysRemainingReal('2026-12-26', '2026-12-21'), 5);
  assert.equal(getDaysRemainingReal(null, '2026-12-21'), null);

  const trialSub: UserSubscriptionRecord = {
    userId: 'u1',
    planId: 'pro',
    status: 'complimentary',
    startDate: '2026-12-15',
    endDate: '2026-12-26',
    grantedReason: 'Welcome Trial',
    paymentHistory: [
      {
        id: 'p1',
        userId: 'u1',
        planId: 'pro',
        billingCycle: 'monthly',
        amountBdt: 49,
        paymentMethod: 'bkash',
        transactionId: 'TRX1',
        senderPhone: '01711223344',
        requestedAt: '2026-12-15T10:00:00Z',
        status: 'approved',
      },
    ],
    pendingRequest: {
      id: 'p1',
      userId: 'u1',
      planId: 'pro',
      billingCycle: 'monthly',
      amountBdt: 49,
      paymentMethod: 'bkash',
      transactionId: 'TRX1',
      senderPhone: '01711223344',
      requestedAt: '2026-12-15T10:00:00Z',
      status: 'approved',
    },
  };

  const hero = resolveHonestSubscriptionHero({
    isSystemEnabled: true,
    userSub: trialSub,
    publishedPlans: DEFAULT_SUBSCRIPTION_PLANS,
    todayISO: '2026-12-21',
    lang: 'bn',
  });
  assert.equal(hero.statusKey, 'trial');
  assert.equal(hero.isTrial, true);
  assert.equal(hero.daysRemaining, 5);
  assert.ok(hero.trialAfterNote.length > 0);

  const history = buildHonestPaymentHistory(trialSub, DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(history.length, 1);
  assert.equal(history[0].statusLabelBn, 'অনুমোদিত');

  assert.equal(buildHonestPaymentHistory(null, DEFAULT_SUBSCRIPTION_PLANS).length, 0);
});
