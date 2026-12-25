import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayVerifyOrderId,
  buildPayVerifyReceiptHtml,
  computeSubscriptionExpiryDate,
  filterConfiguredPayVerifyMethods,
  formatCountdownMmSs,
  isPreviewOriginUrl,
  isRealBdWalletNumber,
  isSafeHttpsGatewayUrl,
  maskSecret,
  resolvePayVerifyWebhookUrlInfo,
} from './payverify.ts';
import {
  buildAdminStatus,
  buildPublicConfig,
  cancelPaymentSession,
  computePayVerifyWebhookSignature,
  createPayVerifyRuntimeState,
  createPaymentSession,
  getUserPayments,
  processPayVerifyWebhook,
  submitSessionTrx,
  testPayVerifyConnection,
  updateAdminConfig,
  verifyPayVerifyWebhookSignature,
} from './payverifyServer.ts';

test('PayVerify secrets are masked and never returned in admin status or public config', () => {
  const state = createPayVerifyRuntimeState();
  const saved = updateAdminConfig(state, 'admin_uid_1', {
    enabled: true,
    storeId: 'STORE_SECRET_9981',
    apiKey: 'pv_live_super_secret_key_ABCD',
    webhookSecret: 'whsec_very_secret_value_1234',
    methods: [
      { key: 'bkash', enabled: true, accountNumber: '01712345678', accountType: 'merchant' },
      { key: 'nagad', enabled: true, accountNumber: '01XXXXXXXXX', accountType: 'personal' },
      { key: 'rocket', enabled: false, accountNumber: '01812345678', accountType: 'personal' },
    ],
  });

  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const adminStatus = buildAdminStatus(state);
  assert.equal(adminStatus.hasStoreId, true);
  assert.equal(adminStatus.storeIdMasked, '••••9981');
  assert.equal(adminStatus.hasApiKey, true);
  assert.equal(adminStatus.apiKeyMasked, '••••ABCD');
  assert.equal(adminStatus.hasWebhookSecret, true);
  assert.equal(adminStatus.webhookSecretMasked, '••••1234');

  const serializedAdmin = JSON.stringify(adminStatus);
  assert.ok(!serializedAdmin.includes('STORE_SECRET_9981'));
  assert.ok(!serializedAdmin.includes('pv_live_super_secret_key_ABCD'));
  assert.ok(!serializedAdmin.includes('whsec_very_secret_value_1234'));

  const publicCfg = buildPublicConfig(state);
  assert.equal(publicCfg.enabled, true);
  assert.equal(publicCfg.hasAnyRealMethod, true);
  // Only valid enabled bKash method should appear (placeholder Nagad & disabled Rocket excluded)
  assert.equal(publicCfg.methods.length, 1);
  assert.equal(publicCfg.methods[0].key, 'bkash');
  assert.equal(publicCfg.methods[0].accountNumber, '01712345678');

  const serializedPublic = JSON.stringify(publicCfg);
  assert.ok(!serializedPublic.includes('STORE_SECRET_9981'));
  assert.ok(!serializedPublic.includes('pv_live_super_secret_key_ABCD'));
  assert.ok(!serializedPublic.includes('whsec_very_secret_value_1234'));
});

test('Blank secret fields on subsequent edit preserve previously saved credentials', () => {
  const state = createPayVerifyRuntimeState();
  updateAdminConfig(state, 'admin_1', {
    enabled: true,
    storeId: 'STORE_1234',
    apiKey: 'KEY_5678',
    webhookSecret: 'WHSEC_9999',
  });
  // Edit with blank credentials (cancel/keep existing behavior)
  updateAdminConfig(state, 'admin_1', {
    enabled: false,
    storeId: '',
    apiKey: '   ',
    webhookSecret: '',
  });
  const status = buildAdminStatus(state);
  assert.equal(status.enabled, false);
  assert.equal(status.hasStoreId, true);
  assert.equal(status.storeIdMasked, '••••1234');
  assert.equal(status.hasApiKey, true);
  assert.equal(status.apiKeyMasked, '••••5678');
  assert.equal(status.hasWebhookSecret, true);
  assert.equal(status.webhookSecretMasked, '••••9999');
});

