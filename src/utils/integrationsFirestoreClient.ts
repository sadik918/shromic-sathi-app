/**
 * Client-side Integration Persistence & Error-Translation Layer across all 4 integrations
 * (PayVerify, Xona, XADIK AI, SendX BD).
 *
 * Security & Reliability Guarantees:
 * - Zero hardcoded secrets or keys in the bundle.
 * - Firestore `/privateIntegrations/{id}` is protected by hardened `firestore.rules` allowing ONLY
 *   verified `isSuperAdmin()` access and denying ordinary users & moderators.
 * - Firestore `/publicIntegrations/{id}` stores strictly non-secret ON/OFF & public configuration flags.
 * - When Express `/api/admin/...` is running, requests sync through Express AND durably persist
 *   to Firestore so credentials stay intact across reloads, server restarts, and static Firebase Hosting.
 * - Translates every Firestore / HTTP error into clean localized Bangla/English reasons — NEVER
 *   leaks raw Firebase `permission-denied` codes or stack traces, and NEVER logs secret keys.
 */
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  isAllowlistedOwnerEmail,
  isGoogleAuthUser,
  isSuperAdminRoleRecord,
  PRIMARY_SUPER_ADMIN_EMAIL,
  truncateUtf8,
} from './cloudSyncHelpers';
import {
  createDefaultPayVerifyMethods,
  isSafeHttpsGatewayUrl,
  maskSecret,
  normalizeBdWalletNumber,
  type PayVerifyAdminStatus,
  type PayVerifyAuditEntry,
  type PayVerifyMethodConfig,
  type PayVerifyPublicConfig,
  type PayVerifyTestStatus,
} from './payverify';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_KNOWLEDGE_VERSION,
  XONA_VOICE_OPTIONS,
  normalizeXonaAdminKnowledgeNote,
  type XonaAdminStatus,
  type XonaPublicConfig,
  type XonaVoiceProfileId,
} from './xonaGuide';
import { writeCachedXonaKnowledgeNote } from './xonaKnowledgePack';
import {
  REAL_INTEGRATION_CATALOG,
  resolveIntegrationBadge,
  type ExtraIntegrationAdminStatus,
  type ExtraIntegrationId,
  type IntegrationHubCardSummary,
  type IntegrationsHubOverviewResponse,
  type IntegrationTestBadge,
  type RealIntegrationId,
} from './integrationsHub';

export interface IntegrationAuditRecorder {
  (entry: {
    actionType: any;
    targetId: string;
    targetLabel: string;
    outcome?: 'success' | 'denied' | 'failed';
    reason: string;
    metadata?: Record<string, string | number | boolean>;
  }): unknown;
}

export interface ClassifiedIntegrationError {
  message: string;
  isPermissionDenied: boolean;
  code: string;
}

