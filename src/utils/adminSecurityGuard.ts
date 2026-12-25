import { PRIMARY_SUPER_ADMIN_EMAIL } from './cloudSyncHelpers';

export const ADMIN_INVALID_CREDENTIALS_BN = 'ইমেইল বা পাসওয়ার্ড ভুল';
export const ADMIN_INVALID_CREDENTIALS_EN = 'Incorrect email or password.';

export const ADMIN_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const ADMIN_REAUTH_WINDOW_MS = 5 * 60 * 1000; // 5 minutes in-memory only

export const ADMIN_LOGIN_LOCKOUT_STORAGE_KEY = 'shromik_sathi_admin_login_guard_v1';
export const ADMIN_PWD_RESET_ALERT_STORAGE_KEY = 'shromik_sathi_admin_pwd_reset_alert_v1';
export const ADMIN_PENDING_AUDIT_STORAGE_KEY = 'shromik_sathi_pending_admin_audit_v1';
export const ADMIN_SESSION_EXPIRED_FLAG_KEY = 'shromik_sathi_admin_session_expired_v1';

const MAX_PENDING_AUDIT_EVENTS = 50;

export interface AdminLoginGuardState {
  failedCount: number;
  lockedUntilMs: number;
  lastFailedAtMs: number;
}

export interface AdminLockoutStatus {
  locked: boolean;
  remainingSeconds: number;
  failedCount: number;
  lockedUntilMs: number;
  messageBn: string;
  messageEn: string;
}

export interface PasswordResetSecurityAlert {
  id: string;
  maskedEmail: string;
  emailNormalized: string;
  resetAtIso: string;
  requiresGoogleReauth: boolean;
  source: 'user_app_reset_link' | 'user_app_reset_request';
}

export type PendingSecurityAuditAction =
  | 'admin_login_failed'
  | 'admin_login_denied'
  | 'admin_session_timeout'
  | 'password_reset_blocked'
  | 'password_reset_alert';

export interface PendingAdminSecurityAuditEvent {
  id: string;
  timestamp: string;
  actionType: PendingSecurityAuditAction;
  targetId: string;
  targetLabel: string;
  outcome: 'success' | 'denied' | 'failed';
  reason: string;
  metadata: Record<string, string | number | boolean>;
}

/**
 * Masks an email address so audit records, alerts, and reset pages never expose full addresses unnecessarily.
 */
export function maskEmailForSecurityLog(email: string | null | undefined): string {
  const clean = String(email || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return 'unknown';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (!domain) return 'unknown';
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

/**
 * Computes progressive lockout duration in seconds after consecutive failed admin logins.
 * - 1–2 failures: 0s (generic error only)
 * - 3 failures: 15s
 * - 4 failures: 60s
 * - 5 failures: 180s (3 min)
 * - 6–7 failures: 300s (5 min)
 * - 8+ failures: 900s (15 min)
 */
export function computeProgressiveLockoutSeconds(failedCount: number): number {
  const count = Math.max(0, Math.floor(failedCount));
  if (count < 3) return 0;
  if (count === 3) return 15;
  if (count === 4) return 60;
  if (count === 5) return 180;
  if (count < 8) return 300;
  return 900;
}

export function formatAdminLockoutMessageBn(remainingSeconds: number): string {
  const secs = Math.max(1, Math.ceil(remainingSeconds));
  if (secs >= 60) {
    const mins = Math.ceil(secs / 60);
    return `অতিরিক্ত ভুল চেষ্টার কারণে অ্যাডমিন লগইন সাময়িকভাবে বন্ধ আছে। প্রায় ${mins} মিনিট পর আবার চেষ্টা করুন।`;
  }
  return `অতিরিক্ত ভুল চেষ্টার কারণে অ্যাডমিন লগইন সাময়িকভাবে বন্ধ আছে। ${secs} সেকেন্ড পর আবার চেষ্টা করুন।`;
}

export function formatAdminLockoutMessageEn(remainingSeconds: number): string {
  const secs = Math.max(1, Math.ceil(remainingSeconds));
  if (secs >= 60) {
    const mins = Math.ceil(secs / 60);
    return `Admin sign-in is temporarily locked due to too many failed attempts. Try again in about ${mins} min.`;
  }
  return `Admin sign-in is temporarily locked due to too many failed attempts. Try again in ${secs}s.`;
}

function readLocalStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalStorageJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore restricted storage environments
  }
}

function removeLocalStorageKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage environments
  }
}

export function readAdminLoginGuardState(): AdminLoginGuardState {
  const parsed = readLocalStorageJson<Partial<AdminLoginGuardState>>(
    ADMIN_LOGIN_LOCKOUT_STORAGE_KEY,
    {}
  );
  return {
    failedCount: typeof parsed.failedCount === 'number' && parsed.failedCount >= 0 ? parsed.failedCount : 0,
    lockedUntilMs: typeof parsed.lockedUntilMs === 'number' && parsed.lockedUntilMs >= 0 ? parsed.lockedUntilMs : 0,
    lastFailedAtMs: typeof parsed.lastFailedAtMs === 'number' && parsed.lastFailedAtMs >= 0 ? parsed.lastFailedAtMs : 0,
  };
}

