import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CreditCard,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Plug,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { auth } from '../firebase';
import type { Language } from '../types';
import type { AdminAuditLog, AdminRole } from '../utils/adminLogic';
import { toBengaliDigits } from '../utils/calculations';
import { buildAdminRoutePath, parseAdminRoute } from '../utils/authSecurityLogic';
import {
  FUTURE_INTEGRATION_SLOTS,
  REAL_INTEGRATION_CATALOG,
  getTestBadgeMeta,
  getUnifiedIntegrationStatusMeta,
  isRealIntegrationId,
  type IntegrationHubCardSummary,
  type IntegrationsHubOverviewResponse,
  type RealIntegrationId,
} from '../utils/integrationsHub';
import { AdminPayVerifyIntegrationTab } from './AdminPayVerifyIntegrationTab';
import { AdminXonaIntegrationTab } from './AdminXonaIntegrationTab';
import { AdminExtraIntegrationTab } from './AdminExtraIntegrationTab';

interface AdminIntegrationsHubSectionProps {
  lang: Language;
  effectiveRole: AdminRole;
  showToast: (msg: string) => void;
  showError: (msg: string) => void;
  recordAudit: (entry: {
    actionType: AdminAuditLog['actionType'];
    targetId: string;
    targetLabel: string;
    outcome?: AdminAuditLog['outcome'];
    reason: string;
    metadata?: Record<string, string | number | boolean>;
  }) => AdminAuditLog;
}

function getIntegrationIcon(id: RealIntegrationId) {
  switch (id) {
    case 'payverify':
      return <CreditCard className="w-6 h-6" />;
    case 'xona':
      return <Sparkles className="w-6 h-6" />;
    case 'xadik_ai':
      return <Sparkles className="w-6 h-6" />;
    case 'sendx_bd':
      return <MessageSquareText className="w-6 h-6" />;
  }
}

function getFutureIcon(id: string) {
  switch (id) {
    case 'bkash_merchant':
      return <Smartphone className="w-5 h-5" />;
    case 'whatsapp_business':
      return <MessageCircle className="w-5 h-5" />;
    default:
      return <Mail className="w-5 h-5" />;
  }
}