const RAW_FIREBASE_NOISE_REGEX =
  /(permission[-_\s]?denied|missing or insufficient permissions|firebaseerror|firestore|auth\/[a-z-]+|at\s+\S+\s+\()/i;

/**
 * Strips any secret values or API key-like tokens from audit strings before writing logs.
 */
export function sanitizeIntegrationAuditReason(
  rawReason: string,
  secretCandidates: Array<string | null | undefined> = []
): string {
  let clean = String(rawReason || '').trim();
  for (const s of secretCandidates) {
    const val = typeof s === 'string' ? s.trim() : '';
    if (val.length >= 4) {
      clean = clean.split(val).join('[REDACTED]');
    }
  }
  clean = clean
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\b(?:sk|pk|rk|xona|pv|xadik|sendx)_[A-Za-z0-9\-_]{6,}\b/gi, '[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.slice(0, 380) || 'Integration action recorded';
}

const healedOwnerUids = new Set<string>();
const healingOwnerPromises = new Map<string, Promise<OwnerRoleSyncResult>>();

export interface OwnerRoleSyncResult {
  ok: boolean;
  healed: boolean;
  alreadyValid: boolean;
  reasonBn: string;
  reasonEn: string;
}

/**
 * Ensures the allowlisted owner (`sadikulislam45974@gmail.com`) has a valid `/admins/{uid}`
 * document with `role: 'super_admin'`. Runs at most once per UID per session (self-heals once),
 * and records a secret-free audit log entry if created or corrected.
 */
export async function ensureOwnerSuperAdminRoleDoc(params?: {
  force?: boolean;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<OwnerRoleSyncResult> {
  const liveUser = auth.currentUser;
  if (!liveUser) {
    return {
      ok: false,
      healed: false,
      alreadyValid: false,
      reasonBn: 'লগইন সেশন পাওয়া যায়নি।',
      reasonEn: 'No active signed-in session.',
    };
  }
  if (!isAllowlistedOwnerEmail(liveUser.email)) {
    return {
      ok: false,
      healed: false,
      alreadyValid: false,
      reasonBn: 'অনুমতি নেই: অ্যাকাউন্টটি সুপার অ্যাডমিন অনুমোদিত তালিকায় নেই।',
      reasonEn: 'Account is not on the Super Admin allowlist.',
    };
  }
  if (!params?.force && healedOwnerUids.has(liveUser.uid)) {
    return {
      ok: true,
      healed: false,
      alreadyValid: true,
      reasonBn: 'সুপার অ্যাডমিন রোল পূর্বেই যাচাইকৃত।',
      reasonEn: 'Super Admin role already verified.',
    };
  }
  const inflight = healingOwnerPromises.get(liveUser.uid);
  if (inflight) return inflight;

  const task = (async (): Promise<OwnerRoleSyncResult> => {
    try {
      const adminRef = doc(db, 'admins', liveUser.uid);
      const snap = await getDoc(adminRef).catch(() => null);
      const existingData = snap?.exists() ? (snap.data() as Record<string, unknown>) : null;
      const alreadyHasValidRole =
        Boolean(existingData) &&
        existingData?.uid === liveUser.uid &&
        String(existingData?.email || '').trim().toLowerCase() === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase() &&
        existingData?.role === 'super_admin' &&
        isSuperAdminRoleRecord(existingData);

      if (alreadyHasValidRole) {
        healedOwnerUids.add(liveUser.uid);
        return {
          ok: true,
          healed: false,
          alreadyValid: true,
          reasonBn: 'সুপার অ্যাডমিন রোল ডক সঠিক আছে।',
          reasonEn: 'Super Admin role doc is already valid.',
        };
      }

      const existingCreatedAt =
        existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp();
      await setDoc(adminRef, {
        uid: liveUser.uid,
        email: PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase(),
        role: 'super_admin',
        superAdmin: true,
        super_admin: true,
        displayName: truncateUtf8(String(liveUser.displayName || 'Super Admin').trim(), 120),
        selfHealed: true,
        createdAt: existingCreatedAt,
        updatedAt: serverTimestamp(),
      });
      healedOwnerUids.add(liveUser.uid);
      params?.recordAudit?.({
        actionType: 'role_changed',
        targetId: liveUser.uid,
        targetLabel: 'Super Admin Role Sync',
        outcome: 'success',
        reason: sanitizeIntegrationAuditReason(
          existingData
            ? 'Self-healed mismatched owner /admins/{uid} role doc to super_admin.'
            : 'Created missing owner /admins/{uid} role doc with super_admin.'
        ),
        metadata: {
          selfHealed: true,
          provider: isGoogleAuthUser(liveUser) ? 'google.com' : 'password',
        },
      });
      return {
        ok: true,
        healed: true,
        alreadyValid: false,
        reasonBn: 'সুপার অ্যাডমিন রোল ডক স্বয়ংক্রিয়ভাবে সিঙ্ক করা হয়েছে।',
        reasonEn: 'Super Admin role doc synced automatically.',
      };
    } catch {
      return {
        ok: false,
        healed: false,
        alreadyValid: false,
        reasonBn: 'সার্ভারে সুপার অ্যাডমিন role ডক আপডেট করা যায়নি (রুলস/সংযোগ যাচাই করুন)।',
        reasonEn: 'Could not sync Super Admin role doc on server (check rules/network).',
      };
    } finally {
      healingOwnerPromises.delete(liveUser.uid);
    }
  })();

  healingOwnerPromises.set(liveUser.uid, task);
  return task;
}

/**
 * Converts any Firebase / HTTP / network error into an exact, clean localized reason.
 * Never returns raw Firebase strings such as `permission-denied` or stack traces.
 */
export function classifyIntegrationError(
  err: unknown,
  lang: 'bn' | 'en',
  fallback?: { bn: string; en: string }
): ClassifiedIntegrationError {
  const isBn = lang === 'bn';
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : '';
  const combined = `${rawCode} ${rawMsg}`.toLowerCase();

  if (combined.includes('role_preview')) {
    return {
      code: 'PREVIEW_MODE',
      isPermissionDenied: true,
      message: isBn
        ? 'প্রিভিউ মোড চালু আছে: ইন্টিগ্রেশন সেটিংস ও কী সংরক্ষণের জন্য উপরের রোল সিলেক্টর থেকে "সুপার অ্যাডমিন" নির্বাচন করুন।'
        : 'Preview mode is active: select "Super Admin" from the role switcher to view or save integration settings.',
    };
  }

  if (
    rawCode.includes('permission-denied') ||
    combined.includes('permission-denied') ||
    combined.includes('missing or insufficient permissions') ||
    combined.includes('permission_denied') ||
    combined.includes('http_403')
  ) {
    const liveUser = auth.currentUser;
    const isOwner = isAllowlistedOwnerEmail(liveUser?.email);
    const isGoogle = isGoogleAuthUser(liveUser);

    if (!liveUser) {
      return {
        code: 'UNAUTHENTICATED',
        isPermissionDenied: true,
        message: isBn
          ? 'অ্যাডমিন সেশন পাওয়া যায়নি। অনুগ্রহ করে আবার অ্যাডমিন গেট দিয়ে লগইন করুন।'
          : 'No active admin session found. Please sign in through the Admin Gate again.',
      };
    }

    if (isOwner) {
      return {
        code: 'OWNER_ROLE_RULE_MISMATCH',
        isPermissionDenied: true,
        message: isBn
          ? 'সুপার অ্যাডমিন অ্যাকাউন্ট শনাক্ত হয়েছে, কিন্তু সার্ভারে রোল যাচাই বাকি (role ডক সিঙ্ক বা রুলস আপডেট হয়নি)। "আবার চেষ্টা করুন" চাপুন অথবা পুনরায় Google লগইন করুন।'
          : 'Super Admin owner account detected, but server-side role verification failed (role sync or rules pending). Retry or sign in with Google again.',
      };
    }

    if (!liveUser.emailVerified && !isGoogle) {
      return {
        code: 'EMAIL_NOT_VERIFIED',
        isPermissionDenied: true,
        message: isBn
          ? 'ইমেইল যাচাই বাকি: ইমেইল ভেরিফাই করে বা Google দিয়ে সুপার অ্যাডমিন অ্যাকাউন্টে লগইন করুন।'
          : 'Email verification required: verify your email or sign in with Google as a Super Admin.',
      };
    }

    return {
      code: 'PERMISSION_DENIED',
      isPermissionDenied: true,
      message: isBn
        ? 'অনুমতি নেই: আপনার অ্যাকাউন্টে সুপার অ্যাডমিন role পাওয়া যায়নি। শুধুমাত্র সুপার অ্যাডমিন ইন্টিগ্রেশন সেটিংস ও কী সংরক্ষণ বা দেখতে পারবেন।'
        : 'Permission denied: Super Admin role not found on this account. Only a Super Admin can view or update integration keys.',
    };
  }

  if (
    rawCode.includes('unauthenticated') ||
    combined.includes('unauthenticated') ||
    combined.includes('http_401')
  ) {
    return {
      code: 'UNAUTHENTICATED',
      isPermissionDenied: true,
      message: isBn
        ? 'অ্যাডমিন সেশন যাচাই করা যায়নি। অনুগ্রহ করে আবার অ্যাডমিন লগইন করুন।'
        : 'Admin session expired or unverified. Please sign in to the Admin Panel again.',
    };
  }

  if (
    rawCode.includes('unavailable') ||
    rawCode.includes('deadline-exceeded') ||
    combined.includes('failed to fetch') ||
    combined.includes('network')
  ) {
    return {
      code: 'NETWORK_UNAVAILABLE',
      isPermissionDenied: false,
      message: isBn
        ? 'সার্ভার বা ইন্টারনেট সংযোগ পাওয়া যায়নি। সংযোগ ঠিক করে আবার চেষ্টা করুন।'
        : 'Server or network unavailable. Check your connection and try again.',
    };
  }

  const trimmed = rawMsg.trim();
  if (trimmed && !RAW_FIREBASE_NOISE_REGEX.test(trimmed) && trimmed.length <= 260) {
    return {
      code: 'ACTION_FAILED',
      isPermissionDenied: false,
      message: trimmed,
    };
  }

  return {
    code: 'ACTION_FAILED',
    isPermissionDenied: false,
    message: isBn
      ? fallback?.bn || 'ইন্টিগ্রেশন কার্যক্রম সম্পন্ন করা যায়নি।'
      : fallback?.en || 'Integration action could not be completed.',
  };
}

function makePermissionError(lang: 'bn' | 'en', reason?: 'role_preview'): Error {
  const err = new Error(
    reason === 'role_preview'
      ? lang === 'bn'
        ? 'প্রিভিউ মোড চালু আছে: ইন্টিগ্রেশন সেটিংস ও কী সংরক্ষণের জন্য "সুপার অ্যাডমিন" রোল নির্বাচন করুন। (role_preview)'
        : 'Preview mode active: switch to "Super Admin" role to edit integration settings. (role_preview)'
      : lang === 'bn'
      ? 'অনুমতি নেই: আপনার অ্যাকাউন্টে সুপার অ্যাডমিন role পাওয়া যায়নি।'
      : 'Permission denied: Super Admin role not found on this account.'
  ) as Error & { code?: string };
  err.code = reason === 'role_preview' ? 'role_preview' : 'permission-denied';
  return err;
}

function formatIsoFromFirestore(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as any).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  return null;
}

async function getOptionalBearerHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  return token
    ? {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      }
    : { 'Content-Type': 'application/json' };
}

type ExpressJsonResult<T = any> =
  | { kind: 'ok'; data: T }
  | { kind: 'unauthorized'; status: number; data: any }
  | { kind: 'validation_error'; status: number; data: any }
  | { kind: 'unavailable' };

async function tryExpressJson<T = any>(
  url: string,
  init: RequestInit = {}
): Promise<ExpressJsonResult<T>> {
  try {
    const resp = await fetch(url, { cache: 'no-store', ...init });
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      // Static Firebase Hosting rewrites unknown routes to index.html
      return { kind: 'unavailable' };
    }
    const data = await resp.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return { kind: 'unavailable' };
    }
    if (resp.status === 401 || resp.status === 403) {
      return { kind: 'unauthorized', status: resp.status, data };
    }
    if (!resp.ok || data.ok === false) {
      return { kind: 'validation_error', status: resp.status, data };
    }
    return { kind: 'ok', data: data as T };
  } catch {
    return { kind: 'unavailable' };
  }
}

function truncateStr(val: unknown, maxBytes: number): string {
  return truncateUtf8(String(val ?? '').trim(), maxBytes);
}

function isFirestorePermissionDeniedError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

async function withFreshTokenRetry<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    if (isFirestorePermissionDeniedError(err) && auth.currentUser) {
      if (isAllowlistedOwnerEmail(auth.currentUser.email)) {
        await ensureOwnerSuperAdminRoleDoc({ force: true }).catch(() => null);
      }
      await auth.currentUser.getIdToken(true).catch(() => null);
      return await op();
    }
    throw err;
  }
}

function recordSafeDeniedAudit(
  recordAudit: IntegrationAuditRecorder | undefined,
  targetId: RealIntegrationId,
  targetLabel: string,
  action: string,
  reason: string
): void {
  recordAudit?.({
    actionType: 'config_updated',
    targetId,
    targetLabel,
    outcome: 'denied',
    reason: sanitizeIntegrationAuditReason(`Permission denied (${action}): ${reason}`),
  });
}

function parseMethodsJson(raw: unknown): PayVerifyMethodConfig[] {
  if (typeof raw !== 'string' || !raw.trim()) return createDefaultPayVerifyMethods();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createDefaultPayVerifyMethods();
    const defaults = createDefaultPayVerifyMethods();
    return defaults.map((def) => {
      const hit = parsed.find((item) => item && item.key === def.key);
      if (!hit) return def;
      return {
        ...def,
        accountNumber: normalizeBdWalletNumber(String(hit.accountNumber || '')),
        accountType:
          hit.accountType === 'merchant' || hit.accountType === 'agent'
            ? hit.accountType
            : 'personal',
        enabled: Boolean(hit.enabled),
        qrCodeDataUrl: typeof hit.qrCodeDataUrl === 'string' ? hit.qrCodeDataUrl : null,
      };
    });
  } catch {
    return createDefaultPayVerifyMethods();
  }
}

function serializeMethodsJson(methods: PayVerifyMethodConfig[]): string {
  const safe = methods.map((m) => ({
    key: m.key,
    accountNumber: normalizeBdWalletNumber(m.accountNumber || ''),
    accountType: m.accountType,
    enabled: Boolean(m.enabled),
    qrCodeDataUrl:
      typeof m.qrCodeDataUrl === 'string' && m.qrCodeDataUrl.length <= 3500
        ? m.qrCodeDataUrl
        : null,
  }));
  const json = JSON.stringify(safe);
  return json.slice(0, 14800);
}

