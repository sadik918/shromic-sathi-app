import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Edit2,
  KeyRound,
  Lock,
  Plug,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth, isTestEnvironment } from '../firebase';
import { getUnifiedIntegrationStatusMeta } from '../utils/integrationsHub';
import {
  PAYVERIFY_METHOD_META,
  createDefaultPayVerifyMethods,
  isRealBdWalletNumber,
  isSafeHttpsGatewayUrl,
  normalizeBdWalletNumber,
  resolvePayVerifyWebhookUrlInfo,
  toBnDigitsPayVerify,
  type PayVerifyAccountType,
  type PayVerifyAdminStatus,
  type PayVerifyAuditEntry,
  type PayVerifyMethodConfig,
} from '../utils/payverify';

interface AdminPayVerifyIntegrationTabProps {
  lang: 'bn' | 'en';
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  recordAudit?: (params: {
    actionType: any;
    targetId: string;
    targetLabel: string;
    reason: string;
    metadata?: Record<string, any>;
  }) => any;
}

const EMPTY_STATUS: PayVerifyAdminStatus = {
  enabled: false,
  apiBaseUrl: '',
  hasStoreId: false,
  storeIdMasked: '',
  hasApiKey: false,
  apiKeyMasked: '',
  hasWebhookSecret: false,
  webhookSecretMasked: '',
  webhookUrlPath: '/api/payverify/webhook',
  methods: createDefaultPayVerifyMethods(),
  lastTestStatus: 'untested',
  lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
  lastTestMessageEn: 'Connection has not been tested yet.',
  lastTestedAt: null,
  updatedAt: null,
  persistenceMode: 'runtime_memory',
};

