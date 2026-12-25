/**
 * Server-only Integrations Hub engine managing XADIK AI, SendX BD, and unified status/toggle/disconnect
 * across PayVerify, Xona, XADIK AI, and SendX BD.
 * Uses Node.js built-ins only — zero new npm packages.
 * NEVER import this file from any client-side component under src/components or src/context.
 */
import crypto from 'crypto';
import { isSafeHttpsGatewayUrl, maskSecret } from './payverify.ts';
import type { PayVerifyRuntimeState } from './payverifyServer.ts';
import type { XonaRuntimeState } from './xonaServer.ts';
import {
  resolveIntegrationBadge,
  type ExtraIntegrationAdminStatus,
  type ExtraIntegrationId,
  type IntegrationAuditSummary,
  type IntegrationHubCardSummary,
  type IntegrationTestBadge,
  type IntegrationsHubOverviewResponse,
  type RealIntegrationId,
} from './integrationsHub.ts';

interface ExtraIntegrationSecretRecord {
  id: ExtraIntegrationId;
  enabled: boolean;
  apiBaseUrl: string;
  apiKey: string;
  secondaryValue: string; // modelName for XADIK AI, senderId for SendX BD
  lastTestStatus: IntegrationTestBadge;
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  sourceEnvPresent: boolean;
  usageCount: number;
  auditLogs: IntegrationAuditSummary[];
}

export interface IntegrationsHubRuntimeState {
  extra: Record<ExtraIntegrationId, ExtraIntegrationSecretRecord>;
}

function initExtraFromEnv(id: ExtraIntegrationId): ExtraIntegrationSecretRecord {
  const isXadik = id === 'xadik_ai';
  const rawUrl = (
    process.env[isXadik ? 'XADIK_AI_API_BASE_URL' : 'SENDX_BD_API_BASE_URL'] || ''
  ).trim();
  const apiKey = (
    process.env[isXadik ? 'XADIK_AI_API_KEY' : 'SENDX_BD_API_KEY'] || ''
  ).trim();
  const enabledEnv =
    String(process.env[isXadik ? 'XADIK_AI_ENABLED' : 'SENDX_BD_ENABLED'] || 'false')
      .trim()
      .toLowerCase() === 'true';
  const secondaryValue = (
    process.env[isXadik ? 'XADIK_AI_MODEL' : 'SENDX_BD_SENDER_ID'] || ''
  ).trim();

  return {
    id,
    enabled: enabledEnv,
    apiBaseUrl: isSafeHttpsGatewayUrl(rawUrl) ? rawUrl.replace(/\/+$/, '') : '',
    apiKey,
    secondaryValue,
    lastTestStatus: 'untested',
    lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
    lastTestMessageEn: 'Connection has not been tested yet.',
    lastTestedAt: null,
    updatedAt: null,
    sourceEnvPresent: Boolean(apiKey),
    usageCount: 0,
    auditLogs: [],
  };
}

export function createIntegrationsHubState(): IntegrationsHubRuntimeState {
  return {
    extra: {
      xadik_ai: initExtraFromEnv('xadik_ai'),
      sendx_bd: initExtraFromEnv('sendx_bd'),
    },
  };
}

const defaultHubState = createIntegrationsHubState();

export function getDefaultIntegrationsHubState(): IntegrationsHubRuntimeState {
  return defaultHubState;
}

