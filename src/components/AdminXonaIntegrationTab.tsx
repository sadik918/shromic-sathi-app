import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Edit2,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_VOICE_OPTIONS,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  type XonaAdminStatus,
  type XonaVoiceProfileId,
} from '../utils/xonaGuide';
import { getUnifiedIntegrationStatusMeta } from '../utils/integrationsHub';
import { isSafeHttpsGatewayUrl } from '../utils/payverify';
import {
  classifyIntegrationError,
  fetchXonaAdminClient,
  sanitizeIntegrationAuditReason,
  saveXonaAdminClient,
  testXonaAdminClient,
} from '../utils/integrationsFirestoreClient';
import { AdminXonaUsageAnalytics } from './AdminXonaUsageAnalytics';

interface AdminXonaIntegrationTabProps {
  lang: 'bn' | 'en';
  readOnly?: boolean;
  /** True only for verified Admin or Super Admin — shows Usage (ব্যবহার) analytics tab. */
  canViewAnalytics?: boolean;
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  onStatusChanged?: () => void;
  recordAudit?: (params: {
    actionType: any;
    targetId: string;
    targetLabel: string;
    outcome?: 'success' | 'denied' | 'failed';
    reason: string;
    metadata?: Record<string, any>;
  }) => any;
}

const EMPTY_XONA_STATUS: XonaAdminStatus = {
  enabled: false,
  assistantNameBn: XONA_ASSISTANT_NAME_BN,
  voiceProfile: XONA_DEFAULT_VOICE,
  apiBaseUrl: XONA_DEFAULT_WORKER_URL,
  hasConnectionKey: true,
  connectionKeyMasked: '',
  lastTestStatus: 'untested',
  lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
  lastTestMessageEn: 'Connection has not been tested yet.',
  lastTestedAt: null,
  updatedAt: null,
  persistenceMode: 'firestore',
};

