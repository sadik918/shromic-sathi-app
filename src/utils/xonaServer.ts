/**
 * Server-only Xona (জোনা) AI Assistant configuration & grounded reply handler.
 * Secrets stay strictly server-side (never returned unmasked, never bundled to client).
 * Uses Node.js built-ins only — zero new npm packages.
 */
import crypto from 'crypto';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_TAB_GUIDES,
  XONA_UNKNOWN_REPLY_BN,
  XONA_UNKNOWN_REPLY_EN,
  XONA_VOICE_OPTIONS,
  answerXonaFromInAppGuide,
  type XonaAdminStatus,
  type XonaPublicConfig,
  type XonaVoiceProfileId,
} from './xonaGuide.ts';
import { isSafeHttpsGatewayUrl, maskSecret } from './payverify.ts';

export interface XonaAuditEntry {
  id: string;
  timestamp: string;
  action: 'config_updated' | 'connection_tested' | 'chat_answered';
  actorUid: string;
  outcome: 'ok' | 'error';
  summaryBn: string;
  summaryEn: string;
}

interface XonaSecretConfig {
  enabled: boolean;
  assistantNameBn: string;
  voiceProfile: XonaVoiceProfileId;
  apiBaseUrl: string;
  connectionKey: string;
  lastTestStatus: 'untested' | 'ok' | 'failed';
  lastTestMessageBn: string;
  lastTestMessageEn: string;
  lastTestedAt: string | null;
  updatedAt: string | null;
  sourceEnvPresent: boolean;
}

export interface XonaRuntimeState {
  config: XonaSecretConfig;
  auditLogs: XonaAuditEntry[];
}

function initXonaStateFromEnv(): XonaSecretConfig {
  const apiBaseUrlRaw = (process.env.XONA_API_BASE_URL || '').trim();
  const connectionKey = (process.env.XONA_CONNECTION_KEY || '').trim();
  const enabledEnv =
    String(process.env.XONA_ENABLED || 'false').trim().toLowerCase() === 'true' &&
    Boolean(connectionKey);
  const envVoice = (process.env.XONA_VOICE_PROFILE || '').trim() as XonaVoiceProfileId;
  const validVoice = XONA_VOICE_OPTIONS.some((v) => v.id === envVoice)
    ? envVoice
    : XONA_DEFAULT_VOICE;

  return {
    enabled: enabledEnv,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: validVoice,
    apiBaseUrl: isSafeHttpsGatewayUrl(apiBaseUrlRaw) ? apiBaseUrlRaw.replace(/\/+$/, '') : '',
    connectionKey,
    lastTestStatus: 'untested',
    lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
    lastTestMessageEn: 'Connection has not been tested yet.',
    lastTestedAt: null,
    updatedAt: null,
    sourceEnvPresent: Boolean(connectionKey),
  };
}

export function createXonaRuntimeState(): XonaRuntimeState {
  return {
    config: initXonaStateFromEnv(),
    auditLogs: [],
  };
}

const defaultXonaState = createXonaRuntimeState();

export function getDefaultXonaState(): XonaRuntimeState {
  return defaultXonaState;
}