function pushExtraAudit(
  rec: ExtraIntegrationSecretRecord,
  entry: Omit<IntegrationAuditSummary, 'id' | 'timestamp'>
): void {
  rec.auditLogs.unshift({
    id: `int_aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (rec.auditLogs.length > 80) {
    rec.auditLogs.length = 80;
  }
}

export function buildExtraIntegrationAdminStatus(
  state: IntegrationsHubRuntimeState,
  id: ExtraIntegrationId
): ExtraIntegrationAdminStatus {
  const rec = state.extra[id];
  const isXadik = id === 'xadik_ai';
  return {
    id,
    enabled: rec.enabled,
    apiBaseUrl: rec.apiBaseUrl,
    hasApiKey: Boolean(rec.apiKey),
    apiKeyMasked: maskSecret(rec.apiKey),
    secondaryLabel: isXadik ? 'model' : 'senderId',
    secondaryValue: rec.secondaryValue,
    lastTestStatus: rec.lastTestStatus,
    lastTestMessageBn: rec.lastTestMessageBn,
    lastTestMessageEn: rec.lastTestMessageEn,
    lastTestedAt: rec.lastTestedAt,
    updatedAt: rec.updatedAt,
    sourceEnvPresent: rec.sourceEnvPresent,
    stats: isXadik
      ? [
          { labelBn: 'মোট চ্যাট সেশন', labelEn: 'Chat Sessions', value: rec.usageCount },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: rec.auditLogs.length },
        ]
      : [
          { labelBn: 'পাঠানো SMS', labelEn: 'SMS Sent', value: rec.usageCount },
          { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: rec.auditLogs.length },
        ],
    auditLogs: rec.auditLogs.slice(0, 20),
  };
}

export function updateExtraIntegrationAdminConfig(
  state: IntegrationsHubRuntimeState,
  id: ExtraIntegrationId,
  patch: {
    enabled?: boolean;
    apiBaseUrl?: string;
    apiKey?: string;
    secondaryValue?: string;
  },
  actorUid: string
): { ok: true; status: ExtraIntegrationAdminStatus } | { ok: false; errorBn: string; errorEn: string } {
  const rec = state.extra[id];
  const label = id === 'xadik_ai' ? 'XADIK AI' : 'SendX BD';

  if (patch.apiBaseUrl !== undefined) {
    const cleanUrl = patch.apiBaseUrl.trim().replace(/\/+$/, '');
    if (cleanUrl && !isSafeHttpsGatewayUrl(cleanUrl)) {
      return {
        ok: false,
        errorBn: 'সঠিক HTTPS API URL দিন (যেমন: https://api.example.com)।',
        errorEn: 'Please provide a valid HTTPS API URL.',
      };
    }
    rec.apiBaseUrl = cleanUrl;
  }

  // Blank key preserves existing stored secret cleanly!
  if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
    rec.apiKey = patch.apiKey.trim();
  }

  if (typeof patch.secondaryValue === 'string') {
    rec.secondaryValue = patch.secondaryValue.trim().slice(0, 80);
  }

  if (typeof patch.enabled === 'boolean') {
    rec.enabled = patch.enabled;
  }

  rec.updatedAt = new Date().toISOString();
  pushExtraAudit(rec, {
    action: 'config_updated',
    actorUid,
    outcome: 'ok',
    summaryBn: `${label} কনফিগারেশন আপডেট করা হয়েছে (${rec.enabled ? 'চালু' : 'বন্ধ'})।`,
    summaryEn: `${label} configuration updated (${rec.enabled ? 'ON' : 'OFF'}).`,
  });

  return { ok: true, status: buildExtraIntegrationAdminStatus(state, id) };
}

export async function testExtraIntegrationConnection(
  state: IntegrationsHubRuntimeState,
  id: ExtraIntegrationId,
  actorUid: string
): Promise<ExtraIntegrationAdminStatus> {
  const rec = state.extra[id];
  const label = id === 'xadik_ai' ? 'XADIK AI' : 'SendX BD';
  const nowISO = new Date().toISOString();
  rec.lastTestedAt = nowISO;

  if (!rec.apiKey) {
    rec.lastTestStatus = 'failed';
    rec.lastTestMessageBn = `${label} API কী এখনো সংরক্ষণ করা হয়নি।`;
    rec.lastTestMessageEn = `${label} API key has not been saved yet.`;
    pushExtraAudit(rec, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: rec.lastTestMessageBn,
      summaryEn: rec.lastTestMessageEn,
    });
    return buildExtraIntegrationAdminStatus(state, id);
  }

  if (!rec.apiBaseUrl || !isSafeHttpsGatewayUrl(rec.apiBaseUrl)) {
    rec.lastTestStatus = 'failed';
    rec.lastTestMessageBn = `${label} HTTPS API URL এখনো সেট করা হয়নি।`;
    rec.lastTestMessageEn = `${label} HTTPS API URL is not configured.`;
    pushExtraAudit(rec, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: rec.lastTestMessageBn,
      summaryEn: rec.lastTestMessageEn,
    });
    return buildExtraIntegrationAdminStatus(state, id);
  }

  try {
    const resp = await fetch(`${rec.apiBaseUrl}/health`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${rec.apiKey}`,
      },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.ok) {
      rec.lastTestStatus = 'ok';
      rec.lastTestMessageBn = `${label} সংযোগ পরীক্ষা সফল হয়েছে (HTTP ${resp.status})।`;
      rec.lastTestMessageEn = `${label} connection test passed (HTTP ${resp.status}).`;
      pushExtraAudit(rec, {
        action: 'connection_tested',
        actorUid,
        outcome: 'ok',
        summaryBn: rec.lastTestMessageBn,
        summaryEn: rec.lastTestMessageEn,
      });
    } else {
      rec.lastTestStatus = 'failed';
      rec.lastTestMessageBn = `${label} সার্ভার সাড়া দিয়েছে কিন্তু ত্রুটি এসেছে (HTTP ${resp.status})।`;
      rec.lastTestMessageEn = `${label} responded with HTTP ${resp.status}.`;
      pushExtraAudit(rec, {
        action: 'connection_tested',
        actorUid,
        outcome: 'error',
        summaryBn: rec.lastTestMessageBn,
        summaryEn: rec.lastTestMessageEn,
      });
    }
  } catch {
    rec.lastTestStatus = 'failed';
    rec.lastTestMessageBn = `${label} সার্ভারে পৌঁছানো যায়নি। URL ও API কী যাচাই করুন।`;
    rec.lastTestMessageEn = `Could not reach ${label} endpoint. Check URL and API key.`;
    pushExtraAudit(rec, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: rec.lastTestMessageBn,
      summaryEn: rec.lastTestMessageEn,
    });
  }

  return buildExtraIntegrationAdminStatus(state, id);
}