export const AdminXonaIntegrationTab: React.FC<AdminXonaIntegrationTabProps> = ({
  lang,
  readOnly = false,
  canViewAnalytics = false,
  showToast,
  showError,
  onStatusChanged,
  recordAudit,
}) => {
  const isBn = lang === 'bn';
  const [activeSubTab, setActiveSubTab] = useState<'settings' | 'usage'>('settings');
  const [status, setStatus] = useState<XonaAdminStatus>(EMPTY_XONA_STATUS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  const [draftEnabled, setDraftEnabled] = useState(false);
  const [draftVoice, setDraftVoice] = useState<XonaVoiceProfileId>(XONA_DEFAULT_VOICE);
  const [draftApiBaseUrl, setDraftApiBaseUrl] = useState(XONA_DEFAULT_WORKER_URL);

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
    setDraftApiBaseUrl(next.apiBaseUrl || XONA_DEFAULT_WORKER_URL);
  }, []);

  const fetchStatus = useCallback(
    async (opts?: { manual?: boolean }) => {
      const seq = ++fetchSeqRef.current;
      if (opts?.manual) {
        hasReportedRef.current = false;
      }
      setIsLoading(true);
      setLoadError('');
      try {
        const nextStatus = await fetchXonaAdminClient({
          lang,
          readOnly,
          recordAudit,
        });
        if (seq !== fetchSeqRef.current) return;
        setStatus(nextStatus);
        hydrateDraft(nextStatus);
        setIsEditing(!readOnly && !nextStatus.apiBaseUrl);
        hasReportedRef.current = false;
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const msg = classifyIntegrationError(err, lang, {
          bn: 'জোনা সেটিংস লোড করা যায়নি।',
          en: 'Failed to load Xona settings.',
        }).message;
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
    [hydrateDraft, lang, readOnly, recordAudit]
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
    if (readOnly || isSaving) return;
    const nextEnabled = !status.enabled;
    if (nextEnabled && (!status.apiBaseUrl || !isSafeHttpsGatewayUrl(status.apiBaseUrl) || status.lastTestStatus !== 'ok')) {
      showErrorRef.current(
        isBn
          ? 'চালু করার আগে Worker URL সংরক্ষণ ও সংযোগ পরীক্ষা (/health) পাস করুন।'
          : 'Save the Worker URL and pass the /health connection test before turning ON.'
      );
      return;
    }
    setIsSaving(true);
    try {
      const nextStatus = await saveXonaAdminClient({
        lang,
        readOnly,
        payload: { enabled: nextEnabled },
        recordAudit,
      });
      setStatus(nextStatus);
      setDraftEnabled(nextStatus.enabled);
      notifyPublicConfigChanged();
      onStatusChanged?.();
      recordAudit?.({
        actionType: 'settings_updated',
        targetId: 'xona_assistant',
        targetLabel: 'Xona (জোনা) Assistant Toggle',
        outcome: 'success',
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
      showErrorRef.current(
        classifyIntegrationError(err, lang, {
          bn: 'জোনা স্ট্যাটাস পরিবর্তন ব্যর্থ হয়েছে।',
          en: 'Failed to update Xona toggle.',
        }).message
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || isSaving) return;
    const cleanUrl = (draftApiBaseUrl || XONA_DEFAULT_WORKER_URL).trim().replace(/\/+$/, '');
    if (!isSafeHttpsGatewayUrl(cleanUrl)) {
      showError(
        isBn
          ? 'Worker URL অবশ্যই সঠিক public https:// ঠিকানা হতে হবে।'
          : 'Worker URL must be a safe public https:// URL.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const nextStatus = await saveXonaAdminClient({
        lang,
        readOnly,
        payload: {
          enabled: draftEnabled,
          voiceProfile: draftVoice,
          apiBaseUrl: cleanUrl,
        },
        recordAudit,
      });
      setStatus(nextStatus);
      hydrateDraft(nextStatus);
      setIsEditing(false);
      notifyPublicConfigChanged();
      onStatusChanged?.();
      recordAudit?.({
        actionType: 'settings_updated',
        targetId: 'xona_assistant_config',
        targetLabel: 'Xona (জোনা) Worker Config',
        outcome: 'success',
        reason: sanitizeIntegrationAuditReason(
          `Updated Xona Worker URL & voice settings (enabled: ${nextStatus.enabled})`
        ),
      });
      showToast(
        isBn
          ? 'জোনা Worker সেটিংস সংরক্ষিত হয়েছে।'
          : 'Xona Worker settings saved.'
      );
    } catch (err) {
      showError(
        classifyIntegrationError(err, lang, {
          bn: 'জোনা সেটিংস সংরক্ষণ ব্যর্থ হয়েছে।',
          en: 'Failed to save Xona settings.',
        }).message
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (readOnly || isTesting) return;
    const cleanUrl = (draftApiBaseUrl || status.apiBaseUrl || XONA_DEFAULT_WORKER_URL).trim().replace(/\/+$/, '');
    if (!isSafeHttpsGatewayUrl(cleanUrl)) {
      showError(
        isBn
          ? 'সঠিক public https:// Worker URL প্রদান করুন।'
          : 'Provide a valid public https:// Worker URL.'
      );
      return;
    }
    setIsTesting(true);
    try {
      const nextStatus = await testXonaAdminClient({
        lang,
        readOnly,
        workerUrlOverride: cleanUrl,
        recordAudit,
      });
      setStatus(nextStatus);
      hydrateDraft(nextStatus);
      notifyPublicConfigChanged();
      onStatusChanged?.();
      if (nextStatus.lastTestStatus === 'ok') {
        showToast(isBn ? nextStatus.lastTestMessageBn : nextStatus.lastTestMessageEn);
      } else {
        showError(isBn ? nextStatus.lastTestMessageBn : nextStatus.lastTestMessageEn);
      }
    } catch (err) {
      showError(
        classifyIntegrationError(err, lang, {
          bn: 'জোনা সংযোগ পরীক্ষা ব্যর্থ হয়েছে।',
          en: 'Connection test failed.',
        }).message
      );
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
    hasCredentials: Boolean(status.apiBaseUrl && isSafeHttpsGatewayUrl(status.apiBaseUrl)),
    lastTestStatus: status.lastTestStatus,
    lang,
  });

  const subTabBar = canViewAnalytics ? (
    <div
      role="tablist"
      aria-label={isBn ? 'জোনা বিভাগ' : 'Xona sections'}
      className="inline-flex w-full sm:w-auto items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 gap-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeSubTab === 'settings'}
        data-testid="xona-subtab-settings"
        onClick={() => setActiveSubTab('settings')}
        className={`flex-1 sm:flex-none min-h-[40px] px-4 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
          activeSubTab === 'settings'
            ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Sparkles className="w-4 h-4 shrink-0" />
        <span>{isBn ? 'সেটিংস' : 'Settings'}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeSubTab === 'usage'}
        data-testid="xona-subtab-usage"
        onClick={() => setActiveSubTab('usage')}
        className={`flex-1 sm:flex-none min-h-[40px] px-4 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
          activeSubTab === 'usage'
            ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs'
            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <BarChart3 className="w-4 h-4 shrink-0" />
        <span>{isBn ? 'ব্যবহার' : 'Usage'}</span>
      </button>
    </div>
  ) : null;

  if (canViewAnalytics && activeSubTab === 'usage') {
    return (
      <div data-testid="admin-xona-tab" className="space-y-5 min-h-[420px]">
        {subTabBar}
        <AdminXonaUsageAnalytics lang={lang} canViewAnalytics={canViewAnalytics} />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        data-testid="admin-xona-loading"
        className="space-y-5 min-h-[420px]"
        aria-busy="true"
        aria-label={isBn ? 'জোনা সেটিংস লোড হচ্ছে' : 'Loading Xona settings'}
      >
        {subTabBar}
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
      {subTabBar}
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
            disabled={isSaving || readOnly}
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
              ? 'এই অ্যাপ বা অ্যাডমিন ফর্মে কোনো API Key রাখা হয় না — গোপন কী শুধুমাত্র Cloudflare Worker সিক্রেটে সংরক্ষিত থাকে। সংযোগ পরীক্ষা সরাসরি Worker-এর /health এন্ডপয়েন্ট যাচাই করে।'
              : 'No API key is stored in the app or admin form — secrets live strictly in the Cloudflare Worker. Connection test checks the live /health endpoint.'}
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
            disabled={isTesting || readOnly}
            onClick={handleTestConnection}
            className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'সংযোগ পরীক্ষা' : 'Test Connection'}</span>
          </button>
        </div>
      </div>

      {/* Worker URL + Voice Profile Form (NO API key field) */}
      <form onSubmit={handleSave} className={`${cardSurface} p-4 sm:p-5 space-y-4`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h4 className="text-[16px] font-bold text-slate-900 dark:text-white">
              {isBn ? 'Worker URL ও কণ্ঠস্বর সেটিংস' : 'Worker URL & Voice Settings'}
            </h4>
          </div>

          {!readOnly && !isEditing ? (
            <button
              type="button"
              data-testid="xona-edit-btn"
              onClick={() => setIsEditing(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit2 className="w-4 h-4" />
              <span>{isBn ? 'সম্পাদনা' : 'Edit'}</span>
            </button>
          ) : !readOnly ? (
            <div className="flex items-center gap-2">
              {Boolean(status.apiBaseUrl) && (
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
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Cloudflare Worker URL (prefilled, NO API key needed) */}
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 block">
              {isBn ? 'Xona Worker URL' : 'Xona Worker URL'}
            </label>
            <input
              type="url"
              data-testid="xona-base-url-input"
              disabled={!isEditing}
              placeholder={XONA_DEFAULT_WORKER_URL}
              value={draftApiBaseUrl}
              onChange={(e) => setDraftApiBaseUrl(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white disabled:opacity-75"
            />
          </div>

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
                className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white disabled:opacity-75"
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
        </div>
      </form>
    </div>
  );
};
