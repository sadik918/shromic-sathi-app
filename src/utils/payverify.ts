/**
 * Shared PayVerify payment integration types and pure helpers.
 * Safe to import from both client and server (contains zero secrets and zero Node-only imports).
 */

export type PayVerifyMethodKey = 'bkash' | 'nagad' | 'rocket' | 'upay';
export type PayVerifyAccountType = 'personal' | 'merchant' | 'agent';

export type PayVerifySessionStatus =
  | 'created'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'expired'
  | 'cancelled';

export type PayVerifyTestStatus = 'untested' | 'ok' | 'failed';

export interface PayVerifyMethodConfig {
  key: PayVerifyMethodKey;
  labelBn: string;
  labelEn: string;
  accountNumber: string;
  accountType: PayVerifyAccountType;
  enabled: boolean;
  /** Optional QR image data URL shown ONLY when admin explicitly uploads it for this method. */
  qrCodeDataUrl?: string | null;
}

export interface PayVerifyPublicConfig {
  enabled: boolean;
  methods: PayVerifyMethodConfig[];
  hasAnyRealMethod: boolean;
  hasGatewayApi: boolean;
  updatedAt: string | null;
}

export interface PayVerifyAdminStatus {
  enabled: boolean;
  apiBaseUrl: string;
  hasStoreId: boolean;
  storeIdMasked: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasWebhookSecret: boolean;
  webhookSecretMasked: string;
  webhookUrlPath: string;
  methods: PayVerifyMethodConfig[];
  lastTestStatus: PayVerifyTestStatus;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  persistenceMode: 'env_and_runtime' | 'runtime_memory' | 'firestore';
}

export interface PayVerifyPaymentSession {
  sessionId: string;
  orderId: string;
  userId: string;
  userEmail?: string;
  planId: string;
  planNameBn: string;
  planNameEn: string;
  billingCycle: 'monthly' | 'yearly';
  originalAmountBdt: number;
  discountAmountBdt: number;
  amountBdt: number;
  currency: 'BDT';
  couponCode?: string | null;
  isRenewal?: boolean;
  mode: 'configured_methods' | 'gateway_api';
  paymentUrl?: string | null;
  methods: PayVerifyMethodConfig[];
  status: PayVerifySessionStatus;
  createdAt: string;
  expiresAt: string;
  selectedMethod?: PayVerifyMethodKey | null;
  senderPhone?: string | null;
  transactionId?: string | null;
  submittedAt?: string | null;
  verifiedAt?: string | null;
  rejectedAt?: string | null;
  rejectionReasonBn?: string | null;
  rejectionReasonEn?: string | null;
  providerPaymentId?: string | null;
  planStartDate?: string | null;
  planEndDate?: string | null;
  receiptNumber?: string | null;
}