test('Validators reject placeholder numbers and unsafe SSRF URLs', () => {
  assert.equal(isRealBdWalletNumber('01XXXXXXXXX'), false);
  assert.equal(isRealBdWalletNumber('01700000000'), false);
  assert.equal(isRealBdWalletNumber('01712345678'), true);
  assert.equal(isRealBdWalletNumber('8801912345678'), true);
  assert.equal(maskSecret('ab'), '••••');
  assert.equal(maskSecret('abcdef1234'), '••••1234');

  assert.equal(isSafeHttpsGatewayUrl('http://api.payverify.test'), false);
  assert.equal(isSafeHttpsGatewayUrl('https://localhost:3000'), false);
  assert.equal(isSafeHttpsGatewayUrl('https://127.0.0.1/api'), false);
  assert.equal(isSafeHttpsGatewayUrl('https://169.254.169.254/latest'), false);
  assert.equal(isSafeHttpsGatewayUrl('https://10.0.0.5/api'), false);
  assert.equal(isSafeHttpsGatewayUrl('https://api.payverify.example.com'), true);

  assert.equal(formatCountdownMmSs(125_000, 'en'), '02:05');
  assert.equal(computeSubscriptionExpiryDate('2026-12-01', 'monthly'), '2026-12-31');
  assert.equal(computeSubscriptionExpiryDate('2026-01-01', 'yearly'), '2027-01-01');
  assert.match(buildPayVerifyOrderId('userABC123', 'pro_vip', 1700000000), /^SS-USERABC1-PROVIP-1700000000$/);

  const filtered = filterConfiguredPayVerifyMethods([
    { key: 'bkash', labelBn: 'বিকাশ', labelEn: 'bKash', accountNumber: '01XXXXXXXXX', accountType: 'personal', enabled: true },
    { key: 'upay', labelBn: 'উপায়', labelEn: 'Upay', accountNumber: '01912345678', accountType: 'merchant', enabled: true, qrCodeDataUrl: 'javascript:alert(1)' },
  ]);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].key, 'upay');
  assert.equal(filtered[0].qrCodeDataUrl, null);
});

test('Connection test reports honest failure when credentials or Base URL are missing', async () => {
  const state = createPayVerifyRuntimeState();
  const res1 = await testPayVerifyConnection(state, 'admin_1');
  assert.equal(res1.lastTestStatus, 'failed');

  updateAdminConfig(state, 'admin_1', {
    storeId: 'STORE_1111',
    apiKey: 'KEY_2222',
    apiBaseUrl: '',
  });
  const res2 = await testPayVerifyConnection(state, 'admin_1');
  assert.equal(res2.lastTestStatus, 'failed');
  assert.ok(res2.lastTestMessageBn.includes('API Base URL'));
});