function serializePublicMethodsJson(methods: PayVerifyMethodConfig[]): string {
  const safe = methods
    .filter((m) => m.enabled && Boolean(normalizeBdWalletNumber(m.accountNumber || '')))
    .map((m) => ({
      key: m.key,
      labelBn: m.labelBn,
      labelEn: m.labelEn,
      accountNumber: normalizeBdWalletNumber(m.accountNumber),
      accountType: m.accountType,
      enabled: true,
      qrCodeDataUrl:
        typeof m.qrCodeDataUrl === 'string' && m.qrCodeDataUrl.length <= 3500
          ? m.qrCodeDataUrl
          : null,
    }));
  return JSON.stringify(safe).slice(0, 14800);
}

// ============================================================================
// CORE FIRESTORE DOC HELPERS
// ============================================================================

async function readPrivateDoc(id: RealIntegrationId): Promise<Record<string, any> | null> {
  const snap = await withFreshTokenRetry(() => getDoc(doc(db, 'privateIntegrations', id)));
  return snap.exists() ? (snap.data() as Record<string, any>) : null;
}

async function readPublicDoc(id: RealIntegrationId): Promise<Record<string, any> | null> {
  const snap = await getDoc(doc(db, 'publicIntegrations', id));
  return snap.exists() ? (snap.data() as Record<string, any>) : null;
}

async function writePrivateAndPublicDocs(params: {
  id: RealIntegrationId;
  existingPrivate: Record<string, any> | null;
  privateFields: Record<string, unknown>;
  publicFields: Record<string, unknown>;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    const err = new Error('UNAUTHENTICATED') as Error & { code?: string };
    err.code = 'unauthenticated';
    throw err;
  }

  const existingCreatedAt =
    params.existingPrivate?.createdAt instanceof Timestamp
      ? params.existingPrivate.createdAt
      : serverTimestamp();

  const privatePayload: Record<string, unknown> = {
    integrationId: params.id,
    enabled: Boolean(params.privateFields.enabled),
    lastTestStatus:
      params.privateFields.lastTestStatus === 'ok' ||
      params.privateFields.lastTestStatus === 'failed'
        ? params.privateFields.lastTestStatus
        : 'untested',
    updatedByUid: uid,
    createdAt: existingCreatedAt,
    updatedAt: serverTimestamp(),
  };

  for (const key of [
    'apiBaseUrl',
    'apiKey',
    'storeId',
    'webhookSecret',
    'secondaryValue',
    'assistantNameBn',
    'voiceProfile',
    'methodsJson',
    'lastTestMessageBn',
    'lastTestMessageEn',
    'lastTestedAt',
  ]) {
    if (params.privateFields[key] !== undefined) {
      privatePayload[key] = params.privateFields[key];
    }
  }

  const publicPayload: Record<string, unknown> = {
    integrationId: params.id,
    enabled: Boolean(params.publicFields.enabled),
    lastTestStatus: privatePayload.lastTestStatus,
    updatedAt: serverTimestamp(),
  };

  for (const key of [
    'hasCredentials',
    'hasExternalAi',
    'hasAnyRealMethod',
    'assistantNameBn',
    'voiceProfile',
    'workerUrl',
    'methodsJson',
  ]) {
    if (params.publicFields[key] !== undefined) {
      publicPayload[key] = params.publicFields[key];
    }
  }

  await withFreshTokenRetry(() => setDoc(doc(db, 'privateIntegrations', params.id), privatePayload));
  await withFreshTokenRetry(() => setDoc(doc(db, 'publicIntegrations', params.id), publicPayload));
}

// ============================================================================
// STATUS BUILDERS (STRICTLY MASKED SECRETS)
// ============================================================================

