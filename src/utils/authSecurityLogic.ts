import type { Language } from '../types';
import { resolveVerifiedAdminSession } from './cloudSyncHelpers';

export const MIN_ACCOUNT_PASSWORD_LENGTH = 6;

export const IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN =
  '2FA চালু করতে Firebase-এ Identity Platform সক্রিয় করতে হবে';
export const IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN =
  'To enable 2FA, Identity Platform must be activated in Firebase';

export type SupportedLoginProviderId = 'google.com' | 'password';

export interface AuthProviderSummary {
  providerId: string;
  email?: string | null;
}

export interface EnrolledMfaFactorSummary {
  uid: string;
  factorId: string;
  displayName?: string | null;
  enrollmentTime?: string;
}

export interface AuthUserSecuritySnapshot {
  uid?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  providerData?: ReadonlyArray<AuthProviderSummary> | null;
  enrolledFactors?: ReadonlyArray<EnrolledMfaFactorSummary> | null;
}

export interface LoginMethodsState {
  email: string;
  emailVerified: boolean;
  providerIds: string[];
  hasGoogle: boolean;
  hasPassword: boolean;
  canLinkGoogle: boolean;
  canUnlinkGoogle: boolean;
  canSetPassword: boolean;
  canChangePassword: boolean;
  googleStatusLabelBn: string;
  googleStatusLabelEn: string;
  googleEmail: string;
  passwordStatusLabelBn: string;
  passwordStatusLabelEn: string;
  enrolledTotpFactors: EnrolledMfaFactorSummary[];
  isTotpEnrolled: boolean;
}

/**
 * Extracts normalized unique provider IDs from a Firebase user's `providerData`
 * (or fallback array). Never fabricates providers when none exist.
 */
export function extractProviderIds(
  providerData?: ReadonlyArray<{ providerId?: string | null }> | null
): string[] {
  if (!Array.isArray(providerData)) return [];
  const seen = new Set<string>();
  for (const entry of providerData) {
    const id = typeof entry?.providerId === 'string' ? entry.providerId.trim() : '';
    if (id) {
      seen.add(id);
    }
  }
  return Array.from(seen);
}

/**
 * Ensures at least one login method ALWAYS remains on the account.
 * Unlinking Google is permitted strictly when `'password'` is already linked
 * (and more than one provider remains).
 */
export function canUnlinkProvider(
  targetProviderId: SupportedLoginProviderId,
  providerIds: ReadonlyArray<string>
): boolean {
  const normalized = new Set(
    providerIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)
  );
  if (!normalized.has(targetProviderId)) {
    return false;
  }
  if (normalized.size <= 1) {
    return false;
  }
  if (targetProviderId === 'google.com') {
    return normalized.has('password');
  }
  return normalized.has('google.com');
}

/**
 * Derives truthful Login Methods & 2FA state from the real Firebase auth user snapshot.
 */
export function resolveLoginMethodsState(
  snapshot: AuthUserSecuritySnapshot | null | undefined
): LoginMethodsState {
  const email = (snapshot?.email || '').trim();
  const providerIds = extractProviderIds(snapshot?.providerData);
  const hasGoogle = providerIds.includes('google.com');
  const hasPassword = providerIds.includes('password');
  const googleProviderEntry = Array.isArray(snapshot?.providerData)
    ? snapshot.providerData.find((p) => (p?.providerId || '').trim() === 'google.com')
    : undefined;
  const googleEmail = hasGoogle
    ? String(googleProviderEntry?.email || email || '').trim()
    : '';
  const enrolledTotpFactors = Array.isArray(snapshot?.enrolledFactors)
    ? snapshot.enrolledFactors.filter((f) => f && typeof f.uid === 'string' && f.uid.length > 0)
    : [];

  return {
    email,
    emailVerified: Boolean(snapshot?.emailVerified),
    providerIds,
    hasGoogle,
    hasPassword,
    canLinkGoogle: !hasGoogle,
    canUnlinkGoogle: canUnlinkProvider('google.com', providerIds),
    canSetPassword: Boolean(email) && !hasPassword,
    canChangePassword: hasPassword,
    googleStatusLabelBn: hasGoogle ? 'সংযুক্ত' : 'সংযুক্ত নয়',
    googleStatusLabelEn: hasGoogle ? 'Connected' : 'Not connected',
    googleEmail,
    passwordStatusLabelBn: hasPassword ? 'সেট করা আছে' : 'সেট করা নেই',
    passwordStatusLabelEn: hasPassword ? 'Set' : 'Not set',
    enrolledTotpFactors,
    isTotpEnrolled: enrolledTotpFactors.length > 0,
  };
}

