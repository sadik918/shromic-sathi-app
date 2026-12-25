import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Moon,
  Sun,
} from 'lucide-react';
import {
  maskEmailForSecurityLog,
  recordAdminPasswordResetAlert,
} from '../utils/adminSecurityGuard';
import { evaluatePasswordStrength } from '../utils/authSecurityLogic';

export interface ResetPasswordViewProps {
  onGoToLogin: () => void;
  onGoToForgotPassword: () => void;
}

type PageStatus = 'checking' | 'form' | 'invalid' | 'success';
type ResetLang = 'bn' | 'en';

interface ParsedResetParams {
  hasValidParams: boolean;
  oobCode: string;
}

function readResetLinkParams(): ParsedResetParams {
  if (typeof window === 'undefined') {
    return { hasValidParams: false, oobCode: '' };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const oobCode = (params.get('oobCode') || '').trim();
    return {
      hasValidParams: mode === 'resetPassword' && oobCode.length > 0,
      oobCode,
    };
  } catch {
    return { hasValidParams: false, oobCode: '' };
  }
}

function readStoredLang(): ResetLang {
  if (typeof window === 'undefined') return 'bn';
  try {
    const stored = window.localStorage.getItem('shromik_sathi_lang');
    return stored === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
}

function readStoredDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('shromik_sathi_dark') === '1';
  } catch {
    return false;
  }
}

const VERIFY_TIMEOUT_MS = 15000;