function mapPrivateDocToXonaStatus(data: Record<string, any> | null): XonaAdminStatus {
  const voiceRaw = String(data?.voiceProfile || XONA_DEFAULT_VOICE) as XonaVoiceProfileId;
  const voiceProfile = XONA_VOICE_OPTIONS.some((v) => v.id === voiceRaw)
    ? voiceRaw
    : XONA_DEFAULT_VOICE;
  const savedUrl = String(data?.apiBaseUrl || '').trim();
  const workerUrl = savedUrl || XONA_DEFAULT_WORKER_URL;
  const statusVal: IntegrationTestBadge =
    data?.lastTestStatus === 'ok' || data?.lastTestStatus === 'failed'
      ? data.lastTestStatus
      : 'untested';
  return {
    enabled: Boolean(data?.enabled),
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile,
    apiBaseUrl: workerUrl,
    hasConnectionKey: Boolean(workerUrl && isSafeHttpsGatewayUrl(workerUrl)),
    connectionKeyMasked: '',
    knowledgeNote: normalizeXonaAdminKnowledgeNote(data?.knowledgeNote),
    knowledgeVersion: String(data?.knowledgeVersion || XONA_KNOWLEDGE_VERSION),
    lastTestStatus: statusVal,
    lastTestMessageBn: String(data?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।'),
    lastTestMessageEn: String(data?.lastTestMessageEn || 'Connection has not been tested yet.'),
    lastTestedAt: formatIsoFromFirestore(data?.lastTestedAt),
    updatedAt: formatIsoFromFirestore(data?.updatedAt),
    persistenceMode: 'firestore',
  };
}

function mapPrivateDocToPayVerifyStatus(data: Record<string, any> | null): PayVerifyAdminStatus {
  const storeId = String(data?.storeId || '').trim();
  const apiKey = String(data?.apiKey || '').trim();
  const webhookSecret = String(data?.webhookSecret || '').trim();
  const statusVal: PayVerifyTestStatus =
    data?.lastTestStatus === 'ok' || data?.lastTestStatus === 'failed'
      ? data.lastTestStatus
      : 'untested';
  return {
    enabled: Boolean(data?.enabled),
    apiBaseUrl: String(data?.apiBaseUrl || ''),
    hasStoreId: Boolean(storeId),
    storeIdMasked: maskSecret(storeId),
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskSecret(apiKey),
    hasWebhookSecret: Boolean(webhookSecret),
    webhookSecretMasked: maskSecret(webhookSecret),
    webhookUrlPath: '/api/payverify/webhook',
    methods: parseMethodsJson(data?.methodsJson),
    lastTestStatus: statusVal,
    lastTestMessageBn: String(data?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।'),
    lastTestMessageEn: String(data?.lastTestMessageEn || 'Connection has not been tested yet.'),
    lastTestedAt: formatIsoFromFirestore(data?.lastTestedAt),
    updatedAt: formatIsoFromFirestore(data?.updatedAt),
    persistenceMode: 'firestore',
  };
}

function mapPrivateDocToExtraStatus(
  id: ExtraIntegrationId,
  data: Record<string, any> | null
): ExtraIntegrationAdminStatus {
  const isXadik = id === 'xadik_ai';
  const apiKey = String(data?.apiKey || '').trim();
  const statusVal: IntegrationTestBadge =
    data?.lastTestStatus === 'ok' || data?.lastTestStatus === 'failed'
      ? data.lastTestStatus
      : 'untested';
  return {
    id,
    enabled: Boolean(data?.enabled),
    apiBaseUrl: String(data?.apiBaseUrl || ''),
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: maskSecret(apiKey),
    secondaryLabel: isXadik ? 'model' : 'senderId',
    secondaryValue: String(data?.secondaryValue || ''),
    lastTestStatus: statusVal,
    lastTestMessageBn: String(data?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।'),
    lastTestMessageEn: String(data?.lastTestMessageEn || 'Connection has not been tested yet.'),
    lastTestedAt: formatIsoFromFirestore(data?.lastTestedAt),
    updatedAt: formatIsoFromFirestore(data?.updatedAt),
    sourceEnvPresent: false,
    stats: isXadik
      ? [
          { labelBn: 'মোট চ্যাট সেশন', labelEn: 'Chat Sessions', value: 0 },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: 0 },
        ]
      : [
          { labelBn: 'পাঠানো SMS', labelEn: 'SMS Sent', value: 0 },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: 0 },
        ],
    auditLogs: [],
  };
}

// ============================================================================
// 1. XONA (জোনা) CLIENT FLOW
// ============================================================================

export async function fetchXonaAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<XonaAdminStatus> {
  if (params.readOnly) {
    const pub = await readPublicDoc('xona');
    const voiceRaw = String(pub?.voiceProfile || XONA_DEFAULT_VOICE) as XonaVoiceProfileId;
    const voiceProfile = XONA_VOICE_OPTIONS.some((v) => v.id === voiceRaw)
      ? voiceRaw
      : XONA_DEFAULT_VOICE;
    const workerUrl =
      typeof pub?.workerUrl === 'string' && isSafeHttpsGatewayUrl(pub.workerUrl)
        ? pub.workerUrl
        : XONA_DEFAULT_WORKER_URL;
    return {
      enabled: Boolean(pub?.enabled),
      assistantNameBn: XONA_ASSISTANT_NAME_BN,
      voiceProfile,
      apiBaseUrl: workerUrl,
      hasConnectionKey: Boolean(workerUrl),
      connectionKeyMasked: '',
      knowledgeNote: normalizeXonaAdminKnowledgeNote(pub?.knowledgeNote),
      knowledgeVersion: String(pub?.knowledgeVersion || XONA_KNOWLEDGE_VERSION),
      lastTestStatus:
        pub?.lastTestStatus === 'ok' || pub?.lastTestStatus === 'failed'
          ? pub.lastTestStatus
          : 'untested',
      lastTestMessageBn:
        pub?.lastTestStatus === 'ok'
          ? 'সুপার অ্যাডমিন Worker সংযোগ যাচাইকৃত।'
          : 'প্রিভিউ মোড — বিস্তারিত সেটিংস শুধু সুপার অ্যাডমিনের জন্য।',
      lastTestMessageEn:
        pub?.lastTestStatus === 'ok'
          ? 'Worker verified by Super Admin.'
          : 'Preview mode — settings restricted to Super Admin.',
      lastTestedAt: null,
      updatedAt: formatIsoFromFirestore(pub?.updatedAt),
      persistenceMode: 'firestore',
    };
  }

  try {
    const [headers, privateDoc] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc('xona'),
    ]);
    if (privateDoc) {
      return mapPrivateDocToXonaStatus(privateDoc);
    }
    const exp = await tryExpressJson<{ status?: XonaAdminStatus }>('/api/admin/xona/config', {
      method: 'GET',
      headers,
    });
    if (exp.kind === 'ok' && exp.data.status) {
      return exp.data.status;
    }
    return mapPrivateDocToXonaStatus(null);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'জোনা সেটিংস লোড করা যায়নি।',
      en: 'Could not load Xona settings.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'xona', 'Xona (জোনা)', 'read', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function saveXonaAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  payload: {
    enabled?: boolean;
    voiceProfile?: XonaVoiceProfileId;
    apiBaseUrl?: string;
    connectionKey?: string;
    knowledgeNote?: string;
  };
  recordAudit?: IntegrationAuditRecorder;
}): Promise<XonaAdminStatus> {
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, 'xona', 'Xona (জোনা)', 'save', classified.message);
    throw new Error(classified.message);
  }

  const cleanUrl = (params.payload.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (cleanUrl && !isSafeHttpsGatewayUrl(cleanUrl)) {
    throw new Error(
      params.lang === 'bn'
        ? 'Worker URL অবশ্যই সঠিক public https:// ঠিকানা হতে হবে।'
        : 'Worker URL must be a safe public https:// URL.'
    );
  }

  try {
    const headers = await getOptionalBearerHeaders();
    const existingPrivate = await readPrivateDoc('xona');

    const finalVoice: XonaVoiceProfileId =
      params.payload.voiceProfile && XONA_VOICE_OPTIONS.some((v) => v.id === params.payload.voiceProfile)
        ? params.payload.voiceProfile
        : ((existingPrivate?.voiceProfile as XonaVoiceProfileId) || XONA_DEFAULT_VOICE);
    const prevUrl = String(existingPrivate?.apiBaseUrl || '').trim();
    const finalUrl =
      params.payload.apiBaseUrl !== undefined
        ? cleanUrl || XONA_DEFAULT_WORKER_URL
        : prevUrl || XONA_DEFAULT_WORKER_URL;
    const finalEnabled =
      typeof params.payload.enabled === 'boolean'
        ? params.payload.enabled
        : Boolean(existingPrivate?.enabled);
    const finalKnowledgeNote =
      params.payload.knowledgeNote !== undefined
        ? normalizeXonaAdminKnowledgeNote(params.payload.knowledgeNote)
        : normalizeXonaAdminKnowledgeNote(existingPrivate?.knowledgeNote);
    const finalKnowledgeVersion = XONA_KNOWLEDGE_VERSION;

    const lastTestStatus: IntegrationTestBadge =
      params.payload.apiBaseUrl !== undefined && cleanUrl && cleanUrl !== prevUrl
        ? 'untested'
        : existingPrivate?.lastTestStatus === 'ok' || existingPrivate?.lastTestStatus === 'failed'
        ? existingPrivate.lastTestStatus
        : 'untested';

    await writePrivateAndPublicDocs({
      id: 'xona',
      existingPrivate,
      privateFields: {
        enabled: finalEnabled,
        apiBaseUrl: truncateStr(finalUrl, 200),
        apiKey: '',
        assistantNameBn: XONA_ASSISTANT_NAME_BN,
        voiceProfile: finalVoice,
        knowledgeNote: finalKnowledgeNote,
        knowledgeVersion: finalKnowledgeVersion,
        lastTestStatus,
        lastTestMessageBn: truncateStr(
          lastTestStatus === 'untested'
            ? 'Worker URL আপডেট হয়েছে — সংযোগ পরীক্ষা করুন।'
            : existingPrivate?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
          380
        ),
        lastTestMessageEn: truncateStr(
          lastTestStatus === 'untested'
            ? 'Worker URL updated — run connection test.'
            : existingPrivate?.lastTestMessageEn || 'Connection has not been tested yet.',
          380
        ),
        lastTestedAt: lastTestStatus === 'untested' ? null : existingPrivate?.lastTestedAt || null,
      },
      publicFields: {
        enabled: finalEnabled,
        hasCredentials: Boolean(finalUrl && isSafeHttpsGatewayUrl(finalUrl)),
        hasExternalAi: Boolean(finalUrl && isSafeHttpsGatewayUrl(finalUrl)),
        workerUrl: truncateStr(finalUrl, 200),
        assistantNameBn: XONA_ASSISTANT_NAME_BN,
        voiceProfile: finalVoice,
        knowledgeNote: finalKnowledgeNote,
        knowledgeVersion: finalKnowledgeVersion,
      },
    });
    writeCachedXonaKnowledgeNote(finalKnowledgeNote);

    // Best-effort Express sync (never hides Firestore permission failure, which runs above)
    await tryExpressJson('/api/admin/xona/config', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        enabled: finalEnabled,
        voiceProfile: finalVoice,
        apiBaseUrl: finalUrl,
        knowledgeNote: finalKnowledgeNote,
      }),
    });

    const refreshed = await readPrivateDoc('xona');
    return mapPrivateDocToXonaStatus(refreshed);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'জোনা সেটিংস সংরক্ষণ করা যায়নি।',
      en: 'Failed to save Xona settings.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'xona', 'Xona (জোনা)', 'save', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function testXonaAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  workerUrlOverride?: string;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<XonaAdminStatus> {
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, 'xona', 'Xona (জোনা)', 'test', classified.message);
    throw new Error(classified.message);
  }

  try {
    const [headers, existingPrivate] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc('xona'),
    ]);

    const currentUrl = (
      params.workerUrlOverride ||
      String(existingPrivate?.apiBaseUrl || '').trim() ||
      XONA_DEFAULT_WORKER_URL
    ).replace(/\/+$/, '');

    // Ensure Express also has current Worker URL if running
    if (isSafeHttpsGatewayUrl(currentUrl)) {
      await tryExpressJson('/api/admin/xona/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: Boolean(existingPrivate?.enabled),
          voiceProfile: existingPrivate?.voiceProfile || XONA_DEFAULT_VOICE,
          apiBaseUrl: currentUrl,
        }),
      });
    }

    let nextTestStatus: IntegrationTestBadge = 'failed';
    let msgBn = 'সংযোগ পরীক্ষা ব্যর্থ হয়েছে।';
    let msgEn = 'Connection test failed.';

    const exp = await tryExpressJson<{ ok?: boolean; status?: XonaAdminStatus }>('/api/admin/xona/test', {
      method: 'POST',
      headers,
    });

    if (exp.kind === 'ok' && exp.data.status) {
      nextTestStatus = exp.data.status.lastTestStatus;
      msgBn = exp.data.status.lastTestMessageBn;
      msgEn = exp.data.status.lastTestMessageEn;
    } else if (!currentUrl || !isSafeHttpsGatewayUrl(currentUrl)) {
      nextTestStatus = 'failed';
      msgBn = 'পরীক্ষা ব্যর্থ: সঠিক public https:// Worker URL প্রদান করুন।';
      msgEn = 'Test failed: Provide a valid public https:// Worker URL.';
    } else {
      try {
        const probe = await fetch(`${currentUrl}/health`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const ct = (probe.headers.get('content-type') || '').toLowerCase();
        const healthData = ct.includes('application/json')
          ? ((await probe.json().catch(() => null)) as { ok?: boolean; gemini?: boolean } | null)
          : null;
        if (probe.ok && (!healthData || healthData.ok !== false)) {
          nextTestStatus = 'ok';
          const aiNoteBn = healthData?.gemini === true ? ' (Gemini সক্রিয়)' : '';
          const aiNoteEn = healthData?.gemini === true ? ' (Gemini ready)' : '';
          msgBn = `জোনা Worker সংযোগ সফল হয়েছে (HTTP ${probe.status})${aiNoteBn}।`;
          msgEn = `Xona Worker connected (HTTP ${probe.status})${aiNoteEn}.`;
        } else {
          nextTestStatus = 'failed';
          msgBn = `Worker HTTP ${probe.status} উত্তর দিয়েছে। URL যাচাই করুন।`;
          msgEn = `Worker returned HTTP ${probe.status}. Verify the Worker URL.`;
        }
      } catch {
        nextTestStatus = 'failed';
        msgBn = 'Worker সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট বা Worker URL যাচাই করুন।';
        msgEn = 'Unable to reach Xona Worker. Verify internet or Worker URL.';
      }
    }

    const nowIso = new Date().toISOString();
    await writePrivateAndPublicDocs({
      id: 'xona',
      existingPrivate,
      privateFields: {
        enabled: Boolean(existingPrivate?.enabled),
        apiBaseUrl: truncateStr(currentUrl, 200),
        apiKey: '',
        assistantNameBn: XONA_ASSISTANT_NAME_BN,
        voiceProfile: existingPrivate?.voiceProfile || XONA_DEFAULT_VOICE,
        lastTestStatus: nextTestStatus,
        lastTestMessageBn: truncateStr(msgBn, 380),
        lastTestMessageEn: truncateStr(msgEn, 380),
        lastTestedAt: nowIso,
      },
      publicFields: {
        enabled: Boolean(existingPrivate?.enabled),
        hasCredentials: Boolean(currentUrl && isSafeHttpsGatewayUrl(currentUrl)),
        hasExternalAi: Boolean(currentUrl && isSafeHttpsGatewayUrl(currentUrl)),
        workerUrl: truncateStr(currentUrl, 200),
        assistantNameBn: XONA_ASSISTANT_NAME_BN,
        voiceProfile: existingPrivate?.voiceProfile || XONA_DEFAULT_VOICE,
      },
    });

    const refreshed = await readPrivateDoc('xona');
    return mapPrivateDocToXonaStatus(refreshed);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'জোনা সংযোগ পরীক্ষা করা যায়নি।',
      en: 'Failed to test Xona connection.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'xona', 'Xona (জোনা)', 'test', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function fetchXonaPublicClient(): Promise<XonaPublicConfig | null> {
  try {
    const pub = await readPublicDoc('xona');
    if (pub) {
      const voiceRaw = String(pub.voiceProfile || XONA_DEFAULT_VOICE) as XonaVoiceProfileId;
      const voiceProfile = XONA_VOICE_OPTIONS.some((v) => v.id === voiceRaw)
        ? voiceRaw
        : XONA_DEFAULT_VOICE;
      const workerUrl =
        typeof pub.workerUrl === 'string' && isSafeHttpsGatewayUrl(pub.workerUrl)
          ? pub.workerUrl
          : XONA_DEFAULT_WORKER_URL;
      const knowledgeNote = normalizeXonaAdminKnowledgeNote(pub.knowledgeNote);
      const knowledgeVersion = String(pub.knowledgeVersion || XONA_KNOWLEDGE_VERSION);
      writeCachedXonaKnowledgeNote(knowledgeNote);
      return {
        enabled: Boolean(pub.enabled),
        assistantNameBn: XONA_ASSISTANT_NAME_BN,
        voiceProfile,
        hasExternalAi: Boolean(workerUrl),
        workerUrl,
        knowledgeNote,
        knowledgeVersion,
        updatedAt: formatIsoFromFirestore(pub.updatedAt),
      };
    }
  } catch {
    // Fall back to Express public endpoint
  }
  const exp = await tryExpressJson<{ config?: XonaPublicConfig }>('/api/xona/public-config');
  if (exp.kind === 'ok' && exp.data.config) {
    const knowledgeNote = normalizeXonaAdminKnowledgeNote(exp.data.config.knowledgeNote);
    if (knowledgeNote) {
      writeCachedXonaKnowledgeNote(knowledgeNote);
    }
    return {
      ...exp.data.config,
      knowledgeNote,
      knowledgeVersion: exp.data.config.knowledgeVersion || XONA_KNOWLEDGE_VERSION,
      workerUrl: exp.data.config.workerUrl || XONA_DEFAULT_WORKER_URL,
    };
  }
  return null;
}

