import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  QrCode,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  PAYVERIFY_METHOD_META,
  formatCountdownMmSs,
  isRealBdWalletNumber,
  isValidTrxId,
  normalizeBdWalletNumber,
  toBnDigitsPayVerify,
  type PayVerifyMethodKey,
  type PayVerifyPaymentSession,
} from '../utils/payverify';

interface PayVerifyPaymentPageProps {
  session: PayVerifyPaymentSession;
  lang: 'bn' | 'en';
  justCreated?: boolean;
  onSessionUpdated: (session: PayVerifyPaymentSession) => void;
  onBack: () => void;
  onBuyAgain: () => Promise<void> | void;
  isCreatingFresh?: boolean;
}

/**
 * Dedicated full-screen mobile-first PayVerify payment page.
 * Intentionally omits DeveloperCredit footer per specification.
 * Displays ONLY admin-configured methods/numbers from the server session.
 */
export const PayVerifyPaymentPage: React.FC<PayVerifyPaymentPageProps> = ({
  session,
  lang,
  justCreated = false,
  onSessionUpdated,
  onBack,
  onBuyAgain,
  isCreatingFresh = false,
}) => {
  const isBn = lang === 'bn';

  const [selectedMethod, setSelectedMethod] = useState<PayVerifyMethodKey>(
    session.selectedMethod || session.methods[0]?.key || 'bkash'
  );
  const [senderPhone, setSenderPhone] = useState(session.senderPhone || '');
  const [transactionId, setTransactionId] = useState(session.transactionId || '');
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedField, setCopiedField] = useState<'amount' | 'number' | 'order' | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showCreatedBanner, setShowCreatedBanner] = useState(justCreated);

  // Reset form state cleanly whenever a fresh session opens (e.g. Buy again)
  useEffect(() => {
    setSelectedMethod(session.selectedMethod || session.methods[0]?.key || 'bkash');
    setSenderPhone(session.senderPhone || '');
    setTransactionId(session.transactionId || '');
    setErrorMsg('');
    setShowCreatedBanner(justCreated && session.status === 'created');
    setNowMs(Date.now());
  }, [session.sessionId, justCreated]);

  // Live 1s countdown ticker while session is active
  useEffect(() => {
    if (session.status !== 'created') return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.status, session.expiresAt]);

  // Gently poll server while pending verification so webhook activation updates UI immediately
  useEffect(() => {
    if (session.status !== 'pending_verification') return;
    let active = true;
    const poll = async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (!token || !active) return;
        const resp = await fetch(`/api/payverify/session/${encodeURIComponent(session.sessionId)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = await resp.json().catch(() => ({}));
        if (active && resp.ok && data.ok && data.session) {
          onSessionUpdated(data.session);
        }
      } catch {
        // silent poll retry
      }
    };
    const interval = window.setInterval(poll, 8000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [session.sessionId, session.status, onSessionUpdated]);

  const expiresMs = Date.parse(session.expiresAt);
  const remainingMs = Number.isFinite(expiresMs) ? Math.max(0, expiresMs - nowMs) : 0;
  const isExpired =
    session.status === 'expired' || (session.status === 'created' && remainingMs === 0);

  const activeMethodObj = useMemo(() => {
    return (
      session.methods.find((m) => m.key === selectedMethod) ||
      session.methods[0] ||
      null
    );
  }, [session.methods, selectedMethod]);

  const activeAccent =
    PAYVERIFY_METHOD_META.find((m) => m.key === activeMethodObj?.key)?.accentHex || '#059669';

  const amountDisplay = isBn
    ? `৳${toBnDigitsPayVerify(session.amountBdt)}`
    : `৳${session.amountBdt}`;

  const handleCopy = async (text: string, field: 'amount' | 'number' | 'order') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // clipboard fallback ignored
    }
    setCopiedField(field);
    window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
  };

  const handleSubmitTrx = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!activeMethodObj) {
      setErrorMsg(
        isBn ? 'কোনো পেমেন্ট মাধ্যম উপলব্ধ নেই।' : 'No payment method available.'
      );
      return;
    }
    const normalizedPhone = normalizeBdWalletNumber(senderPhone);
    if (!isRealBdWalletNumber(normalizedPhone)) {
      setErrorMsg(
        isBn
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন।'
          : 'Enter a valid 11-digit mobile wallet number.'
      );
      return;
    }
    const cleanTrx = transactionId.trim().toUpperCase();
    if (!isValidTrxId(cleanTrx)) {
      setErrorMsg(
        isBn
          ? 'সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।'
          : 'Enter a valid Transaction ID (TrxID).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        throw new Error(isBn ? 'লগইন সেশন পাওয়া যায়নি।' : 'Sign-in session missing.');
      }
      const resp = await fetch(
        `/api/payverify/session/${encodeURIComponent(session.sessionId)}/submit-trx`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            selectedMethod: activeMethodObj.key,
            senderPhone: normalizedPhone,
            transactionId: cleanTrx,
          }),
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(
          data.messageBn ||
            data.messageEn ||
            (isBn ? 'TrxID জমা দেওয়া যায়নি। আবার চেষ্টা করুন।' : 'Could not submit TrxID.')
        );
      }
      setShowCreatedBanner(false);
      onSessionUpdated(data.session);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBn
          ? 'TrxID জমা দিতে সমস্যা হয়েছে।'
          : 'Error submitting TrxID.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSession = async () => {
    setCancelling(true);
    setErrorMsg('');
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        onBack();
        return;
      }
      const resp = await fetch(
        `/api/payverify/session/${encodeURIComponent(session.sessionId)}/cancel`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && data.session) {
        onSessionUpdated(data.session);
      } else {
        onBack();
      }
    } catch {
      onBack();
    } finally {
      setCancelling(false);
    }
  };

  const handleDownloadReceipt = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const resp = await fetch(
        `/api/payverify/receipt/${encodeURIComponent(session.sessionId)}?lang=${lang}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!resp.ok) return;
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${session.receiptNumber || session.orderId}.html`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg(isBn ? 'রসিদ ডাউনলোড করা যায়নি।' : 'Could not download receipt.');
    }
  };

  const accountTypeLabel = (t?: string) => {
    if (t === 'merchant') return isBn ? 'মার্চেন্ট পেমেন্ট' : 'Merchant Payment';
    if (t === 'agent') return isBn ? 'এজেন্ট ক্যাশ আউট' : 'Agent Cash Out';
    return isBn ? 'পার্সোনাল Send Money' : 'Personal Send Money';
  };

  return (
    <div
      data-testid="payverify-payment-page"
      className="fixed inset-0 z-50 bg-[#FFFBF2] dark:bg-slate-950 overflow-y-auto"
    >
      <div className="max-w-md mx-auto min-h-full px-3.5 py-4 flex flex-col gap-3.5 pb-10">
        {/* Top Bar (no footer credit on payment page) */}
        <header className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="payverify-back-btn"
            onClick={onBack}
            aria-label={isBn ? 'ফিরে যান' : 'Go back'}
            className="w-11 h-11 rounded-[14px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="text-center min-w-0 flex-1">
            <h1 className="text-[17px] font-extrabold text-[#064E3B] dark:text-emerald-300 truncate">
              {isBn ? 'নিরাপদ পেমেন্ট' : 'Secure Payment'}
            </h1>
            <p className="text-[12px] text-[#374151] dark:text-slate-400 truncate font-mono">
              {session.orderId}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleCopy(session.orderId, 'order')}
            aria-label={isBn ? 'অর্ডার আইডি কপি' : 'Copy Order ID'}
            className="w-11 h-11 rounded-[14px] bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 text-[#064E3B] dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            {copiedField === 'order' ? (
              <Check className="w-4 h-4 text-[#059669]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        </header>

        {/* Clean Session Created Success Banner (never error flash) */}
        {showCreatedBanner && session.status === 'created' && !isExpired && (
          <div
            data-testid="payverify-session-created-banner"
            className="rounded-[16px] bg-[#ECFDF5] dark:bg-emerald-950/40 border border-[#A7F3D0] dark:border-emerald-800 px-3.5 py-2.5 flex items-center gap-2 text-[13px] font-semibold text-[#064E3B] dark:text-emerald-200"
          >
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span>
              {isBn
                ? 'পেমেন্ট সেশন তৈরি হয়েছে। সময়ের মধ্যে পেমেন্ট সম্পন্ন করুন।'
                : 'Payment session ready. Complete your payment before the timer ends.'}
            </span>
          </div>
        )}

        {/* Order Amount & Live Countdown Card */}
        <section
          className="rounded-[22px] p-4 text-white shadow-md space-y-3"
          style={{ background: 'linear-gradient(135deg, #064E3B 0%, #059669 100%)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[12.5px] text-emerald-100 font-medium">
                {isBn ? session.planNameBn : session.planNameEn} ·{' '}
                {session.billingCycle === 'yearly'
                  ? isBn
                    ? 'বার্ষিক'
                    : 'Yearly'
                  : isBn
                  ? 'মাসিক'
                  : 'Monthly'}
              </div>
              <div
                data-testid="payverify-amount-display"
                className="text-[28px] font-black leading-tight mt-0.5 tabular-nums"
              >
                {amountDisplay}
              </div>
            </div>

            <button
              type="button"
              data-testid="payverify-copy-amount-btn"
              onClick={() => handleCopy(String(session.amountBdt), 'amount')}
              className="min-h-[42px] px-3 rounded-[12px] bg-white/20 hover:bg-white/30 text-white text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedField === 'amount' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedField === 'amount' ? (isBn ? 'কপি' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
            </button>
          </div>

          {session.status === 'created' && !isExpired && (
            <div className="rounded-[14px] bg-white/15 border border-white/20 px-3 py-2 flex items-center justify-between gap-2 text-[13px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-50">
                <Clock className="w-4 h-4 shrink-0" />
                <span>{isBn ? 'বাকি সময়' : 'Time remaining'}</span>
              </span>
              <span
                data-testid="payverify-countdown"
                className="font-mono font-black text-[16px] tracking-wider tabular-nums"
              >
                {formatCountdownMmSs(remainingMs, lang)}
              </span>
            </div>
          )}
        </section>

        {/* STATE 1: VERIFIED (ONLY after server webhook verification) */}
        {session.status === 'verified' && (
          <section
            data-testid="payverify-verified-state"
            className="rounded-[22px] p-5 bg-white dark:bg-slate-900 border border-[#A7F3D0] dark:border-emerald-800 space-y-4 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-[#ECFDF5] dark:bg-emerald-950/60 text-[#059669] dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[19px] font-extrabold text-[#064E3B] dark:text-emerald-300">
                {isBn ? 'পেমেন্ট যাচাইকৃত ও সক্রিয়!' : 'Payment Verified & Active!'}
              </h2>
              <p className="text-[13.5px] text-[#374151] dark:text-slate-300 leading-relaxed">
                {isBn
                  ? `আপনার ${session.planNameBn} প্ল্যানটি সক্রিয় হয়েছে। মেয়াদ: ${session.planEndDate || '-'}`
                  : `Your ${session.planNameEn} plan is active until ${session.planEndDate || '-'}.`}
              </p>
            </div>
            <div className="rounded-[14px] bg-[#FFFBF2] dark:bg-slate-800/60 border border-[#D1FAE5] dark:border-slate-700 p-3 text-left text-[13px] space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {isBn ? 'রসিদ নম্বর' : 'Receipt'}
                </span>
                <strong className="font-mono text-[#064E3B] dark:text-white">
                  {session.receiptNumber || '-'}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">TrxID</span>
                <strong className="font-mono text-[#064E3B] dark:text-white">
                  {session.transactionId || '-'}
                </strong>
              </div>
            </div>
            <button
              type="button"
              data-testid="payverify-download-receipt-btn"
              onClick={handleDownloadReceipt}
              className="w-full min-h-[48px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isBn ? 'রসিদ ডাউনলোড করুন' : 'Download Receipt'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[44px] rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 text-[14px] font-bold text-[#064E3B] dark:text-slate-200 cursor-pointer"
            >
              {isBn ? 'সাবস্ক্রিপশনে ফিরে যান' : 'Back to Subscription'}
            </button>
          </section>
        )}

        {/* STATE 2: PENDING VERIFICATION ("যাচাই চলছে" ONLY — NEVER active!) */}
        {session.status === 'pending_verification' && (
          <section
            data-testid="payverify-pending-state"
            className="rounded-[22px] p-5 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 space-y-4 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
              <Clock className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 text-[13px] font-extrabold">
                {isBn ? 'যাচাই চলছে' : 'Verification pending'}
              </span>
              <h2 className="text-[19px] font-extrabold text-slate-900 dark:text-white pt-1">
                {isBn ? 'আপনার TrxID জমা হয়েছে' : 'Your TrxID has been submitted'}
              </h2>
              <p className="text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {isBn
                  ? 'শুধু TrxID জমা দিলেই প্ল্যান সক্রিয় হয় না। PayVerify ওয়েবহুক থেকে পেমেন্ট নিশ্চিত হলে আপনার প্ল্যান স্বয়ংক্রিয়ভাবে সক্রিয় হবে।'
                  : 'Submitting a TrxID alone does not activate the plan. Your plan activates only after verified PayVerify webhook confirmation.'}
              </p>
            </div>
            <div className="rounded-[14px] bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 p-3 text-left text-[13px] space-y-1">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">
                  {isBn ? 'প্রেরক নম্বর' : 'Sender'}
                </span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {session.senderPhone || '-'}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">TrxID</span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {session.transactionId || '-'}
                </strong>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[48px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[15px] font-bold cursor-pointer"
            >
              {isBn ? 'ঠিক আছে' : 'Done'}
            </button>
          </section>
        )}

        {/* STATE 3: EXPIRED / CANCELLED / REJECTED -> Fresh Buy Again */}
        {(isExpired || session.status === 'cancelled' || session.status === 'rejected') && (
          <section
            data-testid="payverify-closed-state"
            className="rounded-[22px] p-5 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 space-y-4 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-[19px] font-extrabold text-slate-900 dark:text-white">
                {session.status === 'cancelled'
                  ? isBn
                    ? 'পেমেন্ট বাতিল করা হয়েছে'
                    : 'Payment cancelled'
                  : session.status === 'rejected'
                  ? isBn
                    ? 'পেমেন্ট প্রত্যাখ্যাত হয়েছে'
                    : 'Payment rejected'
                  : isBn
                  ? 'পেমেন্ট সেশনের সময় শেষ'
                  : 'Payment session expired'}
              </h2>
              <p className="text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {session.status === 'rejected'
                  ? isBn
                    ? session.rejectionReasonBn || 'পেমেন্ট তথ্য মেলেনি। নতুন করে চেষ্টা করুন।'
                    : session.rejectionReasonEn || 'Payment could not be verified. Please try again.'
                  : isBn
                  ? 'নতুন করে শুরু করলে নতুন অর্ডার আইডি, নতুন সময়সীমা ও খালি TrxID ফর্ম পাবেন।'
                  : 'Starting again creates a fresh session, countdown timer, and empty TrxID field.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="payverify-buy-again-btn"
              disabled={isCreatingFresh}
              onClick={onBuyAgain}
              className="w-full min-h-[48px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isCreatingFresh ? 'animate-spin' : ''}`} />
              <span>{isBn ? 'আবার কিনুন' : 'Buy Again'}</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full min-h-[44px] rounded-[14px] border border-slate-200 dark:border-slate-700 text-[14px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {isBn ? 'ফিরে যান' : 'Go Back'}
            </button>
          </section>
        )}

        {/* STATE 4: ACTIVE PAYMENT FORM (ONLY configured methods) */}
        {session.status === 'created' && !isExpired && (
          <form onSubmit={handleSubmitTrx} className="space-y-3.5">
            {/* Method Selector — strictly admin-configured methods only */}
            <section className="rounded-[20px] p-4 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3">
              <div className="text-[14px] font-bold text-[#064E3B] dark:text-slate-100">
                {isBn ? 'পেমেন্ট মাধ্যম বেছে নিন' : 'Choose payment method'}
              </div>

              <div
                className={`grid gap-2 ${
                  session.methods.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                }`}
              >
                {session.methods.map((method) => {
                  const meta = PAYVERIFY_METHOD_META.find((m) => m.key === method.key);
                  const active = activeMethodObj?.key === method.key;
                  return (
                    <button
                      key={method.key}
                      type="button"
                      data-testid={`payverify-method-btn-${method.key}`}
                      onClick={() => setSelectedMethod(method.key)}
                      className={`min-h-[48px] px-3 rounded-[14px] border-2 text-[14px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ECFDF5] dark:bg-emerald-950/40 text-[#064E3B] dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                      style={active ? { borderColor: meta?.accentHex || '#059669' } : undefined}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta?.accentHex || '#059669' }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{isBn ? method.labelBn : method.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* Configured Account Number */}
              {activeMethodObj && (
                <div
                  className="rounded-[16px] p-3.5 border flex items-center justify-between gap-2 bg-[#FFFBF2] dark:bg-slate-800/70"
                  style={{ borderColor: `${activeAccent}44` }}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300">
                      {isBn ? activeMethodObj.labelBn : activeMethodObj.labelEn} ·{' '}
                      {accountTypeLabel(activeMethodObj.accountType)}
                    </div>
                    <div
                      data-testid="payverify-account-number"
                      className="text-[18px] font-mono font-black text-[#064E3B] dark:text-white select-all mt-0.5 break-all"
                    >
                      {activeMethodObj.accountNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="payverify-copy-number-btn"
                    onClick={() => handleCopy(activeMethodObj.accountNumber, 'number')}
                    className="min-h-[42px] px-3 rounded-[12px] text-white text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    style={{ backgroundColor: activeAccent }}
                  >
                    {copiedField === 'number' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedField === 'number' ? (isBn ? 'কপি' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {/* QR Code ONLY if configured as its own method option */}
              {activeMethodObj?.qrCodeDataUrl && (
                <div
                  data-testid="payverify-qr-box"
                  className="rounded-[16px] p-3 bg-white dark:bg-slate-800 border border-[#D1FAE5] dark:border-slate-700 text-center space-y-2"
                >
                  <div className="text-[12.5px] font-bold text-[#064E3B] dark:text-emerald-300 inline-flex items-center gap-1.5">
                    <QrCode className="w-4 h-4" />
                    <span>
                      {isBn
                        ? `${activeMethodObj.labelBn} QR কোড স্ক্যান করুন`
                        : `Scan ${activeMethodObj.labelEn} QR Code`}
                    </span>
                  </div>
                  <img
                    src={activeMethodObj.qrCodeDataUrl}
                    alt={`${activeMethodObj.labelEn} QR`}
                    className="w-44 h-44 mx-auto rounded-xl border border-slate-200 object-contain bg-white p-1"
                  />
                </div>
              )}
            </section>

            {/* Sender Number + TrxID Fields */}
            <section className="rounded-[20px] p-4 bg-white dark:bg-slate-900 border border-[#D1FAE5] dark:border-slate-800 space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="payverify-sender-phone"
                  className="text-[13.5px] font-bold text-[#064E3B] dark:text-slate-100 block"
                >
                  {isBn ? 'প্রেরক মোবাইল নম্বর' : 'Sender Mobile Number'}
                </label>
                <input
                  id="payverify-sender-phone"
                  data-testid="payverify-sender-phone-input"
                  type="tel"
                  inputMode="numeric"
                  required
                  placeholder={isBn ? 'আপনার ১১ ডিজিটের নম্বর' : 'Your 11-digit number'}
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="payverify-trx-id"
                  className="text-[13.5px] font-bold text-[#064E3B] dark:text-slate-100 block"
                >
                  {isBn ? 'ট্রানজেকশন আইডি (TrxID)' : 'Transaction ID (TrxID)'}
                </label>
                <input
                  id="payverify-trx-id"
                  data-testid="payverify-trx-input"
                  type="text"
                  required
                  placeholder={isBn ? 'পেমেন্টের পর প্রাপ্ত TrxID' : 'TrxID from receipt'}
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-[14px] border border-[#D1FAE5] dark:border-slate-700 bg-white dark:bg-slate-800 text-[15px] font-mono font-bold text-slate-900 dark:text-white uppercase"
                />
              </div>

              <p className="text-[12px] text-slate-600 dark:text-slate-400 flex items-start gap-1.5 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                <span>
                  {isBn
                    ? 'TrxID জমা দিলে অবস্থা "যাচাই চলছে" দেখাবে। পেমেন্ট নিশ্চিত হওয়ার পর প্ল্যানটি সক্রিয় হবে।'
                    : 'Submitting TrxID sets status to pending verification. Your plan activates once confirmed.'}
                </span>
              </p>

              {errorMsg && (
                <div
                  data-testid="payverify-error-box"
                  className="p-3 rounded-[14px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[13px] flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  data-testid="payverify-submit-trx-btn"
                  disabled={submitting}
                  className="w-full min-h-[48px] rounded-[14px] bg-[#059669] hover:bg-[#064E3B] text-white text-[15px] font-bold cursor-pointer disabled:opacity-60"
                >
                  {submitting
                    ? isBn
                      ? 'জমা দেওয়া হচ্ছে...'
                      : 'Submitting...'
                    : isBn
                    ? 'যাচাইয়ের জন্য জমা দিন'
                    : 'Submit for Verification'}
                </button>
                <button
                  type="button"
                  data-testid="payverify-cancel-session-btn"
                  disabled={cancelling}
                  onClick={handleCancelSession}
                  className="w-full min-h-[44px] rounded-[14px] text-[14px] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  {cancelling
                    ? isBn
                      ? 'বাতিল হচ্ছে...'
                      : 'Cancelling...'
                    : isBn
                    ? 'পেমেন্ট বাতিল করুন'
                    : 'Cancel Payment'}
                </button>
              </div>
            </section>
          </form>
        )}
      </div>
    </div>
  );
};