export const ResetPasswordView: React.FC<ResetPasswordViewProps> = ({
  onGoToLogin,
  onGoToForgotPassword,
}) => {
  const initialParamsRef = useRef<ParsedResetParams | null>(null);
  if (initialParamsRef.current === null) {
    initialParamsRef.current = readResetLinkParams();
  }
  const initialParams = initialParamsRef.current;

  const [lang, setLangState] = useState<ResetLang>(() => readStoredLang());
  const [darkMode, setDarkModeState] = useState<boolean>(() => readStoredDarkMode());
  const isBn = lang === 'bn';

  // Render invalid-link state immediately on first frame when query params are missing/invalid
  // without ever touching Firebase Auth.
  const [status, setStatus] = useState<PageStatus>(() =>
    initialParams.hasValidParams ? 'checking' : 'invalid'
  );
  const [accountEmail, setAccountEmail] = useState('');
  const [verifiedOobCode, setVerifiedOobCode] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync dark mode class and localStorage cleanly with the rest of the app
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkMode);
    }
    try {
      window.localStorage.setItem('shromik_sathi_dark', darkMode ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted preview sandboxes
    }
  }, [darkMode]);

  const handleToggleLang = () => {
    setLangState((prev) => {
      const next: ResetLang = prev === 'bn' ? 'en' : 'bn';
      try {
        window.localStorage.setItem('shromik_sathi_lang', next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleToggleDarkMode = () => {
    setDarkModeState((prev) => !prev);
  };

  // Only call Firebase verifyPasswordResetCode once when valid reset params are present
  useEffect(() => {
    if (!initialParams.hasValidParams || !initialParams.oobCode) {
      return;
    }

    let active = true;
    const oobCode = initialParams.oobCode;
    let timeoutId: number | null = null;

    const verifyLink = async () => {
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(() => {
            reject(new Error('VERIFY_TIMEOUT'));
          }, VERIFY_TIMEOUT_MS);
        });

        const verifyPromise = Promise.all([
          import('firebase/auth'),
          import('../firebase'),
        ]).then(([{ verifyPasswordResetCode }, { auth }]) =>
          verifyPasswordResetCode(auth, oobCode)
        );

        const email = await Promise.race([verifyPromise, timeoutPromise]);
        if (!active) return;
        setAccountEmail(email || '');
        setVerifiedOobCode(oobCode);
        setStatus('form');
      } catch {
        if (!active) return;
        setStatus('invalid');
      } finally {
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
        }
      }
    };

    void verifyLink();
    return () => {
      active = false;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [initialParams.hasValidParams, initialParams.oobCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    let hasError = false;
    setPasswordError('');
    setConfirmError('');

    if (newPassword.length < 6) {
      setPasswordError(
        isBn
          ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন'
          : 'Password must be at least 6 characters'
      );
      hasError = true;
    }

    if (newPassword !== confirmPassword) {
      setConfirmError(
        isBn ? 'দুটি পাসওয়ার্ড মিলছে না' : 'Passwords do not match'
      );
      hasError = true;
    }

    if (hasError || !verifiedOobCode) return;

    setIsSubmitting(true);
    try {
      const [{ confirmPasswordReset, signOut }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('../firebase'),
      ]);
      await confirmPasswordReset(auth, verifiedOobCode, newPassword);
      // Silently flag reset alert if admin email was reset via user-app link (no UI enumeration)
      if (accountEmail) {
        recordAdminPasswordResetAlert({
          email: accountEmail,
          source: 'user_app_reset_link',
          requiresGoogleReauth: true,
        });
      }
      // Revoke active local session immediately so old session cannot stay signed in
      try {
        await signOut(auth);
      } catch {
        // Proceed cleanly even if no active local session existed
      }
      setNewPassword('');
      setConfirmPassword('');
      setVerifiedOobCode('');
      setStatus('success');
    } catch {
      setStatus('invalid');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetPasswordStrength = evaluatePasswordStrength(newPassword);
  const maskedAccountEmail = accountEmail ? maskEmailForSecurityLog(accountEmail) : '';

  return (
    <div
      data-testid="reset-password-page"
      className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Minimal top-right language & theme controls */}
      <div className="w-full max-w-md mx-auto px-4 pt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          data-testid="reset-lang-toggle-btn"
          onClick={handleToggleLang}
          aria-label="Switch Language"
          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          <span>{isBn ? 'English' : 'বাংলা'}</span>
        </button>
        <button
          type="button"
          data-testid="reset-theme-toggle-btn"
          onClick={handleToggleDarkMode}
          aria-label="Toggle Dark Mode"
          className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
        >
          {darkMode ? (
            <Sun className="w-4 h-4 text-amber-500" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Centered white rounded-2xl card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6">
        <div
          data-testid="reset-password-card"
          className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-6 sm:p-7 shadow-sm space-y-5"
        >
          {/* App logo + name at top of card */}
          <div className="flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-950/80 p-0.5 border border-emerald-200/80 dark:border-emerald-800/80 shadow-2xs flex items-center justify-center mb-1.5 overflow-hidden">
              <img
                src="/logo-128.png"
                alt="শ্রমিক সাথী লোগো"
                data-testid="reset-card-logo"
                width={52}
                height={52}
                decoding="async"
                className="w-full h-full object-cover scale-105 rounded-full"
              />
            </div>
            <span
              data-testid="reset-card-wordmark"
              aria-label="শ্রমিক সাথী"
              className="inline-flex flex-col justify-center select-none bg-transparent shrink-0"
            >
              <span className="inline-flex items-baseline gap-1 sm:gap-1.5 font-extrabold tracking-tight leading-[1.35] text-2xl sm:text-3xl drop-shadow-[0_1px_1px_rgba(0,0,0,0.06)] dark:drop-shadow-[0_2px_12px_rgba(52,211,153,0.45)]">
                <span className="inline-block pt-1 pb-0.5 bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 dark:from-emerald-300 dark:via-teal-200 dark:to-emerald-300 bg-clip-text text-transparent">
                  শ্রমিক
                </span>
                <span className="inline-block pt-1 pb-0.5 bg-gradient-to-r from-teal-600 via-emerald-600 to-amber-600 dark:from-amber-300 dark:via-yellow-200 dark:to-emerald-300 bg-clip-text text-transparent">
                  সাথী
                </span>
              </span>
            </span>
          </div>

          {/* 1. CHECKING STATE */}
          {status === 'checking' && (
            <div
              role="status"
              aria-live="polite"
              data-testid="reset-checking-state"
              className="py-8 flex flex-col items-center justify-center gap-3 text-center"
            >
              <Loader2 className="w-6 h-6 text-[#047857] dark:text-emerald-400 animate-spin" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {isBn ? 'লিংক যাচাই করা হচ্ছে...' : 'Verifying link...'}
              </p>
            </div>
          )}

          {/* 2. INVALID / EXPIRED LINK STATE */}
          {status === 'invalid' && (
            <div
              role="alert"
              data-testid="reset-invalid-state"
              className="py-2 flex flex-col items-center text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold leading-relaxed text-slate-800 dark:text-slate-200">
                {isBn
                  ? 'এই লিংকটির মেয়াদ শেষ হয়ে গেছে বা লিংকটি আগেই ব্যবহার করা হয়েছে।'
                  : 'This link has expired or has already been used.'}
              </p>
              <button
                type="button"
                data-testid="reset-send-new-link-btn"
                onClick={onGoToForgotPassword}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center shadow-xs transition-colors cursor-pointer"
              >
                {isBn ? 'নতুন লিংক পাঠান' : 'Send New Link'}
              </button>
            </div>
          )}

          {/* 3. VALID LINK — RESET PASSWORD FORM */}
          {status === 'form' && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  {isBn ? 'নতুন পাসওয়ার্ড সেট করুন' : 'Set New Password'}
                </h1>
                {maskedAccountEmail && (
                  <p
                    data-testid="reset-account-email"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 break-all"
                  >
                    {isBn
                      ? `অ্যাকাউন্ট: ${maskedAccountEmail}`
                      : `Account: ${maskedAccountEmail}`}
                  </p>
                )}
                <p
                  data-testid="reset-link-single-use-note"
                  className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                >
                  {isBn
                    ? 'নিরাপত্তার জন্য এই লিংকটি একবারই ব্যবহারযোগ্য এবং পাসওয়ার্ড বদলালে বর্তমান সেশন লগআউট হয়ে যাবে।'
                    : 'For security, this link is single-use and changing your password signs out your active session.'}
                </p>
              </div>

              <form
                noValidate
                data-testid="reset-password-form"
                onSubmit={handleSubmit}
                className="space-y-3.5"
              >
                {/* Field 1: New Password */}
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {isBn ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reset-new-password"
                      data-testid="reset-new-password-input"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      disabled={isSubmitting}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordError) setPasswordError('');
                      }}
                      aria-invalid={Boolean(passwordError)}
                      className={`w-full min-h-[44px] pl-9 pr-10 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                        passwordError
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-emerald-600'
                      }`}
                    />
                    <button
                      type="button"
                      data-testid="reset-toggle-new-password-btn"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={
                        showNewPassword
                          ? isBn
                            ? 'পাসওয়ার্ড লুকান'
                            : 'Hide password'
                          : isBn
                          ? 'পাসওয়ার্ড দেখুন'
                          : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {resetPasswordStrength.level !== 'empty' && (
                    <div
                      data-testid="reset-password-strength"
                      className="mt-1.5 space-y-1"
                    >
                      <div className="grid grid-cols-3 gap-1.5">
                        {[1, 2, 3].map((step) => (
                          <span
                            key={step}
                            className={`h-1.5 rounded-full transition-colors ${
                              resetPasswordStrength.score >= step
                                ? resetPasswordStrength.level === 'strong'
                                  ? 'bg-emerald-600'
                                  : resetPasswordStrength.level === 'medium'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                                : 'bg-slate-200 dark:bg-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        {isBn
                          ? `পাসওয়ার্ড শক্তি: ${resetPasswordStrength.labelBn}`
                          : `Password strength: ${resetPasswordStrength.labelEn}`}
                      </p>
                    </div>
                  )}
                  {passwordError ? (
                    <p
                      role="alert"
                      data-testid="reset-new-password-error"
                      className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                    >
                      {passwordError}
                    </p>
                  ) : (
                    <p
                      data-testid="reset-new-password-helper"
                      className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      {isBn
                        ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন'
                        : 'Enter at least 6 characters'}
                    </p>
                  )}
                </div>

                {/* Field 2: Confirm New Password */}
                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {isBn ? 'আবার নতুন পাসওয়ার্ড' : 'Confirm New Password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reset-confirm-password"
                      data-testid="reset-confirm-password-input"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      disabled={isSubmitting}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (confirmError) setConfirmError('');
                      }}
                      aria-invalid={Boolean(confirmError)}
                      className={`w-full min-h-[44px] pl-9 pr-10 py-2 rounded-xl border bg-slate-50 dark:bg-slate-800/80 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                        confirmError
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-slate-300 dark:border-slate-700 focus:ring-emerald-600'
                      }`}
                    />
                    <button
                      type="button"
                      data-testid="reset-toggle-confirm-password-btn"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword
                          ? isBn
                            ? 'পাসওয়ার্ড লুকান'
                            : 'Hide password'
                          : isBn
                          ? 'পাসওয়ার্ড দেখুন'
                          : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {confirmError && (
                    <p
                      role="alert"
                      data-testid="reset-confirm-password-error"
                      className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                    >
                      {confirmError}
                    </p>
                  )}
                </div>

                {/* Single Primary Green Submit Button */}
                <button
                  type="submit"
                  data-testid="reset-submit-btn"
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  {isSubmitting && (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  )}
                  <span>{isBn ? 'পাসওয়ার্ড বদলান' : 'Change Password'}</span>
                </button>
              </form>
            </div>
          )}

          {/* 4. SUCCESS STATE */}
          {status === 'success' && (
            <div
              role="status"
              aria-live="polite"
              data-testid="reset-success-state"
              className="py-2 flex flex-col items-center text-center space-y-4"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 flex items-center justify-center text-[#047857] dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-base font-extrabold text-slate-900 dark:text-white">
                {isBn
                  ? 'আপনার পাসওয়ার্ড বদল হয়েছে'
                  : 'Your password has been changed'}
              </p>
              <button
                type="button"
                data-testid="reset-go-login-btn"
                onClick={onGoToLogin}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#047857] hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm flex items-center justify-center shadow-xs transition-colors cursor-pointer"
              >
                {isBn ? 'লগইন করুন' : 'Login'}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