export interface PasswordStrengthResult {
  level: 'empty' | 'weak' | 'medium' | 'strong';
  score: 0 | 1 | 2 | 3;
  labelBn: string;
  labelEn: string;
}

/**
 * Evaluates password strength purely on the client without storing or logging the value.
 */
export function evaluatePasswordStrength(raw: string): PasswordStrengthResult {
  const pwd = String(raw || '');
  if (!pwd) {
    return { level: 'empty', score: 0, labelBn: '', labelEn: '' };
  }
  if (pwd.length < MIN_ACCOUNT_PASSWORD_LENGTH) {
    return { level: 'weak', score: 1, labelBn: 'দুর্বল', labelEn: 'Weak' };
  }
  let points = 0;
  if (pwd.length >= 8) points += 1;
  if (pwd.length >= 12) points += 1;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) points += 1;
  if (/\d/.test(pwd)) points += 1;
  if (/[^A-Za-z0-9]/.test(pwd)) points += 1;

  if (points >= 4) {
    return { level: 'strong', score: 3, labelBn: 'শক্তিশালী', labelEn: 'Strong' };
  }
  if (points >= 2) {
    return { level: 'medium', score: 2, labelBn: 'মাঝারি', labelEn: 'Medium' };
  }
  return { level: 'weak', score: 1, labelBn: 'দুর্বল', labelEn: 'Weak' };
}

export interface PasswordValidationResult {
  valid: boolean;
  errorBn?: string;
  errorEn?: string;
}

/**
 * Validates setting a password for a Google-first user (min 6 characters + confirmation match).
 */
export function validateSetPasswordInput(params: {
  newPassword: string;
  confirmPassword: string;
}): PasswordValidationResult {
  const newPass = params.newPassword;
  const confirmPass = params.confirmPassword;

  if (!newPass) {
    return {
      valid: false,
      errorBn: 'অনুগ্রহ করে নতুন পাসওয়ার্ড লিখুন।',
      errorEn: 'Please enter a new password.',
    };
  }
  if (newPass.length < MIN_ACCOUNT_PASSWORD_LENGTH) {
    return {
      valid: false,
      errorBn: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      errorEn: 'Password must be at least 6 characters long.',
    };
  }
  if (!confirmPass) {
    return {
      valid: false,
      errorBn: 'অনুগ্রহ করে পাসওয়ার্ড নিশ্চিত করুন।',
      errorEn: 'Please confirm your password.',
    };
  }
  if (newPass !== confirmPass) {
    return {
      valid: false,
      errorBn: 'উভয় ঘরে পাসওয়ার্ড মিলছে না।',
      errorEn: 'Passwords do not match.',
    };
  }
  return { valid: true };
}

/**
 * Validates changing an existing password ("পাসওয়ার্ড বদলান"):
 * requires current password (when password provider exists), min 6 characters,
 * new password distinct from current password, and confirmation match.
 */
