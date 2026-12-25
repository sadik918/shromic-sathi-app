import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useData, type StartedTotpEnrollment } from '../context/DataContext';
import {
  IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN,
  IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_EN,
  evaluatePasswordStrength,
  isValidTotpCode,
  sanitizeTotpCodeInput,
  validateChangePasswordInput,
  validateSetPasswordInput,
  validateTransferEmailInput,
} from '../utils/authSecurityLogic';

export interface LoginSecurityEvent {
  action:
    | 'google_linked'
    | 'google_unlinked'
    | 'password_set'
    | 'password_changed'
    | 'email_transfer_requested'
    | 'email_transfer_completed'
    | 'email_transfer_cancelled'
    | 'totp_enabled'
    | 'totp_disabled'
    | 'password_reset_sent'
    | 'verification_email_sent';
  outcome: 'success' | 'failed';
  reason: string;
}

export interface LoginSecurityCardProps {
  fullWidth?: boolean;
  contextNote?: string;
  roleLabel?: string;
  disableForgotPasswordLink?: boolean;
  onSecurityEvent?: (event: LoginSecurityEvent) => void;
}

export const LoginSecurityCard: React.FC<LoginSecurityCardProps> = ({
  fullWidth = false,
  contextNote,
  roleLabel,
  disableForgotPasswordLink = false,
  onSecurityEvent,
}) => {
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
    sendPasswordReset,
    pendingEmailTransfer,
    requestAccountEmailTransfer,
    checkEmailTransferVerified,
    cancelPendingEmailTransfer,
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

  // Account transfer to another Gmail state
  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferNewEmail, setTransferNewEmail] = useState('');
  const [transferPassword, setTransferPassword] = useState('');
  const [showTransferPassword, setShowTransferPassword] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [completedTransferEmail, setCompletedTransferEmail] = useState('');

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
      onSecurityEvent?.({
        action: 'google_linked',
        outcome: 'success',
        reason: 'Linked Google sign-in provider to current account (same UID).',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
      onSecurityEvent?.({
        action: 'google_linked',
        outcome: 'failed',
        reason: 'Google linking stopped or failed.',
      });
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
      onSecurityEvent?.({
        action: 'google_unlinked',
        outcome: 'success',
        reason: 'Disconnected Google sign-in provider while keeping password login active.',
      });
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
        onSecurityEvent?.({
          action: 'google_unlinked',
          outcome: 'failed',
          reason: 'Google unlink stopped or failed.',
        });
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
        onSecurityEvent?.({
          action: 'password_set',
          outcome: 'success',
          reason: 'Enabled email/password login method on current account (no secret logged).',
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
        onSecurityEvent?.({
          action: 'password_set',
          outcome: 'failed',
          reason: 'Password setup failed (no secret logged).',
        });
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
        onSecurityEvent?.({
          action: 'password_changed',
          outcome: 'success',
          reason: 'Updated account password after re-authentication (no secret logged).',
        });
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
        onSecurityEvent?.({
          action: 'password_changed',
          outcome: 'failed',
          reason: 'Password change failed (no secret logged).',
        });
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
      onSecurityEvent?.({
        action: 'totp_enabled',
        outcome: 'success',
        reason: 'Enabled Firebase TOTP two-factor authentication.',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      onSecurityEvent?.({
        action: 'totp_enabled',
        outcome: 'failed',
        reason: '2FA enrollment verification failed.',
      });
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
      onSecurityEvent?.({
        action: 'totp_disabled',
        outcome: 'success',
        reason: 'Disabled Firebase TOTP two-factor authentication.',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      onSecurityEvent?.({
        action: 'totp_disabled',
        outcome: 'failed',
        reason: '2FA disable failed.',
      });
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

  const handleForgotPasswordFromCard = async () => {
    resetFeedback();
    if (!displayEmail || displayEmail === '—') {
      setErrorMessage(
        isBn
          ? 'রিসেট লিংক পাঠাতে বৈধ ইমেইল ঠিকানা প্রয়োজন।'
          : 'A valid account email is required to send a reset link.'
      );
      return;
    }
    setPasswordBusy(true);
    try {
      const res = await sendPasswordReset(displayEmail);
      setStatusMessage(isBn ? res.messageBn : res.messageEn);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSubmitEmailTransfer = async (useGoogleReauth: boolean) => {
    resetFeedback();
    setCompletedTransferEmail('');
    const validation = validateTransferEmailInput({
      currentEmail: displayEmail === '—' ? '' : displayEmail,
      newEmail: transferNewEmail,
      requireGmail: true,
    });
    if (!validation.valid) {
      setErrorMessage(isBn ? validation.errorBn || '' : validation.errorEn || '');
      return;
    }
    if (!useGoogleReauth && !transferPassword) {
      setErrorMessage(
        isBn
          ? 'নিরাপত্তার জন্য বর্তমান পাসওয়ার্ড লিখুন অথবা Google দিয়ে যাচাই করুন।'
          : 'Please enter your current password or verify with Google.'
      );
      return;
    }
    setTransferBusy(true);
    try {
      const sentTo = await requestAccountEmailTransfer({
        newEmail: validation.normalizedEmail,
        reauthPassword: useGoogleReauth ? undefined : transferPassword,
        reauthWithGoogle: useGoogleReauth,
      });
      setTransferPassword('');
      setShowTransferForm(false);
      setStatusMessage(
        isBn
          ? `ভেরিফিকেশন লিংক পাঠানো হয়েছে: ${sentTo}। ওই Gmail-এর ইনবক্স/স্প্যামে গিয়ে লিংকে ক্লিক করার পর নিচের "যাচাই সম্পন্ন হয়েছে" বাটনে চাপুন।`
          : `Verification link sent to ${sentTo}. Click the link in your new Gmail inbox/spam, then press "Check Verification".`
      );
      onSecurityEvent?.({
        action: 'email_transfer_requested',
        outcome: 'success',
        reason: 'Sent verification email to transfer account to a new Gmail address.',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      onSecurityEvent?.({
        action: 'email_transfer_requested',
        outcome: 'failed',
        reason: 'Gmail transfer request stopped or failed (no account merged or deleted).',
      });
    } finally {
      setTransferBusy(false);
    }
  };

  const handleCheckEmailTransfer = async () => {
    resetFeedback();
    setTransferBusy(true);
    try {
      const result = await checkEmailTransferVerified();
      if (result.status === 'completed') {
        setCompletedTransferEmail(result.email);
        setTransferNewEmail('');
        setStatusMessage(
          isBn
            ? `অ্যাকাউন্ট সফলভাবে ${result.email} ঠিকানায় স্থানান্তরিত হয়েছে! আপনার সব ডেটা ও UID অক্ষত আছে।`
            : `Account successfully transferred to ${result.email}! Your UID and all saved data remain intact.`
        );
        onSecurityEvent?.({
          action: 'email_transfer_completed',
          outcome: 'success',
          reason: 'Completed verified Gmail transfer while preserving UID and role.',
        });
      } else {
        setErrorMessage(
          isBn
            ? 'এখনও নতুন Gmail যাচাই সম্পন্ন হয়নি। ইনবক্স বা স্প্যাম ফোল্ডারের লিংকে ক্লিক করে আবার চেষ্টা করুন।'
            : 'Verification is still pending. Please click the link sent to your new Gmail and try again.'
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      onSecurityEvent?.({
        action: 'email_transfer_completed',
        outcome: 'failed',
        reason: 'Gmail transfer verification check failed.',
      });
    } finally {
      setTransferBusy(false);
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
  const passwordStrength = evaluatePasswordStrength(newPassword);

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
      className={`w-full ${
        fullWidth ? '' : 'max-w-[560px] mx-auto'
      } bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[20px] p-4 sm:p-5 shadow-xs space-y-4`}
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

      {contextNote && (
        <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 text-xs font-semibold text-emerald-900 dark:text-emerald-200 leading-relaxed">
          {contextNote}
        </div>
      )}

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

      {/* Account Email + Role Row */}
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isBn ? 'অ্যাকাউন্ট ইমেইল' : 'Account Email'}
            </span>
            <p
              data-testid="security-account-email"
              className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-all"
            >
              {displayEmail}
            </p>
          </div>
        </div>
        {roleLabel && (
          <span
            data-testid="security-account-role"
            className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold shrink-0"
          >
            {roleLabel}
          </span>
        )}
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
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900 dark:text-white">Google</span>
                  {loginMethodsState.hasGoogle && loginMethodsState.googleEmail && (
                    <span
                      data-testid="security-google-email"
                      className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 break-all"
                    >
                      {loginMethodsState.googleEmail}
                    </span>
                  )}
                </div>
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
                    className="w-full sm:w-auto min-h-[48px] px-5 rounded-[16px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    {googleBusy
                      ? isBn
                        ? 'যুক্ত হচ্ছে...'
                        : 'Connecting...'
                      : isBn
                      ? 'Google যুক্ত করুন'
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
                    className={`w-full sm:w-auto min-h-[48px] px-4 rounded-xl border text-xs font-bold transition-colors ${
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

          {!isDemoMode && user && loginMethodsState.hasGoogle && !loginMethodsState.canUnlinkGoogle && (
            <p
              data-testid="security-last-method-note"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              {isBn
                ? 'কমপক্ষে একটি লগইন মাধ্যম থাকতে হবে। Google সরাতে আগে পাসওয়ার্ড সেট করুন।'
                : 'At least one login method must remain. Set a password before disconnecting Google.'}
            </p>
          )}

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
                  {!disableForgotPasswordLink ? (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        data-testid="security-forgot-password-btn"
                        disabled={passwordBusy}
                        onClick={() => void handleForgotPasswordFromCard()}
                        className="text-xs font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {isBn ? 'পাসওয়ার্ড ভুলে গেছেন? রিসেট লিংক পাঠান' : 'Forgot password? Send reset link'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {isBn
                        ? 'অ্যাডমিন পাসওয়ার্ড বদলাতে বর্তমান পাসওয়ার্ড দিয়ে যাচাই বাধ্যতামূলক। ভুলে গেলে মালিককে Firebase Console থেকে রিসেট করতে বলুন।'
                        : 'Current password verification is required for admin password changes. Use Firebase Console if forgotten.'}
                    </p>
                  )}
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
                {passwordStrength.level !== 'empty' && (
                  <div
                    data-testid="security-password-strength"
                    className="space-y-1 pt-0.5"
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((step) => (
                        <span
                          key={step}
                          className={`h-1.5 rounded-full transition-colors ${
                            passwordStrength.score >= step
                              ? passwordStrength.level === 'strong'
                                ? 'bg-emerald-600'
                                : passwordStrength.level === 'medium'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <p
                      className={`text-[11px] font-bold ${
                        passwordStrength.level === 'strong'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : passwordStrength.level === 'medium'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {isBn
                        ? `পাসওয়ার্ডের শক্তি: ${passwordStrength.labelBn}`
                        : `Strength: ${passwordStrength.labelEn}`}
                    </p>
                  </div>
                )}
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

        {/* 4. Account Transfer to Another Gmail */}
        <div
          data-testid="security-email-transfer-section"
          className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
        >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <ArrowRightLeft className="w-4.5 h-4.5 text-[#059669] dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {isBn
                    ? 'অ্যাকাউন্ট অন্য Gmail-এ স্থানান্তর'
                    : 'Transfer Account to Another Gmail'}
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {isBn
                    ? 'নতুন Gmail যাচাই করার পরেই ইমেইল বদলাবে। আপনার UID ও বেতন, হাজিরা, খরচ এবং কাগজপত্র সব অক্ষত থাকবে।'
                    : 'Email updates only after verifying the new Gmail link. Your UID and all salary, attendance, expense, and vault records stay intact.'}
                </p>
              </div>
            </div>
          </div>

          {completedTransferEmail && (
            <div
              role="status"
              data-testid="email-transfer-success-banner"
              className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 space-y-1 leading-relaxed"
            >
              <p className="font-bold">
                {isBn
                  ? `সফলভাবে স্থানান্তরিত হয়েছে: ${completedTransferEmail}`
                  : `Successfully transferred to: ${completedTransferEmail}`}
              </p>
              <p>
                {isBn
                  ? 'পুরোনো ইমেইল দিয়ে আর লগইন করা যাবে না। নতুন Gmail দিয়ে Google লগইন করতে প্রয়োজনে উপরের Google অংশে সংযোগ আপডেট করুন।'
                  : 'The old email can no longer sign in. If Google was linked to the old Gmail, update the Google link above to match the new Gmail.'}
              </p>
            </div>
          )}

          {pendingEmailTransfer ? (
            <div
              data-testid="email-transfer-pending-panel"
              className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 space-y-3"
            >
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 leading-relaxed">
                {isBn
                  ? `যাচাই বাকি: ${pendingEmailTransfer} ঠিকানায় ভেরিফিকেশন লিংক পাঠানো হয়েছে। লিংকে ক্লিক না করা পর্যন্ত বর্তমান ইমেইল অপরিবর্তিত থাকবে।`
                  : `Verification pending for ${pendingEmailTransfer}. Your current email remains unchanged until you click the verification link.`}
              </p>
              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="cancel-pending-transfer-btn"
                  disabled={transferBusy}
                  onClick={() => {
                    cancelPendingEmailTransfer();
                    resetFeedback();
                  }}
                  className="w-full sm:w-auto min-h-[48px] px-4 rounded-[14px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  data-testid="check-email-transfer-btn"
                  disabled={transferBusy}
                  onClick={() => void handleCheckEmailTransfer()}
                  className="w-full sm:flex-1 min-h-[48px] px-4 rounded-[14px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${transferBusy ? 'animate-spin' : ''}`} />
                  <span>
                    {transferBusy
                      ? isBn
                        ? 'যাচাই হচ্ছে...'
                        : 'Checking...'
                      : isBn
                      ? 'যাচাই সম্পন্ন হয়েছে — আপডেট করুন'
                      : 'Check Verification'}
                  </span>
                </button>
              </div>
            </div>
          ) : isDemoMode || !user ? (
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl px-3 py-2.5">
              {isBn
                ? 'টেস্ট/ডেমো মোডে ইমেইল স্থানান্তর বন্ধ আছে। আসল অ্যাকাউন্টে লগইন করলে এটি ব্যবহার করতে পারবেন।'
                : 'Email transfer is disabled in demo mode. Sign in with a real account to use this.'}
            </p>
          ) : !showTransferForm ? (
            <button
              type="button"
              data-testid="open-email-transfer-btn"
              onClick={() => {
                resetFeedback();
                setCompletedTransferEmail('');
                setShowTransferForm(true);
              }}
              className="w-full min-h-[48px] px-4 rounded-[14px] border border-[#059669]/40 bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 text-[#064E3B] dark:text-emerald-300 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              <span>
                {isBn
                  ? 'নতুন Gmail-এ স্থানান্তর শুরু করুন'
                  : 'Start Gmail Transfer'}
              </span>
            </button>
          ) : (
            <form
              noValidate
              data-testid="email-transfer-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitEmailTransfer(!loginMethodsState.hasPassword);
              }}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  {isBn ? 'নতুন Gmail ঠিকানা' : 'New Gmail Address'}
                </label>
                <input
                  type="email"
                  data-testid="email-transfer-new-input"
                  value={transferNewEmail}
                  onChange={(e) => setTransferNewEmail(e.target.value)}
                  placeholder="newname@gmail.com"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                />
              </div>

              {loginMethodsState.hasPassword && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {isBn
                      ? 'পরিচয় নিশ্চিত করতে বর্তমান পাসওয়ার্ড'
                      : 'Current Password (for re-authentication)'}
                  </label>
                  <div className="relative">
                    <input
                      type={showTransferPassword ? 'text' : 'password'}
                      data-testid="email-transfer-password-input"
                      autoComplete="current-password"
                      value={transferPassword}
                      onChange={(e) => setTransferPassword(e.target.value)}
                      placeholder={isBn ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
                      className="w-full min-h-[48px] pl-3.5 pr-11 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#059669]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTransferPassword((v) => !v)}
                      aria-label={showTransferPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showTransferPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {isBn
                  ? 'নতুন Gmail-এ ইতিমধ্যে কোনো অ্যাকাউন্ট থাকলে স্থানান্তর বন্ধ হবে — কোনো অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে একত্র বা মুছে ফেলা হবে না।'
                  : 'If an account already exists for the new Gmail, the transfer stops safely — accounts are never merged or deleted automatically.'}
              </p>

              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="cancel-email-transfer-btn"
                  disabled={transferBusy}
                  onClick={() => {
                    setShowTransferForm(false);
                    setTransferNewEmail('');
                    setTransferPassword('');
                    resetFeedback();
                  }}
                  className="w-full sm:w-auto min-h-[48px] px-4 rounded-[14px] border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </button>
                {loginMethodsState.hasPassword && (
                  <button
                    type="submit"
                    data-testid="submit-email-transfer-btn"
                    disabled={transferBusy}
                    className="w-full sm:flex-1 min-h-[48px] px-4 rounded-[14px] bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                  >
                    {transferBusy
                      ? isBn
                        ? 'পাঠানো হচ্ছে...'
                        : 'Sending...'
                      : isBn
                      ? 'ভেরিফিকেশন লিংক পাঠান'
                      : 'Send Verification Link'}
                  </button>
                )}
                {loginMethodsState.hasGoogle && (
                  <button
                    type="button"
                    data-testid="submit-email-transfer-google-btn"
                    disabled={transferBusy}
                    onClick={() => void handleSubmitEmailTransfer(true)}
                    className="w-full sm:flex-1 min-h-[48px] px-4 rounded-[14px] border border-emerald-600 text-[#064E3B] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 disabled:opacity-60 text-sm font-bold cursor-pointer"
                  >
                    {isBn ? 'Google দিয়ে যাচাই ও পাঠান' : 'Verify with Google & Send'}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