function pushAudit(
  state: XonaRuntimeState,
  entry: Omit<XonaAuditEntry, 'id' | 'timestamp'>
): void {
  state.auditLogs.unshift({
    id: `xona_aud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (state.auditLogs.length > 120) {
    state.auditLogs.length = 120;
  }
}

export function buildXonaPublicConfig(state: XonaRuntimeState): XonaPublicConfig {
  return {
    enabled: state.config.enabled,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: state.config.voiceProfile,
    hasExternalAi: Boolean(state.config.apiBaseUrl && state.config.connectionKey),
    updatedAt: state.config.updatedAt,
  };
}

export function buildXonaAdminStatus(state: XonaRuntimeState): XonaAdminStatus {
  return {
    enabled: state.config.enabled,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: state.config.voiceProfile,
    apiBaseUrl: state.config.apiBaseUrl,
    hasConnectionKey: Boolean(state.config.connectionKey),
    connectionKeyMasked: maskSecret(state.config.connectionKey),
    lastTestStatus: state.config.lastTestStatus,
    lastTestMessageBn: state.config.lastTestMessageBn,
    lastTestMessageEn: state.config.lastTestMessageEn,
    lastTestedAt: state.config.lastTestedAt,
    updatedAt: state.config.updatedAt,
    persistenceMode: state.config.sourceEnvPresent ? 'env_and_runtime' : 'runtime_memory',
  };
}

export function updateXonaAdminConfig(
  state: XonaRuntimeState,
  actorUid: string,
  payload: {
    enabled?: unknown;
    voiceProfile?: unknown;
    apiBaseUrl?: unknown;
    connectionKey?: unknown;
  }
): { ok: true; status: XonaAdminStatus } | { ok: false; errorBn: string; errorEn: string } {
  const cfg = state.config;

  if (typeof payload.enabled === 'boolean') {
    cfg.enabled = payload.enabled;
  }

  // Always preserve official display name জোনা (pronounce জোনা, not সোনা)
  cfg.assistantNameBn = XONA_ASSISTANT_NAME_BN;

  if (typeof payload.voiceProfile === 'string') {
    const valid = XONA_VOICE_OPTIONS.some((v) => v.id === payload.voiceProfile);
    if (!valid) {
      return {
        ok: false,
        errorBn: 'অবৈধ ভয়েস প্রোফাইল নির্বাচন করা হয়েছে।',
        errorEn: 'Invalid voice profile selected.',
      };
    }
    cfg.voiceProfile = payload.voiceProfile as XonaVoiceProfileId;
  }

  if (typeof payload.apiBaseUrl === 'string') {
    const trimmed = payload.apiBaseUrl.trim();
    if (trimmed && !isSafeHttpsGatewayUrl(trimmed)) {
      return {
        ok: false,
        errorBn: 'API Base URL অবশ্যই নিরাপদ public https:// ঠিকানা হতে হবে।',
        errorEn: 'API Base URL must be a valid public https:// URL.',
      };
    }
    cfg.apiBaseUrl = trimmed ? trimmed.replace(/\/+$/, '') : '';
  }

  // Blank string preserves previously saved connection key
  if (typeof payload.connectionKey === 'string' && payload.connectionKey.trim().length > 0) {
    const clean = payload.connectionKey.trim();
    if (clean.length > 320) {
      return {
        ok: false,
        errorBn: 'Connection Key অনেক বড়।',
        errorEn: 'Connection key is too long.',
      };
    }
    cfg.connectionKey = clean;
  }

  cfg.updatedAt = new Date().toISOString();

  pushAudit(state, {
    action: 'config_updated',
    actorUid,
    outcome: 'ok',
    summaryBn: `জোনা সেটিংস আপডেট হয়েছে (চালু: ${cfg.enabled ? 'হ্যাঁ' : 'না'})`,
    summaryEn: `Xona settings updated (enabled: ${cfg.enabled ? 'yes' : 'no'})`,
  });

  return { ok: true, status: buildXonaAdminStatus(state) };
}

export async function testXonaConnection(
  state: XonaRuntimeState,
  actorUid: string
): Promise<XonaAdminStatus> {
  const cfg = state.config;
  cfg.lastTestedAt = new Date().toISOString();

  if (!cfg.connectionKey) {
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn =
      'বাহ্যিক AI Connection Key এখনো সেট করা হয়নি। তবে বিল্ট-ইন অ্যাপ গাইড এখনই কাজ করছে।';
    cfg.lastTestMessageEn =
      'External Xona connection key is not set yet. Built-in in-app guide remains active.';
    pushAudit(state, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
    return buildXonaAdminStatus(state);
  }

  if (!cfg.apiBaseUrl || !isSafeHttpsGatewayUrl(cfg.apiBaseUrl)) {
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn =
      'পরীক্ষা ব্যর্থ: Xona API Base URL (https://) প্রদান করুন।';
    cfg.lastTestMessageEn =
      'Test failed: Provide a valid https:// Xona API Base URL.';
    pushAudit(state, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
    return buildXonaAdminStatus(state);
  }

  try {
    const resp = await fetch(`${cfg.apiBaseUrl}/health`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.connectionKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (resp.ok) {
      cfg.lastTestStatus = 'ok';
      cfg.lastTestMessageBn = `জোনা বাহ্যিক সংযোগ সফল হয়েছে (HTTP ${resp.status})।`;
      cfg.lastTestMessageEn = `Xona external connection succeeded (HTTP ${resp.status}).`;
      pushAudit(state, {
        action: 'connection_tested',
        actorUid,
        outcome: 'ok',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    } else {
      cfg.lastTestStatus = 'failed';
      cfg.lastTestMessageBn = `Xona সার্ভার HTTP ${resp.status} উত্তর দিয়েছে। কী ও URL যাচাই করুন।`;
      cfg.lastTestMessageEn = `Xona server returned HTTP ${resp.status}. Verify key and URL.`;
      pushAudit(state, {
        action: 'connection_tested',
        actorUid,
        outcome: 'error',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error';
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn = 'Xona সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট বা Base URL যাচাই করুন।';
    cfg.lastTestMessageEn = `Unable to reach Xona server: ${msg.slice(0, 120)}`;
    pushAudit(state, {
      action: 'connection_tested',
      actorUid,
      outcome: 'error',
      summaryBn: cfg.lastTestMessageBn,
      summaryEn: cfg.lastTestMessageEn,
    });
  }

  return buildXonaAdminStatus(state);
}

/**
 * Generates a grounded reply from Xona (জোনা):
 * 1. First checks app's own deterministic grounded guide (never invents salary/law numbers).
 * 2. If unknown AND an external Xona HTTPS endpoint + key are configured, forwards ONLY
 *    the grounded app help context with strict no-invention instructions.
 * 3. Otherwise returns the honest fallback + real helpline (16357 / 999).
 */
export async function generateXonaReply(
  state: XonaRuntimeState,
  input: {
    question: string;
    activeTab: string;
    moreSubView?: string;
    lang: 'bn' | 'en';
  }
): Promise<{
  ok: true;
  reply: string;
  matchedTabId: string | null;
  isUnknown: boolean;
  source: 'in_app_guide' | 'external_xona' | 'honest_fallback';
}> {
  const local = answerXonaFromInAppGuide(input);
  if (!local.isUnknown) {
    pushAudit(state, {
      action: 'chat_answered',
      actorUid: 'worker_guide',
      outcome: 'ok',
      summaryBn: `জোনা অ্যাপ গাইড থেকে উত্তর দিয়েছে (ট্যাব: ${input.activeTab})।`,
      summaryEn: `Xona answered from in-app guide (tab: ${input.activeTab}).`,
    });
    return { ok: true, ...local, source: 'in_app_guide' };
  }

  const cfg = state.config;
  if (cfg.apiBaseUrl && cfg.connectionKey && isSafeHttpsGatewayUrl(cfg.apiBaseUrl)) {
    try {
      const helpCorpus = XONA_TAB_GUIDES.map(
        (g) =>
          `[${g.labelBn} / ${g.labelEn}] ${input.lang === 'bn' ? g.whatIsBn : g.whatIsEn} ${
            (input.lang === 'bn' ? g.stepsBn : g.stepsEn).join(' ')
          }`
      ).join('\n');

      const resp = await fetch(`${cfg.apiBaseUrl}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.connectionKey}`,
        },
        body: JSON.stringify({
          assistantName: XONA_ASSISTANT_NAME_BN,
          pronunciation: 'জোনা (never সোনা)',
          lang: input.lang,
          activeTab: input.activeTab,
          moreSubView: input.moreSubView || '',
          question: input.question.slice(0, 600),
          systemRule:
            'Answer strictly using ONLY the provided Shromik Sathi help guide. Never invent salary numbers, bonuses, or legal figures. If unknown, reply honestly and direct the user to Support or helpline 16357 / 999.',
          helpContext: helpCorpus,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { reply?: string };
        if (typeof data.reply === 'string' && data.reply.trim()) {
          pushAudit(state, {
            action: 'chat_answered',
            actorUid: 'worker_external',
            outcome: 'ok',
            summaryBn: `জোনা বাহ্যিক সংযোগ থেকে উত্তর দিয়েছে (ট্যাব: ${input.activeTab})।`,
            summaryEn: `Xona answered via external endpoint (tab: ${input.activeTab}).`,
          });
          return {
            ok: true,
            reply: data.reply.trim(),
            matchedTabId: null,
            isUnknown: false,
            source: 'external_xona',
          };
        }
      }
    } catch {
      // Honest fallback below
    }
  }

  pushAudit(state, {
    action: 'chat_answered',
    actorUid: 'worker_fallback',
    outcome: 'ok',
    summaryBn: `জোনা অজানা প্রশ্নে সৎ হেল্পলাইন উত্তর দিয়েছে (ট্যাব: ${input.activeTab})।`,
    summaryEn: `Xona returned honest helpline fallback (tab: ${input.activeTab}).`,
  });
  return {
    ok: true,
    reply: input.lang === 'bn' ? XONA_UNKNOWN_REPLY_BN : XONA_UNKNOWN_REPLY_EN,
    matchedTabId: null,
    isUnknown: true,
    source: 'honest_fallback',
  };
}