// ============================================================================
// 2. PAYVERIFY CLIENT FLOW
// ============================================================================

export async function fetchPayVerifyAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<{ status: PayVerifyAdminStatus; auditLogs: PayVerifyAuditEntry[] }> {
  if (params.readOnly) {
    const pub = await readPublicDoc('payverify');
    return {
      status: {
        enabled: Boolean(pub?.enabled),
        apiBaseUrl: '',
        hasStoreId: Boolean(pub?.hasCredentials),
        storeIdMasked: pub?.hasCredentials ? '••••' : '',
        hasApiKey: Boolean(pub?.hasCredentials),
        apiKeyMasked: pub?.hasCredentials ? '••••' : '',
        hasWebhookSecret: Boolean(pub?.hasCredentials),
        webhookSecretMasked: pub?.hasCredentials ? '••••' : '',
        webhookUrlPath: '/api/payverify/webhook',
        methods: parseMethodsJson(pub?.methodsJson),
        lastTestStatus:
          pub?.lastTestStatus === 'ok' || pub?.lastTestStatus === 'failed'
            ? pub.lastTestStatus
            : 'untested',
        lastTestMessageBn:
          pub?.lastTestStatus === 'ok'
            ? 'সুপার অ্যাডমিন সংযোগ যাচাইকৃত।'
            : 'প্রিভিউ মোড — কী শুধু সুপার অ্যাডমিনের জন্য।',
        lastTestMessageEn:
          pub?.lastTestStatus === 'ok'
            ? 'Verified by Super Admin.'
            : 'Preview mode — keys restricted to Super Admin.',
        lastTestedAt: null,
        updatedAt: formatIsoFromFirestore(pub?.updatedAt),
        persistenceMode: 'firestore',
      },
      auditLogs: [],
    };
  }

  try {
    const [headers, privateDoc] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc('payverify'),
    ]);
    const exp = await tryExpressJson<{
      status?: PayVerifyAdminStatus;
      auditLogs?: PayVerifyAuditEntry[];
    }>('/api/admin/payverify/config', { method: 'GET', headers });

    if (privateDoc) {
      return {
        status: mapPrivateDocToPayVerifyStatus(privateDoc),
        auditLogs: exp.kind === 'ok' && Array.isArray(exp.data.auditLogs) ? exp.data.auditLogs : [],
      };
    }
    if (exp.kind === 'ok' && exp.data.status) {
      return {
        status: exp.data.status,
        auditLogs: Array.isArray(exp.data.auditLogs) ? exp.data.auditLogs : [],
      };
    }
    return { status: mapPrivateDocToPayVerifyStatus(null), auditLogs: [] };
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'PayVerify সেটিংস লোড করা যায়নি।',
      en: 'Failed to load PayVerify settings.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'payverify', 'PayVerify', 'read', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function savePayVerifyAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  payload: {
    enabled?: boolean;
    apiBaseUrl?: string;
    storeId?: string;
    apiKey?: string;
    webhookSecret?: string;
    methods?: PayVerifyMethodConfig[];
  };
  recordAudit?: IntegrationAuditRecorder;
}): Promise<{ status: PayVerifyAdminStatus; auditLogs: PayVerifyAuditEntry[] }> {
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, 'payverify', 'PayVerify', 'save', classified.message);
    throw new Error(classified.message);
  }

  const cleanUrl = (params.payload.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (cleanUrl && !isSafeHttpsGatewayUrl(cleanUrl)) {
    throw new Error(
      params.lang === 'bn'
        ? 'API Base URL অবশ্যই সঠিক public https:// ঠিকানা হতে হবে।'
        : 'API Base URL must be a valid public https:// URL.'
    );
  }

  try {
    const headers = await getOptionalBearerHeaders();
    const existingPrivate = await readPrivateDoc('payverify');

    const prevStoreId = String(existingPrivate?.storeId || '').trim();
    const prevApiKey = String(existingPrivate?.apiKey || '').trim();
    const prevWebhookSecret = String(existingPrivate?.webhookSecret || '').trim();

    const finalStoreId = (params.payload.storeId || '').trim() || prevStoreId;
    const finalApiKey = (params.payload.apiKey || '').trim() || prevApiKey;
    const finalWebhookSecret = (params.payload.webhookSecret || '').trim() || prevWebhookSecret;
    const finalUrl =
      params.payload.apiBaseUrl !== undefined ? cleanUrl : String(existingPrivate?.apiBaseUrl || '');
    const finalEnabled =
      typeof params.payload.enabled === 'boolean'
        ? params.payload.enabled
        : Boolean(existingPrivate?.enabled);
    const finalMethods = params.payload.methods
      ? params.payload.methods
      : parseMethodsJson(existingPrivate?.methodsJson);
    const hasAnyRealMethod = finalMethods.some(
      (m) => m.enabled && Boolean(normalizeBdWalletNumber(m.accountNumber || ''))
    );

    const lastTestStatus: PayVerifyTestStatus =
      existingPrivate?.lastTestStatus === 'ok' || existingPrivate?.lastTestStatus === 'failed'
        ? existingPrivate.lastTestStatus
        : 'untested';

    await writePrivateAndPublicDocs({
      id: 'payverify',
      existingPrivate,
      privateFields: {
        enabled: finalEnabled,
        apiBaseUrl: truncateStr(finalUrl, 290),
        storeId: truncateStr(finalStoreId, 190),
        apiKey: truncateStr(finalApiKey, 390),
        webhookSecret: truncateStr(finalWebhookSecret, 290),
        methodsJson: serializeMethodsJson(finalMethods),
        lastTestStatus,
        lastTestMessageBn: truncateStr(
          existingPrivate?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
          380
        ),
        lastTestMessageEn: truncateStr(
          existingPrivate?.lastTestMessageEn || 'Connection has not been tested yet.',
          380
        ),
        lastTestedAt: existingPrivate?.lastTestedAt || null,
      },
      publicFields: {
        enabled: finalEnabled,
        hasCredentials: Boolean(finalStoreId && finalApiKey),
        hasAnyRealMethod,
        methodsJson: serializePublicMethodsJson(finalMethods),
      },
    });

    const exp = await tryExpressJson<{
      status?: PayVerifyAdminStatus;
      auditLogs?: PayVerifyAuditEntry[];
    }>('/api/admin/payverify/config', {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        enabled: finalEnabled,
        apiBaseUrl: finalUrl,
        storeId: finalStoreId || undefined,
        apiKey: finalApiKey || undefined,
        webhookSecret: finalWebhookSecret || undefined,
        methods: finalMethods,
      }),
    });

    const refreshed = await readPrivateDoc('payverify');
    return {
      status: mapPrivateDocToPayVerifyStatus(refreshed),
      auditLogs: exp.kind === 'ok' && Array.isArray(exp.data.auditLogs) ? exp.data.auditLogs : [],
    };
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'PayVerify সেটিংস সংরক্ষণ করা যায়নি।',
      en: 'Could not save PayVerify settings.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'payverify', 'PayVerify', 'save', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function testPayVerifyAdminClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<{ status: PayVerifyAdminStatus; auditLogs: PayVerifyAuditEntry[] }> {
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, 'payverify', 'PayVerify', 'test', classified.message);
    throw new Error(classified.message);
  }

  try {
    const [headers, existingPrivate] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc('payverify'),
    ]);

    const storeId = String(existingPrivate?.storeId || '').trim();
    const apiKey = String(existingPrivate?.apiKey || '').trim();
    const webhookSecret = String(existingPrivate?.webhookSecret || '').trim();
    const apiBaseUrl = String(existingPrivate?.apiBaseUrl || '').trim();
    const methods = parseMethodsJson(existingPrivate?.methodsJson);
    const hasAnyRealMethod = methods.some(
      (m) => m.enabled && Boolean(normalizeBdWalletNumber(m.accountNumber || ''))
    );

    if (storeId || apiKey || apiBaseUrl) {
      await tryExpressJson('/api/admin/payverify/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: Boolean(existingPrivate?.enabled),
          apiBaseUrl,
          storeId: storeId || undefined,
          apiKey: apiKey || undefined,
          webhookSecret: webhookSecret || undefined,
          methods,
        }),
      });
    }

    let nextTestStatus: PayVerifyTestStatus = 'failed';
    let msgBn = 'সংযোগ পরীক্ষা ব্যর্থ হয়েছে।';
    let msgEn = 'Connection test failed.';
    let auditLogs: PayVerifyAuditEntry[] = [];

    const exp = await tryExpressJson<{
      status?: PayVerifyAdminStatus;
      auditLogs?: PayVerifyAuditEntry[];
    }>('/api/admin/payverify/test', { method: 'POST', headers });

    if (exp.kind === 'ok' && exp.data.status) {
      nextTestStatus = exp.data.status.lastTestStatus;
      msgBn = exp.data.status.lastTestMessageBn;
      msgEn = exp.data.status.lastTestMessageEn;
      auditLogs = Array.isArray(exp.data.auditLogs) ? exp.data.auditLogs : [];
    } else if (!storeId || !apiKey) {
      nextTestStatus = 'failed';
      msgBn = 'Store ID এবং API Key সংরক্ষণ না করে সংযোগ পরীক্ষা করা যাবে না।';
      msgEn = 'Save Store ID and API Key before testing connection.';
    } else if (!apiBaseUrl || !isSafeHttpsGatewayUrl(apiBaseUrl)) {
      nextTestStatus = 'failed';
      msgBn = 'সঠিক public https:// API Base URL প্রদান করুন।';
      msgEn = 'Provide a valid public https:// API Base URL.';
    } else {
      try {
        const probe = await fetch(`${apiBaseUrl}/health`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}`, 'X-Store-Id': storeId },
        });
        if (probe.ok) {
          nextTestStatus = 'ok';
          msgBn = `PayVerify সংযোগ সফল হয়েছে (HTTP ${probe.status})।`;
          msgEn = `PayVerify connection succeeded (HTTP ${probe.status}).`;
        } else {
          nextTestStatus = 'failed';
          msgBn = `PayVerify গেটওয়ে HTTP ${probe.status} উত্তর দিয়েছে।`;
          msgEn = `PayVerify gateway returned HTTP ${probe.status}.`;
        }
      } catch {
        nextTestStatus = 'failed';
        msgBn = 'PayVerify গেটওয়েতে পৌঁছানো যায়নি। URL ও কী যাচাই করুন।';
        msgEn = 'Could not reach PayVerify gateway. Verify URL and keys.';
      }
    }

    await writePrivateAndPublicDocs({
      id: 'payverify',
      existingPrivate,
      privateFields: {
        enabled: Boolean(existingPrivate?.enabled),
        apiBaseUrl: truncateStr(apiBaseUrl, 290),
        storeId: truncateStr(storeId, 190),
        apiKey: truncateStr(apiKey, 390),
        webhookSecret: truncateStr(webhookSecret, 290),
        methodsJson: serializeMethodsJson(methods),
        lastTestStatus: nextTestStatus,
        lastTestMessageBn: truncateStr(msgBn, 380),
        lastTestMessageEn: truncateStr(msgEn, 380),
        lastTestedAt: new Date().toISOString(),
      },
      publicFields: {
        enabled: Boolean(existingPrivate?.enabled),
        hasCredentials: Boolean(storeId && apiKey),
        hasAnyRealMethod,
        methodsJson: serializePublicMethodsJson(methods),
      },
    });

    const refreshed = await readPrivateDoc('payverify');
    return {
      status: mapPrivateDocToPayVerifyStatus(refreshed),
      auditLogs,
    };
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'PayVerify সংযোগ পরীক্ষা করা যায়নি।',
      en: 'Failed to test PayVerify connection.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, 'payverify', 'PayVerify', 'test', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function fetchPayVerifyPublicClient(): Promise<PayVerifyPublicConfig | null> {
  try {
    const pub = await readPublicDoc('payverify');
    if (pub) {
      const methods = parseMethodsJson(pub.methodsJson).filter(
        (m) => m.enabled && Boolean(normalizeBdWalletNumber(m.accountNumber || ''))
      );
      return {
        enabled: Boolean(pub.enabled),
        methods,
        hasAnyRealMethod: Boolean(pub.hasAnyRealMethod ?? methods.length > 0),
        hasGatewayApi: Boolean(pub.hasCredentials),
        updatedAt: formatIsoFromFirestore(pub.updatedAt),
      };
    }
  } catch {
    // fallback below
  }
  const exp = await tryExpressJson<{ config?: PayVerifyPublicConfig }>('/api/payverify/public-config');
  if (exp.kind === 'ok' && exp.data.config) {
    return exp.data.config;
  }
  return null;
}

// ============================================================================
// 3. EXTRA INTEGRATIONS CLIENT FLOW (XADIK AI & SENDX BD)
// ============================================================================

export async function fetchExtraIntegrationClient(
  id: ExtraIntegrationId,
  params: {
    lang: 'bn' | 'en';
    readOnly?: boolean;
    recordAudit?: IntegrationAuditRecorder;
  }
): Promise<ExtraIntegrationAdminStatus> {
  const isXadik = id === 'xadik_ai';
  const label = isXadik ? 'XADIK AI' : 'SendX BD';

  if (params.readOnly) {
    const pub = await readPublicDoc(id);
    const base = mapPrivateDocToExtraStatus(id, null);
    return {
      ...base,
      enabled: Boolean(pub?.enabled),
      hasApiKey: Boolean(pub?.hasCredentials),
      apiKeyMasked: pub?.hasCredentials ? '••••' : '',
      lastTestStatus:
        pub?.lastTestStatus === 'ok' || pub?.lastTestStatus === 'failed'
          ? pub.lastTestStatus
          : 'untested',
      lastTestMessageBn:
        pub?.lastTestStatus === 'ok'
          ? 'সুপার অ্যাডমিন সংযোগ যাচাইকৃত।'
          : 'প্রিভিউ মোড — কী শুধু সুপার অ্যাডমিনের জন্য।',
      lastTestMessageEn:
        pub?.lastTestStatus === 'ok'
          ? 'Verified by Super Admin.'
          : 'Preview mode — keys restricted to Super Admin.',
      updatedAt: formatIsoFromFirestore(pub?.updatedAt),
    };
  }

  try {
    const [headers, privateDoc] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc(id),
    ]);
    if (privateDoc) {
      return mapPrivateDocToExtraStatus(id, privateDoc);
    }
    const exp = await tryExpressJson<{ status?: ExtraIntegrationAdminStatus }>(
      `/api/admin/integrations/extra/${id}/config`,
      { method: 'GET', headers }
    );
    if (exp.kind === 'ok' && exp.data.status) {
      return exp.data.status;
    }
    return mapPrivateDocToExtraStatus(id, null);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: `${label} কনফিগারেশন লোড করা যায়নি।`,
      en: `Failed to load ${label} configuration.`,
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, id, label, 'read', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function saveExtraIntegrationClient(
  id: ExtraIntegrationId,
  params: {
    lang: 'bn' | 'en';
    readOnly?: boolean;
    payload: {
      enabled?: boolean;
      apiBaseUrl?: string;
      apiKey?: string;
      secondaryValue?: string;
    };
    recordAudit?: IntegrationAuditRecorder;
  }
): Promise<ExtraIntegrationAdminStatus> {
  const label = id === 'xadik_ai' ? 'XADIK AI' : 'SendX BD';
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, id, label, 'save', classified.message);
    throw new Error(classified.message);
  }

  const cleanUrl = (params.payload.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (cleanUrl && !isSafeHttpsGatewayUrl(cleanUrl)) {
    throw new Error(
      params.lang === 'bn'
        ? 'সঠিক public https:// API URL দিন (যেমন: https://api.example.com)।'
        : 'Please provide a valid public https:// API URL.'
    );
  }

  try {
    const headers = await getOptionalBearerHeaders();
    const existingPrivate = await readPrivateDoc(id);
    const prevKey = String(existingPrivate?.apiKey || '').trim();
    const finalKey = (params.payload.apiKey || '').trim() || prevKey;
    const finalUrl =
      params.payload.apiBaseUrl !== undefined ? cleanUrl : String(existingPrivate?.apiBaseUrl || '');
    const finalSecondary =
      params.payload.secondaryValue !== undefined
        ? params.payload.secondaryValue.trim()
        : String(existingPrivate?.secondaryValue || '');
    const finalEnabled =
      typeof params.payload.enabled === 'boolean'
        ? params.payload.enabled
        : Boolean(existingPrivate?.enabled);

    const lastTestStatus: IntegrationTestBadge =
      existingPrivate?.lastTestStatus === 'ok' || existingPrivate?.lastTestStatus === 'failed'
        ? existingPrivate.lastTestStatus
        : 'untested';

    await writePrivateAndPublicDocs({
      id,
      existingPrivate,
      privateFields: {
        enabled: finalEnabled,
        apiBaseUrl: truncateStr(finalUrl, 290),
        apiKey: truncateStr(finalKey, 390),
        secondaryValue: truncateStr(finalSecondary, 110),
        lastTestStatus,
        lastTestMessageBn: truncateStr(
          existingPrivate?.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
          380
        ),
        lastTestMessageEn: truncateStr(
          existingPrivate?.lastTestMessageEn || 'Connection has not been tested yet.',
          380
        ),
        lastTestedAt: existingPrivate?.lastTestedAt || null,
      },
      publicFields: {
        enabled: finalEnabled,
        hasCredentials: Boolean(finalKey),
      },
    });

    await tryExpressJson(`/api/admin/integrations/extra/${id}/config`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        enabled: finalEnabled,
        apiBaseUrl: finalUrl,
        apiKey: finalKey || undefined,
        secondaryValue: finalSecondary,
      }),
    });

    const refreshed = await readPrivateDoc(id);
    return mapPrivateDocToExtraStatus(id, refreshed);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: `${label} সেটিংস সংরক্ষণ করা যায়নি।`,
      en: `Could not save ${label} settings.`,
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, id, label, 'save', classified.message);
    }
    throw new Error(classified.message);
  }
}

export async function testExtraIntegrationClient(
  id: ExtraIntegrationId,
  params: {
    lang: 'bn' | 'en';
    readOnly?: boolean;
    recordAudit?: IntegrationAuditRecorder;
  }
): Promise<ExtraIntegrationAdminStatus> {
  const label = id === 'xadik_ai' ? 'XADIK AI' : 'SendX BD';
  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, id, label, 'test', classified.message);
    throw new Error(classified.message);
  }

  try {
    const [headers, existingPrivate] = await Promise.all([
      getOptionalBearerHeaders(),
      readPrivateDoc(id),
    ]);

    const currentKey = String(existingPrivate?.apiKey || '').trim();
    const currentUrl = String(existingPrivate?.apiBaseUrl || '').trim();
    const currentSecondary = String(existingPrivate?.secondaryValue || '').trim();

    if (currentKey || currentUrl) {
      await tryExpressJson(`/api/admin/integrations/extra/${id}/config`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: Boolean(existingPrivate?.enabled),
          apiBaseUrl: currentUrl,
          apiKey: currentKey || undefined,
          secondaryValue: currentSecondary,
        }),
      });
    }

    let nextTestStatus: IntegrationTestBadge = 'failed';
    let msgBn = `${label} সংযোগ পরীক্ষা ব্যর্থ হয়েছে।`;
    let msgEn = `${label} connection test failed.`;

    const exp = await tryExpressJson<{ ok?: boolean; status?: ExtraIntegrationAdminStatus }>(
      `/api/admin/integrations/extra/${id}/test`,
      { method: 'POST', headers }
    );
    if (exp.kind === 'ok' && exp.data.status) {
      nextTestStatus = exp.data.status.lastTestStatus;
      msgBn = exp.data.status.lastTestMessageBn;
      msgEn = exp.data.status.lastTestMessageEn;
    } else if (!currentKey) {
      nextTestStatus = 'failed';
      msgBn = `${label} API কী এখনো সংরক্ষণ করা হয়নি।`;
      msgEn = `${label} API key has not been saved yet.`;
    } else if (!currentUrl || !isSafeHttpsGatewayUrl(currentUrl)) {
      nextTestStatus = 'failed';
      msgBn = `${label} HTTPS API URL এখনো সেট করা হয়নি।`;
      msgEn = `${label} HTTPS API URL is not configured.`;
    } else {
      try {
        const probe = await fetch(`${currentUrl}/health`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${currentKey}` },
        });
        if (probe.ok) {
          nextTestStatus = 'ok';
          msgBn = `${label} সংযোগ পরীক্ষা সফল হয়েছে (HTTP ${probe.status})।`;
          msgEn = `${label} connection test passed (HTTP ${probe.status}).`;
        } else {
          nextTestStatus = 'failed';
          msgBn = `${label} সার্ভার সাড়া দিয়েছে কিন্তু ত্রুটি এসেছে (HTTP ${probe.status})।`;
          msgEn = `${label} responded with HTTP ${probe.status}.`;
        }
      } catch {
        nextTestStatus = 'failed';
        msgBn = `${label} সার্ভারে পৌঁছানো যায়নি। URL ও API কী যাচাই করুন।`;
        msgEn = `Could not reach ${label} endpoint. Check URL and API key.`;
      }
    }

    await writePrivateAndPublicDocs({
      id,
      existingPrivate,
      privateFields: {
        enabled: Boolean(existingPrivate?.enabled),
        apiBaseUrl: truncateStr(currentUrl, 290),
        apiKey: truncateStr(currentKey, 390),
        secondaryValue: truncateStr(currentSecondary, 110),
        lastTestStatus: nextTestStatus,
        lastTestMessageBn: truncateStr(msgBn, 380),
        lastTestMessageEn: truncateStr(msgEn, 380),
        lastTestedAt: new Date().toISOString(),
      },
      publicFields: {
        enabled: Boolean(existingPrivate?.enabled),
        hasCredentials: Boolean(currentKey),
      },
    });

    const refreshed = await readPrivateDoc(id);
    return mapPrivateDocToExtraStatus(id, refreshed);
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: `${label} সংযোগ পরীক্ষা করা যায়নি।`,
      en: `Failed to test ${label} connection.`,
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, id, label, 'test', classified.message);
    }
    throw new Error(classified.message);
  }
}

