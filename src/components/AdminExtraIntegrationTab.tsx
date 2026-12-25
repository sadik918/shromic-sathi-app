import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  MessageSquareText,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import type { Language } from '../types';
import type { AdminAuditLog } from '../utils/adminLogic';
import { toBengaliDigits } from '../utils/calculations';
import {
  getTestBadgeMeta,
  getUnifiedIntegrationStatusMeta,
  type ExtraIntegrationAdminStatus,
  type ExtraIntegrationId,
} from '../utils/integrationsHub';

interface AdminExtraIntegrationTabProps {
  integrationId: ExtraIntegrationId;
  lang: Language;
  readOnly?: boolean;
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  recordAudit?: (entry: {
    actionType: AdminAuditLog['actionType'];
    targetId: string;
    targetLabel: string;
    outcome?: AdminAuditLog['outcome'];
    reason: string;
    metadata?: Record<string, string | number | boolean>;
  }) => AdminAuditLog;
  onStatusChanged?: () => void;
}

export const AdminExtraIntegrationTab: React.FC<AdminExtraIntegrationTabProps> = ({
  integrationId,
  lang,
  readOnly = false,
  showToast,
  showError,
  recordAudit,
  onStatusChanged,
}) => {
  const isBn = lang === 'bn';
  const isXadik = integrationId === 'xadik_ai';
  const displayName = isXadik ? 'XADIK AI' : 'SendX BD';

  const [status, setStatus] = useState<ExtraIntegrationAdminStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnectConfirm, setDisconnectConfirm] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [enabledDraft, setEnabledDraft] = useState(false);
  const [apiBaseUrlDraft, setApiBaseUrlDraft] = useState('');
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [secondaryDraft, setSecondaryDraft] = useState('');

  const showErrorRef = useRef(showError);
  const hasReportedRef = useRef(false);
  const fetchSeqRef = useRef(0);
  useEffect(() => {
    showErrorRef.current = showError;
  }, [showError]);

  const getBearerHeader = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const hydrateFromStatus = useCallback((st: ExtraIntegrationAdminStatus) => {
    setStatus(st);
    setEnabledDraft(st.enabled);
    setApiBaseUrlDraft(st.apiBaseUrl);
    setApiKeyDraft('');
    setSecondaryDraft(st.secondaryValue);
    setIsLocked(Boolean(st.hasApiKey || st.apiBaseUrl));
  }, []);

  const loadConfig = useCallback(async (opts?: { manual?: boolean }) => {
    const seq = ++fetchSeqRef.current;
    if (opts?.manual) {
      hasReportedRef.current = false;
      setLoadError(null);
    }
    setLoading(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/extra/${integrationId}/config`, {
        headers,
        cache: 'no-store',
      });
      if (seq !== fetchSeqRef.current) return;
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && data.status) {
        setLoadError(null);
        hasReportedRef.current = false;
        hydrateFromStatus(data.status);
      } else {
        const msg = isBn
          ? data.messageBn || `${displayName} কনফিগারেশন লোড করা যায়নি।`
          : 'Failed to load integration config.';
        setLoadError(msg);
        if (!hasReportedRef.current) {
          hasReportedRef.current = true;
          showErrorRef.current(msg);
        }
      }
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setLoadError(isBn ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Could not reach server.');
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [displayName, getBearerHeader, hydrateFromStatus, integrationId, isBn]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async () => {
    if (readOnly || saving) return;
    setSaving(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/extra/${integrationId}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          enabled: enabledDraft,
          apiBaseUrl: apiBaseUrlDraft.trim(),
          apiKey: apiKeyDraft.trim() || undefined,
          secondaryValue: secondaryDraft.trim(),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && data.status) {
        hydrateFromStatus(data.status);
        showToast(
          isBn ? `${displayName} সেটিংস নিরাপদে সংরক্ষিত হয়েছে।` : `${displayName} saved safely.`
        );
        recordAudit?.({
          actionType: 'config_updated',
          targetId: integrationId,
          targetLabel: displayName,
          outcome: 'success',
          reason: `Updated ${displayName} config (enabled=${enabledDraft})`,
        });
        onStatusChanged?.();
      } else {
        showError(
          isBn
            ? data.messageBn || 'সংরক্ষণ করা যায়নি।'
            : data.messageEn || 'Could not save settings.'
        );
      }
    } catch {
      showError(isBn ? 'সংরক্ষণ করতে সমস্যা হয়েছে।' : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (!status) return;
    setEnabledDraft(status.enabled);
    setApiBaseUrlDraft(status.apiBaseUrl);
    setApiKeyDraft('');
    setSecondaryDraft(status.secondaryValue);
    setIsLocked(true);
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/extra/${integrationId}/test`, {
        method: 'POST',
        headers,
      });
      const data = await resp.json().catch(() => ({}));
      if (data.status) {
        setStatus(data.status);
        onStatusChanged?.();
        if (data.ok) {
          showToast(isBn ? data.status.lastTestMessageBn : data.status.lastTestMessageEn);
        } else {
          showError(isBn ? data.status.lastTestMessageBn : data.status.lastTestMessageEn);
        }
      } else {
        showError(isBn ? 'সংযোগ পরীক্ষা ব্যর্থ হয়েছে।' : 'Connection test failed.');
      }
    } catch {
      showError(isBn ? 'টেস্ট অনুরোধ ব্যর্থ হয়েছে।' : 'Test request failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (readOnly || disconnecting) return;
    setDisconnecting(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/${integrationId}/disconnect`, {
        method: 'POST',
        headers,
      });
      if (resp.ok) {
        setDisconnectConfirm(false);
        await loadConfig();
        showToast(isBn ? `${displayName} ডিসকানেক্ট করা হয়েছে।` : `${displayName} disconnected.`);
        recordAudit?.({
          actionType: 'config_updated',
          targetId: integrationId,
          targetLabel: displayName,
          outcome: 'success',
          reason: `Disconnected ${displayName} and cleared credentials`,
        });
        onStatusChanged?.();
      } else {
        showError(isBn ? 'ডিসকানেক্ট করা যায়নি।' : 'Disconnect failed.');
      }
    } catch {
      showError(isBn ? 'ডিসকানেক্ট করতে সমস্যা হয়েছে।' : 'Disconnect error.');
    } finally {
      setDisconnecting(false);
    }
  };

  if (loading && !status) {
    return (
      <div
        data-testid={`extra-skeleton-${integrationId}`}
        className="space-y-4 min-h-[520px] animate-pulse"
      >
        <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 h-[112px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-slate-800 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-44 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>
          <div className="h-6 w-16 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 h-[92px]"
            />
          ))}
        </div>
        <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 h-[288px]" />
      </div>
    );
  }

  const unified = getUnifiedIntegrationStatusMeta({
    enabled: Boolean(status?.enabled),
    hasCredentials: Boolean(status?.hasApiKey),
    lastTestStatus: status?.lastTestStatus || 'untested',
    lang,
  });
  const testMeta = getTestBadgeMeta(status?.lastTestStatus || 'untested', lang);

  return (
    <div className="space-y-4">
      {loadError && (
        <div
          role="alert"
          className="rounded-[20px] bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadConfig({ manual: true })}
            className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-xs font-bold cursor-pointer"
          >
            {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}
      {/* Status Header Card */}
      <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-[0_6px_22px_-12px_rgba(6,78,59,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div
            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
              isXadik
                ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
            }`}
          >
            {isXadik ? <Sparkles className="w-6 h-6" /> : <MessageSquareText className="w-6 h-6" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white">
                {displayName}
              </h3>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[12px] font-bold ${unified.className}`}
              >
                {unified.label}
              </span>
              <span
                data-testid={`extra-test-badge-${integrationId}`}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[12px] font-bold ${testMeta.className}`}
              >
                {status?.lastTestStatus === 'ok' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {status?.lastTestStatus === 'failed' && <XCircle className="w-3.5 h-3.5" />}
                {testMeta.label}
              </span>
            </div>
            <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1">
              {isXadik
                ? isBn
                  ? 'ঐচ্ছিক স্মার্ট সাপোর্ট চ্যাট ও উত্তর সহায়ক (বন্ধ থাকলে ইউজার অ্যাপে কোনো ভাঙা UI দেখাবে না)।'
                  : 'Optional smart support chat assistant (hidden cleanly when OFF).'
                : isBn
                ? 'বাংলাদেশি SMS ও OTP নোটিফিকেশন সার্ভিস (কী শুধু সার্ভারে সংরক্ষিত থাকে)।'
                : 'Bangladesh SMS & OTP notification service (keys stay server-only).'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 shrink-0 cursor-pointer">
          <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200">
            {enabledDraft ? (isBn ? 'চালু' : 'ON') : isBn ? 'বন্ধ' : 'OFF'}
          </span>
          <input
            type="checkbox"
            checked={enabledDraft}
            disabled={isLocked || readOnly}
            onChange={(e) => setEnabledDraft(e.target.checked)}
            className="w-5 h-5 accent-emerald-700 cursor-pointer disabled:opacity-50"
          />
        </label>
      </div>

      {/* Real Usage Stats */}
      {status && status.stats.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {status.stats.map((st) => (
            <div
              key={st.labelEn}
              className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-[0_4px_16px_-10px_rgba(6,78,59,0.12)]"
            >
              <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                {isBn ? st.labelBn : st.labelEn}
              </p>
              <p className="text-[24px] font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                {isBn ? toBengaliDigits(st.value) : st.value}
              </p>
            </div>
          ))}
          <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-[0_4px_16px_-10px_rgba(6,78,59,0.12)] col-span-2 sm:col-span-1">
            <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
              {isBn ? 'সর্বশেষ পরীক্ষা' : 'Last Tested'}
            </p>
            <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100 mt-1.5">
              {status.lastTestedAt
                ? new Date(status.lastTestedAt).toLocaleString(isBn ? 'bn-BD' : 'en-US')
                : isBn
                ? 'এখনো পরীক্ষা হয়নি'
                : 'Not tested yet'}
            </p>
          </div>
        </div>
      )}

      {/* Connection Form (Locked after save, Masked key) */}
      <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-[0_6px_22px_-12px_rgba(6,78,59,0.16)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-[17px] font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <span>{isBn ? 'কানেকশন সেটিংস' : 'Connection Settings'}</span>
          </h4>
          {isLocked && !readOnly ? (
            <button
              type="button"
              data-testid={`extra-edit-btn-${integrationId}`}
              onClick={() => setIsLocked(false)}
              className="min-h-[40px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>{isBn ? 'বদলান' : 'Edit'}</span>
            </button>
          ) : null}
        </div>

        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-3.5 py-2.5 text-[12.5px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
          <span>
            {isBn
              ? 'কী একবার দিলে সার্ভারে মাস্কড হয়ে লকড থাকবে। খালি রেখে সেভ করলে আগের কী অক্ষত থাকবে।'
              : 'Keys are saved server-side, masked, and locked after save. Leave blank to keep existing key.'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200">
              {isBn ? 'API Base URL (HTTPS)' : 'API Base URL (HTTPS)'}
            </span>
            <input
              type="url"
              disabled={isLocked || readOnly}
              placeholder={
                isXadik
                  ? isBn
                    ? 'যেমন: https://api.xadik.ai/v1'
                    : 'e.g. https://api.xadik.ai/v1'
                  : isBn
                  ? 'যেমন: https://api.sendxbd.com/v1'
                  : 'e.g. https://api.sendxbd.com/v1'
              }
              value={apiBaseUrlDraft}
              onChange={(e) => setApiBaseUrlDraft(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 text-[14px] text-slate-900 dark:text-white"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200">
              {isXadik
                ? isBn
                  ? 'মডেল নাম (ঐচ্ছিক)'
                  : 'Model Name (Optional)'
                : isBn
                ? 'Sender ID'
                : 'Sender ID'}
            </span>
            <input
              type="text"
              disabled={isLocked || readOnly}
              placeholder={
                isXadik
                  ? isBn
                    ? 'যেমন: xadik-support-v1'
                    : 'e.g. xadik-support-v1'
                  : isBn
                  ? 'যেমন: SHROMIK'
                  : 'e.g. SHROMIK'
              }
              value={secondaryDraft}
              onChange={(e) => setSecondaryDraft(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 text-[14px] text-slate-900 dark:text-white"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-slate-700 dark:text-slate-200">
                {isBn ? 'API কী (গোপন)' : 'API Key (Secret)'}
              </span>
              {status?.hasApiKey && (
                <span
                  data-testid={`extra-key-set-${integrationId}`}
                  className="inline-flex items-center gap-1 text-[12px] font-bold text-emerald-700 dark:text-emerald-400"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isBn ? 'সংরক্ষিত' : 'Set'}: {status.apiKeyMasked}
                  </span>
                </span>
              )}
            </div>
            <input
              type="password"
              autoComplete="new-password"
              disabled={isLocked || readOnly}
              data-testid={`extra-key-input-${integrationId}`}
              placeholder={
                status?.hasApiKey
                  ? isBn
                    ? 'পরিবর্তন করতে নতুন কী লিখুন (খালি রাখলে আগেরটি থাকবে)'
                    : 'Enter new key to replace (blank keeps saved key)'
                  : isBn
                  ? 'যেমন: আপনার API কী এখানে দিন'
                  : 'Paste your API key once'
              }
              value={apiKeyDraft}
              onChange={(e) => setApiKeyDraft(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 text-[14px] text-slate-900 dark:text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {!isLocked && !readOnly && (
            <>
              <button
                type="button"
                data-testid={`extra-save-btn-${integrationId}`}
                disabled={saving}
                onClick={handleSave}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[13.5px] font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ ও লক করুন' : 'Save & Lock'}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[13.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-testid={`extra-test-btn-${integrationId}`}
            disabled={testing || readOnly}
            onClick={handleTest}
            className="min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${testing ? 'animate-spin' : ''}`} />
            <span>{testing ? (isBn ? 'পরীক্ষা চলছে...' : 'Testing...') : isBn ? 'সংযোগ টেস্ট করুন' : 'Test Connection'}</span>
          </button>
        </div>

        {status?.lastTestMessageBn && (
          <p className="text-[12.5px] text-slate-600 dark:text-slate-400">
            {isBn ? status.lastTestMessageBn : status.lastTestMessageEn}
          </p>
        )}
      </div>

      {/* Audit Log */}
      {status && status.auditLogs.length > 0 && (
        <div className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-[0_6px_22px_-12px_rgba(6,78,59,0.14)] space-y-3">
          <h4 className="text-[15px] font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>{isBn ? 'সাম্প্রতিক অডিট লগ' : 'Recent Audit Log'}</span>
          </h4>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {status.auditLogs.map((a) => (
              <div
                key={a.id}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-[12.5px]"
              >
                <span className="text-slate-800 dark:text-slate-100 break-words">
                  {isBn ? a.summaryBn : a.summaryEn}
                </span>
                <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                  {new Date(a.timestamp).toLocaleTimeString(isBn ? 'bn-BD' : 'en-US')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Danger Zone: Disconnect */}
      {!readOnly && (
        <div className="rounded-[20px] bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900 p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-[15px] font-extrabold text-rose-800 dark:text-rose-200">
                {isBn ? 'ডেঞ্জার জোন — ডিসকানেক্ট' : 'Danger Zone — Disconnect'}
              </h4>
              <p className="text-[12.5px] text-rose-700 dark:text-rose-300 mt-0.5">
                {isBn
                  ? 'ডিসকানেক্ট করলে সংরক্ষিত API কী মুছে যাবে এবং ফিচারটি ইউজার অ্যাপ থেকে বন্ধ হয়ে যাবে।'
                  : 'Disconnecting clears the saved API key and turns this integration OFF.'}
              </p>
            </div>
          </div>

          {!disconnectConfirm ? (
            <button
              type="button"
              data-testid={`extra-disconnect-btn-${integrationId}`}
              onClick={() => setDisconnectConfirm(true)}
              className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{isBn ? 'ডিসকানেক্ট করুন' : 'Disconnect'}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid={`extra-disconnect-confirm-${integrationId}`}
                disabled={disconnecting}
                onClick={handleDisconnect}
                className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-extrabold cursor-pointer disabled:opacity-50"
              >
                {disconnecting
                  ? isBn
                    ? 'মুছে ফেলা হচ্ছে...'
                    : 'Disconnecting...'
                  : isBn
                  ? 'হ্যাঁ, ডিসকানেক্ট করুন'
                  : 'Yes, Disconnect'}
              </button>
              <button
                type="button"
                onClick={() => setDisconnectConfirm(false)}
                className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[13px] font-bold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