export function validateChangePasswordInput(params: {
  requiresCurrentPassword: boolean;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordValidationResult {
  const currentPass = params.currentPassword;
  const newPass = params.newPassword;
  const confirmPass = params.confirmPassword;

  if (params.requiresCurrentPassword && !currentPass) {
    return {
      valid: false,
      errorBn: 'অনুগ্রহ করে বর্তমান পাসওয়ার্ড লিখুন।',
      errorEn: 'Please enter your current password.',
    };
  }
  if (!newPass) {
    return {
      valid: false,
      errorBn: 'অনুগ্রহ করে নতুন পাসওয়ার্ড লিখুন।',
      errorEn: 'Please enter a new password.',
    };
  }
  if (newPass.length < MIN_ACCOUNT_PASSWORD_LENGTH) {
    return {
      valid: false,
      errorBn: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      errorEn: 'New password must be at least 6 characters long.',
    };
  }
  if (params.requiresCurrentPassword && currentPass === newPass) {
    return {
      valid: false,
      errorBn: 'নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ড থেকে ভিন্ন হতে হবে।',
      errorEn: 'New password must be different from your current password.',
    };
  }
  if (!confirmPass) {
    return {
      valid: false,
      errorBn: 'নতুন পাসওয়ার্ড নিশ্চিত করুন।',
      errorEn: 'Please confirm your new password.',
    };
  }
  if (newPass !== confirmPass) {
    return {
      valid: false,
      errorBn: 'নতুন পাসওয়ার্ড দুটি মিলছে না।',
      errorEn: 'New passwords do not match.',
    };
  }
  return { valid: true };
}

export type MfaAvailabilityStatus =
  | 'available'
  | 'identity_platform_required'
  | 'unverified_email'
  | 'requires_recent_login'
  | 'unknown_error';

export interface MfaAvailabilityClassification {
  status: MfaAvailabilityStatus;
  mfaAvailable: boolean;
  messageBn: string;
  messageEn: string;
}

/**
 * Classifies errors from Firebase Multi-Factor (`multiFactor(user).getSession()`,
 * `TotpMultiFactorGenerator.generateSecret`, `enroll`, `unenroll`).
 * Strictly flags `identity_platform_required` with the exact Bangla note when
 * Identity Platform / MFA TOTP is not enabled on the Firebase project.
 */
export function classifyMfaAvailabilityError(err: unknown): MfaAvailabilityClassification {
  const rawCode = String((err as { code?: unknown })?.code || '')
    .trim()
    .toLowerCase();
  const rawMessage = String((err as { message?: unknown })?.message || '')
    .trim()
    .toLowerCase();

  if (rawCode === 'auth/unverified-email' || rawMessage.includes('unverified_email')) {
    return {
      status: 'unverified_email',
      mfaAvailable: true,
      messageBn: '2FA চালু করার আগে আপনার ইমেইল যাচাই (Verify) করতে হবে।',
      messageEn: 'Please verify your email address before enabling 2FA.',
    };
  }

  if (rawCode === 'auth/requires-recent-login' || rawMessage.includes('requires_recent_login')) {
    return {
      status: 'requires_recent_login',
      mfaAvailable: true,
      messageBn: 'নিরাপত্তার জন্য পুনরায় লগইন যাচাই করতে হবে।',
      messageEn: 'Please re-authenticate before continuing.',
    };
  }

  const isIdentityPlatformDisabled =
    rawCode === 'auth/operation-not-allowed' ||
    rawCode === 'auth/admin-restricted-operation' ||
    rawCode === 'auth/unsupported-first-factor' ||
    rawCode === 'auth/missing-multi-factor-info' ||
    rawCode === 'auth/configuration-not-found' ||
    rawMessage.includes('operation_not_allowed') ||
    rawMessage.includes('totp mfa is not enabled') ||
    rawMessage.includes('mfa is not enabled') ||
    rawMessage.includes('multi-factor') ||
    rawMessage.includes('identity platform') ||
    rawMessage.includes('insufficient_permission');

  if (isIdentityPlatformDisabled) {
    return {
      status: 'identity_platform_required',
      mfaAvailable: false,
      messageBn: IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN,
      messageEn: IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN,
    };
  }

  return {
    status: 'unknown_error',
    mfaAvailable: false,
    messageBn: IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN,
    messageEn: IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN,
  };
}

export function classifyTotpVerificationError(err: unknown, lang: Language): string {
  const code = String((err as { code?: unknown })?.code || '')
    .trim()
    .toLowerCase();
  const msg = String((err as { message?: unknown })?.message || '')
    .trim()
    .toLowerCase();

  if (
    code === 'auth/invalid-verification-code' ||
    code === 'auth/totp-challenge-expired' ||
    msg.includes('invalid_code') ||
    msg.includes('invalid_verification_code')
  ) {
    return lang === 'bn'
      ? '৬ সংখ্যার কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।'
      : 'The 6-digit code is invalid or expired. Please try again.';
  }
  if (code === 'auth/code-expired' || code === 'auth/multi-factor-session-expired') {
    return lang === 'bn'
      ? 'সেশন মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার শুরু করুন।'
      : 'Verification session expired. Please start again.';
  }
  if (code === 'auth/maximum-second-factor-count-exceeded') {
    return lang === 'bn'
      ? 'সর্বোচ্চ সংখ্যক 2FA মেথড ইতিমধ্যে যুক্ত আছে।'
      : 'Maximum number of 2FA methods already enrolled.';
  }
  if (code === 'auth/requires-recent-login') {
    return lang === 'bn'
      ? 'নিরাপত্তার জন্য পুনরায় যাচাই করে আবার চেষ্টা করুন।'
      : 'Please re-authenticate and try again.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('operation_not_allowed')) {
    return lang === 'bn'
      ? IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN
      : IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN;
  }
  return lang === 'bn'
    ? '2FA যাচাই সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
    : '2FA verification could not be completed. Please try again.';
}

/**
 * Pure consistency verifier proving role/admin status depends strictly on the
 * account's identity/Firestore `/admins/{uid}` record and NEVER on login provider.
 */
export function resolveRoleIndependentlyOfLoginMethod(params: {
  uid: string;
  email: string;
  emailVerified: boolean;
  providerData: ReadonlyArray<AuthProviderSummary>;
  hasAdminsDoc: boolean;
  isReadOnlyDemo?: boolean;
}): 'admin' | 'user' {
  const isAdmin = resolveVerifiedAdminSession({
    user: {
      email: params.email,
      emailVerified: params.emailVerified,
    },
    hasAdminsDoc: params.hasAdminsDoc,
    isReadOnlyDemo: params.isReadOnlyDemo,
  });
  return isAdmin ? 'admin' : 'user';
}

export function sanitizeTotpCodeInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 6);
}

