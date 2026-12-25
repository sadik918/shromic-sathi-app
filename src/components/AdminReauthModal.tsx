import React, { useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import type { Language } from '../types';

export interface AdminReauthModalProps {
  open: boolean;
  lang: Language;
  actionLabel: string;
  hasGoogle: boolean;
  hasPassword: boolean;
  accountEmail: string;
  onSuccess: () => void;
  onFailure: (reason: string) => void;
  onClose: () => void;
}

export const AdminReauthModal: React.FC<AdminReauthModalProps> = ({
  open,
  lang,
  actionLabel,
  hasGoogle,
  hasPassword,
  accountEmail,
  onSuccess,
  onFailure,
  onClose,
}) => {
  const isBn = lang === 'bn';
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const handleClose = () => {
    if (busy) return;
    setPassword('');
    setShowPass(false);
    setErrorMsg('');
    onClose();
  };

  const handleGoogleReauth = async () => {
    const current = auth.currentUser;
    if (!current) {
      setErrorMsg(
        isBn
          ? 'সক্রিয় লগইন সেশন পাওয়া যায়নি। আবার লগইন করুন।'
          : 'Active sign-in session not found. Please sign in again.'
      );
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await reauthenticateWithPopup(current, googleProvider);
      setPassword('');
      setShowPass(false);
      onSuccess();
    } catch (err: any) {
      const code = String(err?.code || '').toLowerCase();
      const friendly =
        code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
          ? isBn
            ? 'Google যাচাই বাতিল করা হয়েছে।'
            : 'Google verification was cancelled.'
          : isBn
          ? 'Google পুনরায় যাচাই সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।'
          : 'Google re-authentication failed. Please try again.';
      setErrorMsg(friendly);
      onFailure('google_reauth_failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReauth = async (e: React.FormEvent) => {
    e.preventDefault();
    const current = auth.currentUser;
    if (!current || !current.email) {
      setErrorMsg(
        isBn
          ? 'সক্রিয় লগইন সেশন পাওয়া যায়নি। আবার লগইন করুন।'
          : 'Active sign-in session not found. Please sign in again.'
      );
      return;
    }
    if (!password) {
      setErrorMsg(isBn ? 'বর্তমান পাসওয়ার্ড লিখুন।' : 'Enter your current password.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const cred = EmailAuthProvider.credential(current.email, password);
      await reauthenticateWithCredential(current, cred);
      setPassword('');
      setShowPass(false);
      onSuccess();
    } catch {
      setErrorMsg(
        isBn
          ? 'পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।'
          : 'Incorrect password. Please try again.'
      );
      onFailure('password_reauth_failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="admin-reauth-modal"
      className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 sm:p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'পুনরায় পরিচয় যাচাই করুন' : 'Confirm Your Identity'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                {isBn
                  ? `সংবেদনশীল কাজ (${actionLabel}) করার আগে আপনার অ্যাডমিন অ্যাকাউন্ট (${accountEmail}) পুনরায় যাচাই করুন।`
                  : `Please re-authenticate (${accountEmail}) before performing: ${actionLabel}.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            data-testid="admin-reauth-error"
            className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {hasGoogle && (
          <button
            type="button"
            data-testid="admin-reauth-google-btn"
            disabled={busy}
            onClick={() => void handleGoogleReauth()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {busy
                ? isBn
                  ? 'যাচাই হচ্ছে...'
                  : 'Verifying...'
                : isBn
                ? 'Google দিয়ে যাচাই করুন'
                : 'Verify with Google'}
            </span>
          </button>
        )}

        {hasGoogle && hasPassword && (
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span>{isBn ? 'অথবা পাসওয়ার্ড' : 'or password'}</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>
        )}

        {hasPassword && (
          <form onSubmit={handlePasswordReauth} className="space-y-3">
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPass ? 'text' : 'password'}
                data-testid="admin-reauth-password-input"
                autoComplete="current-password"
                value={password}
                disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isBn ? 'বর্তমান পাসওয়ার্ড' : 'Current password'}
                className="w-full min-h-[48px] pl-9 pr-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              data-testid="admin-reauth-submit-btn"
              disabled={busy}
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition-colors"
            >
              {busy
                ? isBn
                  ? 'যাচাই হচ্ছে...'
                  : 'Verifying...'
                : isBn
                ? 'যাচাই করে এগিয়ে যান'
                : 'Verify & Continue'}
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={handleClose}
          disabled={busy}
          className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {isBn ? 'বাতিল করুন' : 'Cancel'}
        </button>
      </div>
    </div>
  );
};