export function evaluateAdminLockoutState(
  state: AdminLoginGuardState,
  nowMs: number = Date.now()
): AdminLockoutStatus {
  const remainingMs = state.lockedUntilMs - nowMs;
  if (remainingMs > 0) {
    const remainingSeconds = Math.ceil(remainingMs / 1000);
    return {
      locked: true,
      remainingSeconds,
      failedCount: state.failedCount,
      lockedUntilMs: state.lockedUntilMs,
      messageBn: formatAdminLockoutMessageBn(remainingSeconds),
      messageEn: formatAdminLockoutMessageEn(remainingSeconds),
    };
  }
  return {
    locked: false,
    remainingSeconds: 0,
    failedCount: state.failedCount,
    lockedUntilMs: 0,
    messageBn: '',
    messageEn: '',
  };
}

export function checkAdminLoginLockout(nowMs: number = Date.now()): AdminLockoutStatus {
  return evaluateAdminLockoutState(readAdminLoginGuardState(), nowMs);
}

export function recordAdminLoginFailure(nowMs: number = Date.now()): AdminLockoutStatus {
  const prev = readAdminLoginGuardState();
  // Decay failure count after 30 minutes of quiet
  const baseCount =
    prev.lastFailedAtMs > 0 && nowMs - prev.lastFailedAtMs > ADMIN_IDLE_TIMEOUT_MS
      ? 0
      : prev.failedCount;
  const nextCount = baseCount + 1;
  const lockSeconds = computeProgressiveLockoutSeconds(nextCount);
  const nextState: AdminLoginGuardState = {
    failedCount: nextCount,
    lockedUntilMs: lockSeconds > 0 ? nowMs + lockSeconds * 1000 : 0,
    lastFailedAtMs: nowMs,
  };
  writeLocalStorageJson(ADMIN_LOGIN_LOCKOUT_STORAGE_KEY, nextState);
  return evaluateAdminLockoutState(nextState, nowMs);
}

export function clearAdminLoginLockout(): void {
  removeLocalStorageKey(ADMIN_LOGIN_LOCKOUT_STORAGE_KEY);
}

/**
 * Pure check for 30-minute admin session idle expiration.
 */
export function isAdminSessionIdleExpired(
  lastActivityMs: number,
  nowMs: number = Date.now(),
  timeoutMs: number = ADMIN_IDLE_TIMEOUT_MS
): boolean {
  if (!Number.isFinite(lastActivityMs) || lastActivityMs <= 0) return false;
  return nowMs - lastActivityMs >= timeoutMs;
}

/**
 * Pure check for whether recent in-memory re-authentication is still valid.
 */
export function isRecentReauthValid(
  lastReauthMs: number | null,
  nowMs: number = Date.now(),
  windowMs: number = ADMIN_REAUTH_WINDOW_MS
): boolean {
  if (!lastReauthMs || !Number.isFinite(lastReauthMs)) return false;
  return nowMs - lastReauthMs < windowMs;
}

/**
 * Checks whether an email matches the configured primary Super Admin email.
 * Used silently on client-side alert logging without changing public UI responses.
 */
export function isPrimaryAdminEmail(email: string | null | undefined): boolean {
  const clean = String(email || '').trim().toLowerCase();
  return Boolean(clean) && clean === PRIMARY_SUPER_ADMIN_EMAIL.toLowerCase();
}

/**
 * Stores a sanitized admin security audit event (never passwords, tokens, or oobCodes)
 * so the Admin Console can flush it into the immutable auditLogs store on next admin session.
 */
export function queuePendingAdminSecurityAudit(params: {
  actionType: PendingSecurityAuditAction;
  targetId: string;
  targetLabel: string;
  outcome: 'success' | 'denied' | 'failed';
  reason: string;
  metadata?: Record<string, string | number | boolean>;
}): PendingAdminSecurityAuditEvent {
  const now = new Date();
  const timestamp = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 8)}`;
  const safeMeta: Record<string, string | number | boolean> = {};
  const blocked = /pass|secret|token|oob|code|cred|pin/i;
  for (const [k, v] of Object.entries(params.metadata || {})) {
    if (blocked.test(k)) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      safeMeta[k] = typeof v === 'string' ? v.slice(0, 120) : v;
    }
  }
  const event: PendingAdminSecurityAuditEvent = {
    id: `aud_sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    actionType: params.actionType,
    targetId: String(params.targetId || 'admin_portal').slice(0, 120),
    targetLabel: String(params.targetLabel || 'Admin Security').slice(0, 120),
    outcome: params.outcome,
    reason: String(params.reason || '').slice(0, 380),
    metadata: safeMeta,
  };
  const existing = readLocalStorageJson<PendingAdminSecurityAuditEvent[]>(
    ADMIN_PENDING_AUDIT_STORAGE_KEY,
    []
  );
  const next = [event, ...(Array.isArray(existing) ? existing : [])].slice(
    0,
    MAX_PENDING_AUDIT_EVENTS
  );
  writeLocalStorageJson(ADMIN_PENDING_AUDIT_STORAGE_KEY, next);
  return event;
}

