import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useData, type StartedTotpEnrollment } from '../context/DataContext';
import {
  IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN,
  IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN,
  isValidTotpCode,
  sanitizeTotpCodeInput,
  validateChangePasswordInput,
  validateSetPasswordInput,
} from '../utils/authSecurityLogic';

export const LoginSecurityCard: React.FC = () => {
  const {
    user,
    lang,
    isDemoMode,
    loginMethodsState,
    mfaAvailability,
    refreshMfaAvailability,
    setAccountPassword,
    changeUserPassword,
    linkGoogleAccount,
    unlinkGoogleAccount,
    startTotpEnrollment,
    confirmTotpEnrollment,
    disableTotpEnrollment,
    sendVerificationEmailToCurrentUser,
  } = useData();

  const isBn = lang === 'bn';

  // Google connect / disconnect feedback & optional reauth state
  const [googleBusy, setGoogleBusy] = useState(false);
  const [showUnlinkReauth, setShowUnlinkReauth] = useState(false);
  const [unlinkReauthPassword, setUnlinkReauthPassword] = useState('');
  const [showUnlinkPassword, setShowUnlinkPassword] = useState(false);

  // Set Password / Change Password form state
  const [passwordFormMode, setPasswordFormMode] = useState<'closed' | 'set' | 'change'>('closed');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);

  // 2FA (Firebase TOTP) enrollment & disable state
  const [totpEnrollData, setTotpEnrollData] = useState<StartedTotpEnrollment | null>(null);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [secretCopied, setSecretCopied] = useState(false);
  const [showEnrollReauthPrompt, setShowEnrollReauthPrompt] = useState(false);
  const [enrollReauthPassword, setEnrollReauthPassword] = useState('');
  const [showEnrollReauthPass, setShowEnrollReauthPass] = useState(false);

  const [showDisableMfaPrompt, setShowDisableMfaPrompt] = useState(false);
  const [disableMfaPassword, setDisableMfaPassword] = useState('');
  const [showDisableMfaPass, setShowDisableMfaPass] = useState(false);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [verifyEmailBusy, setVerifyEmailBusy] = useState(false);

  // Shared honest card feedback
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    void refreshMfaAvailability();
  }, [refreshMfaAvailability, user?.uid, isDemoMode, loginMethodsState.isTotpEnrolled]);

  const resetFeedback = () => {
    setStatusMessage('');
    setErrorMessage('');
  };

  const resetPasswordForm = () => {
    setPasswordFormMode('closed');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPass(false);
    setShowNewPass(false);
    setShowConfirmPass(false);
  };

  const handleLinkGoogle = async () => {
    resetFeedback();
    setGoogleBusy(true);
    try {
      await linkGoogleAccount();
      setStatusMessage(
        isBn ? 'Google অ্যাকাউন্ট সফলভাবে সংযুক্ত হয়েছে।' : 'Google account connected.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleUnlinkGoogle = async (reauthPassword?: string) => {
    resetFeedback();
    setGoogleBusy(true);
    try {
      await unlinkGoogleAccount(reauthPassword);
      setShowUnlinkReauth(false);
      setUnlinkReauthPassword('');
      setStatusMessage(
        isBn ? 'Google সংযোগ বিচ্ছিন্ন করা হয়েছে।' : 'Google account disconnected.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'AUTH_REQUIRES_RECENT_LOGIN') {
        setShowUnlinkReauth(true);
        setErrorMessage(
          isBn
            ? 'নিরাপত্তার জন্য আপনার বর্তমান পাসওয়ার্ড দিয়ে নিশ্চিত করুন।'
            : 'Please enter your current password to confirm.'
        );
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmitPasswordForm = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();

    if (passwordFormMode === 'set') {
      const check = validateSetPasswordInput({ newPassword, confirmPassword });
      if (!check.valid) {
        setErrorMessage(isBn ? check.errorBn || '' : check.errorEn || '');
        return;
      }
      setPasswordBusy(true);
      try {
        await setAccountPassword(newPassword);
        resetPasswordForm();
        setStatusMessage(
          isBn
            ? 'পাসওয়ার্ড সেট করা হয়েছে। এখন ইমেইল ও পাসওয়ার্ড দিয়েও লগইন করতে পারবেন।'
            : 'Password set successfully. You can now sign in with email and password too.'
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setPasswordBusy(false);
      }
      return;
    }

    if (passwordFormMode === 'change') {
      const check = validateChangePasswordInput({
        requiresCurrentPassword: true,
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (!check.valid) {
        setErrorMessage(isBn ? check.errorBn || '' : check.errorEn || '');
        return;
      }
      setPasswordBusy(true);
      try {
        await changeUserPassword(currentPassword, newPassword);
        resetPasswordForm();
        setStatusMessage(
          isBn ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।' : 'Password changed successfully.'
        );
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      } finally {
        setPasswordBusy(false);
      }
    }
  };

  const handleStartTotp = async (reauthPassword?: string) => {
    resetFeedback();
    setMfaBusy(true);
    try {
      const started = await startTotpEnrollment(reauthPassword);
      const qrData = await QRCode.toDataURL(started.qrCodeUrl, {
        width: 192,
        margin: 1,
      });
      setTotpEnrollData(started);
      setTotpQrDataUrl(qrData);
      setTotpCode('');
      setShowEnrollReauthPrompt(false);
      setEnrollReauthPassword('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg === 'AUTH_REQUIRES_RECENT_LOGIN') {
        setShowEnrollReauthPrompt(true);
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpEnrollData) return;
    resetFeedback();
    if (!isValidTotpCode(totpCode)) {
      setErrorMessage(
        isBn
          ? 'Authenticator অ্যাপের ৬ সংখ্যার কোডটি লিখুন।'
          : 'Enter the 6-digit code from your authenticator app.'
      );
      return;
    }
    setMfaBusy(true);
    try {
      await confirmTotpEnrollment(totpEnrollData.secret, totpCode);
      setTotpEnrollData(null);
      setTotpQrDataUrl('');
      setTotpCode('');
      setStatusMessage(
        isBn ? '2FA সফলভাবে চালু করা হয়েছে।' : 'Two-factor authentication is now enabled.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmDisableMfa = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    resetFeedback();
    const factorUid = loginMethodsState.enrolledTotpFactors[0]?.uid;
    if (!factorUid) return;
    if (loginMethodsState.hasPassword && !disableMfaPassword) {
      setErrorMessage(
        isBn ? 'অনুগ্রহ করে বর্তমান পাসওয়ার্ড লিখুন।' : 'Please enter your current password.'
      );
      return;
    }
    setMfaBusy(true);
    try {
      await disableTotpEnrollment(
        factorUid,
        loginMethodsState.hasPassword ? disableMfaPassword : undefined
      );
      setShowDisableMfaPrompt(false);
      setDisableMfaPassword('');
      setStatusMessage(
        isBn ? '2FA বন্ধ করা হয়েছে।' : 'Two-factor authentication has been turned off.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    resetFeedback();
    setVerifyEmailBusy(true);
    try {
      await sendVerificationEmailToCurrentUser();
      setStatusMessage(
        isBn
          ? 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইমেইল যাচাই করে পেজ রিফ্রেশ করুন।'
          : 'Verification email sent. Verify your email then reload.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifyEmailBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!totpEnrollData?.secretKey || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(totpEnrollData.secretKey);
      setSecretCopied(true);
      window.setTimeout(() => setSecretCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const displayEmail =
    loginMethodsState.email ||
    (user?.email && !user.email.endsWith('@shromiksathi.app') ? user.email : '') ||
    '—';

  const mfaDisabledNote =
    mfaAvailability.reason === 'unverified_email' || mfaAvailability.reason === 'offline'
      ? isBn
        ? mfaAvailability.noteBn
        : mfaAvailability.noteEn
      : isBn
      ? IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN
      : IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN;

  const canInteractWith2FA =
    !isDemoMode &&
    Boolean(user) &&
    (mfaAvailability.available || loginMethodsState.isTotpEnrolled);

  return (
    <section
      data-testid="login-security-card"
      aria-labelledby="login-security-card-title"
      className="w-full max-w-[560px] mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] p-4 shadow-xs space-y-4"
    >
      {/* Header: Title Only (no extra subtitles) */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200/70 dark:border-emerald-800/70 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4.5 h-4.5 text-[#059669] dark:text-emerald-400" />
          </div>
          <h3
            id="login-security-card-title"
            data-testid="login-security-heading"
            className="text-base font-extrabold text-slate-900 dark:text-white truncate"
          >
            {isBn ? 'লগইন ও নিরাপত্তা' : 'Login & Security'}
          </h3>
        </div>
      </div>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div
          role="status"
          data-testid="security-status-banner"
          className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          data-testid="security-error-banner"
          className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Account Email Row */}
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBn ? 'অ্যাকাউন্ট ইমেইল' : 'Account Email'}
            </span>
            <p
              data-testid="security-account-email"
              className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate"
            >
              {displayEmail}
            </p>
          </div>
        </div>
      </div>

      {/* Truthful Login Methods List */}
      <div className="space-y-2.5">
        {/* 1. Google Login Method */}
        <div
          data-testid="security-method-google"
          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-center justify-between sm:justify-start gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                <span className="text-sm font-bold text-slate-900 dark:text-white">Google</span>
              </div>
              <span
                data-testid="security-google-status"
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                  loginMethodsState.hasGoogle
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {isBn
                  ? loginMethodsState.googleStatusLabelBn
                  : loginMethodsState.googleStatusLabelEn}
              </span>
            </div>

            {!isDemoMode && user && (
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {loginMethodsState.canLinkGoogle ? (
                  <button
                    type="button"
                    data-testid="connect-google-btn"
                    disabled={googleBusy}
                    onClick={handleLinkGoogle}
                    className="w-full sm:w-auto min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    {googleBusy
                      ? isBn
                        ? 'যুক্ত হচ্ছে...'
                        : 'Connecting...'
                      : isBn
                      ? 'যুক্ত করুন'
                      : 'Connect Google'}
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="disconnect-google-btn"
                    disabled={!loginMethodsState.canUnlinkGoogle || googleBusy}
                    onClick={() => handleUnlinkGoogle()}
                    title={
                      !loginMethodsState.canUnlinkGoogle
                        ? isBn
                          ? 'Google সরাতে আগে পাসওয়ার্ড সেট করুন'
                          : 'Set a password before disconnecting Google'
                        : undefined
                    }
                    className={`w-full sm:w-auto min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border text-xs font-bold transition-colors ${
                      loginMethodsState.canUnlinkGoogle
                        ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-70'
                    }`}
                  >
                    {googleBusy
                      ? isBn
                        ? 'সরিয়ে নেওয়া হচ্ছে...'
                        : 'Disconnecting...'
                      : isBn
                      ? 'সংযোগ বিচ্ছিন্ন করুন'
                      : 'Disconnect'}
                  </button>
                )}
              </div>
            )}
          </div>

          {showUnlinkReauth && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void handleUnlinkGoogle(unlinkReauthPassword);
              }}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
            >
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                {isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
              </label>
              <div className="relative">
                <input
                  type={showUnlinkPassword ? 'text' : 'password'}
                  data-testid="unlink-reauth-password-input"
                  value={unlinkReauthPassword}
                  onChange={(e) => setUnlinkReauthPassword(e.target.value)}
                  placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                  className="w-full min-h-[46px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
                <button
                  type="button"
                  onClick={() => setShowUnlinkPassword((v) => !v)}
                  aria-label={showUnlinkPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showUnlinkPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowUnlinkReauth(false);
                    setUnlinkReauthPassword('');
                    setErrorMessage('');
                  }}
                  className="w-full sm:w-auto min-h-[52px] px-4 rounded-[16px] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={googleBusy}
                  className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {isBn ? 'নিশ্চিত ও বিচ্ছিন্ন করুন' : 'Confirm & Disconnect'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 2. Email + Password Login Method */}
        <div
          data-testid="security-method-password"
          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <KeyRound className="w-4.5 h-4.5 text-[#059669] dark:text-emerald-400 shrink-0" />
              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {isBn ? 'ইমেইল ও পাসওয়ার্ড' : 'Email + Password'}
              </span>
            </div>
            <span
              data-testid="security-password-status"
              className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                loginMethodsState.hasPassword
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {isBn
                ? loginMethodsState.passwordStatusLabelBn
                : loginMethodsState.passwordStatusLabelEn}
            </span>
          </div>

          {passwordFormMode === 'closed' ? (
            !isDemoMode &&
            user && (
              <button
                type="button"
                data-testid={
                  loginMethodsState.hasPassword ? 'open-change-password-btn' : 'open-set-password-btn'
                }
                onClick={() => {
                  resetFeedback();
                  setPasswordFormMode(loginMethodsState.hasPassword ? 'change' : 'set');
                }}
                className="w-full min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {loginMethodsState.hasPassword
                    ? isBn
                      ? 'পাসওয়ার্ড বদলান'
                      : 'Change Password'
                    : isBn
                    ? 'পাসওয়ার্ড সেট করুন'
                    : 'Set Password'}
                </span>
              </button>
            )
          ) : (
            <form
              noValidate
              data-testid="security-password-form"
              onSubmit={handleSubmitPasswordForm}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
            >
              {passwordFormMode === 'change' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPass ? 'text' : 'password'}
                      data-testid="security-current-password-input"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                      className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                    <button
                      type="button"
                      data-testid="toggle-security-current-pass"
                      onClick={() => setShowCurrentPass((v) => !v)}
                      aria-label={showCurrentPass ? 'Hide current password' : 'Show current password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                </label>
                <div className="relative">
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    data-testid="security-new-password-input"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={
                      isBn ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড লিখুন' : 'Minimum 6 characters'
                    }
                    className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                  <button
                    type="button"
                    data-testid="toggle-security-new-pass"
                    onClick={() => setShowNewPass((v) => !v)}
                    aria-label={showNewPass ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    data-testid="security-confirm-password-input"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={isBn ? 'নতুন পাসওয়ার্ড আবার লিখুন' : 'Re-enter password'}
                    className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                  />
                  <button
                    type="button"
                    data-testid="toggle-security-confirm-pass"
                    onClick={() => setShowConfirmPass((v) => !v)}
                    aria-label={showConfirmPass ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="cancel-security-password-btn"
                  onClick={() => {
                    resetFeedback();
                    resetPasswordForm();
                  }}
                  className="w-full sm:w-auto min-h-[52px] px-5 rounded-[16px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="submit-security-password-btn"
                  disabled={passwordBusy}
                  className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    {passwordBusy
                      ? isBn
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : passwordFormMode === 'set'
                      ? isBn
                        ? 'পাসওয়ার্ড সেট করুন'
                        : 'Set Password'
                      : isBn
                      ? 'পাসওয়ার্ড বদলান'
                      : 'Change Password'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 3. Real Firebase 2FA (TOTP Authenticator) */}
        <div
          data-testid="security-method-2fa"
          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="w-4.5 h-4.5 text-[#059669] dark:text-emerald-400 shrink-0" />
              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {isBn ? 'টু-ফ্যাক্টর অথেনটিকেশন (2FA)' : 'Two-Factor Authentication (2FA)'}
              </span>
            </div>

            {!canInteractWith2FA ? (
              <button
                type="button"
                role="switch"
                aria-checked={false}
                aria-disabled="true"
                disabled
                data-testid="security-2fa-disabled-toggle"
                className="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-slate-200 dark:bg-slate-800 cursor-not-allowed opacity-70"
              >
                <span className="inline-block h-5 w-5 translate-x-1 rounded-full bg-white dark:bg-slate-500 shadow-2xs" />
              </button>
            ) : (
              <span
                data-testid="security-2fa-status"
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                  loginMethodsState.isTotpEnrolled
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 text-[#059669] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {loginMethodsState.isTotpEnrolled
                  ? isBn
                    ? 'চালু আছে'
                    : 'Enabled'
                  : isBn
                  ? 'বন্ধ আছে'
                  : 'Off'}
              </span>
            )}
          </div>

          {!canInteractWith2FA ? (
            <div className="space-y-2.5">
              <p
                data-testid="security-2fa-unavailable-note"
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl px-3 py-2.5 leading-relaxed"
              >
                {mfaDisabledNote}
              </p>
              {mfaAvailability.reason === 'unverified_email' && (
                <button
                  type="button"
                  data-testid="security-send-verification-email-btn"
                  disabled={verifyEmailBusy}
                  onClick={handleSendVerificationEmail}
                  className="w-full min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                >
                  {verifyEmailBusy
                    ? isBn
                      ? 'পাঠানো হচ্ছে...'
                      : 'Sending...'
                    : isBn
                    ? 'ভেরিফিকেশন ইমেইল পাঠান'
                    : 'Send Verification Email'}
                </button>
              )}
            </div>
          ) : !loginMethodsState.isTotpEnrolled ? (
            <>
              {!totpEnrollData && !showEnrollReauthPrompt && (
                <button
                  type="button"
                  data-testid="enable-2fa-btn"
                  disabled={mfaBusy}
                  onClick={() => handleStartTotp()}
                  className="w-full min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {mfaBusy
                      ? isBn
                        ? 'প্রস্তুত হচ্ছে...'
                        : 'Preparing...'
                      : isBn
                      ? '2FA চালু করুন'
                      : 'Enable 2FA'}
                  </span>
                </button>
              )}

              {showEnrollReauthPrompt && !totpEnrollData && (
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleStartTotp(enrollReauthPassword);
                  }}
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showEnrollReauthPass ? 'text' : 'password'}
                      value={enrollReauthPassword}
                      onChange={(e) => setEnrollReauthPassword(e.target.value)}
                      placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                      className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEnrollReauthPass((v) => !v)}
                      aria-label={showEnrollReauthPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showEnrollReauthPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="flex flex-col-reverse sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowEnrollReauthPrompt(false);
                        setEnrollReauthPassword('');
                      }}
                      className="w-full sm:w-auto min-h-[52px] px-4 rounded-[16px] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={mfaBusy}
                      className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                    >
                      {isBn ? 'QR কোড তৈরি করুন' : 'Continue'}
                    </button>
                  </div>
                </form>
              )}

              {totpEnrollData && (
                <form
                  noValidate
                  data-testid="totp-enroll-form"
                  onSubmit={handleConfirmTotp}
                  className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  {totpQrDataUrl && (
                    <div className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <img
                        src={totpQrDataUrl}
                        alt={isBn ? '2FA QR কোড' : '2FA QR Code'}
                        className="w-44 h-44 rounded-xl bg-white p-2"
                      />
                      <div className="flex items-center gap-2 w-full justify-center">
                        <code className="text-[11px] font-mono bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 break-all">
                          {totpEnrollData.secretKey}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopySecret}
                          aria-label={isBn ? 'কপি করুন' : 'Copy secret'}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer shrink-0"
                        >
                          {secretCopied ? (
                            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {isBn ? '৬ সংখ্যার Authenticator কোড' : '6-Digit Authenticator Code'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      data-testid="totp-enroll-code-input"
                      value={totpCode}
                      onChange={(e) => setTotpCode(sanitizeTotpCodeInput(e.target.value))}
                      placeholder="123456"
                      className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-center tracking-[0.25em] text-base font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTotpEnrollData(null);
                        setTotpQrDataUrl('');
                        setTotpCode('');
                        setErrorMessage('');
                      }}
                      className="w-full sm:w-auto min-h-[52px] px-5 rounded-[16px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      data-testid="totp-enroll-confirm-btn"
                      disabled={mfaBusy}
                      className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                    >
                      {mfaBusy
                        ? isBn
                          ? 'যাচাই হচ্ছে...'
                          : 'Verifying...'
                        : isBn
                        ? 'যাচাই ও 2FA চালু করুন'
                        : 'Verify & Enable 2FA'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {!showDisableMfaPrompt ? (
                <button
                  type="button"
                  data-testid="disable-2fa-open-btn"
                  onClick={() => {
                    resetFeedback();
                    setShowDisableMfaPrompt(true);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-[16px] border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {isBn ? '2FA বন্ধ করুন' : 'Turn Off 2FA'}
                </button>
              ) : (
                <form
                  noValidate
                  data-testid="disable-2fa-form"
                  onSubmit={handleConfirmDisableMfa}
                  className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3"
                >
                  {loginMethodsState.hasPassword && (
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        {isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                      </label>
                      <div className="relative">
                        <input
                          type={showDisableMfaPass ? 'text' : 'password'}
                          data-testid="disable-2fa-password-input"
                          value={disableMfaPassword}
                          onChange={(e) => setDisableMfaPassword(e.target.value)}
                          placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                          className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowDisableMfaPass((v) => !v)}
                          aria-label={showDisableMfaPass ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showDisableMfaPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDisableMfaPrompt(false);
                        setDisableMfaPassword('');
                        setErrorMessage('');
                      }}
                      className="w-full sm:w-auto min-h-[52px] px-5 rounded-[16px] border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {isBn ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      data-testid="confirm-disable-2fa-btn"
                      disabled={mfaBusy}
                      className="w-full sm:flex-1 min-h-[52px] px-5 rounded-[16px] bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                    >
                      {mfaBusy
                        ? isBn
                          ? 'যাচাই হচ্ছে...'
                          : 'Verifying...'
                        : loginMethodsState.hasPassword
                        ? isBn
                          ? 'যাচাই করে 2FA বন্ধ করুন'
                          : 'Verify & Turn Off 2FA'
                        : isBn
                        ? 'Google দিয়ে যাচাই করে 2FA বন্ধ করুন'
                        : 'Verify with Google & Turn Off 2FA'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
