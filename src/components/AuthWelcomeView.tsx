import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  CalendarCheck2,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  ReceiptText,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandWordmark } from './BrandWordmark';
import { TermsPrivacyModal } from './TermsPrivacyModal';
import { validateSignupTermsAcceptance } from '../utils/termsContent';
import { LoginFeaturesSection } from './LoginFeaturesSection';
import { LoginFooter } from './LoginFooter';
import { LoginPhoneShowcase } from './LoginPhoneShowcase';
import { getLoginDemoDateBundle } from '../utils/loginDemoDates';
import {
  MIN_ACCOUNT_PASSWORD_LENGTH,
  isValidTotpCode,
  sanitizeTotpCodeInput,
} from '../utils/authSecurityLogic';

export interface AuthWelcomeViewProps {
  openForgotPasswordOnMount?: boolean;
  onForgotPasswordOpened?: () => void;
}

// Temporarily hidden until Facebook provider credentials are configured in Firebase Console.
// Flip to true to re-enable the circular Facebook login button immediately.
export const ENABLE_FACEBOOK_LOGIN = false;

export const AuthWelcomeView: React.FC<AuthWelcomeViewProps> = ({
  openForgotPasswordOnMount = false,
  onForgotPasswordOpened,
}) => {
  const {
    loginWithGoogle,
    loginWithFacebook,
    loginWithCredentials,
    signUpWithCredentials,
    sendPasswordReset,
    pendingGoogleLink,
    completePendingGoogleLinkWithPassword,
    cancelPendingGoogleLink,
    pendingMfaChallenge,
    completeMfaSignIn,
    cancelMfaSignIn,
    initialAuthMode,
    clearInitialAuthMode,
    lang,
    setLang,
    darkMode,
    toggleDarkMode,
    firebaseSetupError,
  } = useData();

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>(initialAuthMode || 'signin');
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    identifier?: string;
    password?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isFacebookSubmitting, setIsFacebookSubmitting] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Pending Google Account Link Password Modal State
  const [linkPassword, setLinkPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState('');

  // Pending Real Firebase 2FA (TOTP) Sign-In Modal State
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSubmitting, setMfaSubmitting] = useState(false);
  const [mfaError, setMfaError] = useState('');

  // Forgot Password modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState('');

  const googleAttemptIdRef = useRef(0);
  const authCardRef = useRef<HTMLDivElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const identifierInputRef = useRef<HTMLInputElement | null>(null);

  const handleJumpToLogin = () => {
    authCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      const target =
        authMode === 'signup' ? fullNameInputRef.current : identifierInputRef.current;
      target?.focus({ preventScroll: true });
    }, 320);
  };

  useEffect(() => {
    if (initialAuthMode) {
      setAuthMode(initialAuthMode);
      clearInitialAuthMode();
    }
  }, [initialAuthMode, clearInitialAuthMode]);

  useEffect(() => {
    if (openForgotPasswordOnMount) {
      setAuthMode('signin');
      setResetError('');
      setResetSuccess('');
      setShowResetModal(true);
      onForgotPasswordOpened?.();
    }
  }, [openForgotPasswordOnMount, onForgotPasswordOpened]);

  // Recover automatically if social login popup is closed or blocked without rejecting promptly
  useEffect(() => {
    if ((!isGoogleSubmitting && !isFacebookSubmitting) || typeof window === 'undefined') return;
    const isFb = isFacebookSubmitting;
    const attemptId = googleAttemptIdRef.current;
    let focusTimer: number | null = null;

    const onWindowFocus = () => {
      if (focusTimer) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        if (googleAttemptIdRef.current === attemptId) {
          setIsGoogleSubmitting(false);
          setIsFacebookSubmitting(false);
          setIsSubmitting(false);
          setAuthError(
            lang === 'bn'
              ? 'লগইন বাতিল হয়েছে, আবার চেষ্টা করুন।'
              : 'Sign-in was cancelled. Please try again.'
          );
        }
      }, 2200);
    };

    const hardTimeout = window.setTimeout(() => {
      if (googleAttemptIdRef.current === attemptId) {
        setIsGoogleSubmitting(false);
        setIsFacebookSubmitting(false);
        setIsSubmitting(false);
        setAuthError(
          isFb
            ? lang === 'bn'
              ? 'ফেসবুক লগইন সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
              : 'Facebook sign-in did not complete. Please try again.'
            : lang === 'bn'
            ? 'গুগল লগইন সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Google sign-in did not complete. Please try again.'
        );
      }
    }, 25000);

    window.addEventListener('focus', onWindowFocus);
    return () => {
      window.removeEventListener('focus', onWindowFocus);
      if (focusTimer) window.clearTimeout(focusTimer);
      window.clearTimeout(hardTimeout);
    };
  }, [isGoogleSubmitting, isFacebookSubmitting, lang]);

  const handleCancelGoogleSignIn = () => {
    googleAttemptIdRef.current += 1;
    setIsGoogleSubmitting(false);
    setIsFacebookSubmitting(false);
    setIsSubmitting(false);
    setAuthError(
      lang === 'bn'
        ? 'লগইন বাতিল হয়েছে, আবার চেষ্টা করুন।'
        : 'Sign-in was cancelled. Please try again.'
    );
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setFieldErrors({});
    const currentAttempt = googleAttemptIdRef.current + 1;
    googleAttemptIdRef.current = currentAttempt;
    setIsSubmitting(true);
    setIsGoogleSubmitting(true);
    setIsFacebookSubmitting(false);
    try {
      await loginWithGoogle(authMode);
    } catch (err) {
      if (googleAttemptIdRef.current === currentAttempt) {
        const msg = err instanceof Error ? err.message : String(err);
        setAuthError(msg);
      }
    } finally {
      if (googleAttemptIdRef.current === currentAttempt) {
        setIsGoogleSubmitting(false);
        setIsSubmitting(false);
      }
    }
  };

  const handleFacebookSignIn = async () => {
    setAuthError('');
    setFieldErrors({});
    const currentAttempt = googleAttemptIdRef.current + 1;
    googleAttemptIdRef.current = currentAttempt;
    setIsSubmitting(true);
    setIsFacebookSubmitting(true);
    setIsGoogleSubmitting(false);
    try {
      await loginWithFacebook(authMode);
    } catch (err) {
      if (googleAttemptIdRef.current === currentAttempt) {
        const msg = err instanceof Error ? err.message : String(err);
        setAuthError(msg);
      }
    } finally {
      if (googleAttemptIdRef.current === currentAttempt) {
        setIsFacebookSubmitting(false);
        setIsSubmitting(false);
      }
    }
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const nextFieldErrors: { fullName?: string; identifier?: string; password?: string } = {};

    if (authMode === 'signup' && !fullName.trim()) {
      nextFieldErrors.fullName =
        lang === 'bn' ? 'অনুগ্রহ করে আপনার নাম লিখুন।' : 'Please enter your full name.';
    }
    if (!identifier.trim()) {
      nextFieldErrors.identifier =
        lang === 'bn'
          ? 'অনুগ্রহ করে ইমেইল, মোবাইল নম্বর বা ইউজারনেম লিখুন।'
          : 'Please enter your email, phone number, or username.';
    }
    if (!password) {
      nextFieldErrors.password =
        lang === 'bn' ? 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।' : 'Please enter your password.';
    } else if (authMode === 'signup' && password.length < MIN_ACCOUNT_PASSWORD_LENGTH) {
      nextFieldErrors.password =
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters long.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setAuthError(
        lang === 'bn'
          ? 'অনুগ্রহ করে প্রয়োজনীয় ঘরগুলো সঠিকভাবে পূরণ করুন।'
          : 'Please fill in the required fields correctly.'
      );
      return;
    }

    setFieldErrors({});
    const termsError = validateSignupTermsAcceptance(authMode, acceptedTerms, lang);
    if (termsError) {
      setAuthError(termsError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (authMode === 'signup') {
        await signUpWithCredentials(fullName, identifier, password);
      } else {
        await loginWithCredentials(identifier, password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setAuthError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const [resetNeedsSupport, setResetNeedsSupport] = useState(false);

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetSuccess('');
    setResetNeedsSupport(false);
    if (!resetIdentifier.trim()) {
      setResetError(
        lang === 'bn'
          ? 'অনুগ্রহ করে আপনার ইমেইল, মোবাইল নম্বর বা ইউজারনেম লিখুন।'
          : 'Please enter your email, phone number, or username.'
      );
      return;
    }
    setResetSubmitting(true);
    try {
      const res = await sendPasswordReset(resetIdentifier);
      if (res.status === 'needs_support_recovery') {
        setResetNeedsSupport(true);
        setResetError(lang === 'bn' ? res.messageBn : res.messageEn);
      } else {
        setResetSuccess(lang === 'bn' ? res.messageBn : res.messageEn);
      }
    } catch (err) {
      setResetError(err instanceof Error ? err.message : String(err));
    } finally {
      setResetSubmitting(false);
    }
  };

  const handlePendingGoogleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError('');
    if (!linkPassword) {
      setLinkError(
        lang === 'bn' ? 'অনুগ্রহ করে আপনার অ্যাকাউন্টের পাসওয়ার্ড লিখুন।' : 'Please enter your account password.'
      );
      return;
    }
    setLinkSubmitting(true);
    try {
      await completePendingGoogleLinkWithPassword(linkPassword);
      setLinkPassword('');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : String(err));
    } finally {
      setLinkSubmitting(false);
    }
  };

  const handlePendingMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError('');
    if (!isValidTotpCode(mfaCode)) {
      setMfaError(
        lang === 'bn'
          ? 'Authenticator অ্যাপের ৬ সংখ্যার কোডটি লিখুন।'
          : 'Enter the 6-digit code from your authenticator app.'
      );
      return;
    }
    setMfaSubmitting(true);
    try {
      await completeMfaSignIn(mfaCode);
      setMfaCode('');
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : String(err));
    } finally {
      setMfaSubmitting(false);
    }
  };

  const [hasEntered, setHasEntered] = useState(false);
  const [showMonthDetails, setShowMonthDetails] = useState(false);
  const demoDates = getLoginDemoDateBundle();

  useEffect(() => {
    if (typeof window === 'undefined') {
      setHasEntered(true);
      return;
    }
    const raf = window.requestAnimationFrame(() => setHasEntered(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const showcaseFeatures = [
    {
      icon: Banknote,
      textBn: 'বেতন ও শ্রম আইন অনুযায়ী ওভারটাইম হিসাব',
      textEn: 'Salary & labour-law overtime calculation',
    },
    {
      icon: CalendarCheck2,
      textBn: 'মাসিক হাজিরা ক্যালেন্ডার ও বোনাস ট্র্যাকিং',
      textEn: 'Monthly attendance calendar & bonus tracking',
    },
    {
      icon: ReceiptText,
      textBn: 'পে-স্লিপ যাচাই ও ব্যক্তিগত খরচের হিসাব',
      textEn: 'Payslip verification & personal expense tracking',
    },
  ];

  return (
    <div
      data-testid="auth-welcome-view"
      className="min-h-screen w-full overflow-x-clip bg-[#FFFBF2] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* HERO: Product Showcase + Login Workspace */}
      <section className="relative min-h-screen w-full flex flex-col lg:grid lg:grid-cols-12">
        {/* Top-Right First-Screen Language Choice & Dark Mode */}
        <div className="absolute top-3.5 right-4 sm:top-5 sm:right-6 lg:top-6 lg:right-8 z-20 flex items-center gap-2 shrink-0">
          <div
            role="group"
            data-testid="auth-lang-choice"
            aria-label={lang === 'bn' ? 'ভাষা নির্বাচন করুন' : 'Choose language'}
            className="inline-flex items-center rounded-2xl p-1 border border-white/25 bg-white/12 backdrop-blur-xs lg:border-[#D1FAE5] lg:dark:border-emerald-900/60 lg:bg-white lg:dark:bg-slate-900 lg:shadow-2xs"
          >
            <button
              type="button"
              data-testid="auth-lang-bn-btn"
              onClick={() => setLang('bn')}
              aria-pressed={lang === 'bn'}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.98] transition-all ${
                lang === 'bn'
                  ? 'bg-white text-[#064E3B] shadow-xs lg:bg-[#059669] lg:text-white'
                  : 'text-white/90 hover:text-white lg:text-slate-700 lg:dark:text-slate-200'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              data-testid="auth-lang-en-btn"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.98] transition-all ${
                lang === 'en'
                  ? 'bg-white text-[#064E3B] shadow-xs lg:bg-[#059669] lg:text-white'
                  : 'text-white/90 hover:text-white lg:text-slate-700 lg:dark:text-slate-200'
              }`}
            >
              English
            </button>
          </div>
          <button
            type="button"
            data-testid="auth-theme-toggle-btn"
            onClick={toggleDarkMode}
            aria-label={lang === 'bn' ? 'ডার্ক মোড বদলান' : 'Toggle Dark Mode'}
            className="min-h-[48px] min-w-[48px] rounded-2xl border border-white/25 bg-white/12 hover:bg-white/20 text-white lg:border-[#D1FAE5] lg:dark:border-emerald-900/60 lg:bg-white lg:dark:bg-slate-900 lg:text-slate-700 lg:dark:text-slate-200 lg:hover:bg-emerald-50 lg:dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer backdrop-blur-xs lg:shadow-2xs active:scale-[0.98] transition-all"
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-amber-300 lg:text-amber-500" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* LEFT (Desktop) / TOP (Mobile & Tablet): Deep Emerald Gradient Hero + Soft Mint Glow */}
        <aside
          data-testid="auth-public-overview"
          className="relative lg:col-span-6 bg-gradient-to-br from-[#064E3B] via-[#047857] to-[#059669] dark:from-[#02241c] dark:via-[#043a2c] dark:to-[#08453e] text-white flex flex-col justify-center overflow-hidden"
        >
          {/* Soft mint ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_12%,rgba(167,243,208,0.22),transparent_44%),radial-gradient(circle_at_88%_88%,rgba(110,231,183,0.24),transparent_48%)]"
          />

          {/* Showcase Inner Content — 16px mobile padding, crisp vertical rhythm */}
          <div
            className={`relative z-10 w-full flex flex-col items-center justify-center px-4 pt-20 pb-8 sm:px-6 sm:pt-20 sm:pb-10 lg:px-10 lg:py-10 gap-[14px] sm:gap-5 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none ${
              hasEntered ? 'opacity-100' : 'opacity-0 translate-y-2.5'
            }`}
          >
            {/* Single Brand Logo + Wordmark + Tagline */}
            <div className="flex flex-col items-center text-center w-full max-w-sm px-1">
              <div className="flex items-center gap-2.5 mb-2">
                <span className="w-11 h-11 rounded-full bg-white/95 p-0.5 shadow-sm ring-2 ring-emerald-200/40 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src="/logo-128.png"
                    alt={lang === 'bn' ? 'শ্রমিক সাথী লোগো' : 'Shromik Sathi logo'}
                    data-testid="auth-header-logo"
                    width={42}
                    height={42}
                    decoding="async"
                    className="w-full h-full object-cover scale-105 rounded-full"
                  />
                </span>
                <span
                  data-testid="auth-header-wordmark"
                  className="text-2xl lg:text-[28px] font-extrabold tracking-tight text-white leading-[1.3] whitespace-nowrap"
                >
                  {lang === 'bn' ? 'শ্রমিক সাথী' : 'Shromik Sathi'}
                </span>
              </div>
              <p
                data-testid="auth-showcase-tagline"
                className="text-[13px] sm:text-sm font-medium text-emerald-50/95 leading-relaxed max-w-[328px] sm:max-w-sm text-balance"
              >
                {lang === 'bn'
                  ? 'গার্মেন্টস কর্মীদের বেতন, ওভারটাইম ও হাজিরার নির্ভরযোগ্য হিসাব'
                  : 'Reliable salary, overtime & attendance tracker for garment workers'}
              </p>
            </div>

            {/* First-Viewport 3-Second Answer Card ("এই মাসে আমার অবস্থা কী?") — Big number first, details collapsible */}
            <div
              data-testid="hero-3sec-summary"
              className="wow-fade-rise w-full sm:max-w-[368px] rounded-[24px] p-[18px] bg-white/12 border border-emerald-200/30 backdrop-blur-xs shadow-[0_14px_32px_-16px_rgba(2,28,22,0.55)]"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-100/95">
                <span>
                  {lang === 'bn' ? 'এই মাসে আমার অবস্থা কী?' : 'How is my month looking?'}
                </span>
                <span className="tabular-nums text-emerald-50 font-bold">
                  {lang === 'bn' ? demoDates.monthYearBn : demoDates.monthYearEn}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div
                    data-testid="hero-3sec-amount"
                    className="text-[28px] sm:text-[30px] font-extrabold tracking-tight text-white tabular-nums leading-none"
                  >
                    {lang === 'bn' ? '৳ ১৬,৪৫০' : '৳ 16,450'}
                  </div>
                  <p className="mt-1 text-xs font-medium text-emerald-100/90">
                    {lang === 'bn'
                      ? 'উদাহরণ হিসাব · বোনাস বহাল'
                      : 'Sample view · Bonus intact'}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="hero-3sec-toggle-btn"
                  aria-expanded={showMonthDetails}
                  onClick={() => setShowMonthDetails((v) => !v)}
                  className="min-h-[48px] px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      showMonthDetails ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {showMonthDetails && (
                <div
                  data-testid="hero-3sec-details"
                  className="mt-3 pt-3 border-t border-white/20 space-y-1.5 text-xs text-emerald-50/95 demo-pop-in"
                >
                  <div className="flex items-center justify-between tabular-nums">
                    <span>{lang === 'bn' ? 'মূল ও ভাতা' : 'Basic & Allowances'}</span>
                    <span className="font-bold">{lang === 'bn' ? '৳ ১২,৫০০' : '৳ 12,500'}</span>
                  </div>
                  <div className="flex items-center justify-between tabular-nums">
                    <span>{lang === 'bn' ? 'ওভারটাইম (৩২ ঘণ্টা)' : 'Overtime (32 hrs)'}</span>
                    <span className="font-bold">{lang === 'bn' ? '+ ৳ ৩,২৫০' : '+ ৳ 3,250'}</span>
                  </div>
                  <div className="flex items-center justify-between tabular-nums">
                    <span>{lang === 'bn' ? 'হাজিরা বোনাস (২২ দিন)' : 'Attendance Bonus (22d)'}</span>
                    <span className="font-bold">{lang === 'bn' ? '+ ৳ ৭০০' : '+ ৳ 700'}</span>
                  </div>
                  <div className="pt-1.5 border-t border-white/15 text-[11.5px] font-medium text-emerald-100/90 tabular-nums">
                    {lang === 'bn'
                      ? `আজ: ${demoDates.todayWithWeekdayBn} · শুক্রবার সাপ্তাহিক ছুটি (ডিউটি হলে ২× ওটি)`
                      : `Today: ${demoDates.todayWithWeekdayEn} · Friday holiday (2× OT if worked)`}
                  </div>
                </div>
              )}
            </div>

            {/* Stacked Top Action Buttons: Primary Login directly above Secondary Install */}
            <div
              data-testid="hero-top-actions"
              className="w-full sm:max-w-[368px] flex flex-col gap-2.5"
            >
              <button
                type="button"
                data-testid="hero-login-jump-btn"
                onClick={handleJumpToLogin}
                className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#059669] hover:bg-[#047857] active:scale-[0.98] text-white border border-emerald-200/55 shadow-[0_12px_26px_-10px_rgba(2,28,22,0.58),inset_0_1px_0_rgba(255,255,255,0.22)] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'লগইন' : 'Login'}</span>
              </button>
              <PWAInstallButton lang={lang} variant="hero-secondary" />
            </div>

            {/* Clean Unboxed Trust Marker */}
            <div
              data-testid="auth-trust-badge"
              className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-semibold text-emerald-50/95 text-center px-2"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-200 shrink-0" />
              <span>
                {lang === 'bn'
                  ? '১০০% ফ্রি · অফলাইনেও কাজ করে · আপনার ডেটা সুরক্ষিত'
                  : '100% Free · Works Offline · Private & Encrypted'}
              </span>
            </div>

            {/* Medium Real-Phone 3-Slide Crossfade Showcase */}
            <LoginPhoneShowcase lang={lang} />

            {/* Desktop 3 Short Factual Feature Points */}
            <ul
              data-testid="auth-showcase-features"
              className="hidden lg:flex flex-col gap-2.5 w-full max-w-sm pt-0.5"
            >
              {showcaseFeatures.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <li
                    key={idx}
                    className="flex items-center gap-3 text-[13px] font-medium text-emerald-50/95 leading-snug"
                  >
                    <span className="w-7 h-7 rounded-lg bg-white/12 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-emerald-100" />
                    </span>
                    <span>{lang === 'bn' ? item.textBn : item.textEn}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* RIGHT (Desktop) / BOTTOM (Mobile & Tablet): Warm Ivory Login Workspace */}
        <div className="lg:col-span-6 flex-1 flex flex-col justify-center bg-[#FFFBF2] dark:bg-slate-950">
          {/* Centered Login Card */}
          <main className="flex-1 flex items-center justify-center px-4 py-8 sm:px-6 sm:py-10 lg:pt-20 lg:pb-10 lg:px-10">
            <div
              ref={authCardRef}
              data-testid="auth-card"
              className={`wow-fade-rise w-full max-w-[452px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-emerald-900/50 rounded-[24px] p-[18px] sm:p-7 shadow-[0_18px_48px_-20px_rgba(6,78,59,0.16),0_6px_18px_-8px_rgba(5,150,105,0.08)] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)] space-y-4 transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none ${
                hasEntered ? 'opacity-100' : 'opacity-0 translate-y-3'
              }`}
            >
              {/* Card Header — clean text only, no redundant logo repeat */}
              <div className="flex flex-col items-center text-center pt-1">
                <span className="sr-only">
                  <BrandWordmark size="lg" dataTestId="auth-card-wordmark" />
                </span>
                <h1
                  data-testid="auth-heading"
                  className="text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight"
                >
                  {authMode === 'signin'
                    ? lang === 'bn'
                      ? 'আবার স্বাগতম'
                      : 'Welcome back'
                    : lang === 'bn'
                    ? 'নতুন অ্যাকাউন্ট তৈরি করুন'
                    : 'Create your account'}
                </h1>
                <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-400">
                  {authMode === 'signin'
                    ? lang === 'bn'
                      ? 'আপনার শ্রমিক সাথী অ্যাকাউন্টে লগইন করুন'
                      : 'Sign in to your Shromik Sathi account'
                    : lang === 'bn'
                    ? 'আপনার বেতন ও হাজিরার হিসাব নিরাপদে সংরক্ষণ করুন'
                    : 'Keep your salary and attendance records safely synced'}
                </p>
              </div>

              {firebaseSetupError && (
                <div
                  role="alert"
                  data-testid="firebase-setup-error-banner"
                  className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs font-semibold text-amber-950 dark:text-amber-200 leading-relaxed"
                >
                  {lang === 'bn' ? firebaseSetupError.messageBn : firebaseSetupError.messageEn}
                </div>
              )}

              {authError && (
                <div
                  role="alert"
                  data-testid="auth-error-banner"
                  className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-800 dark:text-rose-200"
                >
                  {authError}
                </div>
              )}

              {/* 1. Social Icon Buttons (Google active; Facebook temporarily hidden via ENABLE_FACEBOOK_LOGIN) */}
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-4">
                  {ENABLE_FACEBOOK_LOGIN && (
                    <button
                      type="button"
                      data-testid="facebook-signin-btn"
                      onClick={handleFacebookSignIn}
                      disabled={isSubmitting}
                      aria-label={lang === 'bn' ? 'ফেসবুক দিয়ে লগইন' : 'Continue with Facebook'}
                      title={lang === 'bn' ? 'ফেসবুক' : 'Facebook'}
                      className={`w-12 h-12 rounded-full bg-[#1877F2] hover:bg-[#166FE5] text-white flex items-center justify-center shadow-[0_6px_16px_-6px_rgba(24,119,242,0.55)] active:scale-95 transition-all cursor-pointer disabled:opacity-60 ${
                        isFacebookSubmitting ? 'ring-2 ring-[#1877F2]/40 ring-offset-2 dark:ring-offset-slate-900' : ''
                      }`}
                    >
                      <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
                        <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14A22.7 22.7 0 0 0 14.31 4c-2.46 0-4.14 1.5-4.14 4.25v2.35H7.4v3.2h2.77V22h3.33Z" />
                      </svg>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="google-signin-btn"
                    onClick={handleGoogleSignIn}
                    disabled={isSubmitting}
                    aria-label={lang === 'bn' ? 'গুগল দিয়ে লগইন' : 'Continue with Google'}
                    title={lang === 'bn' ? 'গুগল' : 'Google'}
                    className={`w-12 h-12 rounded-full bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-[0_4px_14px_-6px_rgba(15,23,42,0.18)] active:scale-95 transition-all cursor-pointer disabled:opacity-60 ${
                      isGoogleSubmitting ? 'ring-2 ring-emerald-500/40 ring-offset-2 dark:ring-offset-slate-900' : ''
                    }`}
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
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
                  </button>
                </div>

                {(isGoogleSubmitting || isFacebookSubmitting) && (
                  <button
                    type="button"
                    data-testid="cancel-google-signin-btn"
                    onClick={handleCancelGoogleSignIn}
                    className="w-full py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল করুন' : 'Cancel sign-in'}
                  </button>
                )}
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200/85 dark:border-slate-800 w-full" />
                <span className="bg-white dark:bg-slate-900 px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  {authMode === 'signup'
                    ? lang === 'bn'
                      ? 'অথবা ইমেইল দিয়ে সাইন আপ'
                      : 'or sign up with email'
                    : lang === 'bn'
                    ? 'অথবা ইমেইল দিয়ে লগইন'
                    : 'or sign in with email'}
                </span>
                <div className="border-t border-slate-200/85 dark:border-slate-800 w-full" />
              </div>

              {/* 2. Non-Google Sign In / Sign Up Form (noValidate for localized inline Bengali/English errors) */}
              <form
                data-testid="credentials-auth-form"
                noValidate
                onSubmit={handleCredentialsSubmit}
                className="space-y-4"
              >
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                    >
                      {lang === 'bn' ? 'আপনার নাম' : 'Full Name'}
                      <span className="text-rose-600 ml-0.5">*</span>
                    </label>
                    <div className="relative group">
                      <User className="w-4 h-4 text-slate-400 group-focus-within:text-[#047857] dark:group-focus-within:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                      <input
                        ref={fullNameInputRef}
                        id="auth-fullname"
                        data-testid="auth-fullname-input"
                        type="text"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: undefined }));
                        }}
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        placeholder={lang === 'bn' ? 'যেমন: মো: রফিকুল ইসলাম' : 'e.g., Rafiqul Islam'}
                        className={`w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl border bg-[#f7f8f6] dark:bg-slate-800/75 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 ${
                          fieldErrors.fullName
                            ? 'border-rose-500 focus:ring-rose-500/15'
                            : 'border-slate-200/90 dark:border-slate-700 focus:border-[#047857] focus:ring-[#047857]/15 dark:focus:ring-emerald-500/20'
                        }`}
                      />
                    </div>
                    {fieldErrors.fullName && (
                      <p className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {fieldErrors.fullName}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-identifier"
                    className="block text-[13px] font-bold text-slate-800 dark:text-slate-200 mb-1.5"
                  >
                    {lang === 'bn'
                      ? 'ইমেইল, মোবাইল নম্বর বা ইউজারনেম'
                      : 'Email, Phone or Username'}
                    <span className="text-rose-600 ml-0.5">*</span>
                  </label>
                  <div className="relative group">
                    <User className="w-4 h-4 text-slate-400 group-focus-within:text-[#047857] dark:group-focus-within:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                    <input
                      ref={identifierInputRef}
                      id="auth-identifier"
                      data-testid="auth-identifier-input"
                      type="text"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: undefined }));
                      }}
                      aria-invalid={Boolean(fieldErrors.identifier)}
                      placeholder={
                        lang === 'bn'
                          ? 'আপনার ইমেইল বা ০১৭XXXXXXXX দিন'
                          : 'e.g., email, phone, or username'
                      }
                      className={`w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl border bg-[#FFFBF2]/70 dark:bg-slate-800/75 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 ${
                        fieldErrors.identifier
                          ? 'border-rose-500 focus:ring-rose-500/15'
                          : 'border-[#D1FAE5] dark:border-slate-700 focus:border-[#059669] focus:ring-[#059669]/15 dark:focus:ring-emerald-500/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <p className="mt-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {fieldErrors.identifier}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="auth-password"
                      className="block text-[13px] font-bold text-slate-800 dark:text-slate-200"
                    >
                      {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                      <span className="text-rose-600 ml-0.5">*</span>
                    </label>
                    {authMode === 'signin' && (
                      <button
                        type="button"
                        data-testid="forgot-password-btn"
                        onClick={() => {
                          setResetIdentifier(identifier);
                          setResetError('');
                          setResetSuccess('');
                          setShowResetModal(true);
                        }}
                        className="min-h-[44px] inline-flex items-center text-xs font-bold text-[#047857] dark:text-emerald-400 hover:text-[#065f46] dark:hover:text-emerald-300 hover:underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                      </button>
                    )}
                  </div>
                  <div className="relative group">
                    <Lock className="w-4 h-4 text-slate-400 group-focus-within:text-[#059669] dark:group-focus-within:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
                    <input
                      id="auth-password"
                      data-testid="auth-password-input"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      placeholder={
                        authMode === 'signup'
                          ? lang === 'bn'
                            ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন'
                            : 'At least 6 characters'
                          : lang === 'bn'
                          ? 'পাসওয়ার্ড লিখুন'
                          : 'Enter password'
                      }
                      className={`w-full min-h-[48px] pl-11 pr-12 py-2.5 rounded-2xl border bg-[#FFFBF2]/70 dark:bg-slate-800/75 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-all focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 ${
                        fieldErrors.password
                          ? 'border-rose-500 focus:ring-rose-500/15'
                          : 'border-[#D1FAE5] dark:border-slate-700 focus:border-[#059669] focus:ring-[#059669]/15 dark:focus:ring-emerald-500/20'
                      }`}
                    />
                    <button
                      type="button"
                      data-testid="auth-toggle-password-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {authMode === 'signup' && !fieldErrors.password && (
                    <p
                      data-testid="password-rule-hint"
                      className="mt-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400"
                    >
                      {lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'Minimum 6 characters'}
                    </p>
                  )}
                  {fieldErrors.password && (
                    <p className="mt-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {authMode === 'signup' && (
                  <div
                    data-testid="auth-terms-box"
                    className={`rounded-2xl border px-3.5 py-3 transition-colors ${
                      authError && !acceptedTerms
                        ? 'border-rose-300 bg-rose-50/60 dark:border-rose-800 dark:bg-rose-950/30'
                        : 'border-slate-200/90 bg-[#f7f8f6] dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        id="auth-terms-checkbox"
                        data-testid="auth-terms-checkbox"
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => {
                          setAcceptedTerms(e.target.checked);
                          if (e.target.checked && authError) {
                            setAuthError('');
                          }
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#047857] focus:ring-[#047857] cursor-pointer shrink-0 accent-[#047857]"
                      />
                      <label
                        htmlFor="auth-terms-checkbox"
                        className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 select-none cursor-pointer"
                      >
                        {lang === 'bn' ? (
                          <>
                            আমি{' '}
                            <button
                              type="button"
                              data-testid="open-terms-modal-btn"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setShowTermsModal(true);
                              }}
                              className="font-extrabold text-[#047857] dark:text-emerald-400 underline underline-offset-2 hover:text-emerald-800 dark:hover:text-emerald-300 cursor-pointer"
                            >
                              শর্তাবলী এবং গোপনীয়তা নীতি
                            </button>{' '}
                            পড়েছি এবং সম্মত আছি।
                          </>
                        ) : (
                          <>
                            I have read and agree to the{' '}
                            <button
                              type="button"
                              data-testid="open-terms-modal-btn"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setShowTermsModal(true);
                              }}
                              className="font-extrabold text-[#047857] dark:text-emerald-400 underline underline-offset-2 hover:text-emerald-800 dark:hover:text-emerald-300 cursor-pointer"
                            >
                              Terms &amp; Conditions and Privacy Policy
                            </button>
                            .
                          </>
                        )}
                      </label>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  data-testid="auth-submit-btn"
                  disabled={isSubmitting}
                  className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-[#059669] hover:bg-[#047857] active:scale-[0.98] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-[0_12px_26px_-10px_rgba(5,150,105,0.5)] hover:shadow-[0_16px_30px_-10px_rgba(4,120,87,0.6)] transition-all cursor-pointer"
                >
                  {authMode === 'signin' ? (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>
                        {isSubmitting && !isGoogleSubmitting && !isFacebookSubmitting
                          ? lang === 'bn'
                            ? 'প্রবেশ করা হচ্ছে...'
                            : 'Logging in...'
                          : lang === 'bn'
                          ? 'লগইন করুন'
                          : 'Login'}
                      </span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {isSubmitting && !isGoogleSubmitting && !isFacebookSubmitting
                          ? lang === 'bn'
                            ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                            : 'Creating account...'
                          : lang === 'bn'
                          ? 'সাইন আপ করুন'
                          : 'Sign Up'}
                      </span>
                    </>
                  )}
                </button>
              </form>

              {/* Bottom Mode Switcher */}
              <div className="pt-3.5 border-t border-[#D1FAE5]/70 dark:border-slate-800 text-center">
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400">
                  {authMode === 'signin' ? (
                    <>
                      {lang === 'bn' ? 'কোনো অ্যাকাউন্ট নেই?' : "Don't have an account?"}{' '}
                      <button
                        type="button"
                        data-testid="auth-bottom-switch-signup"
                        onClick={() => {
                          setAuthMode('signup');
                          setAuthError('');
                          setFieldErrors({});
                          setAcceptedTerms(false);
                        }}
                        className="min-h-[48px] inline-flex items-center font-extrabold text-[#047857] dark:text-emerald-400 hover:text-[#065f46] dark:hover:text-emerald-300 hover:underline underline-offset-4 ml-1 transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'সাইন আপ করুন' : 'Sign Up'}
                      </button>
                    </>
                  ) : (
                    <>
                      {lang === 'bn' ? 'ইতিমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        data-testid="auth-bottom-switch-signin"
                        onClick={() => {
                          setAuthMode('signin');
                          setAuthError('');
                          setFieldErrors({});
                        }}
                        className="min-h-[48px] inline-flex items-center font-extrabold text-[#047857] dark:text-emerald-400 hover:text-[#065f46] dark:hover:text-emerald-300 hover:underline underline-offset-4 ml-1 transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'লগইন করুন' : 'Login'}
                      </button>
                    </>
                  )}
                </p>
              </div>
            </div>
          </main>
        </div>
      </section>

      {/* Full-Width Features Showcase Section (Below Login Hero) */}
      <LoginFeaturesSection lang={lang} />

      {/* Login-Page-Only Solid Deep Emerald Footer */}
      <LoginFooter lang={lang} onOpenTerms={() => setShowTermsModal(true)} />

      {/* Forgot Password Modal */}
      {showResetModal && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="forgot-password-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 flex items-center justify-center">
                  <KeyRound className="w-4 h-4 text-[#047857] dark:text-emerald-400" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Password'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowResetModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200 space-y-2"
              >
                <p>{resetError}</p>
                {resetNeedsSupport && (
                  <a
                    href="mailto:sadikulislam45974@gmail.com?subject=Shromik%20Sathi%20Account%20Recovery"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-[11px] font-bold hover:bg-[#065f46]"
                  >
                    {lang === 'bn' ? 'সাপোর্টে ইমেইল করুন' : 'Contact Support'}
                  </a>
                )}
              </div>
            )}

            {resetSuccess && (
              <div
                role="status"
                className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200"
              >
                {resetSuccess}
              </div>
            )}

            <form noValidate onSubmit={handlePasswordResetSubmit} className="space-y-3">
              <input
                type="text"
                data-testid="reset-identifier-input"
                value={resetIdentifier}
                onChange={(e) => {
                  setResetIdentifier(e.target.value);
                  setResetNeedsSupport(false);
                }}
                placeholder={
                  lang === 'bn'
                    ? 'ইমেইল, মোবাইল নম্বর বা ইউজারনেম'
                    : 'Email, phone number, or username'
                }
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#047857]/30 focus:border-[#047857]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                </button>
                <button
                  type="submit"
                  data-testid="reset-submit-btn"
                  disabled={resetSubmitting}
                  className="min-h-[40px] px-4 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {resetSubmitting
                    ? lang === 'bn'
                      ? 'পাঠানো হচ্ছে...'
                      : 'Sending...'
                    : lang === 'bn'
                    ? 'রিসেট লিংক পাঠান'
                    : 'Send Reset Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TermsPrivacyModal
        open={showTermsModal}
        lang={lang}
        onAccept={() => {
          setAcceptedTerms(true);
          setAuthError('');
          setShowTermsModal(false);
        }}
        onClose={() => setShowTermsModal(false)}
      />

      {/* Google Account Linking Password Prompt (account-exists-with-different-credential) */}
      {pendingGoogleLink && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="pending-google-link-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] p-4 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn'
                    ? `একই অ্যাকাউন্টে ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'} যুক্ত করুন`
                    : `Connect ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'} to Your Account`}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setLinkPassword('');
                  setLinkError('');
                  cancelPendingGoogleLink();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn'
                ? `${pendingGoogleLink.email} ইমেইলে আগে থেকে পাসওয়ার্ড অ্যাকাউন্ট আছে। একই অ্যাকাউন্ট খুলতে ও ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'} যুক্ত করতে একবার আপনার অ্যাকাউন্টের পাসওয়ার্ড দিন।`
                : `An account with ${pendingGoogleLink.email} already exists. Enter your account password once to sign in and connect ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'} to the same account.`}
            </p>

            {linkError && (
              <div
                role="alert"
                data-testid="pending-google-link-error"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {linkError}
              </div>
            )}

            <form noValidate onSubmit={handlePendingGoogleLinkSubmit} className="space-y-3">
              <div className="relative">
                <input
                  type={showLinkPassword ? 'text' : 'password'}
                  data-testid="pending-google-link-password-input"
                  autoComplete="current-password"
                  value={linkPassword}
                  onChange={(e) => setLinkPassword(e.target.value)}
                  placeholder={lang === 'bn' ? 'অ্যাকাউন্টের পাসওয়ার্ড লিখুন' : 'Enter account password'}
                  className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
                <button
                  type="button"
                  onClick={() => setShowLinkPassword((v) => !v)}
                  aria-label={showLinkPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showLinkPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="pending-google-link-cancel-btn"
                  onClick={() => {
                    setLinkPassword('');
                    setLinkError('');
                    cancelPendingGoogleLink();
                  }}
                  className="w-full sm:w-auto min-h-[52px] px-4 rounded-[16px] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="pending-google-link-submit-btn"
                  disabled={linkSubmitting}
                  className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {linkSubmitting
                    ? lang === 'bn'
                      ? 'যুক্ত হচ্ছে...'
                      : 'Connecting...'
                    : lang === 'bn'
                    ? `লগইন ও ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'} যুক্ত করুন`
                    : `Sign in & Connect ${pendingGoogleLink.provider === 'facebook' ? 'Facebook' : 'Google'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Real Firebase 2FA Sign-In Challenge Modal (Only for Enrolled Users) */}
      {pendingMfaChallenge && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="pending-mfa-challenge-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] p-4 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 flex items-center justify-center">
                  <KeyRound className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                </div>
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'টু-ফ্যাক্টর কোড দিন' : 'Enter Two-Factor Code'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setMfaCode('');
                  setMfaError('');
                  cancelMfaSignIn();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'bn'
                ? `${pendingMfaChallenge.emailHint ? `${pendingMfaChallenge.emailHint} অ্যাকাউন্টে প্রবেশ করতে ` : ''}আপনার Authenticator অ্যাপের ৬ সংখ্যার কোডটি লিখুন।`
                : `Enter the 6-digit code from your authenticator app${pendingMfaChallenge.emailHint ? ` for ${pendingMfaChallenge.emailHint}` : ''}.`}
            </p>

            {mfaError && (
              <div
                role="alert"
                data-testid="pending-mfa-error"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                {mfaError}
              </div>
            )}

            <form noValidate onSubmit={handlePendingMfaSubmit} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                data-testid="pending-mfa-code-input"
                value={mfaCode}
                onChange={(e) => setMfaCode(sanitizeTotpCodeInput(e.target.value))}
                placeholder="123456"
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-center tracking-[0.25em] text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
              />

              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="pending-mfa-cancel-btn"
                  onClick={() => {
                    setMfaCode('');
                    setMfaError('');
                    cancelMfaSignIn();
                  }}
                  className="w-full sm:w-auto min-h-[52px] px-4 rounded-[16px] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="pending-mfa-submit-btn"
                  disabled={mfaSubmitting}
                  className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {mfaSubmitting
                    ? lang === 'bn'
                      ? 'যাচাই হচ্ছে...'
                      : 'Verifying...'
                    : lang === 'bn'
                    ? 'যাচাই ও লগইন'
                    : 'Verify & Sign In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