// ============================================================================
// 4. UNIFIED HUB OVERVIEW, TOGGLE & DISCONNECT
// ============================================================================

function buildCardSummary(params: {
  id: RealIntegrationId;
  enabled: boolean;
  hasCredentials: boolean;
  lastTestStatus: IntegrationTestBadge;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  expressCard?: IntegrationHubCardSummary;
}): IntegrationHubCardSummary {
  const defaultStats =
    params.id === 'payverify'
      ? [
          { labelBn: 'পেমেন্ট সেশন', labelEn: 'Sessions', value: 0 },
          { labelBn: 'সফল পেমেন্ট', labelEn: 'Verified', value: 0 },
          { labelBn: 'যাচাই চলছে', labelEn: 'Pending', value: 0 },
        ]
      : params.id === 'xona'
      ? [
          { labelBn: 'জোনা সেশন', labelEn: 'Sessions', value: 0 },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: 0 },
        ]
      : params.id === 'xadik_ai'
      ? [
          { labelBn: 'মোট চ্যাট সেশন', labelEn: 'Chat Sessions', value: 0 },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: 0 },
        ]
      : [
          { labelBn: 'পাঠানো SMS', labelEn: 'SMS Sent', value: 0 },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: 0 },
        ];

  return {
    id: params.id,
    enabled: params.enabled,
    hasCredentials: params.hasCredentials,
    badge: resolveIntegrationBadge({
      enabled: params.enabled,
      hasCredentials: params.hasCredentials,
      lastTestStatus: params.lastTestStatus,
    }),
    lastTestStatus: params.lastTestStatus,
    lastTestMessageBn: params.lastTestMessageBn,
    lastTestMessageEn: params.lastTestMessageEn,
    lastTestedAt: params.lastTestedAt,
    updatedAt: params.updatedAt,
    stats: params.expressCard?.stats || defaultStats,
    recentAudit: params.expressCard?.recentAudit || [],
  };
}