export function isValidTotpCode(raw: string): boolean {
  return /^\d{6}$/.test(raw.trim());
}

export const ADMIN_SESSION_SEPARATION_NOTE_BN =
  'এই পোর্টাল ট্যাব-ভিত্তিক সেশন স্টোরেজ ব্যবহার করে। তবে একই ব্রাউজার প্রোফাইলে Google কুকি ও ব্রাউজার ক্যাশ শেয়ার হতে পারে; সম্পূর্ণ আলাদা সেশনের জন্য ইনকগনিটো (Incognito) উইন্ডো বা ভিন্ন ব্রাউজার প্রোফাইল ব্যবহার করুন।';

export const ADMIN_SESSION_SEPARATION_NOTE_EN =
  'This portal uses tab-scoped session storage. Because Google cookies and browser cache may still be shared in one browser profile, use an Incognito window or a separate browser profile for strict isolation.';

export const ADMIN_ACCESS_DENIED_TITLE_BN = 'অনুমতি নেই';
export const ADMIN_ACCESS_DENIED_TITLE_EN = 'Access Denied';

export function isAdminPortalPathname(pathname?: string | null): boolean {
  const clean = String(pathname || '').trim().replace(/\/+$/, '').toLowerCase();
  return clean === '/admin-login' || clean === '/admin' || clean.startsWith('/admin/');
}

const VALID_ADMIN_SECTION_IDS = new Set([
  'overview',
  'users',
  'roles',
  'subscriptions',
  'support',
  'integrations',
  'settings',
  'monitoring',
  'audit',
]);

const VALID_ADMIN_INTEGRATION_IDS = new Set([
  'payverify',
  'xona',
  'xadik_ai',
  'sendx_bd',
]);

export function parseAdminRoute(pathname?: string | null): {
  section: string | null;
  integrationId: string | null;
} {
  const clean = String(pathname || '').trim().replace(/\/+$/, '').toLowerCase();
  if (!clean.startsWith('/admin/')) {
    return { section: null, integrationId: null };
  }
  const parts = clean.slice('/admin/'.length).split('/').filter(Boolean);
  const rawSection = parts[0] || '';
  const rawSub = parts[1] || '';
  const section = VALID_ADMIN_SECTION_IDS.has(rawSection) ? rawSection : null;
  const integrationId =
    section === 'integrations' && VALID_ADMIN_INTEGRATION_IDS.has(rawSub) ? rawSub : null;
  return { section, integrationId };
}

export function buildAdminRoutePath(
  section?: string | null,
  integrationId?: string | null
): string {
  const cleanSection = String(section || '').trim().toLowerCase();
  if (!cleanSection || cleanSection === 'overview' || !VALID_ADMIN_SECTION_IDS.has(cleanSection)) {
    return '/admin';
  }
  if (cleanSection === 'integrations' && integrationId) {
    const cleanId = String(integrationId).trim().toLowerCase();
    if (VALID_ADMIN_INTEGRATION_IDS.has(cleanId)) {
      return `/admin/integrations/${cleanId}`;
    }
  }
  return `/admin/${cleanSection}`;
}

export interface EmailTransferValidationResult {
  valid: boolean;
  normalizedEmail: string;
  errorBn?: string;
  errorEn?: string;
}