export interface PayVerifyAuditEntry {
  id: string;
  timestamp: string;
  action:
    | 'config_updated'
    | 'connection_tested'
    | 'session_created'
    | 'trx_submitted'
    | 'session_cancelled'
    | 'webhook_verified'
    | 'webhook_rejected'
    | 'webhook_duplicate';
  actorUid: string;
  targetId: string;
  outcome: 'ok' | 'rejected' | 'error';
  summaryBn: string;
  summaryEn: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export function isPreviewOriginUrl(origin: string): boolean {
  const lower = String(origin || '').toLowerCase();
  return (
    lower.includes('ais-dev-') ||
    lower.includes('ais-pre-') ||
    lower.includes('localhost') ||
    lower.includes('127.0.0.1')
  );
}

export function resolvePayVerifyWebhookUrlInfo(params: {
  origin: string;
  isTestEnv: boolean;
  webhookUrlPath: string;
  configuredProductionOrigin?: string;
}): {
  url: string;
  environmentLabelBn: string;
  environmentLabelEn: string;
  isPreviewWarning: boolean;
  noteBn: string;
  noteEn: string;
  canCopy: boolean;
} {
  const pathPart = params.webhookUrlPath || '/api/payverify/webhook';
  const cleanOrigin = String(params.origin || '').trim().replace(/\/+$/, '');
  const cleanProdOrigin = String(params.configuredProductionOrigin || '')
    .trim()
    .replace(/\/+$/, '');

  if (params.isTestEnv) {
    return {
      url: cleanOrigin ? `${cleanOrigin}${pathPart}` : pathPart,
      environmentLabelBn: 'TEST পরিবেশ',
      environmentLabelEn: 'TEST Environment',
      isPreviewWarning: isPreviewOriginUrl(cleanOrigin),
      noteBn: 'এটি TEST পরিবেশের Webhook URL — লাইভ প্রোডাকশনে কখনো preview URL বসাবেন না।',
      noteEn: 'This is a TEST webhook URL — never paste a preview URL into live production.',
      canCopy: Boolean(cleanOrigin),
    };
  }

  if (cleanProdOrigin && !isPreviewOriginUrl(cleanProdOrigin)) {
    return {
      url: `${cleanProdOrigin}${pathPart}`,
      environmentLabelBn: 'প্রোডাকশন',
      environmentLabelEn: 'Production',
      isPreviewWarning: false,
      noteBn: 'প্রোডাকশন Webhook URL — PayVerify ড্যাশবোর্ডে এটি ব্যবহার করুন।',
      noteEn: 'Production webhook URL — use this in your PayVerify dashboard.',
      canCopy: true,
    };
  }

  if (cleanOrigin && isPreviewOriginUrl(cleanOrigin)) {
    return {
      url: pathPart,
      environmentLabelBn: 'ডোমেইন সেট নেই',
      environmentLabelEn: 'Domain Not Set',
      isPreviewWarning: true,
      noteBn: 'প্রোডাকশনে preview URL দেখানো হয় না। আপনার লাইভ ডোমেইনে এই path ব্যবহার করুন।',
      noteEn: 'Preview URLs are hidden for production. Append this path to your live domain.',
      canCopy: false,
    };
  }

  return {
    url: cleanOrigin ? `${cleanOrigin}${pathPart}` : pathPart,
    environmentLabelBn: 'প্রোডাকশন',
    environmentLabelEn: 'Production',
    isPreviewWarning: false,
    noteBn: 'প্রোডাকশন Webhook URL — PayVerify ড্যাশবোর্ডে এটি ব্যবহার করুন।',
    noteEn: 'Production webhook URL — use this in your PayVerify dashboard.',
    canCopy: Boolean(cleanOrigin),
  };
}

export interface PayVerifyVerifiedSubscription {
  userId: string;
  planId: string;
  planNameBn: string;
  planNameEn: string;
  billingCycle: 'monthly' | 'yearly';
  status: 'active';
  startDate: string;
  endDate: string;
  amountBdt: number;
  providerPaymentId: string;
  receiptNumber: string;
  verifiedAt: string;
}

export const PAYVERIFY_SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const PAYVERIFY_METHOD_META: Array<{
  key: PayVerifyMethodKey;
  labelBn: string;
  labelEn: string;
  accentHex: string;
}> = [
  { key: 'bkash', labelBn: 'বিকাশ', labelEn: 'bKash', accentHex: '#E2136E' },
  { key: 'nagad', labelBn: 'নগদ', labelEn: 'Nagad', accentHex: '#F26522' },
  { key: 'rocket', labelBn: 'রকেট', labelEn: 'Rocket', accentHex: '#8C3494' },
  { key: 'upay', labelBn: 'উপায়', labelEn: 'Upay', accentHex: '#0066B3' },
];

export function createDefaultPayVerifyMethods(): PayVerifyMethodConfig[] {
  return PAYVERIFY_METHOD_META.map((m) => ({
    key: m.key,
    labelBn: m.labelBn,
    labelEn: m.labelEn,
    accountNumber: '',
    accountType: 'personal',
    enabled: false,
    qrCodeDataUrl: null,
  }));
}

/** Converts ASCII digits to Bengali digits for localized display. */
export function toBnDigitsPayVerify(value: number | string): string {
  const bn = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => bn[Number(d)] ?? d);
}