export async function fetchIntegrationsHubClient(params: {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  recordAudit?: IntegrationAuditRecorder;
}): Promise<IntegrationsHubOverviewResponse> {
  const ids: RealIntegrationId[] = ['payverify', 'xona', 'xadik_ai', 'sendx_bd'];

  if (params.readOnly) {
    const pubDocs = await Promise.all(ids.map((id) => readPublicDoc(id).catch(() => null)));
    const cards = ids.map((id, idx) => {
      const pub = pubDocs[idx];
      const testStatus: IntegrationTestBadge =
        pub?.lastTestStatus === 'ok' || pub?.lastTestStatus === 'failed'
          ? pub.lastTestStatus
          : 'untested';
      return buildCardSummary({
        id,
        enabled: Boolean(pub?.enabled),
        hasCredentials: Boolean(pub?.hasCredentials),
        lastTestStatus: testStatus,
        lastTestMessageBn:
          testStatus === 'ok'
            ? 'সুপার অ্যাডমিন সংযোগ যাচাইকৃত।'
            : 'প্রিভিউ মোড — বিস্তারিত কী শুধু সুপার অ্যাডমিনের জন্য।',
        lastTestMessageEn:
          testStatus === 'ok'
            ? 'Verified by Super Admin.'
            : 'Preview mode — private keys restricted to Super Admin.',
        lastTestedAt: null,
        updatedAt: formatIsoFromFirestore(pub?.updatedAt),
      });
    });
    return {
      ok: true,
      cards,
      counts: {
        total: cards.length,
        connected: cards.filter((c) => c.badge === 'connected').length,
        enabled: cards.filter((c) => c.enabled).length,
        disabled: cards.filter((c) => !c.enabled).length,
      },
      fetchedAt: new Date().toISOString(),
    };
  }

  try {
    const headers = await getOptionalBearerHeaders();
    const [privateDocs, exp] = await Promise.all([
      Promise.all(ids.map((id) => readPrivateDoc(id))),
      tryExpressJson<IntegrationsHubOverviewResponse>('/api/admin/integrations/hub', {
        method: 'GET',
        headers,
      }),
    ]);

    const expCardsMap = new Map<RealIntegrationId, IntegrationHubCardSummary>();
    if (exp.kind === 'ok' && Array.isArray(exp.data.cards)) {
      for (const c of exp.data.cards) {
        expCardsMap.set(c.id, c);
      }
    }

    const cards = ids.map((id, idx) => {
      const docData = privateDocs[idx];
      const expCard = expCardsMap.get(id);
      if (docData) {
        const hasCreds =
          id === 'payverify'
            ? Boolean(String(docData.storeId || '').trim() && String(docData.apiKey || '').trim())
            : id === 'xona'
            ? Boolean(String(docData.apiBaseUrl || '').trim() || String(docData.apiKey || '').trim())
            : Boolean(String(docData.apiKey || '').trim());
        const testStatus: IntegrationTestBadge =
          docData.lastTestStatus === 'ok' || docData.lastTestStatus === 'failed'
            ? docData.lastTestStatus
            : 'untested';
        return buildCardSummary({
          id,
          enabled: Boolean(docData.enabled),
          hasCredentials: hasCreds,
          lastTestStatus: testStatus,
          lastTestMessageBn: String(docData.lastTestMessageBn || 'এখনো সংযোগ পরীক্ষা করা হয়নি।'),
          lastTestMessageEn: String(
            docData.lastTestMessageEn || 'Connection has not been tested yet.'
          ),
          lastTestedAt: formatIsoFromFirestore(docData.lastTestedAt),
          updatedAt: formatIsoFromFirestore(docData.updatedAt),
          expressCard: expCard,
        });
      }
      if (expCard) return expCard;
      return buildCardSummary({
        id,
        enabled: false,
        hasCredentials: false,
        lastTestStatus: 'untested',
        lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
        lastTestMessageEn: 'Connection has not been tested yet.',
        lastTestedAt: null,
        updatedAt: null,
      });
    });

    return {
      ok: true,
      cards,
      counts: {
        total: cards.length,
        connected: cards.filter((c) => c.badge === 'connected').length,
        enabled: cards.filter((c) => c.enabled).length,
        disabled: cards.filter((c) => !c.enabled).length,
      },
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: 'ইন্টিগ্রেশন হাবের তথ্য লোড করা যায়নি।',
      en: 'Could not load integrations hub.',
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(
        params.recordAudit,
        'payverify',
        'Integrations Hub',
        'read_hub',
        classified.message
      );
    }
    throw new Error(classified.message);
  }
}

