import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Edit2,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_VOICE_OPTIONS,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  type XonaAdminStatus,
  type XonaVoiceProfileId,
} from '../utils/xonaGuide';
import { getUnifiedIntegrationStatusMeta } from '../utils/integrationsHub';
import { isSafeHttpsGatewayUrl } from '../utils/payverify';

interface AdminXonaIntegrationTabProps {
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

const EMPTY_XONA_STATUS: XonaAdminStatus = {
  enabled: false,
  assistantNameBn: XONA_ASSISTANT_NAME_BN,
  voiceProfile: XONA_DEFAULT_VOICE,
  apiBaseUrl: '',
  hasConnectionKey: false,
  connectionKeyMasked: '',
  lastTestStatus: 'untested',
  lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
  lastTestMessageEn: 'Connection has not been tested yet.',
  lastTestedAt: null,
  updatedAt: null,
  persistenceMode: 'runtime_memory',
};

export const AdminXonaIntegrationTab: React.FC<AdminXonaIntegrationTabProps> = ({
  lang,
  showToast,
  showError,
  recordAudit,
}) => {
  const isBn = lang === 'bn';
  const [status, setStatus] = useState<XonaAdminStatus>(EMPTY_XONA_STATUS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftVoice, setDraftVoice] = useState<XonaVoiceProfileId>(XONA_DEFAULT_VOICE);
  const [draftApiBaseUrl, setDraftApiBaseUrl] = useState('');
  const [draftConnectionKey, setDraftConnectionKey] = useState('');

  const showErrorRef = useRef(showError);
  const showToastRef = useRef(showToast);
  const hasReportedRef = useRef(false);
  const fetchSeqRef = useRef(0);

  useEffect(() => {
    showErrorRef.current = showError;
    showToastRef.current = showToast;
  }, [showError, showToast]);

  const hydrateDraft = useCallback((next: XonaAdminStatus) => {
    setDraftEnabled(next.enabled);
    setDraftVoice(next.voiceProfile || XONA_DEFAULT_VOICE);
    setDraftApiBaseUrl(next.apiBaseUrl || '');
    setDraftConnectionKey('');
  }, []);

  const getBearerHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      throw new Error(
        isBn
          ? 'অ্যাডমিন সেশন যাচাই করা যায়নি। আবার লগইন করুন।'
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
        const resp = await fetch('/api/admin/xona/config', {
          headers,
          cache: 'no-store',
        });
        const data = await resp.json().catch(() => ({}));
        if (seq !== fetchSeqRef.current) return;
        if (!resp.ok || !data.ok) {
          throw new Error(
            data.messageBn ||
              (isBn ? 'জোনা সেটিংস লোড করা যায়নি।' : 'Failed to load Xona settings.')
          );
        }
        setStatus(data.status);
        hydrateDraft(data.status);
        setIsEditing(!data.status.hasConnectionKey);
        hasReportedRef.current = false;
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const msg =
          err instanceof Error
            ? err.message
            : isBn
            ? 'সার্ভারে সংযোগ ব্যর্থ।'
            : 'Connection failed.';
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
    [getBearerHeaders, hydrateDraft, isBn]
  );

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const notifyPublicConfigChanged = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shromik-xona-config-updated'));
    }
  };

  const handleToggleQuick = async () => {
    const nextEnabled = !status.enabled;
    if (nextEnabled && (!status.hasConnectionKey || status.lastTestStatus !== 'ok')) {
      showErrorRef.current(
        isBn
          ? 'চালু করার আগে কী সংরক্ষণ ও সংযোগ পরীক্ষা পাস করুন।'
          : 'Save a connection key and pass the connection test before turning ON.'
      );
      return;
    }
    setIsSaving(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/xona/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(data.messageBn || (isBn ? 'পরিবর্তন ব্যর্থ।' : 'Failed.'));
      }
      setStatus(data.status);
      setDraftEnabled(data.status.enabled);
      notifyPublicConfigChanged();
      recordAudit?.({
        actionType: 'settings_updated',
        targetId: 'xona_assistant',
        targetLabel: 'Xona (জোনা) Assistant Toggle',
        reason: nextEnabled ? 'Enabled Xona assistant' : 'Disabled Xona assistant',
      });
      showToastRef.current(
        nextEnabled
          ? isBn
            ? 'জোনা সহায়ক চালু করা হয়েছে।'
            : 'Xona assistant enabled.'
          : isBn
          ? 'জোনা সহায়ক বন্ধ করা হয়েছে — ভাসমান বাটন আর দেখা যাবে না।'
          : 'Xona disabled — floating button hidden.'
      );
    } catch (err) {
      showErrorRef.current(err instanceof Error ? err.message : isBn ? 'ব্যর্থ হয়েছে।' : 'Failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftApiBaseUrl.trim() && !isSafeHttpsGatewayUrl(draftApiBaseUrl.trim())) {
      showError(
        isBn
          ? 'API Base URL অবশ্যই সঠিক public https:// ঠিকানা হতে হবে।'
          : 'API Base URL must be a safe public https:// URL.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/xona/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: draftEnabled,
          voiceProfile: draftVoice,
          apiBaseUrl: draftApiBaseUrl.trim(),
          connectionKey: draftConnectionKey.trim() || undefined,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(data.messageBn || (isBn ? 'সংরক্ষণ ব্যর্থ।' : 'Save failed.'));
      }
      setStatus(data.status);
      hydrateDraft(data.status);
      setIsEditing(false);
      notifyPublicConfigChanged();
      recordAudit?.({
        actionType: 'settings_updated',
        targetId: 'xona_assistant_config',
        targetLabel: 'Xona (জোনা) Configuration',
        reason: `Updated Xona voice/key settings (enabled: ${data.status.enabled})`,
      });
      showToast(
        isBn
          ? 'জোনা সেটিংস নিরাপদে সংরক্ষিত ও লক করা হয়েছে।'
          : 'Xona settings saved securely and locked.'
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : isBn ? 'সংরক্ষণ ব্যর্থ।' : 'Save failed.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/admin/xona/test', { method: 'POST', headers });
      const data = await resp.json().catch(() => ({}));
      if (data.status) setStatus(data.status);
      if (data.ok) {
        showToast(data.status?.lastTestMessageBn || (isBn ? 'সংযোগ সফল!' : 'Connected!'));
      } else {
        showError(data.status?.lastTestMessageBn || (isBn ? 'পরীক্ষা ব্যর্থ।' : 'Test failed.'));
      }
    } catch {
      showError(isBn ? 'সংযোগ পরীক্ষা ব্যর্থ হয়েছে।' : 'Connection test failed.');
    } finally {
      setIsTesting(false);
    }
  };

  const handlePreviewVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showError(isBn ? 'এই ব্রাউজারে ভয়েস পড়া সমর্থিত নয়।' : 'Speech synthesis not supported.');
      return;
    }
    const profile =
      XONA_VOICE_OPTIONS.find((v) => v.id === draftVoice) || XONA_VOICE_OPTIONS[0];
    const sample = normalizeTextForXonaTts(
      isBn
        ? 'আসসালামু আলাইকুম, আমি জোনা। শ্রমিক সাথী অ্যাপের যেকোনো ট্যাব বুঝতে আমাকে জিজ্ঞেস করুন।'
        : 'Hello, I am জোনা. Ask me anything about using Shromik Sathi.'
    );
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(sample);
    const chosen = pickXonaFemaleVoice(window.speechSynthesis.getVoices(), draftVoice);
    if (chosen) utter.voice = chosen;
    utter.lang = chosen?.lang || profile.langPref;
    utter.rate = profile.rate;
    utter.pitch = profile.pitch;
    window.speechSynthesis.speak(utter);
  };

  const cardSurface =
    'bg-white dark:bg-slate-900 rounded-[20px] border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_2px_rgba(6,78,59,0.03),0_8px_24px_-14px_rgba(6,78,59,0.09)] dark:shadow-none';

  const unifiedStatus = getUnifiedIntegrationStatusMeta({
    enabled: status.enabled,
    hasCredentials: status.hasConnectionKey,
    lastTestStatus: status.lastTestStatus,
    lang,
  });

  if (isLoading) {
    return (
      <div
        data-testid="admin-xona-loading"
        className="space-y-5 min-h-[420px]"
        aria-busy="true"
        aria-label={isBn ? 'জোনা সেটিংস লোড হচ্ছে' : 'Loading Xona settings'}
      >
        <div className={`${cardSurface} p-4 sm:p-5 space-y-4 animate-pulse`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="space-y-2">
                <div className="h-5 w-48 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="h-3.5 w-72 max-w-full rounded-lg bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
            <div className="h-11 w-32 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
          </div>
          <div className="h-12 w-full rounded-xl bg-emerald-50/70 dark:bg-slate-800/60" />
          <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800/50" />
        </div>
        <div className={`${cardSurface} p-4 sm:p-5 space-y-4 animate-pulse min-h-[210px]`}>
          <div className="h-5 w-56 rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
            <div className="h-11 rounded-xl bg-slate-100 dark:bg-slate-800/70" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="admin-xona-tab" className="space-y-5 min-h-[420px]">
      <div className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[17px] sm:text-[18px] font-bold text-slate-900 dark:text-white">
                  {isBn ? 'জোনা (Xona) সহায়ক গাইড' : 'Xona (জোনা) Assistant Guide'}
                </h3>
                <span
                  data-testid="xona-status-badge"
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-bold border ${unifiedStatus.className}`}
                >
                  {unifiedStatus.label}
                </span>
              </div>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {isBn
                  ? 'নাম: জোনা (উচ্চারণ: জোনা, সোনা নয়)। বন্ধ রাখলে ইউজারদের স্ক্রিন থেকে ভাসমান বাটনটি সম্পূর্ণ লুকিয়ে থাকবে।'
                  : 'Name: জোনা (pronounced Jona, not Sona). Turning OFF removes the floating button completely.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="xona-enabled-toggle"
            disabled={isSaving}
            onClick={handleToggleQuick}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
              unifiedStatus.canShowAsLive
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            {unifiedStatus.canShowAsLive
              ? isBn
                ? 'জোনা বন্ধ করুন'
                : 'Turn OFF'
              : isBn
              ? 'জোনা চালু করুন'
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

        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 p-3 text-[12.5px] text-emerald-950 dark:text-emerald-200 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {isBn
              ? 'কানেকশন কী শুধু সার্ভারে সংরক্ষিত থাকে (privateIntegrations/xona ক্লায়েন্ট রুল দ্বারা লকড)। জোনা শুধুমাত্র অ্যাপের নিজস্ব গাইড থেকে উত্তর দেয়—কখনো বেতন বা আইনের সংখ্যা বানিয়ে বলে না।'
              : 'Connection key stays strictly server-side (privateIntegrations/xona denied to clients). Xona answers strictly from the app’s own guide and never invents salary or law numbers.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-slate-800">
          <div className="text-[13px] text-slate-700 dark:text-slate-300">
            <span className="font-semibold">
              {isBn ? status.lastTestMessageBn : status.lastTestMessageEn}
            </span>
          </div>
          <button
            type="button"
            data-testid="xona-test-btn"
            disabled={isTesting}
            onClick={handleTestConnection}
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'সংযোগ পরীক্ষা' : 'Test Connection'}</span>
          </button>
        </div>
      </div>

      {/* Key + Voice Profile Form */}
      <form onSubmit={handleSave} className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
              {isBn ? 'কানেকশন কী ও কণ্ঠস্বর সেটিংস' : 'Connection Key & Voice Settings'}
            </h4>
          </div>

          {!isEditing ? (
            <button
              type="button"
              data-testid="xona-edit-btn"
              onClick={() => setIsEditing(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {status.hasConnectionKey && (
                <button
                  type="button"
                  data-testid="xona-cancel-btn"
                  onClick={() => {
                    hydrateDraft(status);
                    setIsEditing(false);
                  }}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
                </button>
              )}
              <button
                type="submit"
                data-testid="xona-save-btn"
                disabled={isSaving}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ' : 'Save'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Assistant Name (locked to জোনা) */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 block">
              {isBn ? 'সহায়কের নাম (নির্ধারিত)' : 'Assistant Name'}
            </label>
            <input
              type="text"
              readOnly
              value={`${XONA_ASSISTANT_NAME_BN} (উচ্চারণ: জোনা, সোনা নয়)`}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 text-sm font-bold text-slate-800 dark:text-slate-200"
            />
          </div>

          {/* Voice Select */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 block">
              {isBn ? 'কণ্ঠস্বর নির্বাচন' : 'Voice Profile'}
            </label>
            <div className="flex gap-2">
              <select
                data-testid="xona-voice-select"
                disabled={!isEditing}
                value={draftVoice}
                onChange={(e) => setDraftVoice(e.target.value as XonaVoiceProfileId)}
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white disabled:opacity-60"
              >
                {XONA_VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {isBn ? v.labelBn : v.labelEn}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-testid="xona-voice-preview-btn"
                onClick={handlePreviewVoice}
                title={isBn ? 'কণ্ঠস্বর শুনুন' : 'Preview voice'}
                className="min-h-[44px] w-11 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Optional External API Base URL */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 block">
              {isBn ? 'বাহ্যিক Xona API Base URL (ঐচ্ছিক)' : 'External Xona API URL (optional)'}
            </label>
            <input
              type="url"
              data-testid="xona-base-url-input"
              disabled={!isEditing}
              placeholder="https://api.your-xona-endpoint.com"
              value={draftApiBaseUrl}
              onChange={(e) => setDraftApiBaseUrl(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>

          {/* Connection Key (masked & locked after save) */}
          <div className="space-y-1.5">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
              <span>{isBn ? 'কানেকশন কী' : 'Connection Key'}</span>
              {status.hasConnectionKey && (
                <span
                  data-testid="xona-key-set-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold"
                >
                  <Lock className="w-3 h-3" />
                  {isBn
                    ? `সেট আছে (${status.connectionKeyMasked})`
                    : `Set (${status.connectionKeyMasked})`}
                </span>
              )}
            </label>
            <input
              type="password"
              data-testid="xona-key-input"
              autoComplete="new-password"
              disabled={!isEditing}
              placeholder={
                status.hasConnectionKey
                  ? isBn
                    ? `সংরক্ষিত (${status.connectionKeyMasked}) — অপরিবর্তিত রাখতে ফাঁকা রাখুন`
                    : `Saved (${status.connectionKeyMasked}) — leave blank to keep`
                  : isBn
                  ? 'আপনার Xona Connection Key লিখুন'
                  : 'Enter Xona connection key'
              }
              value={
                isEditing
                  ? draftConnectionKey
                  : status.hasConnectionKey
                  ? status.connectionKeyMasked
                  : ''
              }
              onChange={(e) => setDraftConnectionKey(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:opacity-60"
            />
          </div>
        </div>
      </form>
    </div>
  );
};