export function drainPendingAdminSecurityAudits(): PendingAdminSecurityAuditEvent[] {
  const items = readLocalStorageJson<PendingAdminSecurityAuditEvent[]>(
    ADMIN_PENDING_AUDIT_STORAGE_KEY,
    []
  );
  removeLocalStorageKey(ADMIN_PENDING_AUDIT_STORAGE_KEY);
  return Array.isArray(items) ? items : [];
}

/**
 * Records a password reset alert silently (no secrets stored, no public UI enumeration).
 * When an admin resets via the user-app link, password-only admin login is blocked until
 * verified with Google Sign-In or acknowledged by the owner.
 */
export function recordAdminPasswordResetAlert(params: {
  email: string;
  source: 'user_app_reset_link' | 'user_app_reset_request';
  requiresGoogleReauth: boolean;
}): PasswordResetSecurityAlert | null {
  const emailNormalized = String(params.email || '').trim().toLowerCase();
  if (!emailNormalized || !isPrimaryAdminEmail(emailNormalized)) {
    return null;
  }
  const maskedEmail = maskEmailForSecurityLog(emailNormalized);
  const alert: PasswordResetSecurityAlert = {
    id: `reset_alert_${Date.now()}`,
    maskedEmail,
    emailNormalized,
    resetAtIso: new Date().toISOString(),
    requiresGoogleReauth: params.requiresGoogleReauth,
    source: params.source,
  };
  writeLocalStorageJson(ADMIN_PWD_RESET_ALERT_STORAGE_KEY, alert);
  queuePendingAdminSecurityAudit({
    actionType: 'password_reset_alert',
    targetId: maskedEmail,
    targetLabel: `Password reset (${maskedEmail})`,
    outcome: 'success',
    reason:
      params.source === 'user_app_reset_link'
        ? 'Admin email password reset completed via user-app link. Google re-verification required before next password admin login.'
        : 'Password reset link requested for admin email from user app.',
    metadata: { source: params.source, requiresGoogleReauth: params.requiresGoogleReauth },
  });
  return alert;
}

export function readAdminPasswordResetAlert(): PasswordResetSecurityAlert | null {
  const parsed = readLocalStorageJson<PasswordResetSecurityAlert | null>(
    ADMIN_PWD_RESET_ALERT_STORAGE_KEY,
    null
  );
  if (!parsed || !parsed.emailNormalized || !parsed.resetAtIso) return null;
  return parsed;
}

export function shouldBlockPasswordAdminLoginAfterReset(
  email: string | null | undefined,
  alert: PasswordResetSecurityAlert | null = readAdminPasswordResetAlert()
): boolean {
  if (!alert || !alert.requiresGoogleReauth) return false;
  const clean = String(email || '').trim().toLowerCase();
  return Boolean(clean) && clean === alert.emailNormalized;
}

export function clearAdminPasswordResetAlert(): void {
  removeLocalStorageKey(ADMIN_PWD_RESET_ALERT_STORAGE_KEY);
}

export function markAdminSessionExpiredNotice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ADMIN_SESSION_EXPIRED_FLAG_KEY, '1');
  } catch {
    // ignore
  }
}

export function consumeAdminSessionExpiredNotice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const val = window.sessionStorage.getItem(ADMIN_SESSION_EXPIRED_FLAG_KEY);
    if (val === '1') {
      window.sessionStorage.removeItem(ADMIN_SESSION_EXPIRED_FLAG_KEY);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Maps any credential-level auth error on /admin-login to a single generic message
 * so attackers can never enumerate whether an admin email exists.
 */
export function mapAdminLoginErrorGeneric(
  err: unknown,
  lang: 'bn' | 'en'
): string {
  const code = String((err as { code?: unknown })?.code || '').trim().toLowerCase();
  if (code === 'auth/too-many-requests') {
    return lang === 'bn'
      ? 'অতিরিক্ত ভুল চেষ্টার কারণে লগইন সাময়িকভাবে বন্ধ আছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
      : 'Too many failed attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return lang === 'bn'
      ? 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। নেটওয়ার্ক চালু করে আবার চেষ্টা করুন।'
      : 'Network error. Please check your connection and try again.';
  }
  if (code === 'auth/popup-blocked') {
    return lang === 'bn'
      ? 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
      : 'Browser blocked the sign-in popup. Please allow popups and try again.';
  }
  return lang === 'bn' ? ADMIN_INVALID_CREDENTIALS_BN : ADMIN_INVALID_CREDENTIALS_EN;
}