export async function toggleIntegrationClient(
  id: RealIntegrationId,
  enabled: boolean,
  params: {
    lang: 'bn' | 'en';
    readOnly?: boolean;
    recordAudit?: IntegrationAuditRecorder;
  }
): Promise<IntegrationsHubOverviewResponse> {
  const meta = REAL_INTEGRATION_CATALOG.find((c) => c.id === id);
  const label = meta?.nameEn || id;

  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, id, label, 'toggle', classified.message);
    throw new Error(classified.message);
  }

  try {
    if (id === 'xona') {
      await saveXonaAdminClient({ lang: params.lang, payload: { enabled }, recordAudit: params.recordAudit });
    } else if (id === 'payverify') {
      await savePayVerifyAdminClient({
        lang: params.lang,
        payload: { enabled },
        recordAudit: params.recordAudit,
      });
    } else {
      await saveExtraIntegrationClient(id, {
        lang: params.lang,
        payload: { enabled },
        recordAudit: params.recordAudit,
      });
    }
    return await fetchIntegrationsHubClient({ lang: params.lang, recordAudit: params.recordAudit });
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: `${label} স্ট্যাটাস পরিবর্তন করা যায়নি।`,
      en: `Could not update ${label} toggle.`,
    });
    throw new Error(classified.message);
  }
}

export async function disconnectIntegrationClient(
  id: RealIntegrationId,
  params: {
    lang: 'bn' | 'en';
    readOnly?: boolean;
    recordAudit?: IntegrationAuditRecorder;
  }
): Promise<IntegrationsHubOverviewResponse> {
  const meta = REAL_INTEGRATION_CATALOG.find((c) => c.id === id);
  const label = meta?.nameEn || id;

  if (params.readOnly) {
    const err = makePermissionError(params.lang, 'role_preview');
    const classified = classifyIntegrationError(err, params.lang);
    recordSafeDeniedAudit(params.recordAudit, id, label, 'disconnect', classified.message);
    throw new Error(classified.message);
  }

  try {
    const headers = await getOptionalBearerHeaders();
    await withFreshTokenRetry(() =>
      Promise.all([
        deleteDoc(doc(db, 'privateIntegrations', id)),
        deleteDoc(doc(db, 'publicIntegrations', id)),
      ])
    );
    await tryExpressJson(`/api/admin/integrations/${id}/disconnect`, {
      method: 'POST',
      headers,
    });
    return await fetchIntegrationsHubClient({ lang: params.lang, recordAudit: params.recordAudit });
  } catch (err) {
    const classified = classifyIntegrationError(err, params.lang, {
      bn: `${label} ডিসকানেক্ট করা যায়নি।`,
      en: `Could not disconnect ${label}.`,
    });
    if (classified.isPermissionDenied) {
      recordSafeDeniedAudit(params.recordAudit, id, label, 'disconnect', classified.message);
    }
    throw new Error(classified.message);
  }
}