export function disconnectExtraIntegration(
  state: IntegrationsHubRuntimeState,
  id: ExtraIntegrationId,
  actorUid: string
): ExtraIntegrationAdminStatus {
  const rec = state.extra[id];
  const label = id === 'xadik_ai' ? 'XADIK AI' : 'SendX BD';
  rec.enabled = false;
  rec.apiBaseUrl = '';
  rec.apiKey = '';
  rec.secondaryValue = '';
  rec.lastTestStatus = 'untested';
  rec.lastTestMessageBn = `${label} ডিসকানেক্ট করা হয়েছে।`;
  rec.lastTestMessageEn = `${label} has been disconnected.`;
  rec.lastTestedAt = null;
  rec.updatedAt = new Date().toISOString();
  rec.sourceEnvPresent = false;
  pushExtraAudit(rec, {
    action: 'disconnected',
    actorUid,
    outcome: 'ok',
    summaryBn: `${label} ডিসকানেক্ট করে সংরক্ষিত কী মুছে ফেলা হয়েছে।`,
    summaryEn: `${label} disconnected and saved keys cleared.`,
  });
  return buildExtraIntegrationAdminStatus(state, id);
}

export function buildIntegrationsHubOverview(params: {
  payverify: PayVerifyRuntimeState;
  xona: XonaRuntimeState;
  hub: IntegrationsHubRuntimeState;
}): IntegrationsHubOverviewResponse {
  const { payverify, xona, hub } = params;

  const pvSessions = Array.from(payverify.sessions.values());
  const pvVerified = payverify.verifiedSubscriptionsByUser.size;
  const pvPendingTrx = pvSessions.filter((s) => s.status === 'pending_verification').length;
  const pvHasCreds = Boolean(payverify.config.storeId && payverify.config.apiKey);

  const pvCard: IntegrationHubCardSummary = {
    id: 'payverify',
    enabled: payverify.config.enabled,
    hasCredentials: pvHasCreds,
    badge: resolveIntegrationBadge({
      enabled: payverify.config.enabled,
      hasCredentials: pvHasCreds,
    }),
    lastTestStatus: payverify.config.lastTestStatus,
    lastTestMessageBn: payverify.config.lastTestMessageBn,
    lastTestMessageEn: payverify.config.lastTestMessageEn,
    lastTestedAt: payverify.config.lastTestedAt,
    updatedAt: payverify.config.updatedAt,
    stats: [
      { labelBn: 'পেমেন্ট সেশন', labelEn: 'Sessions', value: pvSessions.length },
      { labelBn: 'সফল পেমেন্ট', labelEn: 'Verified', value: pvVerified },
      { labelBn: 'যাচাই চলছে', labelEn: 'Pending', value: pvPendingTrx },
    ],
    recentAudit: payverify.auditLogs.slice(0, 10).map((a) => ({
      id: a.id,
      timestamp: a.timestamp,
      action: a.action,
      actorUid: a.actorUid,
      outcome: a.outcome === 'ok' ? 'ok' : 'error',
      summaryBn: a.summaryBn,
      summaryEn: a.summaryEn,
    })),
  };

  const xonaHasCreds = Boolean(xona.config.apiBaseUrl || xona.config.connectionKey);
  const xonaSessions = xona.auditLogs.filter((a) => a.action === 'chat_answered').length;
  const xonaCard: IntegrationHubCardSummary = {
    id: 'xona',
    enabled: xona.config.enabled,
    hasCredentials: xonaHasCreds,
    badge: resolveIntegrationBadge({
      enabled: xona.config.enabled,
      hasCredentials: xonaHasCreds,
      lastTestStatus: xona.config.lastTestStatus,
    }),
    lastTestStatus: xona.config.lastTestStatus,
    lastTestMessageBn: xona.config.lastTestMessageBn,
    lastTestMessageEn: xona.config.lastTestMessageEn,
    lastTestedAt: xona.config.lastTestedAt,
    updatedAt: xona.config.updatedAt,
    stats: [
      { labelBn: 'জোনা সেশন', labelEn: 'Sessions', value: xonaSessions },
      { labelBn: 'অডিট ইভেন্ট', labelEn: 'Audit Events', value: xona.auditLogs.length },
    ],
    recentAudit: xona.auditLogs.slice(0, 10).map((a) => ({
      id: a.id,
      timestamp: a.timestamp,
      action: a.action,
      actorUid: a.actorUid,
      outcome: a.outcome,
      summaryBn: a.summaryBn,
      summaryEn: a.summaryEn,
    })),
  };

  const xadikStatus = buildExtraIntegrationAdminStatus(hub, 'xadik_ai');
  const sendxStatus = buildExtraIntegrationAdminStatus(hub, 'sendx_bd');

  const xadikCard: IntegrationHubCardSummary = {
    id: 'xadik_ai',
    enabled: xadikStatus.enabled,
    hasCredentials: xadikStatus.hasApiKey,
    badge: resolveIntegrationBadge({
      enabled: xadikStatus.enabled,
      hasCredentials: xadikStatus.hasApiKey,
    }),
    lastTestStatus: xadikStatus.lastTestStatus,
    lastTestMessageBn: xadikStatus.lastTestMessageBn,
    lastTestMessageEn: xadikStatus.lastTestMessageEn,
    lastTestedAt: xadikStatus.lastTestedAt,
    updatedAt: xadikStatus.updatedAt,
    stats: xadikStatus.stats,
    recentAudit: xadikStatus.auditLogs.slice(0, 10),
  };

  const sendxCard: IntegrationHubCardSummary = {
    id: 'sendx_bd',
    enabled: sendxStatus.enabled,
    hasCredentials: sendxStatus.hasApiKey,
    badge: resolveIntegrationBadge({
      enabled: sendxStatus.enabled,
      hasCredentials: sendxStatus.hasApiKey,
    }),
    lastTestStatus: sendxStatus.lastTestStatus,
    lastTestMessageBn: sendxStatus.lastTestMessageBn,
    lastTestMessageEn: sendxStatus.lastTestMessageEn,
    lastTestedAt: sendxStatus.lastTestedAt,
    updatedAt: sendxStatus.updatedAt,
    stats: sendxStatus.stats,
    recentAudit: sendxStatus.auditLogs.slice(0, 10),
  };

  const cards = [pvCard, xonaCard, xadikCard, sendxCard];
  return {
    ok: true,
    cards,
    counts: {
      total: cards.length,
      connected: cards.filter((c) => c.badge === 'connected').length,
      enabled: cards.filter((c) => c.enabled).length,
      disabled: cards.filter((c) => !c.enabled).length,
    },
    fetchedAt: new Date().toISOString(),
  };
}