export const AdminPayVerifyIntegrationTab: React.FC<AdminPayVerifyIntegrationTabProps> = ({
  lang,
  showToast,
  showError,
  recordAudit,
}) => {
  const isBn = lang === 'bn';

  const [status, setStatus] = useState<PayVerifyAdminStatus>(EMPTY_STATUS);
  const [auditLogs, setAuditLogs] = useState<PayVerifyAuditEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Locked-by-default after secrets are saved; Edit unlocks draft mode; Cancel restores saved state
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Draft fields
  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftApiBaseUrl, setDraftApiBaseUrl] = useState('');
  const [draftStoreId, setDraftStoreId] = useState('');
  const [draftApiKey, setDraftApiKey] = useState('');
  const [draftWebhookSecret, setDraftWebhookSecret] = useState('');
  const [draftMethods, setDraftMethods] = useState<PayVerifyMethodConfig[]>(
    createDefaultPayVerifyMethods()
  );

  const showErrorRef = useRef(showError);
  const showToastRef = useRef(showToast);
  const hasReportedRef = useRef(false);
  const fetchSeqRef = useRef(0);

  useEffect(() => {
    showErrorRef.current = showError;
    showToastRef.current = showToast;
  }, [showError, showToast]);

  const hasSavedSecrets = status.hasStoreId || status.hasApiKey || status.hasWebhookSecret;

  const hydrateDraftFromStatus = useCallback((next: PayVerifyAdminStatus) => {
    setDraftEnabled(next.enabled);
    setDraftApiBaseUrl(next.apiBaseUrl || '');
    // NEVER prefill raw secrets (server never returns them). Blank input on edit keeps saved secret.
    setDraftStoreId('');
    setDraftApiKey('');
    setDraftWebhookSecret('');
    setDraftMethods(
      next.methods && next.methods.length > 0
        ? next.methods.map((m) => ({ ...m }))
        : createDefaultPayVerifyMethods()
    );
  }, []);

  const getBearerHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      throw new Error(
        isBn
          ? 'অ্যাডমিন সেশন যাচাই করা যায়নি। অনুগ্রহ করে আবার লগইন করুন।'
          : 'Could not verify admin session. Please sign in again.'
      );
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }, [isBn]);

  const fetchStatus = useCallback(
    async (opts?: { manual?: boolean }) => {
      const seq = ++fetchSeqRef.current;
      if (opts?.manual) {
        hasReportedRef.current = false;
      }
      setIsLoading(true);
      setLoadError('');
      try {
        const headers = await getBearerHeaders();
        const resp = await fetch('/api/admin/payverify/config', {
          method: 'GET',
          headers,
          cache: 'no-store',
        });
        const data = await resp.json().catch(() => ({}));
        if (seq !== fetchSeqRef.current) return;
        if (!resp.ok || !data.ok) {
          throw new Error(
            data.messageBn ||
              data.messageEn ||
              (isBn ? 'PayVerify সেটিংস লোড করা যায়নি।' : 'Failed to load PayVerify settings.')
          );
        }
        const nextStatus: PayVerifyAdminStatus = data.status;
        setStatus(nextStatus);
        setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
        hydrateDraftFromStatus(nextStatus);
        // Lock automatically once any credentials are saved
        const anySaved =
          nextStatus.hasStoreId || nextStatus.hasApiKey || nextStatus.hasWebhookSecret;
        setIsEditing(!anySaved);
        hasReportedRef.current = false;
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : isBn
            ? 'সার্ভারের সাথে সংযোগ করা যায়নি।'
            : 'Unable to reach server.';
        setLoadError(msg);
        if (!hasReportedRef.current) {
          hasReportedRef.current = true;
          showErrorRef.current(msg);
        }
      } finally {
        if (seq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [getBearerHeaders, hydrateDraftFromStatus, isBn]
  );

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleCancelEdit = () => {
    hydrateDraftFromStatus(status);
    setIsEditing(false);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftApiBaseUrl.trim() && !isSafeHttpsGatewayUrl(draftApiBaseUrl.trim())) {
      showError(
        isBn
          ? 'API Base URL অবশ্যই সঠিক public https:// ঠিকানা হতে হবে।'
          : 'API Base URL must be a valid public https:// URL.'
      );
      return;
    }

    // Validate enabled methods carry real BD numbers
    for (const m of draftMethods) {
      if (m.enabled) {
        const norm = normalizeBdWalletNumber(m.accountNumber);
        if (!isRealBdWalletNumber(norm)) {
          showError(
            isBn
              ? `${m.labelBn} চালু করতে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।`
              : `Enter a valid 11-digit number to enable ${m.labelEn}.`
          );
          return;
        }
      }
    }

    setIsSaving(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/payverify/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: draftEnabled,
          apiBaseUrl: draftApiBaseUrl.trim(),
          storeId: draftStoreId.trim() || undefined,
          apiKey: draftApiKey.trim() || undefined,
          webhookSecret: draftWebhookSecret.trim() || undefined,
          methods: draftMethods.map((m) => ({
            ...m,
            accountNumber: m.accountNumber.trim()
              ? normalizeBdWalletNumber(m.accountNumber)
              : '',
          })),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(
          data.messageBn ||
            data.messageEn ||
            (isBn ? 'সংরক্ষণ ব্যর্থ হয়েছে।' : 'Save failed.')
        );
      }
      const nextStatus: PayVerifyAdminStatus = data.status;
      setStatus(nextStatus);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      hydrateDraftFromStatus(nextStatus);
      setIsEditing(false);
      recordAudit?.({
        actionType: 'settings_updated',
        targetId: 'payverify_integration',
        targetLabel: 'PayVerify Payment Integration',
        reason: `Saved PayVerify settings (enabled: ${nextStatus.enabled})`,
        metadata: {
          enabled: nextStatus.enabled,
          hasStoreId: nextStatus.hasStoreId,
          hasApiKey: nextStatus.hasApiKey,
          hasWebhookSecret: nextStatus.hasWebhookSecret,
        },
      });
      showToast(
        isBn
          ? 'PayVerify সেটিংস নিরাপদে সংরক্ষিত ও লক করা হয়েছে।'
          : 'PayVerify settings saved securely and locked.'
      );
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'PayVerify সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।'
          : 'Could not save PayVerify settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEnabledQuick = async () => {
    const nextEnabled = !status.enabled;
    const hasCoreCreds = status.hasStoreId && status.hasApiKey;
    if (nextEnabled && (!hasCoreCreds || status.lastTestStatus !== 'ok')) {
      showErrorRef.current(
        isBn
          ? 'চালু করার আগে Store ID, API Key সংরক্ষণ ও সংযোগ পরীক্ষা পাস করুন।'
          : 'Save Store ID & API Key and pass the connection test before turning ON.'
      );
      return;
    }
    setIsSaving(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/payverify/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(data.messageBn || (isBn ? 'পরিবর্তন ব্যর্থ হয়েছে।' : 'Update failed.'));
      }
      const nextStatus: PayVerifyAdminStatus = data.status;
      setStatus(nextStatus);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      setDraftEnabled(nextStatus.enabled);
      showToastRef.current(
        nextEnabled
          ? isBn
            ? 'PayVerify পেমেন্ট চালু করা হয়েছে।'
            : 'PayVerify enabled.'
          : isBn
          ? 'PayVerify পেমেন্ট বন্ধ করা হয়েছে।'
          : 'PayVerify disabled.'
      );
    } catch (err) {
      showErrorRef.current(err instanceof Error ? err.message : isBn ? 'ব্যর্থ হয়েছে।' : 'Failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/payverify/test', {
        method: 'POST',
        headers,
      });
      const data = await resp.json().catch(() => ({}));
      if (data.status) {
        setStatus(data.status);
      }
      if (Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs);
      }
      if (data.ok) {
        showToast(data.status?.lastTestMessageBn || (isBn ? 'সংযোগ সফল!' : 'Connected!'));
      } else {
        showError(
          data.status?.lastTestMessageBn ||
            data.messageBn ||
            (isBn ? 'সংযোগ পরীক্ষা ব্যর্থ হয়েছে।' : 'Connection test failed.')
        );
      }
    } catch (err) {
      showError(
        err instanceof Error
          ? err.message
          : isBn
          ? 'সংযোগ পরীক্ষা করতে সমস্যা হয়েছে।'
          : 'Connection test error.'
      );
    } finally {
      setIsTesting(false);
    }
  };

  const webhookInfo = resolvePayVerifyWebhookUrlInfo({
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    isTestEnv: isTestEnvironment,
    webhookUrlPath: status.webhookUrlPath,
    configuredProductionOrigin: (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined) || '',
  });

  const handleCopyWebhookUrl = async () => {
    if (!webhookInfo.canCopy) {
      showErrorRef.current(isBn ? webhookInfo.noteBn : webhookInfo.noteEn);
      return;
    }
    try {
      await navigator.clipboard.writeText(webhookInfo.url);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      showErrorRef.current(isBn ? 'কপি করা যায়নি।' : 'Could not copy.');
    }
  };

  const handleQrUpload = (methodKey: PayVerifyMethodConfig['key'], file: File | null) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      showError(isBn ? 'শুধু PNG, JPG বা WebP ছবি আপলোড করুন।' : 'Only PNG, JPG, or WebP allowed.');
      return;
    }
    if (file.size > 170 * 1024) {
      showError(isBn ? 'QR ছবির সাইজ ১৭০ KB-এর কম হতে হবে।' : 'QR image must be under 170 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      setDraftMethods((prev) =>
        prev.map((m) => (m.key === methodKey ? { ...m, qrCodeDataUrl: dataUrl } : m))
      );
    };
    reader.readAsDataURL(file);
  };

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const unifiedStatus = getUnifiedIntegrationStatusMeta({
    enabled: status.enabled,
    hasCredentials: status.hasStoreId && status.hasApiKey,
    lastTestStatus: status.lastTestStatus,
    lang,
  });

  const testBadgeClass =
    status.lastTestStatus === 'ok'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : status.lastTestStatus === 'failed'
      ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-200 dark:border-rose-800'
      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';

  if (isLoading) {
    return (
      <div
        data-testid="admin-payverify-loading"
        className="space-y-5 min-h-[560px]"
        aria-busy="true"
        aria-label={isBn ? 'PayVerify সেটিংস লোড হচ্ছে' : 'Loading PayVerify settings'}
      >
        <div className={`${cardSurface} p-4 sm:p-5 space-y-4 animate-pulse`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="space-y-2">
                <div className="h-5 w-52 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="h-3.5 w-80 max-w-full rounded-lg bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
            <div className="h-11 w-36 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
          </div>
          <div className="h-12 rounded-xl bg-emerald-50/70 dark:bg-slate-800/60" />
          <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/50" />
        </div>
        <div className={`${cardSurface} p-4 sm:p-5 space-y-4 animate-pulse min-h-[340px]`}>
          <div className="h-5 w-60 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70 md:col-span-2" />
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
          <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="h-28 rounded-2xl bg-slate-100 dark:bg-slate-800/50" />
            <div className="h-28 rounded-2xl bg-slate-100 dark:bg-slate-800/50" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="admin-payverify-tab" className="space-y-5 min-h-[560px]">
      {/* Header & ON/OFF card */}
      <div className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Plug className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[17px] sm:text-[18px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'PayVerify পেমেন্ট গেটওয়ে' : 'PayVerify Payment Gateway'}
                </h3>
                <span
                  data-testid="payverify-status-badge"
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border ${unifiedStatus.className}`}
                >
                  {unifiedStatus.label}
                </span>
                <span
                  data-testid="payverify-connection-badge"
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border ${testBadgeClass}`}
                >
                  {status.lastTestStatus === 'ok'
                    ? isBn
                      ? 'সংযোগ সফল'
                      : 'Connected'
                    : status.lastTestStatus === 'failed'
                    ? isBn
                      ? 'সংযোগ ব্যর্থ'
                      : 'Test Failed'
                    : isBn
                    ? 'পরীক্ষা করা হয়নি'
                    : 'Not Tested'}
                </span>
              </div>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {isBn
                  ? 'API কী ও Webhook Secret শুধু সার্ভারে সংরক্ষিত থাকে — ব্রাউজার বান্ডেল বা ক্লায়েন্ট ডেটাবেসে কখনো পাঠানো হয় না।'
                  : 'API keys and webhook secrets stay strictly server-side — never exposed to client bundles or readable Firestore docs.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="payverify-enabled-toggle"
            disabled={isSaving}
            onClick={handleToggleEnabledQuick}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
              unifiedStatus.canShowAsLive
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {unifiedStatus.canShowAsLive
              ? isBn
                ? 'PayVerify বন্ধ করুন'
                : 'Turn OFF'
              : isBn
              ? 'PayVerify চালু করুন'
              : 'Turn ON'}
          </button>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchStatus({ manual: true })}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-700 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
            >
              {isBn ? 'পুনরায় চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        )}

        {/* Security & persistence honesty notice */}
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 p-3 text-[12.5px] text-emerald-950 dark:text-emerald-200 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isBn
              ? 'প্রাইভেট ডক (privateIntegrations/payverify) ক্লায়েন্ট রুল দ্বারা সম্পূর্ণ লক করা আছে (allow read, write: if false)। স্থায়ীভাবে রিস্টার্ট-নিরাপদ রাখতে সার্ভার Secrets-এ PAYVERIFY_STORE_ID, PAYVERIFY_API_KEY ও PAYVERIFY_WEBHOOK_SECRET সেট করুন।'
              : 'Private doc (privateIntegrations/payverify) is denied to all clients via Firestore rules. For restart-safe persistence, also configure PAYVERIFY_STORE_ID, PAYVERIFY_API_KEY, and PAYVERIFY_WEBHOOK_SECRET in server environment secrets.'}
          </p>
        </div>

        {/* Real connection test bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <div className="text-[13px] text-slate-700 dark:text-slate-300 min-w-0">
            <div className="font-semibold">
              {isBn ? status.lastTestMessageBn : status.lastTestMessageEn}
            </div>
            {status.lastTestedAt && (
              <div className="text-[12px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn ? 'সর্বশেষ পরীক্ষা: ' : 'Last tested: '}
                {new Date(status.lastTestedAt).toLocaleString(isBn ? 'bn-BD' : 'en-US')}
              </div>
            )}
          </div>
          <button
            type="button"
            data-testid="payverify-test-btn"
            disabled={isTesting}
            onClick={handleTestConnection}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
            <span>
              {isTesting
                ? isBn
                  ? 'পরীক্ষা চলছে...'
                  : 'Testing...'
                : isBn
                ? 'সংযোগ পরীক্ষা করুন'
                : 'Test Connection'}
            </span>
          </button>
        </div>
      </div>

      {/* Credentials Form (Locked after save; Edit/Cancel preserves values) */}
      <form onSubmit={handleSaveConfig} className={`${cardSurface} p-4 sm:p-5 space-y-5`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
              {isBn ? 'API ক্রেডেনশিয়াল (একবার লিখলেই মাস্কড ও লক)' : 'API Credentials (Saved Masked & Locked)'}
            </h4>
          </div>

          {!isEditing ? (
            <button
              type="button"
              data-testid="payverify-edit-btn"
              onClick={() => setIsEditing(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              <span>{isBn ? 'সম্পাদনা করুন' : 'Edit'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {hasSavedSecrets && (
                <button
                  type="button"
                  data-testid="payverify-cancel-btn"
                  onClick={handleCancelEdit}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
                </button>
              )}
              <button
                type="submit"
                data-testid="payverify-save-btn"
                disabled={isSaving}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ করুন' : 'Save'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* API Base URL */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-2">
              <span>{isBn ? 'PayVerify API Base URL (ঐচ্ছিক, লাইভ টেস্ট ও গেটওয়ের জন্য)' : 'PayVerify API Base URL (HTTPS, required for live test)'}</span>
            </label>
            <input
              type="url"
              data-testid="payverify-base-url-input"
              disabled={!isEditing}
              placeholder="https://api.your-payverify-domain.com"
              value={draftApiBaseUrl}
              onChange={(e) => setDraftApiBaseUrl(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500"
            />
          </div>

          {/* Store ID */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
              <span>Store ID</span>
              {status.hasStoreId && (
                <span
                  data-testid="payverify-store-id-set-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                >
                  <Lock className="w-3 h-3" />
                  {isBn ? `সেট আছে (${status.storeIdMasked})` : `Set (${status.storeIdMasked})`}
                </span>
              )}
            </label>
            <input
              type={isEditing ? 'text' : 'password'}
              data-testid="payverify-store-id-input"
              autoComplete="off"
              disabled={!isEditing}
              placeholder={
                status.hasStoreId
                  ? isBn
                    ? `সংরক্ষিত (${status.storeIdMasked}) — অপরিবর্তিত রাখতে ফাঁকা রাখুন`
                    : `Saved (${status.storeIdMasked}) — leave blank to keep`
                  : isBn
                  ? 'আপনার PayVerify Store ID লিখুন'
                  : 'Enter PayVerify Store ID'
              }
              value={isEditing ? draftStoreId : status.hasStoreId ? status.storeIdMasked : ''}
              onChange={(e) => setDraftStoreId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60"
            />
          </div>

          {/* API Key */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
              <span>API Key</span>
              {status.hasApiKey && (
                <span
                  data-testid="payverify-api-key-set-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                >
                  <Lock className="w-3 h-3" />
                  {isBn ? `সেট আছে (${status.apiKeyMasked})` : `Set (${status.apiKeyMasked})`}
                </span>
              )}
            </label>
            <input
              type="password"
              data-testid="payverify-api-key-input"
              autoComplete="new-password"
              disabled={!isEditing}
              placeholder={
                status.hasApiKey
                  ? isBn
                    ? `সংরক্ষিত (${status.apiKeyMasked}) — অপরিবর্তিত রাখতে ফাঁকা রাখুন`
                    : `Saved (${status.apiKeyMasked}) — leave blank to keep`
                  : isBn
                  ? 'আপনার PayVerify API Key লিখুন'
                  : 'Enter PayVerify API Key'
              }
              value={isEditing ? draftApiKey : status.hasApiKey ? status.apiKeyMasked : ''}
              onChange={(e) => setDraftApiKey(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60"
            />
          </div>

          {/* Webhook Secret */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
              <span>{isBn ? 'Webhook Secret (HMAC-SHA256 সিগনেচার যাচাইয়ের জন্য)' : 'Webhook Secret (HMAC-SHA256 Verification)'}</span>
              {status.hasWebhookSecret && (
                <span
                  data-testid="payverify-webhook-secret-set-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                >
                  <Lock className="w-3 h-3" />
                  {isBn ? `সেট আছে (${status.webhookSecretMasked})` : `Set (${status.webhookSecretMasked})`}
                </span>
              )}
            </label>
            <input
              type="password"
              data-testid="payverify-webhook-secret-input"
              autoComplete="new-password"
              disabled={!isEditing}
              placeholder={
                status.hasWebhookSecret
                  ? isBn
                    ? `সংরক্ষিত (${status.webhookSecretMasked}) — অপরিবর্তিত রাখতে ফাঁকা রাখুন`
                    : `Saved (${status.webhookSecretMasked}) — leave blank to keep`
                  : isBn
                  ? 'কমপক্ষে ৮ অক্ষরের Webhook Secret লিখুন'
                  : 'Enter Webhook Secret (min 8 chars)'
              }
              value={isEditing ? draftWebhookSecret : status.hasWebhookSecret ? status.webhookSecretMasked : ''}
              onChange={(e) => setDraftWebhookSecret(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60"
            />
          </div>
        </div>

        {/* Webhook URL Display (Environment-aware; preview URLs never shown for production) */}
        <div
          data-testid="payverify-webhook-url-card"
          className={`rounded-xl border p-3.5 space-y-2 ${
            webhookInfo.isPreviewWarning
              ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800'
              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">
                  {isBn
                    ? 'PayVerify ড্যাশবোর্ডে Webhook URL:'
                    : 'Webhook URL for your PayVerify dashboard:'}
                </span>
                <span
                  data-testid="payverify-webhook-env-badge"
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                    webhookInfo.isPreviewWarning
                      ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                  }`}
                >
                  {isBn ? webhookInfo.environmentLabelBn : webhookInfo.environmentLabelEn}
                </span>
              </div>
              <div
                data-testid="payverify-webhook-url-value"
                className="text-[13px] font-mono font-bold text-slate-900 dark:text-emerald-300 break-all mt-1"
              >
                {webhookInfo.url}
              </div>
            </div>
            <button
              type="button"
              data-testid="payverify-copy-webhook-btn"
              disabled={!webhookInfo.canCopy}
              onClick={handleCopyWebhookUrl}
              className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copiedWebhook ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWebhook ? (isBn ? 'কপি হয়েছে' : 'Copied') : isBn ? 'কপি' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-400">
            {isBn ? webhookInfo.noteBn : webhookInfo.noteEn}
          </p>
        </div>

        {/* Configured Payment Methods (ONLY configured ones show on user payment page) */}
        <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
          <div>
            <h4 className="text-[15px] font-bold text-slate-900 dark:text-white">
              {isBn ? 'পেমেন্ট মাধ্যম ও নম্বর (বিকাশ / নগদ / রকেট / উপায়)' : 'Payment Methods (bKash / Nagad / Rocket / Upay)'}
            </h4>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isBn
                ? 'ইউজারদের পেমেন্ট পেজে শুধুমাত্র চালু ও সঠিক নম্বরযুক্ত মাধ্যমগুলোই দেখানো হবে। QR কোড দিলে শুধু সেই মাধ্যমেই QR দেখা যাবে।'
                : 'Only enabled methods with valid numbers appear on the payment page. QR codes display only if uploaded for that method.'}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {PAYVERIFY_METHOD_META.map((meta) => {
              const method =
                draftMethods.find((m) => m.key === meta.key) ||
                ({
                  key: meta.key,
                  labelBn: meta.labelBn,
                  labelEn: meta.labelEn,
                  accountNumber: '',
                  accountType: 'personal',
                  enabled: false,
                  qrCodeDataUrl: null,
                } as PayVerifyMethodConfig);

              return (
                <div
                  key={meta.key}
                  data-testid={`payverify-method-card-${meta.key}`}
                  className={`rounded-2xl border p-3.5 space-y-3 ${
                    method.enabled
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: meta.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                        {isBn ? meta.labelBn : meta.labelEn}
                      </span>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid={`payverify-method-toggle-${meta.key}`}
                        disabled={!isEditing}
                        checked={method.enabled}
                        onChange={(e) =>
                          setDraftMethods((prev) =>
                            prev.map((m) =>
                              m.key === meta.key ? { ...m, enabled: e.target.checked } : m
                            )
                          )
                        }
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span className="text-slate-700 dark:text-slate-300">
                        {method.enabled ? (isBn ? 'চালু' : 'Enabled') : isBn ? 'বন্ধ' : 'Off'}
                      </span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="tel"
                      inputMode="numeric"
                      data-testid={`payverify-method-number-${meta.key}`}
                      disabled={!isEditing}
                      placeholder={isBn ? '১১ ডিজিট নম্বর' : '11-digit number'}
                      value={method.accountNumber}
                      onChange={(e) =>
                        setDraftMethods((prev) =>
                          prev.map((m) =>
                            m.key === meta.key ? { ...m, accountNumber: e.target.value } : m
                          )
                        )
                      }
                      className="sm:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono font-bold text-slate-900 dark:text-white disabled:opacity-60"
                    />
                    <select
                      disabled={!isEditing}
                      value={method.accountType}
                      onChange={(e) =>
                        setDraftMethods((prev) =>
                          prev.map((m) =>
                            m.key === meta.key
                              ? { ...m, accountType: e.target.value as PayVerifyAccountType }
                              : m
                          )
                        )
                      }
                      className="min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="personal">{isBn ? 'পার্সোনাল' : 'Personal'}</option>
                      <option value="merchant">{isBn ? 'মার্চেন্ট' : 'Merchant'}</option>
                      <option value="agent">{isBn ? 'এজেন্ট' : 'Agent'}</option>
                    </select>
                  </div>

                  {/* Optional QR Image */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <QrCode className="w-4 h-4 text-slate-500 shrink-0" />
                      {method.qrCodeDataUrl ? (
                        <div className="flex items-center gap-2">
                          <img
                            src={method.qrCodeDataUrl}
                            alt={`${meta.labelEn} QR`}
                            className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white"
                          />
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {isBn ? 'QR যুক্ত আছে' : 'QR attached'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {isBn ? 'QR কোড নেই (ঐচ্ছিক)' : 'No QR code (optional)'}
                        </span>
                      )}
                    </div>

                    {isEditing && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isBn ? 'QR দিন' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) => handleQrUpload(meta.key, e.target.files?.[0] || null)}
                          />
                        </label>
                        {method.qrCodeDataUrl && (
                          <button
                            type="button"
                            aria-label={isBn ? 'QR মুছুন' : 'Remove QR'}
                            onClick={() =>
                              setDraftMethods((prev) =>
                                prev.map((m) =>
                                  m.key === meta.key ? { ...m, qrCodeDataUrl: null } : m
                                )
                              )
                            }
                            className="min-h-[36px] w-9 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </form>

      {/* Audit Log Panel */}
      <div className={`${cardSurface} p-4 sm:p-5 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-[15px] font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>{isBn ? 'PayVerify অডিট লগ' : 'PayVerify Audit Log'}</span>
          </h4>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isBn
              ? `${toBnDigitsPayVerify(auditLogs.length)}টি সাম্প্রতিক লগ`
              : `${auditLogs.length} recent entries`}
          </span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-[13px] text-slate-500 dark:text-slate-400 py-3">
            {isBn ? 'এখনো কোনো PayVerify কার্যক্রম রেকর্ড হয়নি।' : 'No PayVerify events recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-[12.5px]">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{isBn ? 'সময়' : 'Time'}</th>
                  <th className="py-2 pr-3 font-semibold">{isBn ? 'বিবরণ' : 'Event'}</th>
                  <th className="py-2 pr-3 font-semibold">{isBn ? 'টার্গেট' : 'Target'}</th>
                  <th className="py-2 font-semibold">{isBn ? 'ফলাফল' : 'Outcome'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono text-[11.5px]">
                      {new Date(log.timestamp).toLocaleString(isBn ? 'bn-BD' : 'en-US')}
                    </td>
                    <td className="py-2 pr-3 text-slate-800 dark:text-slate-200">
                      {isBn ? log.summaryBn : log.summaryEn}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11.5px] text-slate-600 dark:text-slate-400">
                      {log.targetId}
                    </td>
                    <td className="py-2">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          log.outcome === 'ok'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : log.outcome === 'rejected'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                        }`}
                      >
                        {log.outcome === 'ok'
                          ? isBn
                            ? 'সফল'
                            : 'OK'
                          : log.outcome === 'rejected'
                          ? isBn
                            ? 'প্রত্যাখ্যাত'
                            : 'Rejected'
                          : isBn
                          ? 'ত্রুটি'
                          : 'Error'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