/** Masks sensitive credentials so raw values are never sent back to the client. */
export function maskSecret(raw: string | undefined | null): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.length <= 4) return '••••';
  return `••••${value.slice(-4)}`;
}

/** Strict validator rejecting placeholder numbers like 01XXXXXXXXX or repeated digits. */
export function isRealBdWalletNumber(raw: string | undefined | null): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (/x/i.test(value)) return false;
  if (/1700[-\s]*000000/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 11 || digits.length > 13) return false;
  if (/0{6,}/.test(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  return /^(?:88)?01[3-9]\d{8}$/.test(digits);
}

/** Normalizes a BD phone number to 11 digits when possible. */
export function normalizeBdWalletNumber(raw: string | undefined | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('8801')) {
    return digits.slice(2);
  }
  return digits;
}

/** Validates an optional QR data URL so only safe raster images are accepted. */
export function isSafeQrDataUrl(raw: string | undefined | null): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (value.length > 250_000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value);
}

/** Validates an outbound gateway API base URL (HTTPS only, blocks private/loopback SSRF targets). */
export function isSafeHttpsGatewayUrl(raw: string | undefined | null): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return false;
  }
  return true;
}

/** Returns ONLY admin-enabled methods that carry a real validated BD wallet number. */
export function filterConfiguredPayVerifyMethods(
  methods: PayVerifyMethodConfig[] | undefined | null
): PayVerifyMethodConfig[] {
  if (!Array.isArray(methods)) return [];
  const validKeys = new Set<PayVerifyMethodKey>(['bkash', 'nagad', 'rocket', 'upay']);
  const out: PayVerifyMethodConfig[] = [];
  for (const m of methods) {
    if (!m || !m.enabled || !validKeys.has(m.key)) continue;
    const normalized = normalizeBdWalletNumber(m.accountNumber);
    if (!isRealBdWalletNumber(normalized)) continue;
    const meta = PAYVERIFY_METHOD_META.find((item) => item.key === m.key)!;
    out.push({
      key: m.key,
      labelBn: meta.labelBn,
      labelEn: meta.labelEn,
      accountNumber: normalized,
      accountType:
        m.accountType === 'merchant' || m.accountType === 'agent' ? m.accountType : 'personal',
      enabled: true,
      qrCodeDataUrl: isSafeQrDataUrl(m.qrCodeDataUrl) ? String(m.qrCodeDataUrl).trim() : null,
    });
  }
  return out;
}

/** Builds a deterministic, safe order id encoding user + plan + timestamp. */
export function buildPayVerifyOrderId(userId: string, planId: string, nowMs: number): string {
  const safeUid =
    String(userId || 'usr')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 8)
      .toUpperCase() || 'USR';
  const safePlan =
    String(planId || 'plan')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 10)
      .toUpperCase() || 'PLAN';
  const safeTs = Math.max(0, Math.floor(nowMs));
  return `SS-${safeUid}-${safePlan}-${safeTs}`;
}

/** Validates user-submitted TrxID format (4–64 chars, letters/digits/-/_). */
export function isValidTrxId(raw: string | undefined | null): boolean {
  const clean = String(raw || '').trim();
  return /^[A-Za-z0-9_-]{4,64}$/.test(clean);
}