const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateTransferEmailInput(params: {
  currentEmail?: string | null;
  newEmail: string;
  requireGmail?: boolean;
}): EmailTransferValidationResult {
  const normalized = String(params.newEmail || '').trim().toLowerCase();
  const current = String(params.currentEmail || '').trim().toLowerCase();
  const requireGmail = params.requireGmail !== false;

  if (!normalized) {
    return {
      valid: false,
      normalizedEmail: '',
      errorBn: 'অনুগ্রহ করে নতুন Gmail ঠিকানা লিখুন।',
      errorEn: 'Please enter the new Gmail address.',
    };
  }
  if (!BASIC_EMAIL_REGEX.test(normalized)) {
    return {
      valid: false,
      normalizedEmail: normalized,
      errorBn: 'সঠিক ইমেইল ঠিকানা লিখুন।',
      errorEn: 'Please enter a valid email address.',
    };
  }
  if (requireGmail && !normalized.endsWith('@gmail.com') && !normalized.endsWith('@googlemail.com')) {
    return {
      valid: false,
      normalizedEmail: normalized,
      errorBn: 'অনুগ্রহ করে একটি বৈধ @gmail.com ঠিকানা লিখুন।',
      errorEn: 'Please enter a valid @gmail.com address.',
    };
  }
  if (current && normalized === current) {
    return {
      valid: false,
      normalizedEmail: normalized,
      errorBn: 'নতুন Gmail ঠিকানাটি বর্তমান ইমেইল থেকে ভিন্ন হতে হবে।',
      errorEn: 'The new Gmail address must be different from your current email.',
    };
  }
  return { valid: true, normalizedEmail: normalized };
}

export function classifyEmailTransferError(err: unknown, lang: Language): string {
  const rawCode = String((err as { code?: unknown })?.code || '')
    .trim()
    .toLowerCase();
  const rawMsg = String((err as { message?: unknown })?.message || '')
    .trim()
    .toLowerCase();

  if (
    rawCode === 'auth/email-already-in-use' ||
    rawMsg.includes('email_exists') ||
    rawMsg.includes('email-already-in-use')
  ) {
    return lang === 'bn'
      ? 'এই Gmail ঠিকানায় ইতিমধ্যে একটি অ্যাকাউন্ট রয়েছে। নিরাপত্তা ও ডেটা সুরক্ষার জন্য দুটি অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে একত্র বা মুছে ফেলা হবে না। অন্য একটি Gmail ব্যবহার করুন।'
      : 'An account already exists with this Gmail address. To protect your data, accounts are never merged or deleted automatically. Please choose a different Gmail.';
  }
  if (rawCode === 'auth/invalid-email' || rawCode === 'auth/invalid-new-email') {
    return lang === 'bn'
      ? 'নতুন Gmail ঠিকানাটি সঠিক নয়। অনুগ্রহ করে যাচাই করে আবার লিখুন।'
      : 'The new Gmail address is invalid. Please check and try again.';
  }
  if (rawCode === 'auth/wrong-password' || rawCode === 'auth/invalid-credential') {
    return lang === 'bn'
      ? 'বর্তমান পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে সঠিক পাসওয়ার্ড দিয়ে পুনরায় চেষ্টা করুন।'
      : 'Current password is incorrect. Please try again.';
  }
  if (rawCode === 'auth/requires-recent-login') {
    return lang === 'bn'
      ? 'নিরাপত্তার জন্য পুনরায় লগইন যাচাই করে আবার চেষ্টা করুন।'
      : 'Please re-authenticate before transferring your account email.';
  }
  if (rawCode === 'auth/operation-not-allowed') {
    return lang === 'bn'
      ? 'এই Firebase প্রোজেক্টে ইমেইল পরিবর্তন বর্তমানে অনুমোদিত নয়। Firebase Console → Authentication → Settings-এ গিয়ে যাচাই করুন।'
      : 'Email update is currently restricted in this Firebase project. Please check Firebase Console → Authentication → Settings.';
  }
  if (rawCode === 'auth/too-many-requests') {
    return lang === 'bn'
      ? 'অতিরিক্ত চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
      : 'Too many attempts. Please wait a moment and try again.';
  }
  if (rawCode === 'auth/popup-closed-by-user' || rawCode === 'auth/cancelled-popup-request') {
    return lang === 'bn'
      ? 'যাচাই বাতিল করা হয়েছে। আবার চেষ্টা করুন।'
      : 'Verification was cancelled. Please try again.';
  }
  if (rawCode === 'auth/network-request-failed') {
    return lang === 'bn'
      ? 'ইন্টারনেট সংযোগ নেই। অনলাইনে এসে আবার চেষ্টা করুন।'
      : 'No internet connection. Please reconnect and try again.';
  }
  return lang === 'bn'
    ? 'ইমেইল স্থানান্তর অনুরোধ পাঠানো যায়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।'
    : 'Could not send email transfer verification. Please try again later.';
}

