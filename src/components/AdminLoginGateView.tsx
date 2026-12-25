import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { isTestEnvironment } from '../firebase';
import {
  ADMIN_ACCESS_DENIED_TITLE_BN,
  ADMIN_ACCESS_DENIED_TITLE_EN,
  sanitizeTotpCodeInput,
} from '../utils/authSecurityLogic';
import {
  checkAdminLoginLockout,
  consumeAdminSessionExpiredNotice,
  type AdminLockoutStatus,
} from '../utils/adminSecurityGuard';
import { DeveloperCredit } from './DeveloperCredit';

const AdminDashboardView = lazy(() =>
  import('./AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);

interface AdminLoginGateViewProps {
  onReturnToUserApp: () => void;
}

export const AdminLoginGateView: React.FC<AdminLoginGateViewProps> = ({
  onReturnToUserApp,
}) => {
  const {
    user,
    authReady,
    isDemoMode,
    isAdminUser,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    adminLoginWithGoogle,
    adminLoginWithCredentials,
    pendingGoogleLink,
    completePendingGoogleLinkWithPassword,
    cancelPendingGoogleLink,
    pendingMfaChallenge,
    completeMfaSignIn,
    cancelMfaSignIn,
    logout,
  } = useData();

  const isBn = lang === 'bn';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [stayNotice, setStayNotice] = useState(false);
  const [lockout, setLockout] = useState<AdminLockoutStatus>(() => checkAdminLoginLockout());

  const isSignedInNonAdmin =
    authReady && (Boolean(user) || isDemoMode) && !isAdminUser;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
    if (consumeAdminSessionExpiredNotice()) {
      setErrorMsg(
        isBn
          ? 'সেশন শেষ হয়েছে, পুনরায় লগইন করুন।'
          : 'Session expired. Please sign in again.'
      );
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep progressive lockout countdown live every second
  useEffect(() => {
    if (!lockout.locked) return;
    const timer = window.setInterval(() => {
      const next = checkAdminLoginLockout();
      setLockout(next);
      if (!next.locked) {
        window.clearInterval(timer);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockout.locked]);

  // No auto-redirect loop: permission error stays calmly shown once with explicit user buttons.
  useEffect(() => {
    if (!isSignedInNonAdmin) {
      setStayNotice(false);
    }
  }, [isSignedInNonAdmin]);

  const pageShellClass = `min-h-dvh bg-[#FFFBF2] dark:bg-slate-950 text-[#1F2937] dark:text-slate-100 flex flex-col items-center justify-between px-4 relative ${
    isTestEnvironment ? 'pt-12 pb-3' : 'py-4'
  }`;

  const topControls = (
    <div className="fixed right-3 z-20 flex items-center gap-1.5" style={{ top: isTestEnvironment ? '40px' : '12px' }}>
      <button
        type="button"
        data-testid="admin-gate-lang-toggle"
        onClick={() => setLang(isBn ? 'en' : 'bn')}
        className="h-8 px-2.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-[#D1FAE5] dark:border-slate-700 text-[12px] font-bold text-[#064E3B] dark:text-emerald-300 shadow-xs hover:bg-[#ECFDF5] dark:hover:bg-slate-800 cursor-pointer transition-colors"
      >
        {isBn ? 'EN' : 'বাংলা'}
      </button>
      <button
        type="button"
        data-testid="admin-gate-theme-toggle"
        onClick={toggleDarkMode}
        aria-label={isBn ? 'থিম পরিবর্তন' : 'Toggle theme'}
        className="w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 border border-[#D1FAE5] dark:border-slate-700 text-[#064E3B] dark:text-emerald-300 shadow-xs flex items-center justify-center hover:bg-[#ECFDF5] dark:hover:bg-slate-800 cursor-pointer transition-colors"
      >
        {darkMode ? <Sun className="w-3.5 h-3.5" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
      </button>
    </div>
  );

  if (!authReady) {
    return (
      <div
        data-testid="admin-gate-loading"
        className={`min-h-dvh bg-[#FFFBF2] dark:bg-slate-950 text-[#064E3B] dark:text-slate-200 flex flex-col items-center justify-center gap-3 px-4 ${
          isTestEnvironment ? 'pt-12 pb-6' : 'py-6'
        }`}
      >
        <div className="w-7 h-7 rounded-full border-2 border-[#059669] border-t-transparent animate-spin" />
        <p className="text-sm font-semibold">
          {isBn ? 'যাচাই হচ্ছে...' : 'Checking access...'}
        </p>
      </div>
    );
  }

  // Verified admin only — renders AdminDashboardView
  if (isAdminUser && user && !isDemoMode) {
    return (
      <div
        data-testid="admin-portal-authenticated"
        className={`min-h-screen w-full overflow-x-clip bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${
          isTestEnvironment ? 'pt-8' : ''
        }`}
      >
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#FFFBF2] dark:bg-slate-950 flex items-center justify-center text-sm font-bold text-[#064E3B] dark:text-slate-200">
              {isBn ? 'লোড হচ্ছে...' : 'Loading...'}
            </div>
          }
        >
          <AdminDashboardView onExitAdmin={onReturnToUserApp} />
        </Suspense>
      </div>
    );
  }

  // Non-admin signed-in user: immediate short Bangla "অনুমতি নেই", zero admin data loaded
  if (isSignedInNonAdmin) {
    return (
      <div data-testid="admin-gate-page" className={pageShellClass}>
        {topControls}
        <div className="flex-1 w-full flex items-center justify-center">
          <div
            data-testid="admin-access-denied-card"
            role="alert"
            className="w-full max-w-[420px] rounded-[24px] bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 p-6 shadow-[0_14px_40px_-18px_rgba(6,78,59,0.18)] space-y-4 text-center"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h1
                data-testid="admin-access-denied-title"
                className="text-xl font-extrabold text-[#1F2937] dark:text-white"
              >
                {isBn ? ADMIN_ACCESS_DENIED_TITLE_BN : ADMIN_ACCESS_DENIED_TITLE_EN}
              </h1>
              <p className="text-[14px] text-[#4B5563] dark:text-slate-300">
                {isBn
                  ? 'এই অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।'
                  : 'This account does not have admin access.'}
              </p>
              {stayNotice && (
                <p className="text-[12.5px] text-[#059669] dark:text-emerald-400 font-medium">
                  {isBn
                    ? 'আপনি এই পেজেই আছেন — চাইলে অন্য অ্যাকাউন্ট দিয়ে লগইন করুন।'
                    : 'Staying on this page — switch account whenever ready.'}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                data-testid="admin-denied-return-btn"
                onClick={onReturnToUserApp}
                className="w-full min-h-[46px] px-4 rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>{isBn ? 'শ্রমিক অ্যাপে ফিরুন' : 'Back to worker app'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="admin-denied-stay-btn"
                  onClick={() => setStayNotice(true)}
                  className="w-full min-h-[42px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[#374151] dark:text-slate-200 text-[13px] font-semibold cursor-pointer transition-colors"
                >
                  {isBn ? 'এখানে থাকুন' : 'Stay here'}
                </button>
                <button
                  type="button"
                  data-testid="admin-denied-signout-btn"
                  onClick={async () => {
                    await logout();
                    setErrorMsg('');
                  }}
                  className="w-full min-h-[42px] px-3 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 hover:bg-[#ECFDF5] dark:hover:bg-slate-800 text-[#374151] dark:text-slate-200 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isBn ? 'অন্য অ্যাকাউন্ট' : 'Switch'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
        <footer className="pt-2 shrink-0">
          <DeveloperCredit tone="auto" />
        </footer>
      </div>
    );
  }

  const toShortError = (err: unknown): string => {
    const raw = (err instanceof Error ? err.message : String(err)).trim();
    if (!raw) {
      return isBn ? 'লগইন করা যায়নি।' : 'Sign in failed.';
    }
    const firstSentence = raw.split(/[।.\n]/)[0]?.trim() || raw;
    return firstSentence.length > 72 ? firstSentence.slice(0, 72) : firstSentence;
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      const res = await adminLoginWithGoogle();
      if (!res.cancelled && !res.isAdmin) {
        setErrorMsg(
          isBn ? 'এই অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।' : 'This account is not an admin.'
        );
      }
    } catch (err) {
      setErrorMsg(toShortError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const currentLock = checkAdminLoginLockout();
    setLockout(currentLock);
    if (currentLock.locked) {
      setErrorMsg(
        isBn
          ? `অনেক ভুল চেষ্টা। ${currentLock.remainingSeconds} সেকেন্ড পরে চেষ্টা করুন।`
          : `Too many attempts. Try again in ${currentLock.remainingSeconds}s.`
      );
      return;
    }
    setBusy(true);
    try {
      const res = await adminLoginWithCredentials(email, password);
      setPassword('');
      if (!res.isAdmin) {
        setErrorMsg(
          isBn ? 'এই অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।' : 'This account is not an admin.'
        );
      }
      setLockout(checkAdminLoginLockout());
    } catch (err) {
      setPassword('');
      setLockout(checkAdminLoginLockout());
      setErrorMsg(toShortError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLinkPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await completePendingGoogleLinkWithPassword(linkPassword);
      setLinkPassword('');
    } catch (err) {
      setErrorMsg(toShortError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      await completeMfaSignIn(mfaCode);
      setMfaCode('');
    } catch (err) {
      setErrorMsg(toShortError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="admin-gate-page" className={pageShellClass}>
      {topControls}

      <div className="flex-1 w-full flex flex-col items-center justify-center py-2">
        <div className="w-full max-w-[420px] rounded-[24px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 p-6 shadow-[0_14px_40px_-18px_rgba(6,78,59,0.2)] space-y-4">
          {/* Logo once + Title + One short line */}
          <div className="flex flex-col items-center text-center gap-2">
            <img
              src="/logo-128.png"
              alt={isBn ? 'শ্রমিক সাথী' : 'Shromik Sathi'}
              width={48}
              height={48}
              className="w-12 h-12 rounded-2xl object-contain bg-[#ECFDF5] dark:bg-slate-800 p-1.5 border border-[#D1FAE5] dark:border-slate-700"
            />
            <div className="space-y-0.5">
              <h1
                data-testid="admin-gate-heading"
                className="text-[22px] font-extrabold tracking-tight text-[#064E3B] dark:text-emerald-300 leading-tight"
              >
                {isBn ? 'অ্যাডমিন লগইন' : 'Admin Login'}
              </h1>
              <p className="text-[13px] font-medium text-[#4B5563] dark:text-slate-400">
                {isBn
                  ? 'শুধুমাত্র অনুমোদিত অ্যাডমিনদের জন্য'
                  : 'Authorized admins only'}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="admin-gate-error"
              className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-[13px] font-medium text-rose-700 dark:text-rose-200 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 dark:text-rose-400" aria-hidden="true" />
              <span className="min-w-0 truncate">{errorMsg}</span>
            </div>
          )}

          {pendingMfaChallenge ? (
            <form onSubmit={handleMfaSubmit} className="space-y-3">
              <p className="text-[13px] text-center text-[#4B5563] dark:text-slate-300">
                {isBn ? '৬ সংখ্যার 2FA কোড লিখুন' : 'Enter 6-digit 2FA code'}
              </p>
              <input
                type="text"
                inputMode="numeric"
                value={mfaCode}
                onChange={(e) => setMfaCode(sanitizeTotpCodeInput(e.target.value))}
                placeholder="123456"
                className="w-full min-h-[46px] px-4 rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-center font-mono tracking-[0.25em] text-lg font-bold text-[#1F2937] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={cancelMfaSignIn}
                  className="min-h-[46px] px-4 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-200 text-sm font-bold cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[46px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {isBn ? 'যাচাই করুন' : 'Verify'}
                </button>
              </div>
            </form>
          ) : pendingGoogleLink ? (
            <form onSubmit={handleLinkPasswordSubmit} className="space-y-3">
              <p className="text-[13px] text-center text-[#4B5563] dark:text-slate-300">
                {isBn ? 'Google লিংক করতে পাসওয়ার্ড দিন' : 'Enter password to link Google'}
              </p>
              <input
                type="password"
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                placeholder={isBn ? 'পাসওয়ার্ড' : 'Password'}
                className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[15px] text-[#1F2937] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                required
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={cancelPendingGoogleLink}
                  className="min-h-[46px] px-4 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 text-[#374151] dark:text-slate-200 text-sm font-bold cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 min-h-[46px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {isBn ? 'লিংক করুন' : 'Link'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3.5">
              {lockout.locked && (
                <div
                  role="alert"
                  data-testid="admin-gate-lockout-banner"
                  className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/60 text-[13px] font-semibold text-amber-800 dark:text-amber-200 text-center tabular-nums"
                >
                  {isBn
                    ? `অপেক্ষা করুন (${lockout.remainingSeconds} সে.)`
                    : `Locked (${lockout.remainingSeconds}s)`}
                </div>
              )}

              <button
                type="button"
                data-testid="admin-google-login-btn"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="w-full min-h-[46px] px-4 rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800 hover:bg-[#ECFDF5] dark:hover:bg-slate-700 border border-[#D1FAE5] dark:border-slate-700 disabled:opacity-60 text-[#1F2937] dark:text-white text-[14px] font-bold flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
              >
                <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.13-1.57.38-2.29V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
                  />
                </svg>
                <span>
                  {busy
                    ? isBn
                      ? 'যাচাই হচ্ছে...'
                      : 'Signing in...'
                    : isBn
                    ? 'Google দিয়ে লগইন'
                    : 'Continue with Google'}
                </span>
              </button>

              <div className="flex items-center gap-3 text-[12px] font-medium text-[#6B7280] dark:text-slate-400">
                <div className="h-px flex-1 bg-[#D1FAE5] dark:bg-slate-800" />
                <span>{isBn ? 'অথবা' : 'or'}</span>
                <div className="h-px flex-1 bg-[#D1FAE5] dark:bg-slate-800" />
              </div>

              <form onSubmit={handlePasswordLogin} className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="admin-email"
                    className="block text-[13px] font-semibold text-[#374151] dark:text-slate-200"
                  >
                    {isBn ? 'ইমেইল' : 'Email'}
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    data-testid="admin-email-input"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@gmail.com"
                    required
                    className="w-full min-h-[46px] px-3.5 rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-[#1F2937] dark:text-white text-[15px] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="admin-password"
                    className="block text-[13px] font-semibold text-[#374151] dark:text-slate-200"
                  >
                    {isBn ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      data-testid="admin-password-input"
                      autoComplete="current-password"
                      value={password}
                      disabled={busy || lockout.locked}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full min-h-[46px] pl-3.5 pr-11 rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 disabled:opacity-60 text-[#1F2937] dark:text-white text-[15px] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? (isBn ? 'পাসওয়ার্ড লুকান' : 'Hide password') : (isBn ? 'পাসওয়ার্ড দেখুন' : 'Show password')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7280] dark:text-slate-400 hover:text-[#064E3B] dark:hover:text-emerald-300 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  data-testid="admin-password-login-btn"
                  disabled={busy || lockout.locked}
                  className="w-full min-h-[46px] px-4 rounded-[14px] bg-[#059669] hover:bg-[#064E3B] disabled:opacity-60 text-white text-[15px] font-bold cursor-pointer transition-colors shadow-[0_8px_18px_-8px_rgba(5,150,105,0.6)]"
                >
                  {busy
                    ? isBn
                      ? 'লগইন হচ্ছে...'
                      : 'Signing in...'
                    : lockout.locked
                    ? isBn
                      ? `অপেক্ষা করুন (${lockout.remainingSeconds} সে.)`
                      : `Locked (${lockout.remainingSeconds}s)`
                    : isBn
                    ? 'লগইন'
                    : 'Login'}
                </button>
              </form>
            </div>
          )}

          <div className="pt-1 text-center">
            <button
              type="button"
              data-testid="admin-gate-back-app-btn"
              onClick={onReturnToUserApp}
              className="inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#059669] dark:text-emerald-400 hover:text-[#064E3B] dark:hover:text-emerald-300 cursor-pointer py-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'শ্রমিক অ্যাপে ফিরুন' : 'Back to worker app'}</span>
            </button>
          </div>
        </div>
      </div>

      <footer className="pt-2 shrink-0">
        <DeveloperCredit tone="auto" />
      </footer>
    </div>
  );
};