export const AdminIntegrationsHubSection: React.FC<AdminIntegrationsHubSectionProps> = ({
  lang,
  effectiveRole,
  showToast,
  showError,
  recordAudit,
}) => {
  const isBn = lang === 'bn';
  const isReadOnly = effectiveRole === 'support_moderator';

  const [hub, setHub] = useState<IntegrationsHubOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [permError, setPermError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [stayConfirmed, setStayConfirmed] = useState(false);
  const [selectedId, setSelectedId] = useState<RealIntegrationId | null>(() => {
    if (typeof window === 'undefined') return null;
    const parsed = parseAdminRoute(window.location.pathname);
    return parsed.integrationId && isRealIntegrationId(parsed.integrationId)
      ? parsed.integrationId
      : null;
  });
  const [togglingId, setTogglingId] = useState<RealIntegrationId | null>(null);
  const [disconnectConfirmId, setDisconnectConfirmId] = useState<RealIntegrationId | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const showErrorRef = useRef(showError);
  const showToastRef = useRef(showToast);
  const hasReportedErrorRef = useRef(false);
  const fetchSeqRef = useRef(0);
  useEffect(() => {
    showErrorRef.current = showError;
  }, [showError]);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  // Sync selected integration detail page with URL pathname for reload persistence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetPath = buildAdminRoutePath('integrations', selectedId);
    if (window.location.pathname !== targetPath) {
      try {
        window.history.replaceState(null, '', targetPath);
      } catch {
        // ignore sandbox history restriction
      }
    }
  }, [selectedId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = () => {
      const parsed = parseAdminRoute(window.location.pathname);
      if (parsed.section === 'integrations') {
        setSelectedId(
          parsed.integrationId && isRealIntegrationId(parsed.integrationId)
            ? parsed.integrationId
            : null
        );
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const getBearerHeader = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const loadHub = useCallback(async (opts?: { manual?: boolean }) => {
    const seq = ++fetchSeqRef.current;
    if (opts?.manual) {
      hasReportedErrorRef.current = false;
      setPermError(null);
      setLoadError(null);
      setStayConfirmed(false);
    }
    setLoading(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch('/api/admin/integrations/hub', {
        headers,
        cache: 'no-store',
      });
      if (seq !== fetchSeqRef.current) return;
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 401 || resp.status === 403) {
        const msg = isBn
          ? data.messageBn || 'এই সেকশন দেখার অ্যাডমিন অনুমতি পাওয়া যায়নি।'
          : 'Admin permission required to view integrations.';
        setPermError(msg);
        if (!hasReportedErrorRef.current) {
          hasReportedErrorRef.current = true;
          showErrorRef.current(msg);
        }
        return;
      }
      if (resp.ok && data.ok && Array.isArray(data.cards)) {
        setPermError(null);
        setLoadError(null);
        hasReportedErrorRef.current = false;
        setHub(data as IntegrationsHubOverviewResponse);
      } else {
        const msg = isBn
          ? data.messageBn || 'ইন্টিগ্রেশন হাবের তথ্য লোড করা যায়নি।'
          : 'Could not load integrations hub.';
        setLoadError(msg);
      }
    } catch {
      if (seq !== fetchSeqRef.current) return;
      setLoadError(
        isBn ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Failed to reach server.'
      );
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [getBearerHeader, isBn]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const handleToggle = async (id: RealIntegrationId, nextEnabled: boolean) => {
    if (isReadOnly || togglingId) return;
    const card = hub?.cards.find((c) => c.id === id);
    if (nextEnabled && card && (!card.hasCredentials || card.lastTestStatus !== 'ok')) {
      showErrorRef.current(
        isBn
          ? 'চালু করার আগে সেটিংসে গিয়ে কী সংরক্ষণ ও সংযোগ টেস্ট পাস করুন।'
          : 'Save credentials and pass connection test before turning ON.'
      );
      return;
    }
    setTogglingId(id);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/${id}/toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && Array.isArray(data.cards)) {
        setHub(data as IntegrationsHubOverviewResponse);
        if (id === 'xona') {
          window.dispatchEvent(new CustomEvent('shromik-xona-config-updated'));
        }
        const meta = REAL_INTEGRATION_CATALOG.find((c) => c.id === id);
        showToastRef.current(
          isBn
            ? `${meta?.nameBn || id} ${nextEnabled ? 'চালু' : 'বন্ধ'} করা হয়েছে।`
            : `${meta?.nameEn || id} turned ${nextEnabled ? 'ON' : 'OFF'}.`
        );
        recordAudit({
          actionType: 'config_updated',
          targetId: id,
          targetLabel: meta?.nameEn || id,
          outcome: 'success',
          reason: `Toggled ${id} ${nextEnabled ? 'ON' : 'OFF'} from Integrations Hub`,
        });
      } else {
        showErrorRef.current(isBn ? data.messageBn || 'পরিবর্তন করা যায়নি।' : 'Toggle failed.');
      }
    } catch {
      showErrorRef.current(isBn ? 'নেটওয়ার্ক সমস্যার কারণে পরিবর্তন করা যায়নি।' : 'Network error.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDisconnectFromDetail = async (id: RealIntegrationId) => {
    if (isReadOnly || disconnecting) return;
    setDisconnecting(true);
    try {
      const headers = await getBearerHeader();
      const resp = await fetch(`/api/admin/integrations/${id}/disconnect`, {
        method: 'POST',
        headers,
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok && Array.isArray(data.cards)) {
        setHub(data as IntegrationsHubOverviewResponse);
        setDisconnectConfirmId(null);
        if (id === 'xona') {
          window.dispatchEvent(new CustomEvent('shromik-xona-config-updated'));
        }
        const meta = REAL_INTEGRATION_CATALOG.find((c) => c.id === id);
        showToast(
          isBn
            ? `${meta?.nameBn || id} ডিসকানেক্ট করা হয়েছে এবং কী মুছে ফেলা হয়েছে।`
            : `${meta?.nameEn || id} disconnected and keys cleared.`
        );
        recordAudit({
          actionType: 'config_updated',
          targetId: id,
          targetLabel: meta?.nameEn || id,
          outcome: 'success',
          reason: `Disconnected ${id} from Integrations Hub`,
        });
        setSelectedId(null);
      } else {
        showError(isBn ? 'ডিসকানেক্ট করা যায়নি।' : 'Disconnect failed.');
      }
    } catch {
      showError(isBn ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' : 'Failed to reach server.');
    } finally {
      setDisconnecting(false);
    }
  };

  const selectedMeta = selectedId
    ? REAL_INTEGRATION_CATALOG.find((c) => c.id === selectedId) || null
    : null;
  const selectedCard: IntegrationHubCardSummary | null =
    selectedId && hub ? hub.cards.find((c) => c.id === selectedId) || null : null;

  return (
    <div data-testid="admin-integrations-hub" className="w-full space-y-5">
      {/* Read-only Role Lock Banner for Support Moderator (Preview label honest) */}
      {isReadOnly && (
        <div className="rounded-[20px] bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-4 py-3 text-[13px] text-amber-900 dark:text-amber-200 flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            {isBn
              ? 'সাপোর্ট মডারেটর প্রিভিউ — সেটিংস শুধু দেখার জন্য (আসল অ্যাডমিন পারমিশন অপরিবর্তিত)।'
              : 'Support Moderator preview — read-only view (real admin permissions unchanged).'}
          </span>
        </div>
      )}

      {/* Single calm inline permission error (never loops or auto-redirects) */}
      {permError && (
        <div
          role="alert"
          data-testid="integrations-permission-error"
          className="rounded-[20px] bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-[15px] font-extrabold">
                {isBn ? 'অনুমতি যাচাই ব্যর্থ' : 'Permission Required'}
              </p>
              <p className="text-[13px]">{permError}</p>
              {stayConfirmed && (
                <p className="text-[12.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {isBn ? 'আপনি এই ট্যাবেই আছেন।' : 'Staying on this tab.'}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadHub({ manual: true })}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[13px] font-bold cursor-pointer"
            >
              {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
            <button
              type="button"
              data-testid="integrations-stay-btn"
              onClick={() => setStayConfirmed(true)}
              className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[13px] font-bold cursor-pointer"
            >
              {isBn ? 'এখানে থাকুন' : 'Stay here'}
            </button>
          </div>
        </div>
      )}

      {loadError && !permError && (
        <div
          role="alert"
          className="rounded-[20px] bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 px-4 py-3 text-[13px] text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadHub({ manual: true })}
            className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-bold cursor-pointer"
          >
            {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* DETAIL PAGE VIEW                                                   */}
      {/* ================================================================= */}
      {selectedId && selectedMeta ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="integrations-back-btn"
              onClick={() => {
                setDisconnectConfirmId(null);
                setSelectedId(null);
                void loadHub({ manual: true });
              }}
              className="min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isBn ? 'সব ইন্টিগ্রেশন' : 'All Integrations'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadHub({ manual: true })}
              className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>

          <div className="space-y-1">
            <h2 className="text-[28px] leading-tight font-extrabold text-slate-900 dark:text-white tracking-tight">
              {isBn ? selectedMeta.nameBn : selectedMeta.nameEn}
            </h2>
            <p className="text-[13.5px] text-slate-600 dark:text-slate-400">
              {isBn ? selectedMeta.shortDescBn : selectedMeta.shortDescEn}
            </p>
          </div>

          {/* For PayVerify & Xona, display real Hub usage stats strip + existing full tabs + danger zone */}
          {(selectedId === 'payverify' || selectedId === 'xona') && (
            <>
              {selectedCard && selectedCard.stats.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {selectedCard.stats.map((st) => (
                    <div
                      key={st.labelEn}
                      className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-[0_6px_22px_-12px_rgba(6,78,59,0.14)]"
                    >
                      <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                        {isBn ? st.labelBn : st.labelEn}
                      </p>
                      <p className="text-[24px] font-extrabold text-slate-900 dark:text-white mt-1 tabular-nums">
                        {isBn ? toBengaliDigits(st.value) : st.value}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {selectedId === 'payverify' ? (
                <AdminPayVerifyIntegrationTab
                  lang={lang}
                  showToast={showToast}
                  showError={showError}
                  recordAudit={recordAudit}
                />
              ) : (
                <AdminXonaIntegrationTab
                  lang={lang}
                  showToast={showToast}
                  showError={showError}
                  recordAudit={recordAudit}
                />
              )}

              {/* Danger Zone Disconnect */}
              {!isReadOnly && (
                <div className="rounded-[20px] bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900 p-5 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-[15px] font-extrabold text-rose-800 dark:text-rose-200">
                        {isBn ? 'ডেঞ্জার জোন — ডিসকানেক্ট' : 'Danger Zone — Disconnect'}
                      </h4>
                      <p className="text-[12.5px] text-rose-700 dark:text-rose-300 mt-0.5">
                        {isBn
                          ? 'ডিসকানেক্ট করলে সংরক্ষিত সব কী মুছে যাবে এবং ফিচারটি ইউজার অ্যাপ থেকে সম্পূর্ণ বন্ধ হয়ে যাবে।'
                          : 'Disconnecting clears all stored keys and disables this feature across the user app.'}
                      </p>
                    </div>
                  </div>
                  {disconnectConfirmId !== selectedId ? (
                    <button
                      type="button"
                      data-testid={`hub-disconnect-btn-${selectedId}`}
                      onClick={() => setDisconnectConfirmId(selectedId)}
                      className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{isBn ? 'ডিসকানেক্ট করুন' : 'Disconnect'}</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid={`hub-disconnect-confirm-${selectedId}`}
                        disabled={disconnecting}
                        onClick={() => void handleDisconnectFromDetail(selectedId)}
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
                        onClick={() => setDisconnectConfirmId(null)}
                        className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[13px] font-bold cursor-pointer"
                      >
                        {isBn ? 'বাতিল' : 'Cancel'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Extra Integrations (XADIK AI & SendX BD) */}
          {(selectedId === 'xadik_ai' || selectedId === 'sendx_bd') && (
            <AdminExtraIntegrationTab
              key={selectedId}
              integrationId={selectedId}
              lang={lang}
              readOnly={isReadOnly}
              showToast={showToast}
              showError={showError}
              recordAudit={recordAudit}
              onStatusChanged={() => void loadHub()}
            />
          )}
        </div>
      ) : (
        /* ================================================================= */
        /* HUB HOME VIEW                                                     */
        /* ================================================================= */
        <div className="space-y-5">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-[28px] leading-tight font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Plug className="w-5 h-5" />
                </span>
                <span>{isBn ? 'ইন্টিগ্রেশন হাব' : 'Integrations Hub'}</span>
              </h2>
              <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1">
                {isBn
                  ? 'পেমেন্ট, ভয়েস গাইড, সাপোর্ট এআই ও SMS — সব সংযোগ এখান থেকেই নিরাপদে নিয়ন্ত্রণ করুন।'
                  : 'Securely connect payment, voice guide, support AI, and SMS services from one place.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadHub({ manual: true })}
              className="min-h-[42px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 text-[13px] font-bold inline-flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>
          </div>

          {/* KPI Summary Strip */}
          <div className="ss-kpi-grid-4">
            {[
              {
                labelBn: 'মোট সার্ভিস',
                labelEn: 'Total',
                value: hub?.counts.total ?? REAL_INTEGRATION_CATALOG.length,
                cls: 'text-slate-900 dark:text-white',
              },
              {
                labelBn: 'সংযুক্ত',
                labelEn: 'Connected',
                value: hub?.counts.connected ?? 0,
                cls: 'text-emerald-700 dark:text-emerald-300',
              },
              {
                labelBn: 'চালু (ON)',
                labelEn: 'Enabled',
                value: hub?.counts.enabled ?? 0,
                cls: 'text-teal-700 dark:text-teal-300',
              },
              {
                labelBn: 'বন্ধ (OFF)',
                labelEn: 'Disabled',
                value: hub?.counts.disabled ?? 0,
                cls: 'text-slate-500 dark:text-slate-400',
              },
            ].map((kpi) => (
              <div
                key={kpi.labelEn}
                className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-[0_6px_22px_-12px_rgba(6,78,59,0.14)]"
              >
                <p className="text-[13px] font-semibold text-slate-500 dark:text-slate-400">
                  {isBn ? kpi.labelBn : kpi.labelEn}
                </p>
                <p className={`text-[28px] leading-tight font-extrabold mt-1 tabular-nums ${kpi.cls}`}>
                  {isBn ? toBengaliDigits(kpi.value) : kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Privacy Guarantee Strip */}
          <div className="rounded-[20px] bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-[13px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
            <span>
              {isBn
                ? 'সব API কী ও সিক্রেট শুধু সার্ভারে গোপন ও মাস্কড অবস্থায় থাকে; কোনো কী ইউজার ব্রাউজার বা ক্লায়েন্ট বান্ডেলে যায় না।'
                : 'All API keys and secrets remain strictly server-side and masked — never bundled to clients.'}
            </span>
          </div>

          {/* Active Integration Cards */}
          <div className="space-y-3">
            <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white">
              {isBn ? 'সংযোগযোগ্য সার্ভিসসমূহ' : 'Available Integrations'}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-[380px]">
              {loading && !hub ? (
                REAL_INTEGRATION_CATALOG.map((item) => (
                  <div
                    key={item.id}
                    data-testid={`integration-skeleton-${item.id}`}
                    className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 h-[196px] flex flex-col justify-between animate-pulse"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="w-12 h-12 rounded-2xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                        <div className="space-y-2 flex-1">
                          <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                          <div className="h-3.5 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
                        </div>
                      </div>
                      <div className="w-12 h-7 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                    </div>
                    <div className="flex gap-2">
                      <div className="h-6 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
                      <div className="h-6 w-20 rounded-full bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="h-4 w-28 rounded bg-slate-100 dark:bg-slate-800/70" />
                      <div className="h-10 w-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                ))
              ) : (
                REAL_INTEGRATION_CATALOG.map((item) => {
                  const card = hub?.cards.find((c) => c.id === item.id);
                  const hasCreds = Boolean(card?.hasCredentials);
                  const lastTestStatus = card?.lastTestStatus || 'untested';
                  const unified = getUnifiedIntegrationStatusMeta({
                    enabled: Boolean(card?.enabled),
                    hasCredentials: hasCreds,
                    lastTestStatus,
                    lang,
                  });
                  const visualEnabled = unified.canShowAsLive;
                  const testMeta = getTestBadgeMeta(lastTestStatus, lang);

                  return (
                    <div
                      key={item.id}
                      data-testid={`integration-card-${item.id}`}
                      className="rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 min-h-[196px] shadow-[0_8px_28px_-14px_rgba(6,78,59,0.18)] flex flex-col gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${item.iconBgClass} ${item.accentClass}`}
                          >
                            {getIntegrationIcon(item.id)}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-[17px] font-extrabold text-slate-900 dark:text-white leading-snug">
                              {isBn ? item.nameBn : item.nameEn}
                            </h4>
                            <p className="text-[13px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                              {isBn ? item.shortDescBn : item.shortDescEn}
                            </p>
                          </div>
                        </div>

                        {/* ON/OFF Toggle Switch — ON strictly when connected & tested OK */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={visualEnabled}
                          aria-label={`${item.nameEn} toggle`}
                          data-testid={`integration-toggle-${item.id}`}
                          disabled={isReadOnly || togglingId === item.id}
                          onClick={() => void handleToggle(item.id, !visualEnabled)}
                          className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 cursor-pointer disabled:opacity-50 ${
                            visualEnabled
                              ? 'bg-emerald-600'
                              : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                              visualEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Badges Row (Single honest status truth) */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          data-testid={`integration-badge-${item.id}`}
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[12px] font-bold ${unified.className}`}
                        >
                          {unified.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[12px] font-semibold ${testMeta.className}`}
                        >
                          <Activity className="w-3 h-3" />
                          <span>{testMeta.label}</span>
                        </span>
                      </div>

                      {/* Real Usage Stat Inline + Settings Button */}
                      <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-[12.5px] font-semibold text-slate-600 dark:text-slate-400">
                          {card?.stats?.[0]
                            ? `${isBn ? card.stats[0].labelBn : card.stats[0].labelEn}: ${
                                isBn ? toBengaliDigits(card.stats[0].value) : card.stats[0].value
                              }`
                            : isBn
                            ? 'এখনো ডেটা নেই'
                            : 'No usage yet'}
                        </div>
                        <button
                          type="button"
                          data-testid={`integration-settings-btn-${item.id}`}
                          onClick={() => setSelectedId(item.id)}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Settings2 className="w-4 h-4" />
                          <span>{isBn ? 'সেটিংস' : 'Settings'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Honest Future Slots ("শীঘ্রই") */}
          <div className="space-y-3 pt-1">
            <h3 className="text-[17px] font-extrabold text-slate-900 dark:text-white">
              {isBn ? 'ভবিষ্যতের সংযোগসমূহ' : 'Coming Soon'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {FUTURE_INTEGRATION_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  data-testid={`integration-future-${slot.id}`}
                  className="rounded-[20px] bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700 p-4 flex flex-col gap-2 opacity-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 flex items-center justify-center shrink-0">
                      {getFutureIcon(slot.id)}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[12px] font-bold">
                      {isBn ? 'শীঘ্রই' : 'Soon'}
                    </span>
                  </div>
                  <h4 className="text-[14px] font-bold text-slate-700 dark:text-slate-200">
                    {isBn ? slot.nameBn : slot.nameEn}
                  </h4>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-snug">
                    {isBn ? slot.shortDescBn : slot.shortDescEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
