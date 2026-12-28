import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Edit2,
  Globe,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_KNOWLEDGE_VERSION,
  XONA_VOICE_OPTIONS,
  isBanglaVoiceAvailable,
  listAvailableXonaVoices,
  readXonaAdminDeviceVoice,
  writeXonaAdminDeviceVoice,
  type XonaAdminStatus,
  type XonaVoiceProfileId,
} from '../utils/xonaGuide';
import {
  XONA_KNOWLEDGE_ENTRIES,
  XONA_KNOWLEDGE_MAX_NOTE_LENGTH,
  XONA_KNOWLEDGE_UPDATED_DATE,
} from '../utils/xonaKnowledgePack';
import {
  clearXonaTtsAdminLogs,
  getXonaTtsAdminLogs,
  playXonaSpeechWithFallback,
  recordXonaTtsAdminStatus,
  unlockXonaAudioForGesture,
  type XonaTtsAdminStatusLog,
} from '../utils/xonaTts';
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
  knowledgeNote: '',
  knowledgeVersion: XONA_KNOWLEDGE_VERSION,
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
  const [draftDeviceVoice, setDraftDeviceVoice] = useState<string>(() => readXonaAdminDeviceVoice());
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState(false);
  const [draftApiBaseUrl, setDraftApiBaseUrl] = useState(XONA_DEFAULT_WORKER_URL);
  const [draftKnowledgeNote, setDraftKnowledgeNote] = useState('');
  const [ttsLogs, setTtsLogs] = useState<XonaTtsAdminStatusLog[]>(() => getXonaTtsAdminLogs());
  const [voiceTestStatus, setVoiceTestStatus] = useState<{ ok: boolean; label: string } | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const syncVoices = () => {
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          setAvailableVoices(window.speechSynthesis.getVoices() || []);
        }
      } catch {
        setAvailableVoices([]);
      }
    };
    syncVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    }
    return () => {
      try {
        previewAbortRef.current?.abort();
      } catch {
        // ignore
      }
      previewAbortRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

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
    setDraftDeviceVoice(readXonaAdminDeviceVoice());
    setDraftApiBaseUrl(next.apiBaseUrl || XONA_DEFAULT_WORKER_URL);
    setDraftKnowledgeNote(next.knowledgeNote || '');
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
          knowledgeNote: draftKnowledgeNote,
        },
        recordAudit,
      });
      writeXonaAdminDeviceVoice(draftDeviceVoice);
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

  const handlePreviewVoice = async () => {
    if (isPreviewingVoice) {
      try {
        previewAbortRef.current?.abort();
      } catch {
        // ignore
      }
      previewAbortRef.current = null;
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      setIsPreviewingVoice(false);
      return;
    }

    unlockXonaAudioForGesture();
    setVoiceTestStatus(null);
    const voices =
      availableVoices.length > 0
        ? availableVoices
        : typeof window !== 'undefined' && 'speechSynthesis' in window
        ? window.speechSynthesis.getVoices() || []
        : [];
    const profile =
      XONA_VOICE_OPTIONS.find((v) => v.id === draftVoice) || XONA_VOICE_OPTIONS[0];
    const spokenLang: 'bn' | 'en' = profile.langPref.toLowerCase().startsWith('en') ? 'en' : 'bn';
    const sample =
      spokenLang === 'bn'
        ? 'আসসালামু আলাইকুম, আমি জোনা। আজ ২৫ ডিসেম্বর, শুক্রবার — আপনার আনুমানিক ওটি আয় ৳১২৮ টাকা।'
        : 'Hello, I am জোনা. Today is 25 December, your estimated overtime pay is ৳128.';

    const controller = new AbortController();
    previewAbortRef.current = controller;
    setIsPreviewingVoice(true);

    try {
      const res = await playXonaSpeechWithFallback({
        text: sample,
        lang: spokenLang,
        profileId: draftVoice,
        rate: spokenLang === 'bn' ? 0.95 : profile.rate,
        preferredDeviceVoice: draftDeviceVoice || undefined,
        workerUrl: draftApiBaseUrl || status.apiBaseUrl,
        voices: voices.length > 0 ? voices : undefined,
        signal: controller.signal,
        bypassWorkerCooldown: true,
        allowNativeBnWithoutListedVoice: true,
      });
      if (!res.aborted) {
        const exactDetail = res.exactError || res.reason || 'playback_failed';
        const isBlocked =
          res.reason === 'playback_blocked' || /NotAllowedError|not-allowed/i.test(exactDetail);
        const statusTag =
          res.used === 'worker'
            ? 'worker_ok'
            : res.used === 'device_bn' || res.used === 'device_en'
            ? 'device_fallback'
            : res.used === 'server_gemini'
            ? 'server_ok'
            : res.used === 'cache'
            ? 'cache_ok'
            : res.reason || 'failed';
        recordXonaTtsAdminStatus(
          'playback',
          res.ok ? statusTag : res.reason || 'failed',
          res.ok ? `admin_test_${statusTag}` : exactDetail
        );
        const sourceLabelBn: Record<string, string> = {
          worker: 'worker_ok (Worker WAV)',
          server_gemini: 'server_ok (/api/xona/tts)',
          cache: 'ক্যাশড <audio> blob',
          device_bn: 'device_fallback (bn-BD/bn-IN)',
          device_en: 'device_fallback (en)',
        };
        if (res.ok) {
          setVoiceTestStatus({
            ok: true,
            label: isBn
              ? `প্লে হয়েছে (${sourceLabelBn[res.used] || statusTag})`
              : `Played (${statusTag})`,
          });
        } else {
          const errLabel = isBlocked
            ? isBn
              ? `অডিও ব্লকড: ${exactDetail}`
              : `Audio blocked: ${exactDetail}`
            : isBn
            ? `ভয়েস প্লে ব্যর্থ: ${exactDetail}`
            : `Voice playback failed: ${exactDetail}`;
          setVoiceTestStatus({ ok: false, label: errLabel });
          showError(errLabel);
        }
      }
    } catch (err: unknown) {
      const exactErr = err instanceof Error ? `${err.name}: ${err.message}` : 'playback_error';
      recordXonaTtsAdminStatus(
          'playback',
          'error',
          exactErr
      );
      setVoiceTestStatus({
        ok: false,
        label: isBn ? `ভয়েস প্লে ত্রুটি: ${exactErr}` : `Voice playback error: ${exactErr}`,
      });
      showError(exactErr);
    } finally {
      setTtsLogs(getXonaTtsAdminLogs());
      if (previewAbortRef.current === controller) {
        previewAbortRef.current = null;
        setIsPreviewingVoice(false);
      }
    }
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
          <div className="text-[13px] text-slate-700 dark:text-slate-300 space-y-1">
            <span className="font-semibold block">
              {isBn ? status.lastTestMessageBn : status.lastTestMessageEn}
            </span>
            {voiceTestStatus && (
              <span
                data-testid="xona-admin-voice-test-result"
                className={`inline-block text-[12px] font-bold px-2.5 py-0.5 rounded-lg border ${
                  voiceTestStatus.ok
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                }`}
              >
                {voiceTestStatus.label}
              </span>
            )}
            <span
              data-testid="xona-admin-last-tts-status"
              className="block text-[11.5px] font-mono text-slate-600 dark:text-slate-400"
            >
              {(() => {
                const last = ttsLogs.length > 0 ? ttsLogs[ttsLogs.length - 1] : null;
                if (!last) {
                  return isBn
                    ? 'সর্বশেষ TTS স্ট্যাটাস: এখনো কোনো লগ নেই'
                    : 'Last TTS status: no logs yet';
                }
                const label = `${last.stage} · ${String(last.status)} · ${last.reason}`;
                return isBn ? `সর্বশেষ TTS স্ট্যাটাস: ${label}` : `Last TTS status: ${label}`;
              })()}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="xona-admin-voice-test-btn"
              onClick={handlePreviewVoice}
              className={`min-h-[42px] px-3.5 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                isPreviewingVoice
                  ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200'
                  : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {isPreviewingVoice ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isBn ? 'থামান' : 'Stop'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4" />
                  <span>{isBn ? 'ভয়েস টেস্ট' : 'Test Voice'}</span>
                </>
              )}
            </button>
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

        {ttsLogs.length > 0 && (
          <div
            data-testid="admin-xona-tts-logs"
            className="rounded-xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 p-3 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-amber-900 dark:text-amber-200">
                {isBn
                  ? `সর্বশেষ ভয়েস/TTS ডায়াগনস্টিক লগ (শুধু অ্যাডমিন · ${ttsLogs.length}টি)`
                  : `Recent Voice/TTS Diagnostic Log (Admin Only · ${ttsLogs.length})`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTtsLogs(getXonaTtsAdminLogs())}
                  className="text-[11px] font-bold text-amber-800 dark:text-amber-300 underline cursor-pointer"
                >
                  {isBn ? 'রিফ্রেশ' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearXonaTtsAdminLogs();
                    setTtsLogs([]);
                  }}
                  className="text-[11px] font-bold text-rose-700 dark:text-rose-300 underline cursor-pointer"
                >
                  {isBn ? 'মুছুন' : 'Clear'}
                </button>
              </div>
            </div>
            <div className="space-y-1 max-h-36 overflow-y-auto text-[11.5px] font-mono text-amber-950 dark:text-amber-100">
              {[...ttsLogs].reverse().slice(0, 8).map((entry, idx) => (
                <div key={`${entry.at}_${idx}`} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    [{entry.stage}] {String(entry.status)} · {entry.reason}
                  </span>
                  <span className="text-[10.5px] opacity-75 shrink-0">
                    {new Date(entry.at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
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

          {/* Voice Profile + Device Voice Select + Preview */}
          <div className="space-y-2.5 sm:col-span-2">
            <label className="text-[13px] font-bold text-slate-700 dark:text-slate-200 block">
              {isBn ? 'কণ্ঠস্বর প্রোফাইল (সর্বোত্তম বাংলা নারী কণ্ঠ)' : 'Voice Profile (Bangla Female)'}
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
                title={
                  isPreviewingVoice
                    ? isBn
                      ? 'থামান'
                      : 'Stop preview'
                    : isBn
                    ? 'কণ্ঠস্বর শুনুন'
                    : 'Preview voice'
                }
                className={`min-h-[44px] px-3.5 rounded-xl border flex items-center justify-center gap-1.5 shrink-0 cursor-pointer text-[13px] font-bold whitespace-nowrap transition-colors ${
                  isPreviewingVoice
                    ? 'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200'
                    : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isPreviewingVoice ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{isBn ? 'থামান' : 'Stop'}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4" />
                    <span>{isBn ? 'শুনুন' : 'Preview'}</span>
                  </>
                )}
              </button>
            </div>

            {availableVoices.length > 0 && (() => {
              const listed = listAvailableXonaVoices(availableVoices);
              const bnCount = listed.filter((v) => v.isBangla).length;
              return (
                <div className="space-y-1.5 pt-1">
                  <label className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-300 block">
                    {isBn
                      ? `ডিভাইসে পাওয়া কণ্ঠস্বর (${listed.length}টি, বাংলা: ${bnCount}টি)`
                      : `Available Device Voices (${listed.length}, Bangla: ${bnCount})`}
                  </label>
                  <select
                    data-testid="xona-device-voice-select"
                    disabled={!isEditing}
                    value={draftDeviceVoice}
                    onChange={(e) => setDraftDeviceVoice(e.target.value)}
                    className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-white disabled:opacity-75"
                  >
                    <option value="">
                      {isBn
                        ? 'স্বয়ংক্রিয় (সেরা বাংলা নারী কণ্ঠ bn-BD/bn-IN)'
                        : 'Auto (Best Bangla female voice bn-BD/bn-IN)'}
                    </option>
                    {listed.map((v) => (
                      <option key={`${v.name}_${v.lang}`} value={v.name}>
                        {isBn ? v.labelBn : v.labelEn}
                      </option>
                    ))}
                  </select>
                  {!isBanglaVoiceAvailable(availableVoices) && (
                    <p
                      data-testid="xona-no-bn-voice-note"
                      className="text-[12px] font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl px-3 py-2 leading-snug"
                    >
                      {isBn
                        ? 'এই ডিভাইসে স্থানীয় বাংলা ভয়েস নেই — জোনা স্বয়ংক্রিয়ভাবে ক্লাউড ভয়েস সার্ভার ব্যবহার করে বাংলায় কথা বলবে।'
                        : 'No built-in Bangla voice on this device — Xona will automatically use the cloud voice server for Bangla speech.'}
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* App Knowledge Pack & Editable Admin Note */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <h5 className="text-[14px] font-bold text-slate-900 dark:text-white">
                {isBn ? 'অ্যাপ নলেজ প্যাক ও অ্যাডমিন নোট' : 'App Knowledge Pack & Admin Note'}
              </h5>
            </div>
            <span
              data-testid="xona-knowledge-version"
              className="text-[11.5px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
            >
              v{status.knowledgeVersion || XONA_KNOWLEDGE_VERSION}
            </span>
          </div>
          <p className="text-[12.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {isBn
              ? `সব ট্যাবের ব্যবহার, বেতন/ওভারটাইম/বোনাস/ছুটির নিয়ম, শুক্রবার, ক্যালকুলেটর সূত্র, শ্রম আইন ও হেল্পলাইন (১৬৩৫৭/৯৯৯), রিপোর্ট, সাবস্ক্রিপশন, নিরাপত্তা ও সাপোর্টসহ মোট ${XONA_KNOWLEDGE_ENTRIES.length}টি যাচাইকৃত নিয়ম যুক্ত আছে (আপডেট: ${XONA_KNOWLEDGE_UPDATED_DATE})।`
              : `Includes ${XONA_KNOWLEDGE_ENTRIES.length} verified rule guides covering all tabs, salary/OT/bonus/leave rules, Friday, calculator formulas, labour law & helplines (16357/999), reports, subscriptions, security & support (updated: ${XONA_KNOWLEDGE_UPDATED_DATE}).`}
          </p>
          <div className="space-y-1">
            <label
              htmlFor="xona-knowledge-note"
              className="text-[12.5px] font-bold text-slate-700 dark:text-slate-200 block"
            >
              {isBn
                ? 'অ্যাডমিন নলেজ নোট (জোনা এই নোটটি অনুসরণ করে উত্তর দেবে)'
                : 'Admin Knowledge Note (Xona includes this in answers)'}
            </label>
            <textarea
              id="xona-knowledge-note"
              data-testid="xona-knowledge-note-input"
              disabled={!isEditing}
              maxLength={XONA_KNOWLEDGE_MAX_NOTE_LENGTH}
              rows={3}
              value={draftKnowledgeNote}
              onChange={(e) => setDraftKnowledgeNote(e.target.value)}
              placeholder={
                isBn
                  ? 'যেমন: নতুন কোনো নোটিশ, সাপোর্ট সময় বা বিশেষ নিয়ম লিখুন যা জোনা ব্যবহারকারীদের জানাবে...'
                  : 'e.g. Add any updated notice, support hours, or policy note for Xona to share...'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white disabled:opacity-75 resize-y"
            />
            <div className="flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400">
              <span>
                {isBn
                  ? 'সংরক্ষণ করতে উপরের "সম্পাদনা" → "সংরক্ষণ" বাটন ব্যবহার করুন।'
                  : 'Use Edit → Save above to publish changes.'}
              </span>
              <span className="font-mono">
                {draftKnowledgeNote.length}/{XONA_KNOWLEDGE_MAX_NOTE_LENGTH}
              </span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