export function disconnectPayVerifyState(
  state: PayVerifyRuntimeState,
  actorUid: string
): void {
  state.config.enabled = false;
  state.config.storeId = '';
  state.config.apiKey = '';
  state.config.webhookSecret = '';
  state.config.apiBaseUrl = '';
  state.config.lastTestStatus = 'untested';
  state.config.lastTestMessageBn = 'PayVerify ডিসকানেক্ট করা হয়েছে।';
  state.config.lastTestMessageEn = 'PayVerify has been disconnected.';
  state.config.lastTestedAt = null;
  state.config.updatedAt = new Date().toISOString();
  state.config.sourceEnvPresent = false;
  state.auditLogs.unshift({
    id: `pv_disc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action: 'config_updated',
    actorUid,
    targetId: 'payverify',
    outcome: 'ok',
    summaryBn: 'PayVerify ডিসকানেক্ট করে সংরক্ষিত কী মুছে ফেলা হয়েছে।',
    summaryEn: 'PayVerify disconnected and saved keys cleared.',
  });
}

export function disconnectXonaState(state: XonaRuntimeState, actorUid: string): void {
  state.config.enabled = false;
  state.config.apiBaseUrl = '';
  state.config.connectionKey = '';
  state.config.lastTestStatus = 'untested';
  state.config.lastTestMessageBn = 'জোনা ডিসকানেক্ট করা হয়েছে।';
  state.config.lastTestMessageEn = 'Xona has been disconnected.';
  state.config.lastTestedAt = null;
  state.config.updatedAt = new Date().toISOString();
  state.config.sourceEnvPresent = false;
  state.auditLogs.unshift({
    id: `xona_disc_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    action: 'config_updated',
    actorUid,
    outcome: 'ok',
    summaryBn: 'জোনা ডিসকানেক্ট করে সংরক্ষিত কী মুছে ফেলা হয়েছে।',
    summaryEn: 'Xona disconnected and saved keys cleared.',
  });
}

export function buildPublicIntegrationsStatus(params: {
  payverify: PayVerifyRuntimeState;
  xona: XonaRuntimeState;
  hub: IntegrationsHubRuntimeState;
}): Record<RealIntegrationId, { enabled: boolean; configured: boolean }> {
  return {
    payverify: {
      enabled: params.payverify.config.enabled,
      configured: Boolean(params.payverify.config.storeId && params.payverify.config.apiKey),
    },
    xona: {
      enabled: params.xona.config.enabled,
      configured: Boolean(params.xona.config.apiBaseUrl || params.xona.config.connectionKey),
    },
    xadik_ai: {
      enabled: params.hub.extra.xadik_ai.enabled,
      configured: Boolean(params.hub.extra.xadik_ai.apiKey),
    },
    sendx_bd: {
      enabled: params.hub.extra.sendx_bd.enabled,
      configured: Boolean(params.hub.extra.sendx_bd.apiKey),
    },
  };
}