/** Computes UTC expiry date string (YYYY-MM-DD) from a start date and billing cycle. */
export function computeSubscriptionExpiryDate(
  startDateISO: string,
  billingCycle: 'monthly' | 'yearly'
): string {
  const clean = String(startDateISO || '').trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  const baseMs = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : Date.now();
  const days = billingCycle === 'yearly' ? 365 : 30;
  return new Date(baseMs + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Checks if a payment session is still open for TrxID submission. */
export function canSessionAcceptTrx(
  session: PayVerifyPaymentSession,
  nowMs: number
): { ok: boolean; reasonBn?: string; reasonEn?: string } {
  if (session.status === 'verified') {
    return {
      ok: false,
      reasonBn: 'এই পেমেন্টটি ইতিমধ্যে যাচাই করা হয়েছে।',
      reasonEn: 'This payment has already been verified.',
    };
  }
  if (session.status === 'cancelled') {
    return {
      ok: false,
      reasonBn: 'এই পেমেন্ট সেশনটি বাতিল করা হয়েছে। নতুন করে চেষ্টা করুন।',
      reasonEn: 'This payment session was cancelled. Please start a new session.',
    };
  }
  const expiresMs = Date.parse(session.expiresAt);
  if (session.status === 'expired' || (Number.isFinite(expiresMs) && nowMs > expiresMs)) {
    return {
      ok: false,
      reasonBn: 'পেমেন্ট সেশনের সময় শেষ হয়েছে। অনুগ্রহ করে আবার শুরু করুন।',
      reasonEn: 'This payment session has expired. Please start again.',
    };
  }
  if (session.status === 'pending_verification') {
    return {
      ok: false,
      reasonBn: 'আপনার TrxID ইতিমধ্যে জমা আছে এবং যাচাই চলছে।',
      reasonEn: 'Your TrxID is already submitted and pending verification.',
    };
  }
  return { ok: true };
}

/**
 * Pure transition when a user submits sender number + TrxID.
 * CRITICAL: ALWAYS transitions strictly to `pending_verification` ("যাচাই চলছে"),
 * NEVER to `verified` / `active`.
 */
export function buildPendingTrxTransition(
  session: PayVerifyPaymentSession,
  input: {
    selectedMethod: PayVerifyMethodKey;
    senderPhone: string;
    transactionId: string;
    nowISO: string;
    nowMs: number;
  }
): { ok: true; updated: PayVerifyPaymentSession } | { ok: false; errorBn: string; errorEn: string } {
  const check = canSessionAcceptTrx(session, input.nowMs);
  if (!check.ok) {
    return {
      ok: false,
      errorBn: check.reasonBn || 'এই সেশনে TrxID জমা দেওয়া যাবে না।',
      errorEn: check.reasonEn || 'Cannot submit TrxID for this session.',
    };
  }

  const methodAllowed = session.methods.some((m) => m.key === input.selectedMethod && m.enabled);
  if (!methodAllowed) {
    return {
      ok: false,
      errorBn: 'নির্বাচিত পেমেন্ট মাধ্যমটি বর্তমানে সক্রিয় নয়।',
      errorEn: 'The selected payment method is not enabled.',
    };
  }

  const normalizedPhone = normalizeBdWalletNumber(input.senderPhone);
  if (!isRealBdWalletNumber(normalizedPhone)) {
    return {
      ok: false,
      errorBn: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)।',
      errorEn: 'Enter a valid 11-digit mobile wallet number.',
    };
  }

  const cleanTrx = String(input.transactionId || '').trim().toUpperCase();
  if (!isValidTrxId(cleanTrx)) {
    return {
      ok: false,
      errorBn: 'সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।',
      errorEn: 'Enter a valid Transaction ID (TrxID).',
    };
  }

  return {
    ok: true,
    updated: {
      ...session,
      status: 'pending_verification',
      selectedMethod: input.selectedMethod,
      senderPhone: normalizedPhone,
      transactionId: cleanTrx,
      submittedAt: input.nowISO,
    },
  };
}

export type WebhookEvalResult =
  | {
      action: 'activate';
      startDate: string;
      endDate: string;
      receiptNumber: string;
      providerPaymentId: string;
    }
  | {
      action: 'idempotent_skip';
      reasonBn: string;
      reasonEn: string;
    }
  | {
      action: 'reject_amount_mismatch';
      expectedBdt: number;
      receivedBdt: number;
      reasonBn: string;
      reasonEn: string;
    }
  | {
      action: 'reject_status';
      reasonBn: string;
      reasonEn: string;
    };

/**
 * Pure server-side decision function for PayVerify webhooks (after HMAC signature verification).
 * Guarantees:
 * - Idempotent: same providerPaymentId or already-verified session NEVER double-activates.
 * - Amount mismatch strictly rejected.
 * - Only verified success/paid statuses activate a plan and assign expiry date.
 */
export function evaluateWebhookActivation(params: {
  session: PayVerifyPaymentSession;
  providerPaymentId: string;
  webhookAmountBdt: number;
  webhookStatus: string;
  processedPaymentIds: Set<string>;
  nowISO: string;
}): WebhookEvalResult {
  const {
    session,
    providerPaymentId,
    webhookAmountBdt,
    webhookStatus,
    processedPaymentIds,
    nowISO,
  } = params;

  const cleanPaymentId = String(providerPaymentId || '').trim();
  if (session.status === 'verified' || (cleanPaymentId && processedPaymentIds.has(cleanPaymentId))) {
    return {
      action: 'idempotent_skip',
      reasonBn: 'এই পেমেন্টটি ইতিমধ্যে প্রক্রিয়াকৃত হয়েছে (দ্বিতীয়বার সক্রিয় করা হয়নি)।',
      reasonEn: 'Payment already processed; skipped idempotently.',
    };
  }

  const normalizedStatus = String(webhookStatus || '').trim().toLowerCase();
  const isSuccessStatus =
    normalizedStatus === 'success' ||
    normalizedStatus === 'completed' ||
    normalizedStatus === 'verified' ||
    normalizedStatus === 'paid';

  if (!isSuccessStatus) {
    return {
      action: 'reject_status',
      reasonBn: 'পেমেন্ট স্ট্যাটাস সফল নয়, তাই প্ল্যান সক্রিয় করা হয়নি।',
      reasonEn: 'Payment status is not successful; plan was not activated.',
    };
  }

  const receivedAmount = Number(webhookAmountBdt);
  if (!Number.isFinite(receivedAmount) || Math.abs(receivedAmount - session.amountBdt) > 0.01) {
    return {
      action: 'reject_amount_mismatch',
      expectedBdt: session.amountBdt,
      receivedBdt: Number.isFinite(receivedAmount) ? receivedAmount : 0,
      reasonBn: `টাকার পরিমাণ মেলেনি (প্রত্যাশিত ৳${session.amountBdt}, প্রাপ্ত ৳${
        Number.isFinite(receivedAmount) ? receivedAmount : 0
      })।`,
      reasonEn: `Amount mismatch (expected ৳${session.amountBdt}, received ৳${
        Number.isFinite(receivedAmount) ? receivedAmount : 0
      }).`,
    };
  }

  const startDate = nowISO.slice(0, 10);
  const endDate = computeSubscriptionExpiryDate(startDate, session.billingCycle);
  const receiptSuffix = (cleanPaymentId || session.orderId)
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-8)
    .toUpperCase();
  const receiptNumber = `RCP-${startDate.replace(/-/g, '')}-${receiptSuffix || 'PAID'}`;

  return {
    action: 'activate',
    startDate,
    endDate,
    receiptNumber,
    providerPaymentId: cleanPaymentId || session.orderId,
  };
}

