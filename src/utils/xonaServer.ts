/**
 * Server-only Xona (জোনা) AI Assistant configuration & grounded reply handler.
 * Secrets stay strictly server-side (never returned unmasked, never bundled to client).
 * Uses Node.js built-ins only — zero new npm packages.
 */
import crypto from 'crypto';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DAILY_LIMIT_REPLY_BN,
  XONA_DAILY_LIMIT_REPLY_EN,
  XONA_DEFAULT_VOICE,
  XONA_DEFAULT_WORKER_URL,
  XONA_DAILY_WORKER_LIMIT,
  XONA_DEFAULT_MAX_RETRIES,
  XONA_DEFAULT_RETRY_DELAYS_MS,
  XONA_FALLBACK_MODEL,
  XONA_PRIMARY_MODEL,
  XONA_UNKNOWN_REPLY_BN,
  XONA_UNKNOWN_REPLY_EN,
  XONA_VOICE_OPTIONS,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_WORKER_DOWN_REPLY_EN,
  XONA_WORKER_MODELS,
  answerXonaFromInAppGuide,
  buildXonaNaturalConversationReply,
  buildXonaTabContext,
  buildXonaWorkerSystemPrompt,
  fetchWithXonaRetry,
  sanitizeXonaErrorForUser,
  type XonaAdminStatus,
  type XonaConversationTurn,
  type XonaPublicConfig,
  type XonaVoiceProfileId,
} from './xonaGuide.ts';
import { isSafeHttpsGatewayUrl, maskSecret } from './payverify.ts';
import {
  classifyXonaActionCategory,
  computeXonaAnalyticsSummary,
  getDhakaDateAndMonth,
  isValidXonaActionCategory,
  isValidXonaFilter,
  isValidXonaInputType,
  isValidXonaOutcome,
  maskUserIdentifier,
  normalizeXonaTabId,
  type XonaActionCategory,
  type XonaAnalyticsFilter,
  type XonaAnalyticsSummary,
  type XonaInputType,
  type XonaOutcome,
  type XonaUsageEventRecord,
} from './xonaAnalytics.ts';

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
  usageEvents: XonaUsageEventRecord[];
  dailyWorkerCounts: Record<string, number>;
}

function initXonaStateFromEnv(): XonaSecretConfig {
  const apiBaseUrlRaw = (process.env.XONA_API_BASE_URL || XONA_DEFAULT_WORKER_URL).trim();
  const connectionKey = (process.env.XONA_CONNECTION_KEY || '').trim();
  const enabledEnv =
    String(process.env.XONA_ENABLED || 'false').trim().toLowerCase() === 'true';
  const envVoice = (process.env.XONA_VOICE_PROFILE || '').trim() as XonaVoiceProfileId;
  const validVoice = XONA_VOICE_OPTIONS.some((v) => v.id === envVoice)
    ? envVoice
    : XONA_DEFAULT_VOICE;

  return {
    enabled: enabledEnv,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: validVoice,
    apiBaseUrl: isSafeHttpsGatewayUrl(apiBaseUrlRaw)
      ? apiBaseUrlRaw.replace(/\/+$/, '')
      : XONA_DEFAULT_WORKER_URL,
    connectionKey,
    lastTestStatus: 'untested',
    lastTestMessageBn: 'এখনো সংযোগ পরীক্ষা করা হয়নি।',
    lastTestMessageEn: 'Connection has not been tested yet.',
    lastTestedAt: null,
    updatedAt: null,
    sourceEnvPresent: Boolean(process.env.XONA_API_BASE_URL || connectionKey),
  };
}