test('TrxID submission ONLY sets pending_verification and NEVER activates plan', () => {
  const state = createPayVerifyRuntimeState();
  updateAdminConfig(state, 'admin_1', {
    enabled: true,
    webhookSecret: 'whsec_test_secret_123456',
    methods: [
      { key: 'bkash', enabled: true, accountNumber: '01712345678', accountType: 'personal' },
    ],
  });

  const nowMs = Date.UTC(2026, 11, 24, 10, 0, 0);
  const created = createPaymentSession(state, {
    userId: 'worker_1',
    planId: 'pro',
    planNameBn: 'প্রো প্ল্যান',
    planNameEn: 'Pro Plan',
    billingCycle: 'monthly',
    originalAmountBdt: 49,
    amountBdt: 49,
    nowMs,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.session.status, 'created');
  assert.equal(created.session.amountBdt, 49);
  assert.equal(created.session.methods.length, 1);

  const trxRes = submitSessionTrx(state, {
    sessionId: created.session.sessionId,
    userId: 'worker_1',
    selectedMethod: 'bkash',
    senderPhone: '01812345678',
    transactionId: 'trx998877',
    nowMs: nowMs + 60_000,
  });
  assert.equal(trxRes.ok, true);
  if (!trxRes.ok) return;

  assert.equal(trxRes.session.status, 'pending_verification');
  assert.equal(trxRes.session.transactionId, 'TRX998877');

  // Verify user does NOT have an active subscription from TrxID alone
  const userPay = getUserPayments(state, 'worker_1');
  assert.equal(userPay.verifiedSubscription, null);
});

test('Webhook signature check, amount mismatch rejection, and idempotent single activation', () => {
  const secret = 'whsec_real_signing_secret_987654';
  const state = createPayVerifyRuntimeState();
  updateAdminConfig(state, 'admin_1', {
    enabled: true,
    webhookSecret: secret,
    methods: [
      { key: 'nagad', enabled: true, accountNumber: '01612345678', accountType: 'merchant' },
    ],
  });

  const nowMs = Date.UTC(2026, 11, 24, 10, 0, 0);
  const created = createPaymentSession(state, {
    userId: 'worker_2',
    planId: 'pro_vip',
    planNameBn: 'প্রো ভিআইপি',
    planNameEn: 'Pro VIP',
    billingCycle: 'monthly',
    originalAmountBdt: 99,
    amountBdt: 99,
    nowMs,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  // 1. Invalid signature rejected
  const badPayload = JSON.stringify({
    orderId: created.session.orderId,
    paymentId: 'PV_BAD_1',
    amount: 99,
    status: 'success',
  });
  const badRes = processPayVerifyWebhook(state, {
    rawBody: badPayload,
    signatureHeader: '0'.repeat(64),
    parsedBody: JSON.parse(badPayload),
  });
  assert.equal(badRes.statusCode, 401);
  assert.equal(getUserPayments(state, 'worker_2').verifiedSubscription, null);

  // 2. Amount mismatch rejected even with valid signature
  const mismatchPayload = JSON.stringify({
    orderId: created.session.orderId,
    paymentId: 'PV_MISMATCH_1',
    amount: 49, // expected 99!
    status: 'success',
  });
  const mismatchSig = computePayVerifyWebhookSignature(mismatchPayload, secret);
  assert.equal(verifyPayVerifyWebhookSignature(mismatchPayload, secret, mismatchSig), true);
  const mismatchRes = processPayVerifyWebhook(state, {
    rawBody: mismatchPayload,
    signatureHeader: mismatchSig,
    parsedBody: JSON.parse(mismatchPayload),
  });
  assert.equal(mismatchRes.statusCode, 400);
  assert.equal(getUserPayments(state, 'worker_2').verifiedSubscription, null);

  // 3. Valid signed webhook activates plan once and sets expiry date
  const validPayload = JSON.stringify({
    orderId: created.session.orderId,
    paymentId: 'PV_OK_1001',
    amount: 99,
    status: 'success',
  });
  const validSig = computePayVerifyWebhookSignature(validPayload, secret);
  const okRes = processPayVerifyWebhook(state, {
    rawBody: validPayload,
    signatureHeader: `sha256=${validSig}`,
    parsedBody: JSON.parse(validPayload),
    nowISO: '2026-12-24T10:15:00.000Z',
  });
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.activated, true);

  const subAfterFirst = getUserPayments(state, 'worker_2').verifiedSubscription;
  assert.ok(subAfterFirst);
  assert.equal(subAfterFirst.status, 'active');
  assert.equal(subAfterFirst.planId, 'pro_vip');
  assert.equal(subAfterFirst.endDate, '2027-01-23');

  // 4. Duplicate webhook replay is idempotently skipped (never double-activates)
  const dupRes = processPayVerifyWebhook(state, {
    rawBody: validPayload,
    signatureHeader: validSig,
    parsedBody: JSON.parse(validPayload),
    nowISO: '2026-12-25T10:15:00.000Z',
  });
  assert.equal(dupRes.statusCode, 200);
  assert.equal(dupRes.body.duplicate, true);
  const subAfterDup = getUserPayments(state, 'worker_2').verifiedSubscription;
  assert.equal(subAfterDup?.endDate, '2027-01-23');

  // 5. Receipt HTML escapes XSS
  const receipt = buildPayVerifyReceiptHtml(
    {
      ...created.session,
      status: 'verified',
      planNameBn: '<script>alert(1)</script>',
      receiptNumber: 'RCP-20261224-OK1001',
      planStartDate: '2026-12-24',
      planEndDate: '2027-01-23',
      verifiedAt: '2026-12-24T10:15:00.000Z',
    },
    'bn'
  );
  assert.ok(!receipt.includes('<script>alert(1)</script>'));
  assert.ok(receipt.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

test('Cancel then buy again yields fresh session ID, order ID, countdown, and empty TrxID', () => {
  const state = createPayVerifyRuntimeState();
  updateAdminConfig(state, 'admin_1', {
    enabled: true,
    methods: [
      { key: 'rocket', enabled: true, accountNumber: '01512345678', accountType: 'personal' },
    ],
  });

  const s1 = createPaymentSession(state, {
    userId: 'worker_3',
    planId: 'pro',
    planNameBn: 'প্রো',
    planNameEn: 'Pro',
    billingCycle: 'monthly',
    originalAmountBdt: 49,
    amountBdt: 49,
    nowMs: 1_700_000_000_000,
  });
  assert.equal(s1.ok, true);
  if (!s1.ok) return;

  const cancelled = cancelPaymentSession(state, s1.session.sessionId, 'worker_3');
  assert.equal(cancelled.ok, true);
  if (!cancelled.ok) return;
  assert.equal(cancelled.session.status, 'cancelled');

  const s2 = createPaymentSession(state, {
    userId: 'worker_3',
    planId: 'pro',
    planNameBn: 'প্রো',
    planNameEn: 'Pro',
    billingCycle: 'monthly',
    originalAmountBdt: 49,
    amountBdt: 49,
    nowMs: 1_700_000_060_000,
  });
  assert.equal(s2.ok, true);
  if (!s2.ok) return;
  assert.notEqual(s2.session.sessionId, s1.session.sessionId);
  assert.notEqual(s2.session.orderId, s1.session.orderId);
  assert.equal(s2.session.transactionId, null);
  assert.equal(s2.session.status, 'created');
  assert.ok(Date.parse(s2.session.expiresAt) > Date.parse(s1.session.expiresAt));
});

test('resolvePayVerifyWebhookUrlInfo never leaks preview URLs in production mode', () => {
  assert.equal(
    isPreviewOriginUrl('https://ais-dev-abc123.asia-southeast1.run.app'),
    true
  );
  assert.equal(
    isPreviewOriginUrl('https://ais-pre-abc123.asia-southeast1.run.app'),
    true
  );
  assert.equal(isPreviewOriginUrl('http://localhost:3000'), true);
  assert.equal(isPreviewOriginUrl('https://shromiksathi.com'), false);

  const testEnv = resolvePayVerifyWebhookUrlInfo({
    origin: 'https://ais-dev-abc123.asia-southeast1.run.app',
    isTestEnv: true,
    webhookUrlPath: '/api/payverify/webhook',
  });
  assert.equal(testEnv.environmentLabelBn, 'TEST পরিবেশ');
  assert.equal(testEnv.isPreviewWarning, true);
  assert.equal(
    testEnv.url,
    'https://ais-dev-abc123.asia-southeast1.run.app/api/payverify/webhook'
  );
  assert.equal(testEnv.canCopy, true);

  const prodOnPreview = resolvePayVerifyWebhookUrlInfo({
    origin: 'https://ais-pre-abc123.asia-southeast1.run.app',
    isTestEnv: false,
    webhookUrlPath: '/api/payverify/webhook',
    configuredProductionOrigin: '',
  });
  assert.equal(prodOnPreview.environmentLabelBn, 'ডোমেইন সেট নেই');
  assert.equal(prodOnPreview.url, '/api/payverify/webhook');
  assert.equal(prodOnPreview.canCopy, false);
  assert.ok(!prodOnPreview.url.includes('ais-pre-'));

  const prodConfigured = resolvePayVerifyWebhookUrlInfo({
    origin: 'https://ais-pre-abc123.asia-southeast1.run.app',
    isTestEnv: false,
    webhookUrlPath: '/api/payverify/webhook',
    configuredProductionOrigin: 'https://shromiksathi.com/',
  });
  assert.equal(prodConfigured.environmentLabelBn, 'প্রোডাকশন');
  assert.equal(prodConfigured.isPreviewWarning, false);
  assert.equal(prodConfigured.url, 'https://shromiksathi.com/api/payverify/webhook');
  assert.equal(prodConfigured.canCopy, true);
});

