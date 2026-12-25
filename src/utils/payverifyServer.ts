/**
 * Server-only PayVerify integration engine & Firebase ID Token verifier.
 * Uses Node.js built-ins only (`crypto`) — zero extra npm packages.
 * NEVER import this file from any client-side component under src/components or src/context.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  PAYVERIFY_SESSION_TTL_MS,
  buildPayVerifyOrderId,
  buildPendingTrxTransition,
  createDefaultPayVerifyMethods,
  evaluateWebhookActivation,
  filterConfiguredPayVerifyMethods,
  isSafeHttpsGatewayUrl,
  maskSecret,
  type PayVerifyAdminStatus,
  type PayVerifyAuditEntry,
  type PayVerifyMethodConfig,
  type PayVerifyMethodKey,
  type PayVerifyPaymentSession,
  type PayVerifyPublicConfig,
  type PayVerifyTestStatus,
  type PayVerifyVerifiedSubscription,
} from './payverify.ts';

const PRIMARY_SUPER_ADMIN_EMAIL = 'sadikulislam45974@gmail.com';
const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
}

interface PayVerifySecretStore {
  enabled: boolean;
  apiBaseUrl: string;
  storeId: string;
  apiKey: string;
  webhookSecret: string;
  methods: PayVerifyMethodConfig[];
  lastTestStatus: PayVerifyTestStatus;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  sourceEnvPresent: boolean;
}

const KNOWN_APP_FIREBASE_PROJECTS = ['gen-lang-client-0524311670', 'shromik-sathi'] as const;

export function resolveAllowedFirebaseProjectIds(): string[] {
  const ids = new Set<string>(KNOWN_APP_FIREBASE_PROJECTS);
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  if (fromEnv) ids.add(fromEnv);
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      if (parsed && typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        ids.add(parsed.projectId.trim());
      }
    }
  } catch {
    // ignore read failure
  }
  return Array.from(ids);
}

export function classifyVerifiedFirebaseClaims(payload: Record<string, unknown>): {
  email: string;
  emailVerified: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
} {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const firebaseObj =
    payload.firebase && typeof payload.firebase === 'object'
      ? (payload.firebase as Record<string, unknown>)
      : null;
  const signInProvider =
    typeof firebaseObj?.sign_in_provider === 'string' ? firebaseObj.sign_in_provider.trim() : '';
  const isGoogle = signInProvider === 'google.com';
  const emailVerified = payload.email_verified === true || isGoogle;
  const roleClaim = typeof payload.role === 'string' ? payload.role.trim().toLowerCase() : '';
  const isDemoEmail = email === 'demo@therate.gmail.com';
  const isPrimarySuperAdmin = !isDemoEmail && email === PRIMARY_SUPER_ADMIN_EMAIL;
  const isSuperAdminClaim =
    !isDemoEmail &&
    emailVerified &&
    (payload.super_admin === true ||
      payload.superAdmin === true ||
      roleClaim === 'super_admin' ||
      roleClaim === 'superadmin');
  const isSuperAdmin = Boolean(isPrimarySuperAdmin || isSuperAdminClaim);
  const isAdmin = Boolean(
    isSuperAdmin ||
      (!isDemoEmail && emailVerified && (payload.admin === true || roleClaim === 'admin'))
  );
  return { email, emailVerified, isSuperAdmin, isAdmin };
}

const cachedCerts: { certs: Record<string, string>; expiresAtMs: number } = {
  certs: {},
  expiresAtMs: 0,
};

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts.expiresAtMs > now && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public certs (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 3600) : 600;
  cachedCerts.certs = certs;
  cachedCerts.expiresAtMs = now + Math.max(60, ttlSec) * 1000;
  return certs;
}

function base64UrlDecodeToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export async function verifyFirebaseBearerToken(
  authorizationHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const allowedProjects = resolveAllowedFirebaseProjectIds();
  if (allowedProjects.length === 0) return null;

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecodeToBuffer(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecodeToBuffer(parts[1]).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp);
  const iat = Number(payload.iat);
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const aud = String(payload.aud || '');
  const iss = String(payload.iss || '');
  const matchedProject = allowedProjects.find(
    (pid) => aud === pid && iss === `https://securetoken.google.com/${pid}`
  );

  if (
    !sub ||
    sub.length > 128 ||
    !matchedProject ||
    !Number.isFinite(exp) ||
    exp <= nowSec ||
    !Number.isFinite(iat) ||
    iat > nowSec + 120
  ) {
    return null;
  }

  try {
    const certs = await getGoogleSecureTokenCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const signature = base64UrlDecodeToBuffer(parts[2]);
    if (!verifier.verify(cert, signature)) {
      return null;
    }
  } catch {
    return null;
  }

  const claims = classifyVerifiedFirebaseClaims(payload);

  return {
    uid: sub,
    email: claims.email,
    emailVerified: claims.emailVerified,
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
    isSuperAdmin: claims.isSuperAdmin,
    isAdmin: claims.isAdmin,
  };
}

/** Verifies HMAC-SHA256 webhook signature using constant-time comparison. */
export function verifyPayVerifyWebhookSignature(
  rawBody: string,
  webhookSecret: string,
  signatureHeader: string | undefined
): boolean {
  const cleanSecret = String(webhookSecret || '').trim();
  const rawSig = String(signatureHeader || '').trim();
  if (!cleanSecret || !rawSig || !rawBody) return false;

  const cleanSig = rawSig.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanSig)) return false;

  const expectedHex = crypto
    .createHmac('sha256', cleanSecret)
    .update(rawBody, 'utf8')
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(cleanSig, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Computes HMAC-SHA256 signature (useful in tests and diagnostics). */
export function computePayVerifyWebhookSignature(rawBody: string, webhookSecret: string): string {
  return crypto.createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');
}

function initSecretStoreFromEnv(): PayVerifySecretStore {
  const apiBaseUrlRaw = (process.env.PAYVERIFY_API_BASE_URL || '').trim();
  const storeId = (process.env.PAYVERIFY_STORE_ID || '').trim();
  const apiKey = (process.env.PAYVERIFY_API_KEY || '').trim();
  const webhookSecret = (process.env.PAYVERIFY_WEBHOOK_SECRET || '').trim();
  const enabledEnv = String(process.env.PAYVERIFY_ENABLED || '').trim().toLowerCase() === 'true';

  return {
    enabled: enabledEnv,
    apiBaseUrl: isSafeHttpsGatewayUrl(apiBaseUrlRaw) ? apiBaseUrlRaw.replace(/\/+$/, '') : '',
    storeId,
    apiKey,
    webhookSecret,
    methods: createDefaultPayVerifyMethods(),
    lastTestStatus: 'untested',
    lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
    lastTestMessageEn: 'Connection has not been tested yet.',
    lastTestedAt: null,
    updatedAt: null,
    sourceEnvPresent: Boolean(storeId || apiKey || webhookSecret),
  };
}

export interface PayVerifyRuntimeState {
  config: PayVerifySecretStore;
  sessions: Map<string, PayVerifyPaymentSession>;
  orderIdToSessionId: Map<string, string>;
  processedPaymentIds: Set<string>;
  verifiedSubscriptionsByUser: Map<string, PayVerifyVerifiedSubscription>;
  auditLogs: PayVerifyAuditEntry[];
}

export function createPayVerifyRuntimeState(): PayVerifyRuntimeState {
  return {
    config: initSecretStoreFromEnv(),
    sessions: new Map(),
    orderIdToSessionId: new Map(),
    processedPaymentIds: new Set(),
    verifiedSubscriptionsByUser: new Map(),
    auditLogs: [],
  };
}

const defaultState = createPayVerifyRuntimeState();

export function getDefaultPayVerifyState(): PayVerifyRuntimeState {
  return defaultState;
}

function appendAudit(
  state: PayVerifyRuntimeState,
  entry: Omit<PayVerifyAuditEntry, 'id' | 'timestamp'>
): PayVerifyAuditEntry {
  const full: PayVerifyAuditEntry = {
    id: `pv_aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.auditLogs.unshift(full);
  if (state.auditLogs.length > 200) {
    state.auditLogs.length = 200;
  }
  return full;
}

export function buildPublicConfig(state: PayVerifyRuntimeState): PayVerifyPublicConfig {
  const realMethods = filterConfiguredPayVerifyMethods(state.config.methods);
  const hasGatewayApi = Boolean(
    state.config.apiBaseUrl && state.config.storeId && state.config.apiKey
  );
  return {
    enabled: state.config.enabled,
    methods: state.config.enabled ? realMethods : [],
    hasAnyRealMethod: state.config.enabled && realMethods.length > 0,
    hasGatewayApi: state.config.enabled && hasGatewayApi,
    updatedAt: state.config.updatedAt,
  };
}

export function buildAdminStatus(state: PayVerifyRuntimeState): PayVerifyAdminStatus {
  return {
    enabled: state.config.enabled,
    apiBaseUrl: state.config.apiBaseUrl,
    hasStoreId: Boolean(state.config.storeId),
    storeIdMasked: maskSecret(state.config.storeId),
    hasApiKey: Boolean(state.config.apiKey),
    apiKeyMasked: maskSecret(state.config.apiKey),
    hasWebhookSecret: Boolean(state.config.webhookSecret),
    webhookSecretMasked: maskSecret(state.config.webhookSecret),
    webhookUrlPath: '/api/payverify/webhook',
    methods: state.config.methods.map((m) => ({ ...m })),
    lastTestStatus: state.config.lastTestStatus,
    lastTestMessageBn: state.config.lastTestMessageBn,
    lastTestMessageEn: state.config.lastTestMessageEn,
    lastTestedAt: state.config.lastTestedAt,
    updatedAt: state.config.updatedAt,
    persistenceMode: state.config.sourceEnvPresent ? 'env_and_runtime' : 'runtime_memory',
  };
}

export function updateAdminConfig(
  state: PayVerifyRuntimeState,
  actorUid: string,
  payload: {
    enabled?: unknown;
    apiBaseUrl?: unknown;
    storeId?: unknown;
    apiKey?: unknown;
    webhookSecret?: unknown;
    methods?: unknown;
  }
): { ok: true; status: PayVerifyAdminStatus } | { ok: false; errorBn: string; errorEn: string } {
  const cfg = state.config;

  if (typeof payload.apiBaseUrl === 'string') {
    const trimmed = payload.apiBaseUrl.trim();
    if (trimmed && !isSafeHttpsGatewayUrl(trimmed)) {
      return {
        ok: false,
        errorBn: 'API Base URL অবশ্যই নিরাপদ https:// ঠিকানা হতে হবে (localhost/private IP গ্রহণযোগ্য নয়)।',
        errorEn: 'API Base URL must be a safe public https:// URL.',
      };
    }
    cfg.apiBaseUrl = trimmed ? trimmed.replace(/\/+$/, '') : '';
  }

  if (typeof payload.enabled === 'boolean') {
    cfg.enabled = payload.enabled;
  }

  // Blank string during edit preserves existing saved secret!
  if (typeof payload.storeId === 'string' && payload.storeId.trim().length > 0) {
    const clean = payload.storeId.trim();
    if (clean.length > 160) {
      return { ok: false, errorBn: 'Store ID অনেক বড়।', errorEn: 'Store ID is too long.' };
    }
    cfg.storeId = clean;
  }
  if (typeof payload.apiKey === 'string' && payload.apiKey.trim().length > 0) {
    const clean = payload.apiKey.trim();
    if (clean.length > 320) {
      return { ok: false, errorBn: 'API Key অনেক বড়।', errorEn: 'API Key is too long.' };
    }
    cfg.apiKey = clean;
  }
  if (typeof payload.webhookSecret === 'string' && payload.webhookSecret.trim().length > 0) {
    const clean = payload.webhookSecret.trim();
    if (clean.length < 8 || clean.length > 320) {
      return {
        ok: false,
        errorBn: 'Webhook Secret কমপক্ষে ৮ অক্ষরের হতে হবে।',
        errorEn: 'Webhook Secret must be at least 8 characters.',
      };
    }
    cfg.webhookSecret = clean;
  }

  if (Array.isArray(payload.methods)) {
    const defaults = createDefaultPayVerifyMethods();
    const byKey = new Map(defaults.map((m) => [m.key, m]));
    for (const rawItem of payload.methods) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;
      const key = String(item.key || '') as PayVerifyMethodKey;
      const base = byKey.get(key);
      if (!base) continue;
      const accountNumber = String(item.accountNumber || '').trim().slice(0, 20);
      const qrRaw = typeof item.qrCodeDataUrl === 'string' ? item.qrCodeDataUrl.trim() : null;
      byKey.set(key, {
        ...base,
        enabled: Boolean(item.enabled),
        accountNumber,
        accountType:
          item.accountType === 'merchant' || item.accountType === 'agent'
            ? item.accountType
            : 'personal',
        qrCodeDataUrl:
          qrRaw && /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(qrRaw) && qrRaw.length <= 250_000
            ? qrRaw
            : null,
      });
    }
    cfg.methods = Array.from(byKey.values());
  }

  cfg.updatedAt = new Date().toISOString();

  appendAudit(state, {
    action: 'config_updated',
    actorUid,
    targetId: 'payverify',
    outcome: 'ok',
    summaryBn: `PayVerify সেটিংস আপডেট হয়েছে (সক্রিয়: ${cfg.enabled ? 'হ্যাঁ' : 'না'})`,
    summaryEn: `PayVerify configuration updated (enabled: ${cfg.enabled ? 'yes' : 'no'})`,
    metadata: {
      enabled: cfg.enabled,
      hasStoreId: Boolean(cfg.storeId),
      hasApiKey: Boolean(cfg.apiKey),
      hasWebhookSecret: Boolean(cfg.webhookSecret),
      enabledMethodsCount: filterConfiguredPayVerifyMethods(cfg.methods).length,
    },
  });

  return { ok: true, status: buildAdminStatus(state) };
}

export async function testPayVerifyConnection(
  state: PayVerifyRuntimeState,
  actorUid: string
): Promise<PayVerifyAdminStatus> {
  const cfg = state.config;
  const nowISO = new Date().toISOString();
  cfg.lastTestedAt = nowISO;

  if (!cfg.storeId || !cfg.apiKey) {
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn = 'পরীক্ষা ব্যর্থ: Store ID এবং API Key এখনো সংরক্ষিত হয়নি।';
    cfg.lastTestMessageEn = 'Test failed: Store ID and API Key are not saved yet.';
    appendAudit(state, {
      action: 'connection_tested',
      actorUid,
      targetId: 'payverify',
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
    return buildAdminStatus(state);
  }

  if (!cfg.apiBaseUrl || !isSafeHttpsGatewayUrl(cfg.apiBaseUrl)) {
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn =
      'পরীক্ষা ব্যর্থ: আপনার PayVerify ড্যাশবোর্ড থেকে প্রাপ্ত সঠিক https:// API Base URL দিন।';
    cfg.lastTestMessageEn =
      'Test failed: Enter a valid https:// API Base URL from your PayVerify dashboard.';
    appendAudit(state, {
      action: 'connection_tested',
      actorUid,
      targetId: 'payverify',
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
    return buildAdminStatus(state);
  }

  try {
    const resp = await fetch(`${cfg.apiBaseUrl}/health`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'X-Store-Id': cfg.storeId,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.ok) {
      cfg.lastTestStatus = 'ok';
      cfg.lastTestMessageBn = `সংযোগ সফল হয়েছে (HTTP ${resp.status})।`;
      cfg.lastTestMessageEn = `Connection succeeded (HTTP ${resp.status}).`;
      appendAudit(state, {
        action: 'connection_tested',
        actorUid,
        targetId: 'payverify',
        outcome: 'ok',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    } else {
      cfg.lastTestStatus = 'failed';
      cfg.lastTestMessageBn = `PayVerify সার্ভার থেকে HTTP ${resp.status} উত্তর এসেছে। Store ID, API Key ও Base URL যাচাই করুন।`;
      cfg.lastTestMessageEn = `PayVerify returned HTTP ${resp.status}. Verify Store ID, API Key, and Base URL.`;
      appendAudit(state, {
        action: 'connection_tested',
        actorUid,
        targetId: 'payverify',
        outcome: 'error',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn = 'PayVerify সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট বা API Base URL পরীক্ষা করুন।';
    cfg.lastTestMessageEn = `Unable to reach PayVerify server: ${msg.slice(0, 120)}`;
    appendAudit(state, {
      action: 'connection_tested',
      actorUid,
      targetId: 'payverify',
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
  }

  return buildAdminStatus(state);
}

export function createPaymentSession(
  state: PayVerifyRuntimeState,
  input: {
    userId: string;
    userEmail?: string;
    planId: string;
    planNameBn: string;
    planNameEn: string;
    billingCycle: 'monthly' | 'yearly';
    originalAmountBdt: number;
    discountAmountBdt?: number;
    amountBdt: number;
    couponCode?: string | null;
    isRenewal?: boolean;
    nowMs?: number;
  }
):
  | { ok: true; session: PayVerifyPaymentSession }
  | { ok: false; statusCode: number; errorBn: string; errorEn: string } {
  if (!state.config.enabled) {
    return {
      ok: false,
      statusCode: 400,
      errorBn: 'PayVerify পেমেন্ট বর্তমানে বন্ধ আছে।',
      errorEn: 'PayVerify payments are currently disabled.',
    };
  }

  const configuredMethods = filterConfiguredPayVerifyMethods(state.config.methods);
  if (configuredMethods.length === 0) {
    return {
      ok: false,
      statusCode: 400,
      errorBn: 'এখনো কোনো পেমেন্ট মাধ্যম (বিকাশ/নগদ/রকেট/উপায়) কনফিগার করা হয়নি।',
      errorEn: 'No payment methods are configured yet.',
    };
  }

  const amount = Math.round(Number(input.amountBdt));
  if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) {
    return {
      ok: false,
      statusCode: 400,
      errorBn: 'অবৈধ পেমেন্ট পরিমাণ।',
      errorEn: 'Invalid payment amount.',
    };
  }

  const planId = String(input.planId || '').trim().slice(0, 64);
  if (!planId || planId === 'starter_free') {
    return {
      ok: false,
      statusCode: 400,
      errorBn: 'এই প্ল্যানটির জন্য পেমেন্ট প্রয়োজন নেই।',
      errorEn: 'No payment is required for this plan.',
    };
  }

  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + PAYVERIFY_SESSION_TTL_MS).toISOString();
  const orderId = buildPayVerifyOrderId(input.userId, planId, nowMs);
  const sessionId = `pvs_${nowMs}_${crypto.randomBytes(6).toString('hex')}`;

  const session: PayVerifyPaymentSession = {
    sessionId,
    orderId,
    userId: input.userId,
    userEmail: input.userEmail || '',
    planId,
    planNameBn: String(input.planNameBn || planId).slice(0, 80),
    planNameEn: String(input.planNameEn || planId).slice(0, 80),
    billingCycle: input.billingCycle === 'yearly' ? 'yearly' : 'monthly',
    originalAmountBdt: Math.max(amount, Math.round(Number(input.originalAmountBdt) || amount)),
    discountAmountBdt: Math.max(0, Math.round(Number(input.discountAmountBdt) || 0)),
    amountBdt: amount,
    currency: 'BDT',
    couponCode: input.couponCode ? String(input.couponCode).trim().toUpperCase().slice(0, 40) : null,
    isRenewal: Boolean(input.isRenewal),
    mode: 'configured_methods',
    paymentUrl: null,
    methods: configuredMethods,
    status: 'created',
    createdAt,
    expiresAt,
    selectedMethod: configuredMethods[0].key,
    senderPhone: null,
    transactionId: null,
    submittedAt: null,
    verifiedAt: null,
    rejectedAt: null,
    rejectionReasonBn: null,
    rejectionReasonEn: null,
    providerPaymentId: null,
    planStartDate: null,
    planEndDate: null,
    receiptNumber: null,
  };

  state.sessions.set(sessionId, session);
  state.orderIdToSessionId.set(orderId, sessionId);

  appendAudit(state, {
    action: 'session_created',
    actorUid: input.userId,
    targetId: orderId,
    outcome: 'ok',
    summaryBn: `নতুন পেমেন্ট সেশন তৈরি হয়েছে (${session.planNameBn}, ৳${amount})`,
    summaryEn: `Payment session created (${session.planNameEn}, ৳${amount})`,
    metadata: { sessionId, planId, amountBdt: amount, billingCycle: session.billingCycle },
  });

  return { ok: true, session };
}

export function submitSessionTrx(
  state: PayVerifyRuntimeState,
  input: {
    sessionId: string;
    userId: string;
    selectedMethod: PayVerifyMethodKey;
    senderPhone: string;
    transactionId: string;
    nowMs?: number;
  }
):
  | { ok: true; session: PayVerifyPaymentSession }
  | { ok: false; statusCode: number; errorBn: string; errorEn: string } {
  const session = state.sessions.get(input.sessionId);
  if (!session) {
    return {
      ok: false,
      statusCode: 404,
      errorBn: 'পেমেন্ট সেশনটি পাওয়া যায়নি।',
      errorEn: 'Payment session not found.',
    };
  }
  if (session.userId !== input.userId) {
    return {
      ok: false,
      statusCode: 403,
      errorBn: 'এই পেমেন্ট সেশনে আপনার অনুমতি নেই।',
      errorEn: 'Forbidden.',
    };
  }

  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const transition = buildPendingTrxTransition(session, {
    selectedMethod: input.selectedMethod,
    senderPhone: input.senderPhone,
    transactionId: input.transactionId,
    nowISO: new Date(nowMs).toISOString(),
    nowMs,
  });

  if (!transition.ok) {
    return {
      ok: false,
      statusCode: 400,
      errorBn: transition.errorBn,
      errorEn: transition.errorEn,
    };
  }

  state.sessions.set(session.sessionId, transition.updated);
  appendAudit(state, {
    action: 'trx_submitted',
    actorUid: input.userId,
    targetId: session.orderId,
    outcome: 'ok',
    summaryBn: `TrxID জমা হয়েছে (${transition.updated.transactionId}) — যাচাই চলছে`,
    summaryEn: `TrxID submitted (${transition.updated.transactionId}) — pending verification`,
    metadata: {
      method: transition.updated.selectedMethod || '',
      trxId: transition.updated.transactionId || '',
      amountBdt: session.amountBdt,
    },
  });

  return { ok: true, session: transition.updated };
}

export function cancelPaymentSession(
  state: PayVerifyRuntimeState,
  sessionId: string,
  userId: string
):
  | { ok: true; session: PayVerifyPaymentSession }
  | { ok: false; statusCode: number; errorBn: string; errorEn: string } {
  const session = state.sessions.get(sessionId);
  if (!session) {
    return {
      ok: false,
      statusCode: 404,
      errorBn: 'পেমেন্ট সেশনটি পাওয়া যায়নি।',
      errorEn: 'Payment session not found.',
    };
  }
  if (session.userId !== userId) {
    return {
      ok: false,
      statusCode: 403,
      errorBn: 'অনুমতি নেই।',
      errorEn: 'Forbidden.',
    };
  }
  if (session.status === 'verified') {
    return {
      ok: false,
      statusCode: 400,
      errorBn: 'যাচাইকৃত পেমেন্ট বাতিল করা যাবে না।',
      errorEn: 'Verified payments cannot be cancelled.',
    };
  }
  const updated: PayVerifyPaymentSession = { ...session, status: 'cancelled' };
  state.sessions.set(sessionId, updated);
  appendAudit(state, {
    action: 'session_cancelled',
    actorUid: userId,
    targetId: session.orderId,
    outcome: 'ok',
    summaryBn: 'ব্যবহারকারী পেমেন্ট সেশন বাতিল করেছেন।',
    summaryEn: 'User cancelled payment session.',
  });
  return { ok: true, session: updated };
}

export function processPayVerifyWebhook(
  state: PayVerifyRuntimeState,
  params: {
    rawBody: string;
    signatureHeader: string | undefined;
    parsedBody: Record<string, unknown>;
    nowISO?: string;
  }
): {
  statusCode: number;
  body: Record<string, unknown>;
} {
  const { rawBody, signatureHeader, parsedBody } = params;
  const nowISO = params.nowISO || new Date().toISOString();

  if (!state.config.webhookSecret) {
    appendAudit(state, {
      action: 'webhook_rejected',
      actorUid: 'webhook',
      targetId: 'unconfigured',
      outcome: 'error',
      summaryBn: 'Webhook Secret সেট না থাকায় ওয়েবহুক প্রত্যাখ্যান করা হয়েছে।',
      summaryEn: 'Webhook rejected because webhook secret is not configured.',
    });
    return {
      statusCode: 503,
      body: { ok: false, error: 'WEBHOOK_SECRET_NOT_CONFIGURED' },
    };
  }

  const sigOk = verifyPayVerifyWebhookSignature(
    rawBody,
    state.config.webhookSecret,
    signatureHeader
  );
  if (!sigOk) {
    appendAudit(state, {
      action: 'webhook_rejected',
      actorUid: 'webhook',
      targetId: String(parsedBody.orderId || parsedBody.order_id || 'unknown'),
      outcome: 'rejected',
      summaryBn: 'অবৈধ সিগনেচারের কারণে PayVerify ওয়েবহুক প্রত্যাখ্যাত।',
      summaryEn: 'Rejected PayVerify webhook due to invalid signature.',
    });
    return {
      statusCode: 401,
      body: { ok: false, error: 'INVALID_SIGNATURE' },
    };
  }

  const orderId = String(parsedBody.orderId || parsedBody.order_id || '').trim();
  const sessionIdFromBody = String(parsedBody.sessionId || parsedBody.session_id || '').trim();
  const resolvedSessionId = sessionIdFromBody || state.orderIdToSessionId.get(orderId) || '';
  const session = state.sessions.get(resolvedSessionId);

  if (!session) {
    appendAudit(state, {
      action: 'webhook_rejected',
      actorUid: 'webhook',
      targetId: orderId || sessionIdFromBody || 'unknown',
      outcome: 'rejected',
      summaryBn: 'অজানা অর্ডারের ওয়েবহুক প্রত্যাখ্যাত।',
      summaryEn: 'Rejected webhook for unknown order.',
    });
    return {
      statusCode: 404,
      body: { ok: false, error: 'SESSION_NOT_FOUND' },
    };
  }

  const providerPaymentId = String(
    parsedBody.paymentId || parsedBody.payment_id || parsedBody.transactionId || parsedBody.trx_id || ''
  ).trim();
  const webhookAmount = Number(parsedBody.amount ?? parsedBody.amountBdt ?? parsedBody.amount_bdt);
  const webhookStatus = String(parsedBody.status || parsedBody.event || '').trim();

  const decision = evaluateWebhookActivation({
    session,
    providerPaymentId,
    webhookAmountBdt: webhookAmount,
    webhookStatus,
    processedPaymentIds: state.processedPaymentIds,
    nowISO,
  });

  if (decision.action === 'idempotent_skip') {
    appendAudit(state, {
      action: 'webhook_duplicate',
      actorUid: 'webhook',
      targetId: session.orderId,
      outcome: 'ok',
      summaryBn: decision.reasonBn,
      summaryEn: decision.reasonEn,
      metadata: { providerPaymentId },
    });
    return {
      statusCode: 200,
      body: { ok: true, duplicate: true, message: decision.reasonEn, session },
    };
  }

  if (decision.action === 'reject_amount_mismatch') {
    const rejected: PayVerifyPaymentSession = {
      ...session,
      status: 'rejected',
      rejectedAt: nowISO,
      rejectionReasonBn: decision.reasonBn,
      rejectionReasonEn: decision.reasonEn,
    };
    state.sessions.set(session.sessionId, rejected);
    appendAudit(state, {
      action: 'webhook_rejected',
      actorUid: 'webhook',
      targetId: session.orderId,
      outcome: 'rejected',
      summaryBn: decision.reasonBn,
      summaryEn: decision.reasonEn,
      metadata: {
        expectedBdt: decision.expectedBdt,
        receivedBdt: decision.receivedBdt,
        providerPaymentId,
      },
    });
    return {
      statusCode: 400,
      body: { ok: false, error: 'AMOUNT_MISMATCH', message: decision.reasonBn },
    };
  }

  if (decision.action === 'reject_status') {
    appendAudit(state, {
      action: 'webhook_rejected',
      actorUid: 'webhook',
      targetId: session.orderId,
      outcome: 'rejected',
      summaryBn: decision.reasonBn,
      summaryEn: decision.reasonEn,
      metadata: { webhookStatus, providerPaymentId },
    });
    return {
      statusCode: 200,
      body: { ok: false, activated: false, message: decision.reasonBn },
    };
  }

  // Verified activation — mark idempotency key and persist active subscription state
  state.processedPaymentIds.add(decision.providerPaymentId);

  const verifiedSession: PayVerifyPaymentSession = {
    ...session,
    status: 'verified',
    verifiedAt: nowISO,
    providerPaymentId: decision.providerPaymentId,
    planStartDate: decision.startDate,
    planEndDate: decision.endDate,
    receiptNumber: decision.receiptNumber,
    transactionId: session.transactionId || providerPaymentId || null,
  };
  state.sessions.set(session.sessionId, verifiedSession);

  const verifiedSub: PayVerifyVerifiedSubscription = {
    userId: session.userId,
    planId: session.planId,
    planNameBn: session.planNameBn,
    planNameEn: session.planNameEn,
    billingCycle: session.billingCycle,
    status: 'active',
    startDate: decision.startDate,
    endDate: decision.endDate,
    amountBdt: session.amountBdt,
    providerPaymentId: decision.providerPaymentId,
    receiptNumber: decision.receiptNumber,
    verifiedAt: nowISO,
  };
  state.verifiedSubscriptionsByUser.set(session.userId, verifiedSub);

  appendAudit(state, {
    action: 'webhook_verified',
    actorUid: 'webhook',
    targetId: session.orderId,
    outcome: 'ok',
    summaryBn: `ওয়েবহুক যাচাই সফল: ${session.planNameBn} সক্রিয় (মেয়াদ ${decision.endDate})`,
    summaryEn: `Webhook verified: ${session.planNameEn} active until ${decision.endDate}`,
    metadata: {
      providerPaymentId: decision.providerPaymentId,
      receiptNumber: decision.receiptNumber,
      amountBdt: session.amountBdt,
      planEndDate: decision.endDate,
    },
  });

  return {
    statusCode: 200,
    body: {
      ok: true,
      activated: true,
      session: verifiedSession,
      subscription: verifiedSub,
    },
  };
}

export function getUserPayments(
  state: PayVerifyRuntimeState,
  userId: string
): {
  sessions: PayVerifyPaymentSession[];
  verifiedSubscription: PayVerifyVerifiedSubscription | null;
} {
  const nowMs = Date.now();
  const list: PayVerifyPaymentSession[] = [];
  for (const s of state.sessions.values()) {
    if (s.userId !== userId) continue;
    // Reflect expiration cleanly without mutating verified/cancelled/pending sessions
    if (s.status === 'created' && Date.parse(s.expiresAt) < nowMs) {
      const expired = { ...s, status: 'expired' as const };
      state.sessions.set(s.sessionId, expired);
      list.push(expired);
    } else {
      list.push(s);
    }
  }
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    sessions: list,
    verifiedSubscription: state.verifiedSubscriptionsByUser.get(userId) || null,
  };
}