export function createXonaRuntimeState(): XonaRuntimeState {
  return {
    config: initXonaStateFromEnv(),
    auditLogs: [],
    usageEvents: [],
    dailyWorkerCounts: {},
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

export function recordXonaUsageEvent(
  state: XonaRuntimeState,
  input: {
    id?: string;
    userId?: string | null;
    userEmail?: string | null;
    inputType: unknown;
    actionCategory: unknown;
    activeTab?: string | null;
    result: unknown;
    createdAtMs?: number;
  }
): XonaUsageEventRecord | null {
  if (
    !isValidXonaInputType(input.inputType) ||
    !isValidXonaActionCategory(input.actionCategory) ||
    !isValidXonaOutcome(input.result)
  ) {
    return null;
  }

  const nowMs =
    typeof input.createdAtMs === 'number' && Number.isFinite(input.createdAtMs)
      ? input.createdAtMs
      : Date.now();
  const { dateISO, monthISO } = getDhakaDateAndMonth(nowMs);
  const cleanId =
    typeof input.id === 'string' && /^[a-zA-Z0-9_\-]{3,80}$/.test(input.id.trim())
      ? input.id.trim()
      : `xev_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;

  // Deduplicate if same eventId already logged
  if (state.usageEvents.some((ev) => ev.id === cleanId)) {
    return state.usageEvents.find((ev) => ev.id === cleanId) || null;
  }

  const cleanUid =
    typeof input.userId === 'string' && input.userId.trim()
      ? input.userId.trim().slice(0, 128)
      : 'guest';
  const userMasked = maskUserIdentifier(input.userEmail || cleanUid);

  const rec: XonaUsageEventRecord = {
    id: cleanId,
    userId: cleanUid,
    userMasked,
    inputType: input.inputType as XonaInputType,
    actionCategory: input.actionCategory as XonaActionCategory,
    activeTab: normalizeXonaTabId(input.activeTab),
    result: input.result as XonaOutcome,
    dateISO,
    monthISO,
    createdAtMs: nowMs,
  };

  state.usageEvents.unshift(rec);
  if (state.usageEvents.length > 500) {
    state.usageEvents.length = 500;
  }
  return rec;
}

export function buildXonaAnalyticsResponse(
  state: XonaRuntimeState,
  rawFilter?: unknown,
  nowMs: number = Date.now()
): { ok: true; summary: XonaAnalyticsSummary; events: XonaUsageEventRecord[] } {
  const filter: XonaAnalyticsFilter = isValidXonaFilter(rawFilter) ? rawFilter : '30d';
  return {
    ok: true,
    summary: computeXonaAnalyticsSummary(state.usageEvents, filter, nowMs),
    events: state.usageEvents.slice(0, 400),
  };
}

export function buildXonaPublicConfig(state: XonaRuntimeState): XonaPublicConfig {
  const workerUrl =
    state.config.apiBaseUrl && isSafeHttpsGatewayUrl(state.config.apiBaseUrl)
      ? state.config.apiBaseUrl
      : XONA_DEFAULT_WORKER_URL;
  return {
    enabled: state.config.enabled,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: state.config.voiceProfile,
    hasExternalAi: Boolean(workerUrl),
    workerUrl,
    updatedAt: state.config.updatedAt,
  };
}

export function buildXonaAdminStatus(state: XonaRuntimeState): XonaAdminStatus {
  const workerUrl =
    state.config.apiBaseUrl && isSafeHttpsGatewayUrl(state.config.apiBaseUrl)
      ? state.config.apiBaseUrl
      : '';
  const hasCreds = Boolean(workerUrl || state.config.connectionKey);
  return {
    enabled: state.config.enabled,
    assistantNameBn: XONA_ASSISTANT_NAME_BN,
    voiceProfile: state.config.voiceProfile,
    apiBaseUrl: state.config.apiBaseUrl,
    hasConnectionKey: hasCreds,
    connectionKeyMasked: state.config.connectionKey ? maskSecret(state.config.connectionKey) : '',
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

  const targetUrl = (cfg.apiBaseUrl || '').trim().replace(/\/+$/, '');
  if (!targetUrl || !isSafeHttpsGatewayUrl(targetUrl)) {
    cfg.lastTestStatus = 'failed';
    cfg.lastTestMessageBn =
      'পরীক্ষা ব্যর্থ: সঠিক public https:// Worker URL প্রদান করুন।';
    cfg.lastTestMessageEn =
      'Test failed: Provide a valid public https:// Worker URL.';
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
    const resp = await fetch(`${targetUrl}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const healthData = ct.includes('application/json')
      ? ((await resp.json().catch(() => null)) as { ok?: boolean; service?: string; gemini?: boolean } | null)
      : null;

    if (resp.ok && healthData?.ok !== false && healthData?.gemini !== false) {
      cfg.lastTestStatus = 'ok';
      const activeModel =
        typeof (healthData as { model?: unknown } | null)?.model === 'string'
          ? ` • ${String((healthData as { model?: string }).model)}`
          : '';
      const aiNoteBn = healthData?.gemini === true ? ` (Gemini সক্রিয়${activeModel})` : '';
      const aiNoteEn = healthData?.gemini === true ? ` (Gemini ready${activeModel})` : '';
      cfg.lastTestMessageBn = `জোনা Worker সংযোগ সফল হয়েছে (HTTP ${resp.status})${aiNoteBn}।`;
      cfg.lastTestMessageEn = `Xona Worker connected (HTTP ${resp.status})${aiNoteEn}.`;
      pushAudit(state, {
        action: 'connection_tested',
        actorUid,
        outcome: 'ok',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    } else if (resp.ok && healthData?.gemini === false) {
      cfg.lastTestStatus = 'failed';
      cfg.lastTestMessageBn =
        'Worker চালু আছে, কিন্তু Gemini সেবা এখন উপলব্ধ নয়। তবে অ্যাপের অফলাইন গাইড ও হিসাব চালু আছে।';
      cfg.lastTestMessageEn =
        'Worker is reachable, but Gemini is currently unavailable. Offline app guides and entries remain active.';
      pushAudit(state, {
        action: 'connection_tested',
        actorUid,
        outcome: 'error',
        summaryBn: cfg.lastTestMessageBn,
        summaryEn: cfg.lastTestMessageEn,
      });
    } else {
      cfg.lastTestStatus = 'failed';
      cfg.lastTestMessageBn = `Worker HTTP ${resp.status} উত্তর দিয়েছে। URL ও Worker অবস্থা যাচাই করুন।`;
      cfg.lastTestMessageEn = `Worker returned HTTP ${resp.status}. Verify the Worker URL and status.`;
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
    cfg.lastTestMessageBn = 'Worker সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট বা Worker URL যাচাই করুন।';
    cfg.lastTestMessageEn = `Unable to reach Xona Worker: ${msg.slice(0, 120)}`;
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
 * Accurate non-secret health payload for GET /api/xona/health.
 */
export function buildXonaHealthResponse(state: XonaRuntimeState) {
  const workerConfigured = Boolean(
    state.config.apiBaseUrl && isSafeHttpsGatewayUrl(state.config.apiBaseUrl)
  );
  return {
    ok: true,
    enabled: state.config.enabled,
    workerConfigured,
    offlineGuideReady: true,
    models: [...XONA_WORKER_MODELS],
    primaryModel: XONA_PRIMARY_MODEL,
    fallbackModel: XONA_FALLBACK_MODEL,
    lastTestStatus: state.config.lastTestStatus,
    lastTestMessageBn: state.config.lastTestMessageBn,
    lastTestMessageEn: state.config.lastTestMessageEn,
    lastTestedAt: state.config.lastTestedAt,
  };
}

/**
 * Generates a grounded reply from Xona (জোনা):
 * 1. If forceWorker is false, checks app's own deterministic grounded guide first
 *    (so common questions do not hit the Cloudflare Worker unnecessarily).
 * 2. Enforces per-user daily Worker call limit (Asia/Dhaka date).
 * 3. Sends POST ${workerUrl}/xona/chat { message } -> { reply } (NO API key in app!).
 * 4. If Worker is down or returns an error, returns an honest Bangla retry message
 *    (or grounded fallback) so the app never breaks.
 */
export async function generateXonaReply(
  state: XonaRuntimeState,
  input: {
    question: string;
    activeTab: string;
    moreSubView?: string;
    lang: 'bn' | 'en';
    inputType?: XonaInputType;
    eventId?: string;
    userId?: string | null;
    userEmail?: string | null;
    skipLocalGuide?: boolean;
    retryDelaysMs?: readonly number[];
    timeoutMs?: number;
    history?: XonaConversationTurn[];
    userSummary?: string;
    systemPrompt?: string;
  }
): Promise<{
  ok: true;
  reply: string;
  matchedTabId: string | null;
  isUnknown: boolean;
  source: 'in_app_guide' | 'external_xona' | 'honest_fallback' | 'daily_limit' | 'worker_error';
  retriedCount?: number;
  usedModel?: string;
  retryableError?: boolean;
}> {
  const inputType: XonaInputType = input.inputType === 'voice' ? 'voice' : 'chat';
  const naturalSmallTalk = buildXonaNaturalConversationReply({
    message: input.question,
    history: Array.isArray(input.history) ? input.history : [],
    activeTab: input.activeTab,
    moreSubView: input.moreSubView,
    replyLang: input.lang,
  });
  if (naturalSmallTalk?.handled && naturalSmallTalk.category === 'smalltalk') {
    recordXonaUsageEvent(state, {
      id: input.eventId,
      userId: input.userId,
      userEmail: input.userEmail,
      inputType,
      actionCategory: 'guide',
      activeTab: input.activeTab,
      result: 'success',
    });
    return {
      ok: true,
      reply: naturalSmallTalk.reply,
      matchedTabId: null,
      isUnknown: false,
      source: 'in_app_guide',
      retriedCount: 0,
    };
  }

  const local = answerXonaFromInAppGuide(input);
  if (!input.skipLocalGuide && !local.isUnknown) {
    recordXonaUsageEvent(state, {
      id: input.eventId,
      userId: input.userId,
      userEmail: input.userEmail,
      inputType,
      actionCategory: classifyXonaActionCategory({
        activeTab: input.activeTab,
        hintText: input.question,
        isUnknown: false,
      }),
      activeTab: input.activeTab,
      result: 'success',
    });
    pushAudit(state, {
      action: 'chat_answered',
      actorUid: 'worker_guide',
      outcome: 'ok',
      summaryBn: `জোনা অ্যাপ গাইড থেকে উত্তর দিয়েছে (ট্যাব: ${input.activeTab})।`,
      summaryEn: `Xona answered from in-app guide (tab: ${input.activeTab}).`,
    });
    return { ok: true, ...local, source: 'in_app_guide', retriedCount: 0 };
  }

  const workerUrl =
    state.config.apiBaseUrl && isSafeHttpsGatewayUrl(state.config.apiBaseUrl)
      ? state.config.apiBaseUrl.replace(/\/+$/, '')
      : '';

  if (workerUrl) {
    // Per-user daily Worker call limit (Asia/Dhaka date)
    const { dateISO } = getDhakaDateAndMonth();
    const userKey = `${dateISO}::${(input.userId || 'guest').slice(0, 64)}`;
    const usedToday = state.dailyWorkerCounts[userKey] || 0;
    if (usedToday >= XONA_DAILY_WORKER_LIMIT) {
      recordXonaUsageEvent(state, {
        id: input.eventId,
        userId: input.userId,
        userEmail: input.userEmail,
        inputType,
        actionCategory: 'unknown',
        activeTab: input.activeTab,
        result: 'failed',
      });
      return {
        ok: true,
        reply: input.lang === 'bn' ? XONA_DAILY_LIMIT_REPLY_BN : XONA_DAILY_LIMIT_REPLY_EN,
        matchedTabId: null,
        isUnknown: false,
        source: 'daily_limit',
        retriedCount: 0,
      };
    }

    const sanitizedHistory: XonaConversationTurn[] = Array.isArray(input.history)
      ? input.history
          .filter(
            (t): t is XonaConversationTurn =>
              Boolean(t) &&
              (t.role === 'user' || t.role === 'assistant') &&
              typeof t.text === 'string' &&
              t.text.trim().length > 0
          )
          .slice(-12)
          .map((t) => ({ role: t.role, text: t.text.trim().slice(0, 500) }))
      : [];
    const safeUserSummary =
      typeof input.userSummary === 'string' ? input.userSummary.trim().slice(0, 500) : '';
    const safeSystemPrompt =
      typeof input.systemPrompt === 'string' && input.systemPrompt.trim()
        ? input.systemPrompt.trim().slice(0, 2800)
        : buildXonaWorkerSystemPrompt({
            lang: input.lang,
            activeTab: input.activeTab,
            moreSubView: input.moreSubView,
            userSummary: safeUserSummary,
          }).slice(0, 2800);

    const tabContext = buildXonaTabContext(input.activeTab, input.moreSubView);

    const fetchRes = await fetchWithXonaRetry({
      url: `${workerUrl}/xona/chat`,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      },
      getBodyForAttempt: (_attempt, model) =>
        JSON.stringify({
          message: input.question.slice(0, 600),
          lang: input.lang,
          model,
          fallbackModel: XONA_FALLBACK_MODEL,
          workerVersion: 3,
          activeTab: input.activeTab,
          ...(input.moreSubView ? { moreSubView: input.moreSubView } : {}),
          tabContext,
          ...(sanitizedHistory.length > 0 ? { history: sanitizedHistory } : {}),
          ...(safeUserSummary ? { userSummary: safeUserSummary } : {}),
          systemPrompt: safeSystemPrompt,
        }),
      maxRetries: XONA_DEFAULT_MAX_RETRIES,
      retryDelaysMs: input.retryDelaysMs ?? XONA_DEFAULT_RETRY_DELAYS_MS,
      timeoutMs: input.timeoutMs ?? 9000,
    });

    if (fetchRes.response && fetchRes.response.ok) {
      const data = (await fetchRes.response.json().catch(() => ({}))) as {
        reply?: string;
        model?: string;
      };
      if (typeof data.reply === 'string' && data.reply.trim()) {
        const cleanReply = sanitizeXonaErrorForUser(data.reply.trim(), input.lang);
        const lookedLikeError =
          cleanReply === (input.lang === 'bn' ? XONA_WORKER_DOWN_REPLY_BN : XONA_WORKER_DOWN_REPLY_EN) &&
          data.reply.trim() !== cleanReply;
        if (!lookedLikeError) {
          state.dailyWorkerCounts[userKey] = usedToday + 1;
          recordXonaUsageEvent(state, {
            id: input.eventId,
            userId: input.userId,
            userEmail: input.userEmail,
            inputType,
            actionCategory: classifyXonaActionCategory({
              activeTab: input.activeTab,
              hintText: input.question,
              isUnknown: false,
            }),
            activeTab: input.activeTab,
            result: 'success',
          });
          pushAudit(state, {
            action: 'chat_answered',
            actorUid: 'worker_external',
            outcome: 'ok',
            summaryBn: `জোনা Worker থেকে উত্তর দিয়েছে (ট্যাব: ${input.activeTab}, মডেল: ${data.model || fetchRes.usedModel})।`,
            summaryEn: `Xona answered via Cloudflare Worker (tab: ${input.activeTab}, model: ${data.model || fetchRes.usedModel}).`,
          });
          return {
            ok: true,
            reply: data.reply.trim(),
            matchedTabId: null,
            isUnknown: false,
            source: 'external_xona',
            retriedCount: fetchRes.retriedCount,
            usedModel: typeof data.model === 'string' && data.model.trim() ? data.model.trim() : fetchRes.usedModel,
            retryableError: false,
          };
        }
      }
    }

    // Worker returned error or timed out after retries — friendly sanitized reply, never raw English error
    recordXonaUsageEvent(state, {
      id: input.eventId,
      userId: input.userId,
      userEmail: input.userEmail,
      inputType,
      actionCategory: classifyXonaActionCategory({
        activeTab: input.activeTab,
        hintText: input.question,
        isUnknown: true,
      }),
      activeTab: input.activeTab,
      result: 'failed',
    });
    pushAudit(state, {
      action: 'chat_answered',
      actorUid: 'worker_external',
      outcome: 'error',
      summaryBn: `জোনা Worker উত্তর দিতে পারেনি (চেষ্টা: ${fetchRes.attempts}, অবস্থা: ${fetchRes.lastStatus ?? 'timeout'})।`,
      summaryEn: `Xona Worker unavailable after ${fetchRes.attempts} attempts (status: ${fetchRes.lastStatus ?? 'timeout'}).`,
    });
    return {
      ok: true,
      reply: input.lang === 'bn' ? XONA_WORKER_DOWN_REPLY_BN : XONA_WORKER_DOWN_REPLY_EN,
      matchedTabId: null,
      isUnknown: true,
      source: 'worker_error',
      retriedCount: fetchRes.retriedCount,
      usedModel: fetchRes.usedModel,
      retryableError: true,
    };
  }

  recordXonaUsageEvent(state, {
    id: input.eventId,
    userId: input.userId,
    userEmail: input.userEmail,
    inputType,
    actionCategory: 'unknown',
    activeTab: input.activeTab,
    result: 'unknown',
  });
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