/** Formats remaining milliseconds into MM:SS countdown string. */
export function formatCountdownMmSs(remainingMs: number, lang: 'bn' | 'en'): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  const formatted = `${mm}:${ss}`;
  return lang === 'bn' ? toBnDigitsPayVerify(formatted) : formatted;
}

/** Escapes text safely for downloadable HTML/text receipts. */
function escapeHtmlBasic(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Generates a clean, XSS-safe downloadable HTML payment receipt/slip for verified payments. */
export function buildPayVerifyReceiptHtml(
  session: PayVerifyPaymentSession,
  lang: 'bn' | 'en'
): string {
  const isBn = lang === 'bn';
  const methodMeta = PAYVERIFY_METHOD_META.find((m) => m.key === session.selectedMethod);
  const methodLabel = methodMeta
    ? isBn
      ? methodMeta.labelBn
      : methodMeta.labelEn
    : escapeHtmlBasic(session.selectedMethod || 'PayVerify');
  const amountStr = isBn ? `৳${toBnDigitsPayVerify(session.amountBdt)}` : `৳${session.amountBdt}`;
  const planName = isBn ? session.planNameBn : session.planNameEn;
  const cycleLabel =
    session.billingCycle === 'yearly'
      ? isBn
        ? 'বার্ষিক'
        : 'Yearly'
      : isBn
      ? 'মাসিক'
      : 'Monthly';

  return `<!doctype html>
<html lang="${isBn ? 'bn' : 'en'}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtmlBasic(session.receiptNumber || session.orderId)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #FFFBF2; color: #064E3B; padding: 24px; margin: 0; }
  .slip { max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #D1FAE5; border-radius: 20px; padding: 24px; }
  .head { border-bottom: 1px dashed #A7F3D0; padding-bottom: 14px; margin-bottom: 16px; }
  .badge { display: inline-block; background: #ECFDF5; color: #064E3B; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 13px; margin-top: 6px; }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid #F3F4F6; font-size: 14px; }
  .row strong { color: #064E3B; text-align: right; word-break: break-all; }
  .total { font-size: 18px; font-weight: 800; padding-top: 12px; }
  .note { margin-top: 18px; font-size: 12px; color: #4B5563; line-height: 1.5; }
</style>
</head>
<body>
  <div class="slip">
    <div class="head">
      <h1 style="margin:0;font-size:20px;">${isBn ? 'শ্রমিক সাথী — পেমেন্ট রসিদ' : 'Shromik Sathi — Payment Receipt'}</h1>
      <div class="badge">${isBn ? 'যাচাইকৃত ও সক্রিয়' : 'Verified & Active'}</div>
    </div>
    <div class="row"><span>${isBn ? 'রসিদ নম্বর' : 'Receipt No.'}</span><strong>${escapeHtmlBasic(session.receiptNumber || '-')}</strong></div>
    <div class="row"><span>${isBn ? 'অর্ডার আইডি' : 'Order ID'}</span><strong>${escapeHtmlBasic(session.orderId)}</strong></div>
    <div class="row"><span>${isBn ? 'প্ল্যান' : 'Plan'}</span><strong>${escapeHtmlBasic(planName)} (${cycleLabel})</strong></div>
    <div class="row"><span>${isBn ? 'পেমেন্ট মাধ্যম' : 'Method'}</span><strong>${methodLabel}</strong></div>
    <div class="row"><span>TrxID</span><strong>${escapeHtmlBasic(session.transactionId || '-')}</strong></div>
    <div class="row"><span>${isBn ? 'প্রেরক নম্বর' : 'Sender Number'}</span><strong>${escapeHtmlBasic(session.senderPhone || '-')}</strong></div>
    <div class="row"><span>${isBn ? 'শুরুর তারিখ' : 'Start Date'}</span><strong>${escapeHtmlBasic(session.planStartDate || '-')}</strong></div>
    <div class="row"><span>${isBn ? 'মেয়াদ শেষ' : 'Expiry Date'}</span><strong>${escapeHtmlBasic(session.planEndDate || '-')}</strong></div>
    <div class="row"><span>${isBn ? 'যাচাইয়ের সময়' : 'Verified At'}</span><strong>${escapeHtmlBasic(session.verifiedAt || '-')}</strong></div>
    <div class="row total"><span>${isBn ? 'মোট পরিশোধ' : 'Total Paid'}</span><strong>${amountStr}</strong></div>
    <p class="note">${isBn ? 'এই রসিদটি সার্ভার-যাচাইকৃত PayVerify ওয়েবহুক পেমেন্টের ভিত্তিতে তৈরি হয়েছে।' : 'This receipt was generated from a server-verified PayVerify webhook payment.'}</p>
  </div>
</body>
</html>`;
}
